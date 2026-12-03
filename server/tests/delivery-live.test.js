import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {beginDeliveryLive,recordDeliveryLive,stopDeliveryLive,mountDeliveryLive} from '../delivery-live.js';

test('driver share is explicit, scoped to one private Telegram message, revocable and customer-only',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','010_delivery.sql','014_delivery_live.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
 }
 const order='7b05115b-aa4c-4299-8893-c2921370602b';
 const otherOrder='d35de767-908f-4ce0-a1f8-f9c11c458301';
 await db.exec(`
 INSERT INTO telegram_customers(id,phone) VALUES (100,'+998000000001'),(101,'+998000000002'),(102,NULL);
 INSERT INTO delivery_drivers(telegram_id,name,approved) VALUES (100,'Driver',true),(102,'Driver 2',false);
 INSERT INTO sessions(digest,staff,expires,telegram_id) VALUES ('customer',false,now()+interval '1 day',101),
 ('session2',false,now()+interval '1 day',101);
 INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status) VALUES
 ('${order}','customer','980132b1-428a-4cee-a167-c7333e09f18a','fingerprint','Buyer','+998000000002',120000,'ready'),
 ('${otherOrder}','customer','17785879-aa22-4bc4-a637-07f2fd36562a','fingerprint','Buyer','+998000000002',120000,'ready');
 INSERT INTO deliveries(order_id,driver_id,status,address,fee,store_lat,store_lng,store_address) VALUES
 ('${order}',100,'picked_up','Test',1000,40,70,'Store'),
 ('${otherOrder}',100,'onroad','Test 2',1000,40,70,'Store')`);
 let sent=Math.floor(Date.now()/1000);
 const location={latitude:40.1,longitude:70.1,live_period:900};
 const payload={chat:{type:'private',id:100},from:{id:100},message_id:222,date:sent,location};
 const record=(m,u,edited=false)=>recordDeliveryLive(db,m,{edited,updateId:u});
 let get;
 mountDeliveryLive({get:(route,fn)=>{assert.equal(route,'/orders/:id/driver-location');get=fn;}},db);
 const read=async(id,actor,session)=>{
  let status=200,body,cache;
  const res={set:(k,v)=>{cache=v},status:n=>{status=n;return res},json:x=>{body=x}};
  await get({params:{id},session,actor},res);assert.equal(cache,'private, no-store');return {status,body};
 };
 assert.equal(await record(payload,10),false);
 assert.equal(await beginDeliveryLive(db,102,order,11),false);
 assert.equal(await beginDeliveryLive(db,100,order,11),true);
 sent=payload.date=Math.floor(Date.now()/1000);
 assert.equal(await record({...payload,location:{latitude:40.3,longitude:70.3}},12),false);
 assert.equal(await record({...payload,chat:{type:'group',id:100}},12),false);
 assert.equal(await record({...payload,forward_origin:{type:'hidden_user'}},12),false);
 assert.equal(await record({...payload,date:sent-60},12),false);
 assert.equal(await record(payload,12),true);
 assert.equal(await record({...payload,edit_date:sent,message_id:123},13,true),false);
 assert.equal(await record({...payload,edit_date:sent},11,true),false);
 assert.deepEqual((await read(order,'customer',{})).body.location,{lat:40.1,lng:70.1,updatedAt:new Date(sent*1000)});
 assert.equal((await read(order,'session2',{telegram_id:101})).body.location.lat,40.1);
 assert.equal((await read(order,'driver',{telegram_id:100})).status,404);
 assert.equal((await read(order,'customer',{staff:true})).status,404);
 assert.equal((await read(order,null,null)).status,401);
 assert.equal((await read(otherOrder,'customer',{})).body.location,null);
 assert.equal(await record({...payload,edit_date:sent,location:{latitude:40.2,longitude:70.2,live_period:900}},14,true),true);
 assert.equal(await record({...payload,edit_date:sent,location:{latitude:40.2,longitude:70.2}},15,true),true);
 assert.equal((await read(order,'customer',{})).body.location,null);
 assert.equal(await record({...payload,edit_date:sent},16,true),false);
 assert.equal(await beginDeliveryLive(db,100,otherOrder,17),true);
 assert.equal(await stopDeliveryLive(db,100,otherOrder,18),true);
 assert.equal(await record({...payload,message_id:223},19),false);
 assert.equal(await beginDeliveryLive(db,100,order,20),true);
 assert.equal(await record({...payload,message_id:224,date:Math.floor(Date.now()/1000)},21),true);
 await db.query("UPDATE delivery_live_share SET expires_at=now()-interval '1 second' WHERE order_id=$1",[order]);
 assert.equal((await read(order,'customer',{})).body.location,null);
 assert.equal(await beginDeliveryLive(db,100,order,22),true);
 assert.equal(await record({...payload,message_id:225,date:Math.floor(Date.now()/1000)},23),true);
 await db.query("UPDATE deliveries SET status='delivered' WHERE order_id=$1",[order]);
 assert.equal((await read(order,'customer',{})).body.location,null);
 assert.equal((await db.query('SELECT * FROM delivery_live_share')).rows.length,0);
 assert.equal(await beginDeliveryLive(db,100,order,24),false);
 assert.equal(await beginDeliveryLive(db,100,otherOrder,25),true);
 assert.equal(await record({...payload,message_id:226,date:Math.floor(Date.now()/1000)},26),true);
 await db.query('UPDATE delivery_drivers SET approved=false WHERE telegram_id=100');
 assert.equal((await read(otherOrder,'customer',{})).body.location,null);
 assert.equal((await db.query('SELECT * FROM delivery_live_share')).rows.length,0);
});
