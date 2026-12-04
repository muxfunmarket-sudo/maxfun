import {mountDriverCash,recordDeliveredGoodsCash} from './driver-cash.js';
import {guardOrderStaff} from './staff-dispatch.js';
import {z} from 'zod';
import {getStoreLocation} from './store-location.js';

const lat=z.number().min(-90).max(90),lng=z.number().min(-180).max(180);
const address=z.string().trim().max(400).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
export const MAX_ADDRESS_GPS_METERS=100;
const accuracy=z.number().min(0).max(1_000_000);
export const isAccurateAddressGps=value=>accuracy.safeParse(value).success&&value<=MAX_ADDRESS_GPS_METERS;
const fee=z.number().int().min(0).max(10000000);
const settingsSchema=z.object({enabled:z.boolean(),store_lat:lat.nullable(),store_lng:lng.nullable(),store_address:address,fee}).strict()
 .refine(v=>(v.store_lat===null)===(v.store_lng===null)&&(!v.enabled||v.store_address.length>0));
export const shippingSchema=z.discriminatedUnion('mode',[
 z.object({mode:z.literal('pickup')}).strict(),
 z.object({mode:z.literal('delivery'),address:address.optional(),lat:lat.optional(),lng:lng.optional(),accuracy_m:accuracy.optional()}).strict(),
]).refine(v=>v.mode==='pickup'||((v.lat===undefined)===(v.lng===undefined)&&(v.lat!==undefined||v.accuracy_m===undefined)));
const tgId=v=>z.string().regex(/^[1-9]\d{0,15}$/).parse(String(v));
const uuid=v=>z.uuid().parse(v);
function fail(status,code){throw Object.assign(Error(code),{status,code})}
function requireOwner(req){if(req.session?.role!=='owner')fail(403,'forbidden')}
const settings=async db=>{
 const {configured,...state}=(await db.query('SELECT * FROM delivery_settings WHERE singleton')).rows[0];
 delete state.singleton;
 const {lat:store_lat,lng:store_lng}=getStoreLocation();
 const starter=address.safeParse(process.env.DELIVERY_REQUESTS_STARTER_ADDRESS||'');
 return !configured&&!state.enabled&&!state.store_address&&state.store_lat==null&&starter.success&&starter.data
  ? {...state,enabled:true,store_address:starter.data,store_lat,store_lng,fee:0}
  : state;
};
const publicStatus=r=>({order_id:r.order_id,status:r.status,fee:r.fee,...(r.customer_pays_taxi?{customer_pays_taxi:true}:{})});
const staffStatus=r=>({...publicStatus(r),address:r.address,lat:r.lat,lng:r.lng,store_lat:r.store_lat,store_lng:r.store_lng,store_address:r.store_address,driver_id:r.driver_id==null?null:String(r.driver_id)});
const driverStatus=r=>({...staffStatus(r),...(r.accuracy_m==null?{}:{accuracy_m:r.accuracy_m}),name:r.name,phone:r.phone,total:Number(r.total),collect_amount:r.payment_method==='click'?0:Number(r.total),payment_method:r.payment_method});
// NULL expiries belong to offers already open when the migration was applied.
export const openOfferSql=(d,driver)=>`(${d}.status='offered' AND (${d}.offer_expires_at IS NULL OR ${d}.offer_expires_at>now()) AND ${d}.offer_excluded_driver_id IS DISTINCT FROM ${driver}::bigint)`;
const offerExpiredSql=d=>`(${d}.status='offered' AND ${d}.offer_expires_at IS NOT NULL AND ${d}.offer_expires_at<=now())`;
const staffOfferDetails=r=>r.status==='offered'&&r.offer_expires_at?{offer_expires_at:r.offer_expires_at,offer_expired:r.offer_expired}:{};
const cleanDriverUsername=name=>typeof name==='string'&&/^[A-Za-z0-9_]{1,32}$/.test(name)?name:null;
const driverSummary=r=>r?{telegram_id:String(r.telegram_id),name:r.name,approved:r.approved}:null;

export async function deliveryQuote(db,shipping){
 if(!shipping||shipping.mode==='pickup')return null;
 if((shipping.address?.trim().length??0)<5&&!(shipping.lat!=null&&shipping.lng!=null&&isAccurateAddressGps(shipping.accuracy_m)))fail(400,'address_required');
 const {enabled,...settingsRow}=await settings(db);
 if(!enabled)fail(409,'delivery_unavailable');
 return {...settingsRow,fee:0,customer_pays_taxi:true};
}
export async function saveDelivery(tx,orderId,shipping,quote){
 if(!quote||shipping?.mode!=='delivery')return null;
 const row=(await tx.query(`INSERT INTO deliveries(order_id,address,lat,lng,fee,store_lat,store_lng,store_address,customer_pays_taxi,accuracy_m)
 VALUES ($1,$2,$3,$4,0,$5,$6,$7,true,$8) RETURNING order_id,status,fee,customer_pays_taxi`,
 [orderId,shipping.address||null,shipping.lat??null,shipping.lng??null,quote.store_lat,quote.store_lng,quote.store_address,shipping.accuracy_m??null])).rows[0];
 return publicStatus(row);
}
export async function getDeliveries(db,ids,{staff=false}={}){
 if(!ids.length)return new Map();
 const rows=(await db.query(staff
  ?`SELECT d.*,${offerExpiredSql('d')} AS offer_expired,r.name AS driver_name,
      CASE WHEN c.phone IS NOT NULL THEN right(c.phone,2) END AS driver_phone_tail
     FROM deliveries d LEFT JOIN delivery_drivers r ON r.telegram_id=d.driver_id
     LEFT JOIN telegram_customers c ON c.id=r.telegram_id WHERE d.order_id=ANY($1::uuid[])`
  :'SELECT * FROM deliveries WHERE order_id=ANY($1::uuid[])',[ids])).rows;
 return new Map(rows.map(r=>[r.order_id,staff?{...staffStatus(r),...staffOfferDetails(r),
  ...(r.driver_name?{driver_name:r.driver_name,driver_phone_masked:r.driver_phone_tail?'••• '+r.driver_phone_tail:null}:{}),
 }:publicStatus(r)]));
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
export async function driverRegister(db,tg,name,username){
 const id=tgId(tg),label=z.string().trim().min(1).max(100).refine(s=>!/[\u0000-\u001f\u007f]/.test(s)).parse(name);
 const r=(await db.query(`INSERT INTO delivery_drivers(telegram_id,name,telegram_username)
  SELECT id,$2,$3 FROM telegram_customers WHERE id=$1 AND phone IS NOT NULL
  ON CONFLICT(telegram_id) DO UPDATE SET name=EXCLUDED.name,telegram_username=EXCLUDED.telegram_username RETURNING telegram_id,name,approved`,[id,label,cleanDriverUsername(username)])).rows[0];
 if(!r)fail(403,'driver_phone_required');
 return driverSummary(r);
}
export async function driverFeed(db,tg,username){
 const id=tgId(tg);
 return db.transaction(async tx=>{
  const driver=driverSummary((await tx.query('SELECT * FROM delivery_drivers WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0]);
  if(driver&&username!==undefined)await tx.query(
   "UPDATE delivery_drivers SET telegram_username=$2 WHERE telegram_id=$1 AND telegram_username IS DISTINCT FROM $2",
   [id,cleanDriverUsername(username)]);
  if(!driver?.approved)return {driver,offers:[],assigned:[]};
  const offers=(await tx.query(`SELECT d.order_id,d.status,d.fee,d.customer_pays_taxi FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE ${openOfferSql('d','$1')} AND o.status='ready' AND ${paidDeliverySql('o','d')} ORDER BY d.updated_at LIMIT 12`,[id])).rows.map(publicStatus);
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
 const o=(await tx.query('SELECT id,status,payment_method,name,phone,total,delivery_fee,claimed_by FROM orders WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!o)fail(404,'unknown_order');
 return o;
}
async function lockDelivery(tx,id){
 const d=(await tx.query(`SELECT d.*,${offerExpiredSql('d')} AS offer_expired FROM deliveries d WHERE order_id=$1 FOR UPDATE`,[id])).rows[0];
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
  if(d.status!=='offered'||d.offer_expired||String(d.offer_excluded_driver_id)===id)fail(409,'delivery_not_offered');
  const assigned=(await tx.query("UPDATE deliveries SET status='assigned',driver_id=$2,offer_expires_at=NULL,offer_excluded_driver_id=NULL,updated_at=now() WHERE order_id=$1 RETURNING *",[order,id])).rows[0];
  return driverStatus({...o,...assigned});
 });
}
const transitions={pickup:['assigned','picked_up'],onroad:['picked_up','onroad'],delivered:['onroad','delivered']};
export async function driverAdvance(db,tg,orderId,action){
 const id=tgId(tg),order=uuid(orderId);
 const [old,next]=transitions[z.enum(['pickup','onroad','delivered']).parse(action)];
 return db.transaction(async tx=>{
  const o=await lockOrder(tx,order),d=await lockDelivery(tx,order);
  await approvedDriver(tx,id);
  if(String(d.driver_id)!==id)fail(403,'delivery_not_assigned');
  if(!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_not_ready');
  if(d.status===next&&(o.status==='ready'||(next==='delivered'&&o.status==='collected')))return next==='delivered'?publicStatus(d):driverStatus({...o,...d});
  if(o.status!=='ready'||d.status!==old)fail(409,'delivery_transition');
  const updated=(await tx.query('UPDATE deliveries SET status=$2,updated_at=now() WHERE order_id=$1 RETURNING *',[order,next])).rows[0];
  if(next==='delivered'){
   await tx.query("UPDATE orders SET status='collected' WHERE id=$1",[order]);
   await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES ($1,NULL,'collected')",[order]);
   await recordDeliveredGoodsCash(tx,o,updated);
   return publicStatus(updated);
  }
  return driverStatus({...o,...updated});
 });
}
export function mountDeliveryPublic(api,db){
 api.get('/delivery/options',async(_req,res)=>{
  const s=await settings(db);
  res.json({enabled:s.enabled,fee:0,customer_pays_taxi:true});
 });
}
export function mountDeliveryStaff(api,db,notifyOffer){
 mountDriverCash(api,db);
 api.get('/staff/delivery/settings',async(req,res)=>{
  requireOwner(req);res.json(await settings(db));
 });
 api.post('/staff/delivery/settings',async(req,res)=>{
  requireOwner(req);const d=settingsSchema.parse(req.body);
  const row=(await db.query(`UPDATE delivery_settings SET enabled=$1,store_lat=$2,store_lng=$3,store_address=$4,fee=$5,configured=true WHERE singleton
   RETURNING enabled,store_lat,store_lng,store_address,fee`,[d.enabled,d.store_lat,d.store_lng,d.store_address,0])).rows[0];
  res.json(row);
 });
 api.get('/staff/delivery/drivers',async(req,res)=>{
  requireOwner(req);res.json((await db.query(`SELECT d.telegram_id,d.name,d.approved,d.telegram_username,c.phone
   FROM delivery_drivers d JOIN telegram_customers c ON c.id=d.telegram_id
   ORDER BY d.approved,d.created_at DESC LIMIT 100`)).rows.map(r=>({...driverSummary(r),phone:r.phone,username:r.telegram_username})));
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
 async function replyOffer(res,id,{offer,drivers,created}){
  let notified=false;
  if(created&&notifyOffer&&drivers.length){
   try{const result=await notifyOffer(id,drivers,offer);notified=result?.sent>0}
   catch{console.warn(JSON.stringify({event:'delivery_offer_notification_failed'}))}
  }
  res.json({...offer,notified});
 }
 api.post('/staff/orders/:id/delivery/offer',async(req,res)=>{
  if(!['owner','employee','operator'].includes(req.session?.role))fail(403,'forbidden');
  const id=uuid(req.params.id);
  const result=await db.transaction(async tx=>{
   const o=await lockOrder(tx,id),d=await lockDelivery(tx,id);
   if(o.status!=='ready'||!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_not_ready');
   if(req.session.employee_id)await guardOrderStaff(tx,id,req,'delivery_offer');
   if(d.status==='offered'&&!d.offer_expired)return {offer:publicStatus(d),drivers:[],created:false};
   if(d.status!=='requested'&&!d.offer_expired)fail(409,'delivery_transition');
   const drivers=await getApprovedDriverIds(tx);
   if(!drivers.length)fail(409,'no_approved_drivers');
   const updated=(await tx.query(`UPDATE deliveries SET status='offered',updated_at=now(),
    offer_expires_at=now()+interval '15 minutes',offer_excluded_driver_id=NULL WHERE order_id=$1 RETURNING *`,[id])).rows[0];
   return {offer:publicStatus(updated),drivers,created:true};
  });
  await replyOffer(res,id,result);
 });
 api.post('/staff/orders/:id/delivery/release',async(req,res)=>{
  if(!req.session?.employee_id||!['owner','employee'].includes(req.session.role))fail(403,'forbidden');
  z.object({}).strict().parse(req.body??{});
  const id=uuid(req.params.id);
  const result=await db.transaction(async tx=>{
   const o=await lockOrder(tx,id),d=await lockDelivery(tx,id);
   if(req.session.role!=='owner'&&o.claimed_by!==req.session.employee_id)fail(403,'forbidden');
   await guardOrderStaff(tx,id,req,'delivery_release');
   if(o.status!=='ready'||d.status!=='assigned'||!(await canDispatchDelivery(tx,o,d)))fail(409,'delivery_transition');
   const previous=String(d.driver_id),drivers=(await getApprovedDriverIds(tx)).filter(driver=>driver!==previous);
   // The existing delivery trigger clears any live share when this driver loses the assignment.
   const updated=(await tx.query(`UPDATE deliveries SET status='offered',driver_id=NULL,updated_at=now(),
    offer_expires_at=now()+interval '15 minutes',offer_excluded_driver_id=$2 WHERE order_id=$1 RETURNING *`,[id,previous])).rows[0];
   await tx.query('DELETE FROM driver_qr_tickets WHERE order_id=$1',[id]);
   await tx.query(`INSERT INTO delivery_events(order_id,actor_employee_id,action,previous_driver_id)
    VALUES($1,$2,'driver_released',$3)`,[id,req.session.employee_id,previous]);
   return {offer:{...publicStatus(updated),offer_expires_at:updated.offer_expires_at},drivers,created:true};
  });
  await replyOffer(res,id,result);
 });
}
