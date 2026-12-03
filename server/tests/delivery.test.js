import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import {cancelDelivery,deliveryQuote,driverAccept,driverAdvance,driverFeed,driverRegister,getDeliveries,mountDeliveryPublic,mountDeliveryStaff,saveDelivery,shippingSchema} from '../delivery.js';

test('delivery protects address, assigns one approved taxi and records completion once',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','010_delivery.sql','026_customer_paid_taxi.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
 }
 await db.exec(`INSERT INTO telegram_customers(id,phone) VALUES (100,'+998000000001'),(101,'+998000000002'),(102,NULL);
 INSERT INTO sessions(digest,staff,expires) VALUES ('customer',false,now()+interval '1 day')`);
 const app=express(),notifications=[];
 app.use(express.json());
 app.use((req,res,next)=>{req.session={role:req.get('x-test-role')};next()});
 mountDeliveryPublic(app,db);
 mountDeliveryStaff(app,db,async(...args)=>{notifications.push(args);return {sent:2,failed:0}});
 app.use((err,req,res,next)=>res.status(err.status||400).json({code:err.code||'invalid'}));
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 await once(server,'listening');
 const req=(path,body,role='owner')=>fetch(`http://127.0.0.1:${server.address().port}${path}`,{headers:{'x-test-role':role,'content-type':'application/json'},...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
 const shipping=shippingSchema.parse({mode:'delivery',address:'Synthetic test address',lat:40,lng:71});
 assert.equal(shippingSchema.safeParse({mode:'delivery',lat:40}).success,false);
 assert.equal(shippingSchema.safeParse({mode:'delivery',address:' '}).success,false);
 assert.deepEqual(await (await req('/delivery/options')).json(),{enabled:false,fee:0,customer_pays_taxi:true});
 await assert.rejects(deliveryQuote(db,shipping),{code:'delivery_unavailable'});
 const config={enabled:true,store_lat:41,store_lng:70,store_address:'Synthetic store',fee:5000};
 assert.equal((await req('/staff/delivery/settings',config,'operator')).status,403);
 assert.equal((await req('/staff/delivery/settings',config)).status,200);
 assert.deepEqual(await (await req('/delivery/options')).json(),{enabled:true,fee:0,customer_pays_taxi:true});
 assert.equal(await deliveryQuote(db,{mode:'pickup'}),null);
 const quote=await deliveryQuote(db,shipping);
 async function order(status='ready',method='cash'){
  const id=randomUUID();
  await db.transaction(async tx=>{
   await tx.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,delivery_fee) VALUES ($1,'customer',$2,'fp','Synthetic customer','+998000000003',15000,$3,$4,$5)",[id,randomUUID(),status,method,quote.fee]);
   await saveDelivery(tx,id,shipping,quote);
  });
  return id;
 }
 const id=await order(),offer=path=>`/staff/orders/${path}/delivery/offer`;
 assert.deepEqual(await (await req(offer(id),{})).json(),{code:'no_approved_drivers'});
 assert.equal(notifications.length,0);
 await assert.rejects(driverRegister(db,102,'No contact'),{code:'driver_phone_required'});
 for(const driver of [100,101]){
  assert.equal((await driverRegister(db,driver,`Driver ${driver}`)).approved,false);
  assert.deepEqual((await driverFeed(db,driver)).offers,[]);
  assert.equal((await req(`/staff/delivery/drivers/${driver}`,{approved:true},'operator')).status,403);
  assert.equal((await req(`/staff/delivery/drivers/${driver}`,{approved:true})).status,200);
 }
 assert.equal((await req(offer(await order('accepted')),{})).status,409);
 const click=await order('ready','click');
 assert.equal((await req(offer(click),{})).status,409);
 await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'review',15000)",[click]);
 assert.equal((await req(offer(click),{})).status,409);
 assert.equal((await req(offer(id),{},'customer')).status,403);
 const offered={order_id:id,status:'offered',fee:0,customer_pays_taxi:true};
 assert.deepEqual(await (await req(offer(id),{},'operator')).json(),{...offered,notified:true});
 assert.deepEqual(await (await req(offer(id),{})).json(),{...offered,notified:false});
 assert.deepEqual(notifications,[[id,['100','101'],offered]]);
 assert.deepEqual((await driverFeed(db,100)).offers,[offered]);
 assert.deepEqual((await getDeliveries(db,[id])).get(id),offered);
 const attempts=await Promise.allSettled([driverAccept(db,100,id),driverAccept(db,101,id)]);
 assert.equal(attempts.filter(v=>v.status==='fulfilled').length,1);
 const winner=attempts[0].status==='fulfilled'?100:101,loser=winner===100?101:100;
 assert.equal((await driverFeed(db,winner)).assigned[0].collect_amount,15000);
 assert.equal((await driverFeed(db,winner)).assigned[0].phone,'+998000000003');
 assert.equal((await driverFeed(db,winner)).assigned[0].store_address,'Synthetic store');
 assert.deepEqual((await driverFeed(db,loser)).assigned,[]);
 await assert.rejects(driverAdvance(db,loser,id,'pickup'),{code:'delivery_not_assigned'});
 await assert.rejects(driverAdvance(db,winner,id,'delivered'),{code:'delivery_transition'});
 await assert.rejects(db.transaction(tx=>cancelDelivery(tx,id)),{code:'delivery_assigned'});
 assert.equal((await req(`/staff/delivery/drivers/${winner}`,{approved:false})).status,409);
 await driverAdvance(db,winner,id,'pickup');
 await driverAdvance(db,winner,id,'onroad');
 for(let i=0;i<2;i++)assert.deepEqual(await driverAdvance(db,winner,id,'delivered'),{...offered,status:'delivered'});
 assert.equal((await db.query('SELECT status,delivery_fee FROM orders WHERE id=$1',[id])).rows[0].status,'collected');
 assert.equal((await db.query('SELECT status FROM order_events WHERE order_id=$1',[id])).rows.length,1);
 assert.deepEqual((await driverFeed(db,winner)).assigned,[]);
 await db.query("UPDATE payments SET status='verified' WHERE order_id=$1",[click]);
 assert.equal((await req(offer(click),{})).status,200);
 const prepaid=await driverAccept(db,100,click);
 assert.equal(prepaid.collect_amount,0);
 assert.equal(prepaid.total,15000);
 assert.equal(prepaid.payment_method,'click');
 await driverAdvance(db,100,click,'pickup');
 await driverAdvance(db,100,click,'onroad');
 assert.equal((await driverAdvance(db,100,click,'delivered')).status,'delivered');
 const cancelled=await order();
 await req(offer(cancelled),{});
 await db.transaction(tx=>cancelDelivery(tx,cancelled));
 assert.equal((await getDeliveries(db,[cancelled])).get(cancelled).status,'cancelled');
});
