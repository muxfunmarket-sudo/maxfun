import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import sharp from 'sharp';
import {issueDriverQr,mountDriverQr,resolveDriverQr} from '../driver-qr.js';

test('staff taxi QR is opaque, expires, and only resolves for an approved eligible driver',async t=>{
 const db=new PGlite();
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','010_delivery.sql','013_driver_qr.sql','026_customer_paid_taxi.sql','033_driver_offer_events.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
 }
 t.after(()=>db.close());
 const bot='MaxfunQrFixtureBot';
 await db.exec(`INSERT INTO telegram_customers (id,phone) VALUES (1101,'+998000000011'),(1102,'+998000000012'),(1103,'+998000000013');
  INSERT INTO delivery_drivers (telegram_id,name,approved) VALUES (1101,'Synthetic driver A',true),(1102,'Synthetic driver B',true),(1103,'Unapproved fixture',false);
  INSERT INTO sessions(digest,staff,expires) VALUES ('qr-customer',false,now()+interval '1 day');`);
 async function addOrder(status='ready',deliveryStatus='offered',payment='cash'){
  const id=randomUUID();
  await db.query(`INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method)
   VALUES ($1,'qr-customer',$2,'synthetic','Synthetic buyer','+998000000004',19000,$3,$4)`,[id,randomUUID(),status,payment]);
  await db.query(`INSERT INTO deliveries(order_id,status,address,lat,lng,fee,store_lat,store_lng,store_address)
   VALUES ($1,$2,'Synthetic private address',40.123456,71.654321,5000,40.9,71.8,'Synthetic store')`,[id,deliveryStatus]);
  return id;
 }
 const id=await addOrder(),requested=await addOrder('ready','requested'),notReady=await addOrder('accepted'),click=await addOrder('ready','offered','click');
 const api=express();
 api.use(express.json());
 api.use((req,_res,next)=>{req.session=req.headers['x-test-role']?{role:req.headers['x-test-role']}:null;next()});
 mountDriverQr(api,db,()=>bot);
 api.use((e,_req,res,_next)=>res.status(e.status||400).json({code:e.code||'invalid'}));
 const server=api.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 await once(server,'listening');
 const post=(oid,role)=>fetch(`http://127.0.0.1:${server.address().port}/staff/orders/${oid}/delivery/qr`,{
  method:'POST',headers:{'content-type':'application/json',...(role?{'x-test-role':role}:{})},body:'{}',
 });
 assert.equal((await post(id)).status,403);
 assert.equal((await post(id,'cashier')).status,403);
 for(const blocked of [requested,notReady,click])assert.equal((await post(blocked,'operator')).status,409);
 assert.equal((await post(randomUUID(),'owner')).status,404);
 await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'verified',19000)",[click]);
 assert.equal((await post(click,'operator')).status,409,'historical delivery remains cash-only');
 await db.query('UPDATE deliveries SET customer_pays_taxi=true,fee=0 WHERE order_id=$1',[click]);
 const clickCode=new URL((await issueDriverQr(db,click,bot)).url).searchParams.get('start').slice(5);
 assert.equal(await resolveDriverQr(db,clickCode,1101),click);
 await db.query("UPDATE payments SET status='review' WHERE order_id=$1",[click]);
 assert.equal(await resolveDriverQr(db,clickCode,1101),null);
 const response=await post(id,'operator');
 assert.equal(response.status,201);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 const data=await response.json();
 assert.deepEqual(Object.keys(data).sort(),['expires_at','image']);
 assert.match(data.image,/^data:image\/png;base64,/);
 const metadata=await sharp(Buffer.from(data.image.split(',')[1],'base64')).metadata();
 assert.equal(metadata.format,'png');
 assert.equal(metadata.width,288);
 assert.ok(Date.parse(data.expires_at)>Date.now());
 await assert.rejects(()=>issueDriverQr(db,id,'untrusted.example'),{code:'driver_qr_bot_unavailable'});

 const {url}=await issueDriverQr(db,id,bot);
 assert.match(url,/^https:\/\/t\.me\/MaxfunQrFixtureBot\?start=taxi_[A-Za-z0-9_-]{32}$/);
 assert.ok(!url.includes(id)&&!url.includes('Synthetic')&&!url.includes('+998000000004')&&!url.includes('40.123456'));
 const code=new URL(url).searchParams.get('start').slice(5);
 const persisted=(await db.query('SELECT * FROM driver_qr_tickets WHERE order_id=$1',[id])).rows[0];
 assert.equal(persisted.token_hash,createHash('sha256').update(code,'ascii').digest('hex'));
 assert.ok(!JSON.stringify(persisted).includes(code));
 assert.equal(await resolveDriverQr(db,code,1101),id);
 assert.equal(await resolveDriverQr(db,code,'1102'),id);
 assert.equal(await resolveDriverQr(db,code,1103),null);
 assert.equal(await resolveDriverQr(db,code,'9999'),null);
 assert.equal(await resolveDriverQr(db,`taxi_${code}`,1101),null);
 assert.equal(await resolveDriverQr(db,code,'other'),null);
 assert.equal((await db.query('SELECT status FROM deliveries WHERE order_id=$1',[id])).rows[0].status,'offered');

 await db.query("UPDATE deliveries SET status='assigned',driver_id=1101 WHERE order_id=$1",[id]);
 assert.equal(await resolveDriverQr(db,code,1101),id);
 assert.equal(await resolveDriverQr(db,code,1102),null);
 const replacement=new URL((await issueDriverQr(db,id,bot)).url).searchParams.get('start').slice(5);
 assert.notEqual(replacement,code);
 assert.equal(await resolveDriverQr(db,code,1101),null);
 assert.equal(await resolveDriverQr(db,replacement,1101),id);
 await db.query('UPDATE delivery_drivers SET approved=false WHERE telegram_id=1101');
 assert.equal(await resolveDriverQr(db,replacement,1101),null);
 await db.query('UPDATE delivery_drivers SET approved=true WHERE telegram_id=1101');
 await db.query("UPDATE driver_qr_tickets SET expires_at=now()-interval '1 second' WHERE order_id=$1",[id]);
 assert.equal(await resolveDriverQr(db,replacement,1101),null);
});
