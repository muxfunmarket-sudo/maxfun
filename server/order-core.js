import {effectivePriceSql} from './catalog-offers.js';
import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {deliveryQuote,saveDelivery,shippingSchema} from './delivery.js';
import {clickEnabled} from './payments.js';

import {MAX_CLICK_AMOUNT} from './payment-limits.js';
function fail(status,code){throw Object.assign(Error(code),{status,code})}
const line=z.object({id:z.uuid(),quantity:z.number().int().min(1).max(999)}).strict();
export const cartSchema=z.array(line).min(1).max(100).refine(xs=>new Set(xs.map(x=>x.id.toLowerCase())).size===xs.length);
export const orderSchema=z.object({
 key:z.uuid(),name:z.string().trim().min(1).max(100),phone:z.string().regex(/^\+998\d{9}$/),
 // Older installed clients only provide a total. New clients also protect
 // against price changes that happen to cancel each other out.
 quoted_prices:z.array(z.object({id:z.uuid(),price:z.number().int().nonnegative()}).strict()).min(1).max(100).optional(),
 items:cartSchema,payment_method:z.enum(['cash','click']).optional(),shipping:shippingSchema.optional(),total:z.number().int().nonnegative()
}).strict();

async function goods(db,items,lock){
 const byId=new Map(items.map(item=>[item.id.toLowerCase(),item.quantity]));
 const {rows}=await db.query(`SELECT p.id,p.name_uz,${effectivePriceSql('p')} AS price,p.sample,p.available FROM products p
  WHERE id=ANY($1::uuid[]) AND archived_at IS NULL ORDER BY id${lock?' FOR SHARE OF p':''}`,[[...byId.keys()]]);
 const available=new Set(rows.filter(p=>!p.sample&&p.available).map(p=>p.id));
 const ids=[...byId.keys()].filter(id=>!available.has(id));
 if(ids.length)throw Object.assign(Error('product_unavailable'),{status:409,code:'product_unavailable',ids});
 const lines=rows.map(p=>({id:p.id,quantity:byId.get(p.id),name:p.name_uz,price:p.price}));
 // Catalog price, cart size and per-line quantity caps keep the integer sum safely below MAX_SAFE_INTEGER.
 return {lines,total:lines.reduce((n,x)=>n+x.price*x.quantity,0)};
}

export async function calculateOrder(db,items,shipping){
 const normalized=shippingSchema.optional().parse(shipping);
 const base=await goods(db,cartSchema.parse(items),false);
 const dispatch=await deliveryQuote(db,normalized);
 return dispatch?{...base,delivery_fee:dispatch.fee,customer_pays_taxi:true,total:base.total+dispatch.fee}:base;
}

// The request key alone never grants access. Only the checkout session or
// a verified session of that same Telegram account may resolve a request.
async function previousOrder(db,actor,telegram,key){
 const result=telegram==null
  ?await db.query('SELECT id,total,status,fingerprint FROM orders WHERE customer=$1 AND request_key=$2',[actor,key])
  :await db.query(`SELECT o.id,o.total,o.status,o.fingerprint FROM orders o JOIN sessions s ON s.digest=o.customer
     WHERE NOT s.staff AND s.telegram_id=$1 AND o.request_key=$2 ORDER BY o.created,o.id LIMIT 1`,[telegram,key]);
 return result.rows[0];
}

export async function checkoutStatus(db,actor,session,input){
 if(session.staff)fail(403,'forbidden');
 const {key}=z.object({key:z.uuid()}).strict().parse(input);
 const prior=await previousOrder(db,actor,session.telegram_id,key);
 return {order:prior?{id:prior.id,total:Number(prior.total),status:prior.status}:null};
}

export async function placeOrder(db,actor,input){
 const data=orderSchema.parse(input);
 const fingerprint=createHash('sha256').update(JSON.stringify(data)).digest('hex');
 return db.transaction(async tx=>{
  const owner=(await tx.query('SELECT digest,telegram_id FROM sessions WHERE digest=$1 AND NOT staff AND expires>now() FOR UPDATE',[actor])).rows[0];
  if(!owner)fail(401,'session_required');
  const telegram=owner.telegram_id;
  // Different session rows of the same verified Telegram account can submit concurrently.
  if(telegram!=null)await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('maxfun-order-account:'||$1,0))",[String(telegram)]);
  const prior=await previousOrder(tx,actor,telegram,data.key);
  if(prior){
   if(prior.fingerprint!==fingerprint)fail(409,'key_conflict');
   return {id:prior.id,total:Number(prior.total),status:prior.status,created:false};
  }
  // Session row handles same-session concurrency; the advisory lock also serializes the same phone across sessions.
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('maxfun-order-phone:'||$1,0))",[data.phone]);
  const active=(await tx.query("SELECT 1 FROM orders WHERE status='new' AND (customer=$1 OR phone=$2) LIMIT 3",[actor,data.phone])).rows;
  if(active.length>=3)fail(429,'open_order_limit');
  if(data.payment_method==='click'){
   if(process.env.CLICK_REQUIRE_TELEGRAM==='1'&&telegram==null)fail(403,'click_login_required');
   if(!clickEnabled())fail(409,'click_unavailable');
  }
  const shipping=await deliveryQuote(tx,data.shipping);
  const base=await goods(tx,data.items,true);
  if(data.quoted_prices){
   const prices=new Map(data.quoted_prices.map(item=>[item.id.toLowerCase(),item.price]));
   if(prices.size!==base.lines.length||prices.size!==data.quoted_prices.length||
    base.lines.some(line=>prices.get(line.id)!==line.price))fail(409,'price_changed');
  }
  const total=base.total+(shipping?.fee??0);
  if(total!==data.total)fail(409,'price_changed');
  if(data.payment_method==='click'&&total>MAX_CLICK_AMOUNT)fail(400,'click_total_limit');
  const id=randomUUID();
  await tx.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,inventory_reserved,delivery_fee) VALUES ($1,$2,$3,$4,$5,$6,$7,'new',$8,false,$9)",[id,actor,data.key,fingerprint,data.name,data.phone,total,data.payment_method||'cash',shipping?.fee??0]);
  if(shipping)await saveDelivery(tx,id,data.shipping,shipping);
  if(data.payment_method==='click')await tx.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'awaiting_stock',$2)",[id,total]);
  await tx.query(`INSERT INTO order_items(order_id,product_id,name,quantity,price)
    SELECT $1,item.* FROM unnest($2::uuid[],$3::text[],$4::integer[],$5::integer[]) AS item`,
   [id,base.lines.map(x=>x.id),base.lines.map(x=>x.name),base.lines.map(x=>x.quantity),base.lines.map(x=>x.price)]);
  await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES ($1,$2,'new')",[id,actor]);
  return {id,total,status:'new',created:true};
 });
}
