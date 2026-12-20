import {paymentScenario} from './payment-scenario.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {openDatabase} from '../db.js';
import {bindAndroidLink,approveAndroidLink,ownPhone} from '../android-link.js';
import {saveTelegramCustomer} from '../telegram-profile.js';
import sharp from 'sharp';

test('persisted cash pickup requests, authorization and staff transitions',async t=>{
 await mkdir('.runtime',{recursive:true});
 const dir=await mkdtemp('.runtime/test-');
 process.env.MAXFUN_TEST_DB=dir;assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 if(process.env.MAXFUN_QA_PG_PASSWORD){
  process.env.DATABASE_URL='postgresql://postgres:'+encodeURIComponent(process.env.MAXFUN_QA_PG_PASSWORD)+'@127.0.0.1:43871/postgres';
 }
 const id=randomUUID(),sampleId=randomUUID();
 const db=await openDatabase();
 await db.query("INSERT INTO products SELECT md5(i::text)::uuid,'SKU'||i,'Sinov '||i,'Тест '||i,1000,5 FROM generate_series(1,3000) i");
 await db.query("INSERT INTO products VALUES ($1,'QA','Sinov non','Тест хлеб',2500,1)",[id]);
 const archived=(await db.query("SELECT id,sku FROM products WHERE archive_generation='manual-catalog-20261203-v1' ORDER BY sku LIMIT 1")).rows[0];
 assert.ok(archived);
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,sample,available) VALUES ($1,'QA-SAMPLE','Sinov suvi','Тестовая вода',5000,0,'water',true,false)",[sampleId]);
 await db.close();
 const key=randomBytes(32).toString('hex'),testBotToken='12345:'+randomBytes(32).toString('hex');let server,url;
 async function start(){
 server=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'test',BOT_TOKEN:testBotToken,TELEGRAM_WEBHOOK_SECRET:'',RECEIPT_STORAGE:'database',CLICK_INSTRUCTIONS:'QA ONLY',PORT:'0',OWNER_USERNAME:'owner',OWNER_PASSWORD:key},stdio:['ignore','pipe','inherit']});
 const line=await Promise.race([once(server.stdout,'data').then(([s])=>JSON.parse(s)),once(server,'exit').then(()=>{throw Error('Startup failed')})]);url='http://localhost:'+line.port+'/api/v1/';
 }
 async function stop(){if(server?.exitCode===null){const exit=once(server,'exit');server.kill();await exit}}
 t.after(stop);await start();
 const req=(path,body,cookie='')=>fetch(url+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
 async function session(path='session',body={}){return (await req(path,body)).headers.get('set-cookie').split(';')[0]}
 const a=await session(),b=await session(),staff=await session('staff/login',{username:'owner',password:key});
 assert.equal((await (await req('products')).json()).length,24);
 assert.equal((await (await req('products?q=Тест%20хлеб')).json())[0].id,id);
 assert.equal((await req('staff/orders',undefined,a)).status,403);
 const items=[{id,quantity:1}],payload={name:'QA',phone:'+998000000000',key:randomUUID(),items,total:2500};
 assert.equal((await (await req('checkout/quote',{items},a)).json()).total,2500);
 assert.equal((await req('orders',{...payload,total:1},a)).status,409);
 const results=await Promise.all([req('orders',payload,a),req('orders',{...payload,key:randomUUID()},b)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,200]);
 const outsider=await session();
 const win=a;
 const order=await results[0].json();
 assert.equal((await (await req('orders',payload,a)).json()).id,order.id);
 assert.equal((await (await req('orders',undefined,outsider)).json()).length,0);
 const transition=status=>req('staff/orders/'+order.id+'/status',{status},staff);
 assert.equal((await transition('collected')).status,409);
 assert.deepEqual((await Promise.all([transition('accepted'),transition('accepted')])).map(r=>r.status).sort(),[200,409]);
 await stop();await start();
 assert.equal((await (await req('orders',undefined,win)).json())[0].status,'accepted');
 assert.equal((await transition('cancelled')).status,200);
 assert.equal((await (await req('products?q=QA')).json())[0].available,true);
 await t.test('staff can create a single photographed product without CSV',async()=>{
 const image=(await sharp({create:{width:12,height:12,channels:3,background:'#fd7e14'}}).png().toBuffer()).toString('base64');
 const path='staff/catalog/products',data={name:'Yangi sinov mahsuloti',price:7500,image};
 assert.equal((await req(path,data,a)).status,403);
 assert.equal((await req(path,{...data,image:Buffer.from('not a photograph').toString('base64')},staff)).status,400);
 const response=await req(path,data,staff);
 assert.equal(response.status,201);
 const product=await response.json();
 assert.match(product.sku,/^MF-/);
 const hiddenStock=await (await req(path,{name:'Vaqtincha yopiq sinov',price:2000,available:false},staff)).json();
 assert.equal(hiddenStock.available,false);
 const catalog=await (await req('products?q='+encodeURIComponent(data.name))).json();
 assert.equal(catalog[0].price,7500);assert.equal(catalog[0].available,true);assert.equal(catalog[0].has_photo,true);
 assert.ok(!Object.hasOwn(catalog[0],'jpeg_base64'));
 const photo=await req('products/'+product.id+'/photo');
 assert.equal(photo.status,200);
 assert.equal(photo.headers.get('content-type'),'image/jpeg');
 assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format,'jpeg');
 });
 await t.test('archived products are hidden and cannot be bought or edited',async()=>{
  assert.deepEqual(await (await req('products?q='+archived.sku)).json(),[]);
  assert.deepEqual(await (await req('staff/catalog/products?q='+archived.sku,undefined,staff)).json(),[]);
  assert.equal((await req('products/'+archived.id+'/photo')).status,404);
  assert.equal((await req('checkout/quote',{items:[{id:archived.id,quantity:1}]},a)).status,409);
  assert.equal((await req('staff/catalog/products/'+archived.id+'/update',{price:5000,available:true,expected_price:5000,expected_available:false,category:'water'},staff)).status,404);
 });
 await t.test('categories isolate samples until an authorized operator explicitly opens orders',async()=>{
 const rows=await (await req('products?category=water')).json();
 assert.equal(rows.length,1);
 assert.ok(rows.every(p=>p.category==='water'&&p.sample&&!p.available));
 const p=rows[0], item={id:p.id,quantity:1},path='staff/catalog/products/'+p.id+'/update';
 assert.equal((await req('checkout/quote',{items:[item]},a)).status,409);
 const v={price:5000,available:true,expected_price:p.price,expected_available:false,category:'water'};
 assert.equal((await req(path,{...v,activate:true},a)).status,403);
 assert.equal((await req(path,v,staff)).status,400);
 const active=await req(path,{...v,activate:true},staff);
 assert.equal(active.status,200);
 assert.equal((await active.json()).sample,false);
 assert.equal((await req(path,{...v,activate:true},staff)).status,409);
 assert.equal((await (await req('checkout/quote',{items:[item]},a)).json()).total,5000);
 });
 await t.test('delivery quotes exclude the driver fare and driver address stays private',async()=>{
 assert.deepEqual(await (await req('delivery/options')).json(),{enabled:false,fee:0,customer_pays_taxi:true});
 const shipping={mode:'delivery',address:'QA manual landmark',lat:40.10,lng:71.10};
 assert.equal((await req('checkout/quote',{items,shipping},a)).status,409);
 const settings={enabled:true,store_address:'QA pickup',store_lat:40.00,store_lng:71.00,fee:6000};
 assert.equal((await req('staff/delivery/settings',settings,a)).status,403);
 assert.equal((await req('staff/delivery/settings',settings,staff)).status,200);
 assert.deepEqual(await (await req('delivery/options')).json(),{enabled:true,fee:0,customer_pays_taxi:true});
 for(const accuracy_m of [undefined,101]){
  const gpsOnly={mode:'delivery',lat:40.1,lng:71.1,accuracy_m};
  for(const [path,data] of [['checkout/quote',{items,shipping:gpsOnly}],['orders',{...payload,key:randomUUID(),shipping:gpsOnly}]]){
   const invalid=await req(path,data,a);
   assert.equal(invalid.status,400);
   assert.deepEqual(await invalid.json(),{error:'address_required'});
  }
 }
 const gpsOnlyQuote=await req('checkout/quote',{items,shipping:{mode:'delivery',lat:40.1,lng:71.1,accuracy_m:100}},a);
 assert.equal(gpsOnlyQuote.status,200);
 const quote=await (await req('checkout/quote',{items,shipping},a)).json();
 assert.equal(quote.total,payload.total);
 assert.equal(quote.delivery_fee,0);
 assert.equal(quote.customer_pays_taxi,true);
 const request={...payload,total:quote.total,shipping,key:randomUUID()};
 const click=await req('orders',{...request,key:randomUUID(),payment_method:'click'},a);
 assert.equal(click.status,200);
 const clickId=(await click.json()).id;
 const clickOrder=(await (await req('orders',undefined,a)).json()).find(o=>o.id===clickId);
 assert.equal(clickOrder.payment_status,'awaiting_stock');assert.equal(clickOrder.instructions,null);
 const saved=await req('orders',request,a);
 assert.equal(saved.status,200);
 const deliveryOrder=await saved.json();
 const orders=await (await req('orders',undefined,a)).json();
 assert.deepEqual(orders.find(x=>x.id===deliveryOrder.id).delivery,{order_id:deliveryOrder.id,status:'requested',fee:0,customer_pays_taxi:true});
 assert.ok(!(await (await req('orders',undefined,b)).json()).some(x=>x.id===deliveryOrder.id));
 const staffOrders=await (await req('staff/orders',undefined,staff)).json();
 const d=staffOrders.find(x=>x.id===deliveryOrder.id).delivery;
 assert.equal(d.address,'QA manual landmark');assert.equal(d.store_address,'QA pickup');
 assert.equal(Number(d.lat),40.1);assert.equal(Number(d.store_lng),71);
 const status=s=>req('staff/orders/'+deliveryOrder.id+'/status',{status:s},staff);
 assert.equal((await status('accepted')).status,200);
 assert.equal((await status('ready')).status,200);
 assert.equal((await status('collected')).status,409);
 assert.equal((await req('staff/orders/'+deliveryOrder.id+'/delivery/offer',{},staff)).status,409);
 assert.equal((await status('cancelled')).status,200);
 });
 await t.test('Android pairing requires its proof, same Telegram account and own contact, and works once',async()=>{
 const created=await req('auth/android/link',{});
 assert.equal(created.status,201);
 const {code,proof,confirmation}=await created.json();
 assert.match(confirmation,/^\d{6}$/);
 assert.equal((await (await req('auth/android/poll',{code,proof})).json()).status,'waiting');
 assert.equal((await (await req('auth/android/poll',{code,proof:'0'.repeat(64)})).json()).status,'expired');
 assert.equal(ownPhone(141,{user_id:142,phone_number:'+998901234567'}),null);
 assert.equal(ownPhone(141,{user_id:141,phone_number:'+998 90 123 45 67'}),'+998901234567');
 await stop();
 const linkDb=await openDatabase();
 try{
  await saveTelegramCustomer(linkDb,{id:141,first_name:'  Muhammadali\n',last_name:' Yo‘ldoshev\u202E ',username:'not-persisted'});
  await saveTelegramCustomer(linkDb,{id:141}); // Missing name cannot erase the verified profile.
  await saveTelegramCustomer(linkDb,{id:142,first_name:'Other user'});
  assert.equal((await bindAndroidLink(linkDb,code,'141')).confirmation,confirmation);
  assert.equal(await bindAndroidLink(linkDb,code,'142'),null);
  assert.equal(await approveAndroidLink(linkDb,code,'141'),false);
  await linkDb.query("UPDATE telegram_customers SET phone='+998901234567' WHERE id=141");
  assert.equal(await approveAndroidLink(linkDb,code,'142'),false);
  assert.equal(await approveAndroidLink(linkDb,code,'141'),true);
 }finally{await linkDb.close()}
 await start();
 const competing=await Promise.all([req('auth/android/poll',{code,proof}),req('auth/android/poll',{code,proof})]);
 const results=await Promise.all(competing.map(x=>x.json()));
 assert.deepEqual(results.map(x=>x.status).sort(),['expired','linked']);
 const native=results.find(x=>x.status==='linked');
 const header={Authorization:'Bearer '+native.token};
 assert.equal(native.display_name,'Muhammadali Yo‘ldoshev');
 const status=await fetch(url+'auth/android/status',{headers:header});
 assert.deepEqual(await status.json(),{linked:true,phone:'+998901234567',display_name:'Muhammadali Yo‘ldoshev'});
 assert.equal((await fetch(url+'staff/orders',{headers:header})).status,403);
 const cookieOnly=await req('auth/android/status',undefined,'maxfun='+native.token);
 assert.equal((await cookieOnly.json()).linked,false);
 assert.deepEqual(await (await fetch(url+'auth/profile',{headers:header})).json(),{
  connected:true,display_name:'Muhammadali Yo‘ldoshev',phone_verified:true
 });
 assert.deepEqual(await (await req('auth/profile?telegram_id=141',undefined,b)).json(),{
  connected:false,display_name:null,phone_verified:false
 });
 });
 await t.test('individual grants, revocation, CLICK review, rejection, replay and fulfillment gate',()=>paymentScenario({req,session,staff,a,b,payload,testBotToken}));
});
