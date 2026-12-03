import {paymentScenario} from './payment-scenario.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {openDatabase} from '../db.js';
import {bindAndroidLink,approveAndroidLink,ownPhone} from '../android-link.js';
import sharp from 'sharp';

test('persisted cash pickup requests, authorization and staff transitions',async t=>{
 await mkdir('.runtime',{recursive:true});
 const dir=await mkdtemp('.runtime/test-');
 process.env.MAXFUN_TEST_DB=dir;assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 if(process.env.MAXFUN_QA_PG_PASSWORD){
  process.env.DATABASE_URL='postgresql://postgres:'+encodeURIComponent(process.env.MAXFUN_QA_PG_PASSWORD)+'@127.0.0.1:43871/postgres';
 }
 const id=randomUUID();
 const db=await openDatabase();
 await db.query("INSERT INTO products SELECT md5(i::text)::uuid,'SKU'||i,'Sinov '||i,'Тест '||i,1000,5 FROM generate_series(1,3000) i");
 await db.query("INSERT INTO products VALUES ($1,'QA','Sinov non','Тест хлеб',2500,1)",[id]);await db.close();
 const key=randomBytes(32).toString('hex');let server,url;
 async function start(){
 server=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'test',RECEIPT_TEST_MEMORY:'1',CLICK_INSTRUCTIONS:'QA ONLY',PORT:'0',OWNER_USERNAME:'owner',OWNER_PASSWORD:key},stdio:['ignore','pipe','inherit']});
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
 await t.test('categories isolate samples until an authorized operator explicitly opens orders',async()=>{
 const rows=await (await req('products?category=water')).json();
 assert.equal(rows.length,17);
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
  await linkDb.query('INSERT INTO telegram_customers(id) VALUES (141),(142)');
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
 const status=await fetch(url+'auth/android/status',{headers:header});
 assert.deepEqual(await status.json(),{linked:true,phone:'+998901234567'});
 assert.equal((await fetch(url+'staff/orders',{headers:header})).status,403);
 const cookieOnly=await req('auth/android/status',undefined,'maxfun='+native.token);
 assert.equal((await cookieOnly.json()).linked,false);
 });
 await t.test('individual grants, revocation, CLICK review, rejection, replay and fulfillment gate',()=>paymentScenario({req,session,staff,a,b,payload}));
});
