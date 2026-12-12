import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {driverAccept,driverAdvance,driverFeed,driverRegister,getDeliveries,mountDeliveryStaff} from '../delivery.js';
import {issueDriverQr,resolveDriverQr} from '../driver-qr.js';

const readMigration=file=>readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8');
const mechanics=['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','010_delivery.sql','012_staff_dispatch.sql','013_driver_qr.sql','014_delivery_live.sql','017_staff_telegram_auth.sql','026_customer_paid_taxi.sql','030_text_only_delivery_pickup.sql'];
const extra=['033_driver_offer_events.sql','034_driver_telegram_username.sql'];
async function fixture(t){
 const db=new PGlite();
 t.after(()=>db.close());
 for(const f of mechanics)await db.exec(await readMigration(f));
 const [order,requestKey,product,claimant,other,owner]=Array.from({length:6},()=>randomUUID());
 await db.exec(`
  INSERT INTO telegram_customers(id,phone) VALUES (501,'+998000000001'),(502,'+998000000002'),(503,'+998000000003');
  INSERT INTO employees(id,username,password_hash,role) VALUES ('${claimant}','qa_claimant','fake','employee'),('${other}','qa_other','fake','employee'),('${owner}','qa_owner','fake','owner');
  INSERT INTO delivery_drivers(telegram_id,name,approved) VALUES (501,'Synthetic Driver 1',true),(502,'Synthetic Driver 2',true);
  INSERT INTO sessions(digest,staff,expires) VALUES ('customer',false,now()+interval '1 day');
  INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ('${product}','qa-033','QA','QA',100,4);
  INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,claimed_by) VALUES
  ('${order}','customer','${requestKey}','fingerprint','Buyer','+998000000099',100,'ready','click','${claimant}');
  INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES ('${order}','${product}','QA',1,100);
  INSERT INTO payments(order_id,status,amount) VALUES ('${order}','verified',100);
  INSERT INTO deliveries(order_id,driver_id,status,address,fee,store_address,customer_pays_taxi) VALUES
  ('${order}',501,'assigned','Synthetic destination',0,'Synthetic store',true)
 `);
 const snapshot=async()=>Object.fromEntries(await Promise.all(['orders','order_items','payments','products'].map(async table=>[table,(await db.query('SELECT * FROM '+table)).rows])));
 const before=await snapshot();
 for(const file of extra){
  const sql=await readMigration(file);
  await db.exec(sql);await db.exec(sql);assert.deepEqual(await snapshot(),before,file+' preserves existing data');
 }
 const routes=new Map(),notifications=[];
 const register=(route,fn)=>routes.set(route,fn);
 mountDeliveryStaff({get:register,post:register},db,async(...args)=>{notifications.push(args);return {sent:args[1].length}});
 const call=async(route,employeeId=claimant,role='employee',params={id:order})=>{
  const fn=routes.get('/staff/'+route);
  if(!fn)return {status:404};
  try{let body;await fn({params,session:{employee_id:employeeId,role,staff:true},body:{}},{json:p=>body=p});return {status:200,body}}
  catch(e){if(e.status)return {status:e.status,code:e.code};throw e}
 };
 return {db,order,claimant,other,owner,call,notifications};
}
test('only the claimant or owner may release an assigned taxi before pickup; stale GPS and QR are retired',async t=>{
 const {db,order,claimant,other,owner,call,notifications}=await fixture(t);
 const release='orders/:id/delivery/release';
 const ticket=await issueDriverQr(db,order,'fixture_bot',{session:{employee_id:claimant,role:'employee'}});
 const token=new URL(ticket.url).searchParams.get('start').slice(5);
 assert.equal(await resolveDriverQr(db,token,501),order);
 await db.query("INSERT INTO delivery_live_share(driver_id,order_id,last_update,expires_at) VALUES (501,$1,1,now()+interval '2 minutes')",[order]);
 assert.equal((await call(release,other)).status,403);
 const result=await call(release,claimant);
 assert.equal(result.status,200);
 assert.equal(result.body.status,'offered');
 assert.equal(result.body.fee,0);
 assert.equal(result.body.notified,true);
 assert.deepEqual(notifications[0][1],['502']);
 assert.equal(await resolveDriverQr(db,token,501),null);
 assert.equal(await resolveDriverQr(db,token,502),null);
 assert.deepEqual((await db.query('SELECT * FROM delivery_live_share')).rows,[]);
 assert.deepEqual((await driverFeed(db,501)).assigned,[]);
 assert.deepEqual((await driverFeed(db,501)).offers,[]);
 assert.equal('address' in (await driverFeed(db,502)).offers[0],false);
 await assert.rejects(driverAccept(db,501,order),{code:'delivery_not_offered'});
 await assert.rejects(driverAdvance(db,501,order,'pickup'),{code:'delivery_not_assigned'});
 const ticket2=await issueDriverQr(db,order,'fixture_bot',{session:{employee_id:claimant,role:'employee'}});
 const token2=new URL(ticket2.url).searchParams.get('start').slice(5);
 assert.equal(await resolveDriverQr(db,token2,501),null);
 assert.equal(await resolveDriverQr(db,token2,502),order);
 assert.equal((await driverAccept(db,502,order)).address,'Synthetic destination');
 assert.equal((await driverAdvance(db,502,order,'pickup')).status,'picked_up');
 assert.equal((await call(release,owner,'owner')).status,409);
 assert.deepEqual((await db.query("SELECT action,previous_driver_id::text FROM delivery_events WHERE order_id=$1",[order])).rows,
  [{action:'driver_released',previous_driver_id:'501'}]);
});

test('expired re-offer no longer reaches drivers or resolves tickets; claimant can reopen it',async t=>{
 const {db,order,claimant,call,notifications}=await fixture(t);
 const {status,body}=await call('orders/:id/delivery/release',claimant);
 assert.equal(status,200);
 const ttl=Date.parse(body.offer_expires_at)-Date.now();
 assert.ok(ttl>14*60*1000&&ttl<=15*60*1000);
 const ticket=await issueDriverQr(db,order,'fixture_bot',{session:{employee_id:claimant,role:'employee'}});
 const token=new URL(ticket.url).searchParams.get('start').slice(5);
 await db.query("UPDATE deliveries SET offer_expires_at=now()-interval '1 minute' WHERE order_id=$1",[order]);
 assert.deepEqual((await driverFeed(db,502)).offers,[]);
 assert.equal(await resolveDriverQr(db,token,502),null);
 await assert.rejects(driverAccept(db,502,order),{code:'delivery_not_offered'});
 assert.equal((await getDeliveries(db,[order],{staff:true})).get(order).offer_expired,true);
 const reopened=await call('orders/:id/delivery/offer',claimant);
 assert.equal(reopened.status,200);
 assert.equal(reopened.body.notified,true);
 assert.deepEqual(notifications[1][1],['501','502']);
});

test('driver contact summary is masked in staff orders; only owner gets the verified details',async t=>{
 const {db,order,owner,call}=await fixture(t);
 await driverRegister(db,501,'Synthetic Driver 1','test_driver_1');
 const staff=(await getDeliveries(db,[order],{staff:true})).get(order);
 assert.equal(staff.driver_name,'Synthetic Driver 1');
 assert.equal(staff.driver_phone_masked,'••• 01');
 assert.equal('driver_phone' in staff,false);
 assert.equal('driver_phone_masked' in (await getDeliveries(db,[order])).get(order),false);
 assert.equal((await call('delivery/drivers')).status,403);
 const list=await call('delivery/drivers',owner,'owner');
 assert.equal(list.body.find(d=>d.telegram_id==='501').phone,'+998000000001');
 assert.equal(list.body.find(d=>d.telegram_id==='501').username,'test_driver_1');
 await driverFeed(db,501,'renamed_fixture');
 assert.equal((await call('delivery/drivers',owner,'owner')).body.find(d=>d.telegram_id==='501').username,'renamed_fixture');
 await driverFeed(db,501,null);
 assert.equal((await call('delivery/drivers',owner,'owner')).body.find(d=>d.telegram_id==='501').username,null);
});
