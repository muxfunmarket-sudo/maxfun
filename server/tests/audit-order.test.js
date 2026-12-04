import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {openDatabase} from '../db.js';

test('audit regression: staff cancellation and private order details',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 const directory=await mkdtemp(join(tmpdir(),'maxfun-audit-order-'));
 process.env.MAXFUN_TEST_DB=directory;
 const key=randomBytes(32).toString('hex'),fakeToken='fixture-'+randomBytes(24).toString('hex');
 const id=randomUUID(),oldId=randomUUID(),fixtureDigest=randomBytes(32).toString('hex'),fixtureEmployee=randomUUID();
 const db=await openDatabase();
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,'AUDIT-ORDER','Sinov non','Тест хлеб',2500,8)",[id]);
 await db.query("INSERT INTO employees(id,username,password_hash,role) VALUES($1,'qaold','not-used','employee')",[fixtureEmployee]);
 await db.query("INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,930849)",[fixtureEmployee]);
 await db.query("INSERT INTO sessions(digest,staff,expires) VALUES($1,false,now()+interval '1 day')",[fixtureDigest]);
 await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,claimed_by,created) VALUES($1,$2,$3,'fixture','QA','+998000000001',2500,'collected',$4,now()-interval '3 days')",[oldId,fixtureDigest,randomUUID(),fixtureEmployee]);
 await db.query("INSERT INTO order_events(order_id,actor,status,created) VALUES($1,NULL,'collected',now()-interval '25 hours')",[oldId]);
 await db.close();
 const server=spawn(process.execPath,['server/index.js'],{env:{PATH:process.env.PATH, NODE_ENV:'test',MAXFUN_TEST_DB:directory,BOT_TOKEN:fakeToken,RECEIPT_STORAGE:'database',CLICK_INSTRUCTIONS:'SYNTHETIC',PORT:'0',OWNER_USERNAME:'owner',OWNER_PASSWORD:key,DELIVERY_REQUESTS_STARTER_ADDRESS:'Synthetic shop'},stdio:['ignore','pipe','inherit']});
 t.after(async()=>{if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}await rm(directory,{recursive:true,force:true})});
 const line=await Promise.race([once(server.stdout,'data').then(([data])=>JSON.parse(data)),once(server,'exit').then(()=>{throw Error('Test app stopped')})]);
 const req=(route,body,cookie='')=>fetch('http://localhost:'+line.port+'/api/v1/'+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const login=async(route,body)=>{const r=await req(route,body); assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]};
 const signature=n=>{
  const data=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:n})});
  data.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(fakeToken).digest()).update([...data].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  return data.toString();
 };
 const buyer=await login('session',{}),owner=await login('staff/login',{username:'owner',password:key});
 const order=async extra=>{
  const r=await req('orders',{name:'QA',phone:'+998000000001',key:randomUUID(),items:[{id,quantity:1}],total:2500,...extra},buyer);
  assert.equal(r.status,200);return (await r.json()).id;
 };
 const status=(id,actor,next='cancelled')=>req('staff/orders/'+id+'/status',{status:next},actor);
 const image=await sharp({create:{width:12,height:12,channels:3,background:'orange'}}).png().toBuffer();
 const receipt=image.toString('base64');
 const payment=(id,action,body,actor=owner)=>req('orders/'+id+'/payment/'+action,{key:randomUUID(),...body},actor);
 await t.test('A1: only unpaid, non-review orders can be cancelled',async()=>{
  for(const state of ['awaiting_stock','awaiting_receipt','rejected','review','verified']){
   const id=await order({payment_method:'click'});
   if(state!=='awaiting_stock')assert.equal((await payment(id,'confirm-stock',{amount:2500,confirmed:true})).status,200);
   if(['rejected','review','verified'].includes(state)){
    const uniqueReceipt=(await sharp({create:{width:12,height:12,channels:3,background:{rejected:'red',review:'blue',verified:'green'}[state]}}).png().toBuffer()).toString('base64');
    assert.equal((await payment(id,'receipt',{image:uniqueReceipt},buyer)).status,200);
   }
   if(state==='rejected')assert.equal((await payment(id,'reject',{reason:'QA only'})).status,200);
   if(state==='verified')assert.equal((await payment(id,'verify',{amount:2500,funds_received:true,reference:'QA-'+randomUUID()})).status,200);
   const blocked=['review','verified'].includes(state);
   assert.equal((await status(id,owner)).status,blocked?409:200,state);
   if(!blocked){const r=await payment(id,'receipt',{image:receipt},buyer);assert.equal(r.status,409);assert.equal((await r.json()).error,'cancelled');}
  }
 });
 await t.test('A2: only claimant and owner see contact, late closed orders hidden',async()=>{
  const makeStaff=async n=>{
   const r=await req('staff/employees',{telegram_id:String(n),confirm:true},owner);
   assert.equal(r.status,201);return {id:(await r.json()).id,cookie:await login('auth/staff/telegram',{initData:signature(n)})};
  };
  const a=await makeStaff(930850),b=await makeStaff(930851),oldClaimant=await login('auth/staff/telegram',{initData:signature(930849)});
  const id=await order({shipping:{mode:'delivery',address:'Synthetic residence',lat:30,lng:40}});
  const find=async (cookie,key=id,path='staff/orders')=>(await (await req(path,undefined,cookie)).json()).find(o=>o.id===key);
  const hidden=o=>{assert.equal(o.address_hidden,true);assert.equal(o.phone,null);assert.equal(o.delivery.address,null);assert.equal(o.delivery.lat,null);assert.equal(o.delivery.lng,null);};
  hidden(await find(a.cookie));
  assert.equal((await req('staff/orders/'+id+'/claim',{},a.cookie)).status,200);
  const mine=await find(a.cookie);assert.equal(mine.delivery.address,'Synthetic residence');assert.equal(mine.delivery.lat,30);assert.equal(mine.phone,'+998000000001');
  hidden(await find(b.cookie));assert.equal((await find(owner)).delivery.address,'Synthetic residence');
  assert.equal((await req('staff/employees/'+a.id+'/revoke',{confirm:true},owner)).status,200);
  assert.equal((await req('staff/orders/'+id+'/claim',{},b.cookie)).status,200);
  assert.equal((await find(b.cookie)).delivery.address,'Synthetic residence');
  const customer=await find(buyer,id,'orders');assert.equal(customer.delivery.status,'requested');assert.ok(!Object.hasOwn(customer.delivery,'address'));
  const old=await find(oldClaimant,oldId);assert.equal(old.phone,null);assert.equal(old.address_hidden,true);
  assert.equal((await find(owner,oldId)).phone,'+998000000001');
 });
});
