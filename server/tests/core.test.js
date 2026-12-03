import {paymentScenario} from './payment-scenario.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {openDatabase} from '../db.js';
import sharp from 'sharp';

test('persisted cash pickup orders, atomic stock, authorization and staff transitions',async t=>{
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
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const win=results[0].ok?a:b,lose=win===a?b:a;
 const order=await results.find(r=>r.ok).json();
 if(win===a)assert.equal((await (await req('orders',payload,a)).json()).id,order.id);
 assert.equal((await (await req('orders',undefined,lose)).json()).length,0);
 const transition=status=>req('staff/orders/'+order.id+'/status',{status},staff);
 assert.equal((await transition('collected')).status,409);
 assert.deepEqual((await Promise.all([transition('accepted'),transition('accepted')])).map(r=>r.status).sort(),[200,409]);
 await stop();await start();
 assert.equal((await (await req('orders',undefined,win)).json())[0].status,'accepted');
 assert.equal((await transition('cancelled')).status,200);
 assert.equal((await (await req('products?q=QA')).json())[0].stock,1);
 await t.test('staff can create a single photographed product without CSV',async()=>{
 const image=(await sharp({create:{width:12,height:12,channels:3,background:'#fd7e14'}}).png().toBuffer()).toString('base64');
 const path='staff/catalog/products',data={name:'Yangi sinov mahsuloti',price:7500,stock:3,image};
 assert.equal((await req(path,data,a)).status,403);
 assert.equal((await req(path,{...data,image:Buffer.from('not a photograph').toString('base64')},staff)).status,400);
 const response=await req(path,data,staff);
 assert.equal(response.status,201);
 const product=await response.json();
 assert.match(product.sku,/^MF-/);
 const hiddenStock=await (await req(path,{name:'Qoldiqsiz sinov',price:2000},staff)).json();
 assert.equal(hiddenStock.stock,0);
 const catalog=await (await req('products?q='+encodeURIComponent(data.name))).json();
 assert.equal(catalog[0].price,7500);assert.equal(catalog[0].stock,3);assert.equal(catalog[0].has_photo,true);
 assert.ok(!Object.hasOwn(catalog[0],'jpeg_base64'));
 const photo=await req('products/'+product.id+'/photo');
 assert.equal(photo.status,200);
 assert.equal(photo.headers.get('content-type'),'image/jpeg');
 assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format,'jpeg');
 });
 await t.test('individual grants, revocation, CLICK review, rejection, replay and fulfillment gate',()=>paymentScenario({req,session,staff,a,b,payload}));
});
