import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import {openDatabase} from '../db.js';

test('CLICK replacements require consent before payment, with atomic totals and no change after instructions',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 const dir=await mkdtemp(join(tmpdir(),'maxfun-click-replacement-'));
 const before=process.env.MAXFUN_TEST_DB;
 process.env.MAXFUN_TEST_DB=dir;
 let db,server;
 t.after(async()=>{
  if(server?.exitCode===null){const done=once(server,'exit');server.kill();await done}
  await db?.close();
  if(before===undefined)delete process.env.MAXFUN_TEST_DB;else process.env.MAXFUN_TEST_DB=before;
  await rm(dir,{recursive:true,force:true});
 });
 const [original,replacement,overLimit]=[randomUUID(),randomUUID(),randomUUID()];
 db=await openDatabase();
 for(const [i,[id,price]] of [[original,5000],[replacement,7000],[overLimit,100000000]].entries()){
  await db.query('INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,$2,$2,$2,$3,1)',[id,'QA-CLICK-'+i,price]);
 }
 await db.close();db=undefined;
 const password=randomBytes(32).toString('hex');
 server=spawn(process.execPath,['server/index.js'],{env:{PATH:process.env.PATH,NODE_ENV:'test',MAXFUN_TEST_DB:dir,RECEIPT_STORAGE:'database',CLICK_INSTRUCTIONS:'SYNTHETIC instructions',OWNER_USERNAME:'owner',OWNER_PASSWORD:password,PORT:'0'},stdio:['ignore','pipe','inherit']});
 const {port}=await Promise.race([once(server.stdout,'data').then(([buf])=>JSON.parse(buf)),once(server,'exit').then(()=>{throw Error('Synthetic server did not start')})]);
 const req=(route,cookie,body)=>fetch('http://127.0.0.1:'+port+'/api/v1/'+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});
 async function login(route,body){const result=await req(route,'',body);assert.equal(result.status,200);return result.headers.get('set-cookie').split(';')[0]}
 const buyer=await login('session',{}),other=await login('session',{}),staff=await login('staff/login',{username:'owner',password});
 async function order(number,quantity=2){
  const response=await req('orders',buyer,{name:'Synthetic buyer',phone:'+99800000000'+number,key:randomUUID(),items:[{id:original,quantity}],total:5000*quantity,payment_method:'click'});
  assert.equal(response.status,200);return (await response.json()).id;
 }
 const propose=(id,product=replacement)=>req('staff/orders/'+id+'/substitution',staff,{original_product_id:original,replacement_product_id:product});
 const decide=(id,p,decision='accept',cookie=buyer)=>req('orders/'+id+'/substitution/'+p.id,cookie,{decision});
 const payment=(id,action,body,cookie=staff)=>req('orders/'+id+'/payment/'+action,cookie,{key:randomUUID(),...body});
 const confirm=(id,amount)=>payment(id,'confirm-stock',{confirmed:true,amount});
 const view=async id=>(await (await req('orders',buyer)).json()).find(o=>o.id===id);
 const id=await order(1);
 const over=await propose(await order(4,22),overLimit);
 assert.equal(over.status,409);assert.equal((await over.json()).error,'click_total_limit');
 const response=await propose(id); assert.equal(response.status,201);
 const proposal=await response.json(); assert.equal(proposal.new_total,14000);
 assert.equal(await (await propose(id)).json().then(p=>p.id),proposal.id);
 assert.equal((await decide(id,proposal,'accept',other)).status,404);
 const blocked=await confirm(id,10000); assert.equal(blocked.status,409);assert.equal((await blocked.json()).error,'substitution_pending');
 assert.equal((await view(id)).instructions,null);
 const race=await Promise.all([decide(id,proposal),confirm(id,10000),decide(id,proposal)]);
 assert.deepEqual(race.map(r=>r.status),[200,409,200]);
 assert.equal((await view(id)).total,14000);assert.equal((await view(id)).instructions,null);
 assert.equal((await confirm(id,14000)).status,200);
 assert.equal((await view(id)).instructions,'SYNTHETIC instructions');
 assert.equal((await propose(id)).status,409);
 const image=(await sharp({create:{width:12,height:12,channels:3,background:'orange'}}).png().toBuffer()).toString('base64');
 assert.equal((await payment(id,'receipt',{image},buyer)).status,200);
 assert.equal((await propose(id)).status,409);
 assert.equal((await payment(id,'verify',{funds_received:true,amount:10000,reference:'QA-OLD'})).status,409);
 assert.equal((await payment(id,'verify',{funds_received:true,amount:14000,reference:'QA-CORRECT'})).status,200);
 assert.equal((await propose(id)).status,409);
 assert.equal((await decide(id,proposal)).status,200);
 assert.equal((await decide(id,proposal,'reject')).status,409);

 const second=await order(2),declined=await (await propose(second)).json();
 assert.equal((await decide(second,declined,'reject')).status,200);
 assert.equal((await decide(second,declined,'reject')).status,200);
 assert.equal((await view(second)).total,10000);
 assert.equal((await confirm(second,14000)).status,409);
 assert.equal((await confirm(second,10000)).status,200);

 const third=await order(3);
 const [offered,confirmed]=await Promise.all([propose(third),confirm(third,10000)]);
 assert.ok((offered.status===201&&confirmed.status===409)||(offered.status===409&&confirmed.status===200));
});
