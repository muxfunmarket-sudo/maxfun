import {randomInt,randomUUID} from 'node:crypto';
import {guardOrderStaff} from './staff-dispatch.js';
import {z} from 'zod';

const lat=z.number().min(-90).max(90),lng=z.number().min(-180).max(180);
const address=z.string().trim().max(400).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const fee=z.number().int().min(0).max(10000000);
const settingsSchema=z.object({enabled:z.boolean(),store_lat:lat.nullable(),store_lng:lng.nullable(),store_address:address,fee}).strict()
 .refine(v=>(v.store_lat===null)===(v.store_lng===null)&&(!v.enabled||(v.store_lat!==null&&v.store_address.length>0)));
export const shippingSchema=z.discriminatedUnion('mode',[
 z.object({mode:z.literal('pickup')}).strict(),
 z.object({mode:z.literal('delivery'),address:address.optional(),lat:lat.optional(),lng:lng.optional()}).strict(),
]).refine(v=>v.mode==='pickup'||((v.lat===undefined)===(v.lng===undefined)&&(v.lat!==undefined||Boolean(v.address))));
const tgId=v=>z.string().regex(/^[1-9]\d{0,15}$/).parse(String(v));
const uuid=v=>z.uuid().parse(v);
function fail(status,code){throw Object.assign(Error(code),{status,code})}
function requireOwner(req){if(req.session?.role!=='owner')fail(403,'forbidden')}
const settings=async db=>(await db.query('SELECT enabled,store_lat,store_lng,store_address,fee FROM delivery_settings WHERE singleton')).rows[0];
const publicStatus=r=>({order_id:r.order_id,status:r.status,fee:r.fee,...(r.customer_pays_taxi?{customer_pays_taxi:true}:{})});
const staffStatus=r=>({...publicStatus(r),address:r.address,lat:r.lat,lng:r.lng,store_lat:r.store_lat,store_lng:r.store_lng,store_address:r.store_address,driver_id:r.driver_id==null?null:String(r.driver_id)});
const driverStatus=r=>({...staffStatus(r),name:r.name,phone:r.phone,total:Number(r.total),collect_amount:r.payment_method==='click'?0:Number(r.total),payment_method:r.payment_method});
const driverSummary=r=>r?{telegram_id:String(r.telegram_id),name:r.name,approved:r.approved}:null;

export async function deliveryQuote(db,shipping){
 if(!shipping||shipping.mode==='pickup')return null;
 const {enabled,...settingsRow}=await settings(db);
 if(!enabled)fail(409,'delivery_unavailable');
 return {...settingsRow,fee:0,customer_pays_taxi:true};
}
export async function saveDelivery(tx,orderId,shipping,quote){
 if(!quote||shipping?.mode!=='delivery')return null;
 const row=(await tx.query(`INSERT INTO deliveries(order_id,address,lat,lng,fee,store_lat,store_lng,store_address,customer_pays_taxi)
 VALUES ($1,$2,$3,$4,0,$5,$6,$7,true) RETURNING order_id,status,fee,customer_pays_taxi`,
 [orderId,shipping.address||null,shipping.lat??null,shipping.lng??null,quote.store_lat,quote.store_lng,quote.store_address])).rows[0];
 return publicStatus(row);
}
export async function getDeliveries(db,ids,{staff=false}={}){
 if(!ids.length)return new Map();
 const rows=(await db.query('SELECT * FROM deliveries WHERE order_id=ANY($1::uuid[])',[ids])).rows;
 return new Map(rows.map(r=>[r.order_id,staff?staffStatus(r):{...publicStatus(r),...(r.status==='onroad'&&r.handover_pin?{handover_pin:r.handover_pin}:{})}]));
}
export async function cancelDelivery(tx,id){
 const row=(await tx.query('SELECT status FROM deliveries WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
 if(!row||row.status==='cancelled')return;
 if(!['requested','offered'].includes(row.status))fail(409,'delivery_assigned');
 await tx.query("UPDATE deliveries SET status='cancelled',updated_at=now() WHERE order_id=$1",[id]);
}
export async function getApprovedDriverIds(db){
 return (await db.query('SELECT telegram_id FROM delivery_drivers WHERE approved ORDER BY telegram_id')).rows.map(r=>String(r.telegram_id));
}
export async function driverRegister(db,tg,name){
 const id=tgId(tg),label=z.string().trim().min(1).max(100).refine(s=>!/[\u0000-\u001f\u007f]/.test(s)).parse(name);
 const r=(await db.query(`INSERT INTO delivery_drivers(telegram_id,name)
  SELECT id,$2 FROM telegram_customers WHERE id=$1 AND phone IS NOT NULL
  ON CONFLICT(telegram_id) DO UPDATE SET name=EXCLUDED.name RETURNING telegram_id,name,approved`,[id,label])).rows[0];
 if(!r)fail(403,'driver_phone_required');
 return driverSummary(r);
}
export async function driverFeed(db,tg){
 const id=tgId(tg);
 return db.transaction(async tx=>{
  const driver=driverSummary((await tx.query('SELECT * FROM delivery_drivers WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0]);
  if(!driver?.approved)return {driver,offers:[],assigned:[]};
  const offers=(await tx.query(`SELECT d.order_id,d.status,d.fee,d.customer_pays_taxi FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE d.status='offered' AND NOT EXISTS (SELECT 1 FROM delivery_reassignments x WHERE x.order_id=d.order_id AND x.previous_driver=$1) AND o.status='ready' AND ${paidDeliverySql('o','d')} ORDER BY d.updated_at LIMIT 12`,[id])).rows.map(publicStatus);
  const assigned=(await tx.query(`SELECT d.*,o.name,o.phone,o.total,o.payment_method FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE d.driver_id=$1 AND d.status IN ('assigned','picked_up','onroad') AND o.status='ready' AND ${paidDeliverySql('o','d')} ORDER BY d.updated_at LIMIT 12`,[id])).rows.map(driverStatus);
  return {driver,offers,assigned};
 });
}
// Historical deliveries stay cash-only. A new direct-taxi CLICK order must be verified.
export const paidDeliverySql=(o,d)=>`(${o}.payment_method='cash' OR (${d}.customer_pays_taxi AND ${o}.payment_method='click' AND EXISTS(SELECT 1 FROM payments p WHERE p.order_id=${d}.order_id AND p.status='verified' AND p.amount=${o}.total)))`;
export async function canDispatchDelivery(tx,o,d){
 if(o.payment_method==='cash')return true;
 return d.customer_pays_taxi&&o.payment_method==='click'&&Boolean((await tx.query("SELECT 1 FROM payments WHERE order_id=$1 AND status='verified' AND amount=$2",[d.order_id,o.total])).rows[0]);
}
async function lockOrder(tx,id){
 const o=(await tx.query('SELECT id,status,payment_method,name,phone,total FROM orders WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!o)fail(404,'unknown_order');
 return o;
}
async function lockDelivery(tx,id){
 const d=(await tx.query('SELECT * FROM deliveries WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
 if(!d)fail(404,'unknown_delivery');
 return d;
}
async function approvedDriver(tx,id){
 const d=(await tx.query('SELECT approved FROM delivery_drivers WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0];
 if(!d?.approved)fail(403,'driver_not_approved');
}
export async function driverAccept(db,tg,orderId){
 const id=tgId(tg),order=uuid(orderId);
 return db.transaction(async tx=>{
  const o=await lockOrder(tx,order),d=await lockDelivery(tx,order);
  await approvedDriver(tx,id);
  if(o.status!=='ready'||!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_not_ready');
  if(d.status==='assigned'&&String(d.driver_id)===id)return driverStatus({...o,...d});
  if(d.status!=='offered'||(await tx.query('SELECT 1 FROM delivery_reassignments WHERE order_id=$1 AND previous_driver=$2 LIMIT 1',[order,id])).rows.length)fail(409,'delivery_not_offered');
  const assigned=(await tx.query("UPDATE deliveries SET status='assigned',driver_id=$2,handover_pin=$3,pin_failures=0,pin_retry_at=NULL,updated_at=now() WHERE order_id=$1 RETURNING *",[order,id,String(randomInt(100000,1000000))])).rows[0];
  return driverStatus({...o,...assigned});
 });
}
const transitions={pickup:['assigned','picked_up'],onroad:['picked_up','onroad'],delivered:['onroad','delivered']};
export async function driverAdvance(db,tg,orderId,action,proof){
 const id=tgId(tg),order=uuid(orderId);
 const [old,next]=transitions[z.enum(['pickup','onroad','delivered']).parse(action)];
 const outcome=await db.transaction(async tx=>{
  const o=await lockOrder(tx,order),d=await lockDelivery(tx,order);
  await approvedDriver(tx,id);
  if(String(d.driver_id)!==id)fail(403,'delivery_not_assigned');
  if(!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_not_ready');
  if(d.status===next&&(o.status==='ready'||(next==='delivered'&&o.status==='collected')))return next==='delivered'?publicStatus(d):driverStatus({...o,...d});
  if(o.status!=='ready'||d.status!==old)fail(409,'delivery_transition');
  if(next==='delivered'){
   const check=z.object({pin:z.string().regex(/^\d{6}$/),cash:z.number().int().nonnegative().safe()}).parse(proof);
   if(d.pin_retry_at&&new Date(d.pin_retry_at)>new Date())fail(429,'pin_retry_later');
   if(!d.handover_pin||d.handover_pin!==check.pin){
    await tx.query("UPDATE deliveries SET pin_failures=pin_failures+1,pin_retry_at=CASE WHEN (pin_failures+1)%5=0 THEN now()+interval '15 minutes' ELSE NULL END WHERE order_id=$1",[order]);
    return {badPin:true};
   }
   const due=o.payment_method==='cash'?Number(o.total):0;
   if(check.cash!==due)fail(409,'cash_mismatch');
   if(due)await tx.query("INSERT INTO delivery_cash_entries(id,order_id,driver_id,kind,amount) VALUES ($1,$2,$3,'collection',$4)",[randomUUID(),order,id,due]);
   await tx.query('UPDATE deliveries SET handover_pin=NULL WHERE order_id=$1',[order]);
  }
  const updated=(await tx.query('UPDATE deliveries SET status=$2,updated_at=now() WHERE order_id=$1 RETURNING *',[order,next])).rows[0];
  if(next==='delivered'){
   await tx.query("UPDATE orders SET status='collected' WHERE id=$1",[order]);
   await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES ($1,NULL,'collected')",[order]);
   return publicStatus(updated);
  }
  return driverStatus({...o,...updated});
 });
 if(outcome.badPin)fail(400,'invalid_pin');
 return outcome;
}
export function mountDeliveryPublic(api,db){
 api.get('/delivery/options',async(_req,res)=>{
  const s=await settings(db);
  res.json({enabled:s.enabled,fee:0,customer_pays_taxi:true});
 });
}
export function mountDeliveryStaff(api,db,notifyOffer){
 api.post('/staff/orders/:id/delivery/reassign',async(req,res)=>{
  requireOwner(req);const order=uuid(req.params.id);
  const expected=tgId(req.body.previous_driver);
  await db.transaction(async tx=>{
   await lockOrder(tx,order);const d=await lockDelivery(tx,order);
   if(d.status!=='assigned'||String(d.driver_id)!==expected)fail(409,'assignment_changed');
   await tx.query('INSERT INTO delivery_reassignments(order_id,previous_driver,employee_id) VALUES ($1,$2,$3)',[order,expected,req.session.employee_id]);
   await tx.query("UPDATE deliveries SET status='offered',driver_id=NULL,handover_pin=NULL,updated_at=now() WHERE order_id=$1",[order]);
   await tx.query('DELETE FROM driver_qr_tickets WHERE order_id=$1',[order]);
  });res.json({status:'offered'});
 });
 api.get('/staff/delivery/balances',async(req,res)=>{
  requireOwner(req);res.json((await db.query(`SELECT order_id,driver_id,sum(CASE WHEN kind='collection' THEN amount ELSE -amount END) AS remaining FROM delivery_cash_entries GROUP BY order_id,driver_id HAVING sum(CASE WHEN kind='collection' THEN amount ELSE -amount END)>0 ORDER BY min(created_at) LIMIT 100`)).rows);
 });
 api.post('/staff/delivery/settle/:id',async(req,res)=>{
  requireOwner(req);const order=uuid(req.params.id);
  const v=z.object({key:z.uuid(),amount:z.number().int().positive().safe(),expected:z.number().int().positive().safe(),received:z.literal(true)}).strict().parse(req.body);
  await db.transaction(async tx=>{
   const d=await lockDelivery(tx,order);
   const prior=(await tx.query('SELECT * FROM delivery_cash_entries WHERE id=$1',[v.key])).rows[0];
   if(prior){if(prior.kind!=='settlement'||prior.order_id!==order||Number(prior.amount)!==v.amount||prior.employee_id!==req.session.employee_id)fail(409,'key_conflict');return}
   const balance=Number((await tx.query("SELECT COALESCE(sum(CASE WHEN kind='collection' THEN amount ELSE -amount END),0) AS balance FROM delivery_cash_entries WHERE order_id=$1",[order])).rows[0].balance);
   if(d.status!=='delivered'||balance!==v.expected||v.amount>balance)fail(409,'balance_changed');
   await tx.query("INSERT INTO delivery_cash_entries(id,order_id,driver_id,kind,amount,employee_id) VALUES ($1,$2,$3,'settlement',$4,$5)",[v.key,order,d.driver_id,v.amount,req.session.employee_id]);
  });res.json({ok:true});
 });
 api.get('/staff/delivery/settings',async(req,res)=>{
  requireOwner(req);res.json(await settings(db));
 });
 api.post('/staff/delivery/settings',async(req,res)=>{
  requireOwner(req);const d=settingsSchema.parse(req.body);
  const row=(await db.query(`UPDATE delivery_settings SET enabled=$1,store_lat=$2,store_lng=$3,store_address=$4,fee=$5 WHERE singleton
   RETURNING enabled,store_lat,store_lng,store_address,fee`,[d.enabled,d.store_lat,d.store_lng,d.store_address,0])).rows[0];
  res.json(row);
 });
 api.get('/staff/delivery/drivers',async(req,res)=>{
  requireOwner(req);res.json((await db.query('SELECT * FROM delivery_drivers ORDER BY approved,created_at DESC LIMIT 100')).rows.map(driverSummary));
 });
 api.post('/staff/delivery/drivers/:id',async(req,res)=>{
  requireOwner(req);const id=tgId(req.params.id),{approved}=z.object({approved:z.boolean()}).strict().parse(req.body);
  const row=await db.transaction(async tx=>{
   const driver=(await tx.query('SELECT * FROM delivery_drivers WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0];
   if(!driver)fail(404,'unknown_driver');
   if(!approved&&(await tx.query("SELECT 1 FROM deliveries WHERE driver_id=$1 AND status IN ('assigned','picked_up','onroad') LIMIT 1",[id])).rows.length)fail(409,'driver_active_delivery');
   return (await tx.query('UPDATE delivery_drivers SET approved=$2 WHERE telegram_id=$1 RETURNING *',[id,approved])).rows[0];
  });
  res.json(driverSummary(row));
 });
 api.post('/staff/orders/:id/delivery/offer',async(req,res)=>{
  if(!['owner','employee','operator'].includes(req.session?.role))fail(403,'forbidden');
  const id=uuid(req.params.id);
  const {offer,drivers,created}=await db.transaction(async tx=>{
   const o=await lockOrder(tx,id),d=await lockDelivery(tx,id);
   if(o.status!=='ready'||!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_not_ready');
   if(d.status==='offered')return {offer:publicStatus(d),drivers:[],created:false};
   if(d.status!=='requested')fail(409,'delivery_transition');
   const drivers=await getApprovedDriverIds(tx);
   if(!drivers.length)fail(409,'no_approved_drivers');
   if(req.session.employee_id)await guardOrderStaff(tx,id,req,'delivery_offer');
   const updated=(await tx.query("UPDATE deliveries SET status='offered',updated_at=now() WHERE order_id=$1 RETURNING *",[id])).rows[0];
   return {offer:publicStatus(updated),drivers,created:true};
  });
  let notified=false;
  if(created&&notifyOffer){
   try{const result=await notifyOffer(id,drivers,offer);notified=result?.sent>0}
   catch{console.warn(JSON.stringify({event:'delivery_offer_notification_failed'}))}
  }
  res.json({...offer,notified});
 });
}
