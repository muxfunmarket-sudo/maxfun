import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac,randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {mountTelegram} from '../telegram.js';
import {sweepTelegramUpdates} from '../telegram-webhook.js';

const path='/telegram/webhook',staffPath='/telegram/staff/webhook';
const secret='synthetic-webhook-secret',staffToken='synthetic-staff-webhook-only';
const staffHeader=createHmac('sha256',secret).update('maxfun-staff-webhook\n'+staffToken).digest('hex');
const migration=new URL('../../database/migrations/035_telegram_webhook_updates.sql',import.meta.url);

async function fixtures(db,{webhookTable=false}={}){
 const names=['001_core.sql','003_staff_payments.sql','021_staff_order_alerts.sql'];
 for(const name of names)await db.exec(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
 if(webhookTable)await db.exec(await readFile(migration,'utf8'));
}
function service(db,handle){
 const endpoints=new Map();
 const api={get(){},post(key,fn){endpoints.set(key,fn);}};
 function fakeBot(source){
  let errorHandler;
  return {
   command(){},on(){},start(){},action(){},catch(fn){errorHandler=fn;},
   telegram:{
    async getMe(){return {username:'maxfun_synthetic_bot',is_bot:true,id:2};},
    async getWebhookInfo(){return {url:''};},
   },
   async handleUpdate(body){
    try{await handle(source,body);}
    catch(error){if(errorHandler)return errorHandler(error,{update:body});throw error;}
   }
  };
 }
 const bot=mountTelegram(api,db,()=>{},{
  token:'synthetic-customer',staffToken,secret,url:'https://maxfun.example.test',register:false,marketingEnabled:false,
  makeBot:()=>fakeBot('customer'),makeStaffBot:()=>fakeBot('staff')
 });
 const callback=async(key,body,header=key===path?secret:staffHeader)=>{
  let status;
  try{await endpoints.get(key)({body,get:()=>header},{set(){},sendStatus(value){status=value;}});}
  catch{status=500;} // Express default outcome when the route throws.
  return status;
 };
 return {callback,stop:bot.stopAlerts};
}
test('A12: concurrent or duplicate Telegram updates do not repeat bot effects and scopes stay separate',async t=>{
 const db=new PGlite();await fixtures(db,{webhookTable:true});
 let enter,unblock;
 const entered=new Promise(r=>{enter=r;});const blocked=new Promise(r=>{unblock=r;});const seen=[];
 const app=service(db,async(source,body)=>{
  seen.push([source,body.update_id]);
  if(source==='customer'){enter();await blocked;}
 });
 t.after(async()=>{unblock();await app.stop();await db.close();});
 const body={update_id:101,message:{text:'synthetic text'}};
 const first=app.callback(path,body);
 await Promise.race([entered,first.then(status=>{throw Error("initial webhook returned "+status+ " before processing");})]);
 assert.equal(await app.callback(staffPath,body),200);
 assert.equal(await app.callback(path,body,'synthetic-wrong-secret'),403);
 const duplicate=app.callback(path,body);
 // Allow the original to finish after the concurrent request has had a chance to claim.
 const concurrent=await Promise.race([duplicate,new Promise(r=>setTimeout(()=>r('would-repeat'),500))]);
 unblock();
 assert.equal(await first,200);
 assert.equal(concurrent,503);
 assert.equal(await app.callback(path,body),200);
 assert.deepEqual(seen,[['customer',101],['staff',101]]);
 assert.equal(await app.callback(path,{message:{text:'invalid missing identifier'}}),400);
});
test('A12: transient errors are retried, terminal Telegram errors are acknowledged, no payload is stored',async t=>{
 const db=new PGlite();await fixtures(db,{webhookTable:true});
 const attempt=new Map();
 const app=service(db,async(source,body)=>{
  const n=(attempt.get(body.update_id)??0)+1;attempt.set(body.update_id,n);
  if(body.update_id===202&&n===1)throw Error('synthetic private text; must never appear in logs');
  if(body.update_id===203)throw Object.assign(Error('synthetic terminal failure'),{response:{error_code:403}});
 });
 t.after(async()=>{await app.stop();await db.close();});
 assert.equal(await app.callback(path,{update_id:202,message:{text:'synthetic private text'}}),503);
 assert.equal(await app.callback(path,{update_id:202,message:{text:'synthetic private text'}}),200);
 assert.equal(await app.callback(path,{update_id:202}),200);
 assert.equal(await app.callback(path,{update_id:203}),200);
 assert.equal(await app.callback(path,{update_id:203}),200);
 assert.deepEqual([...attempt],[[202,2],[203,1]]);
 const stored=(await db.query('SELECT * FROM telegram_updates ORDER BY update_id')).rows;
 assert.equal(stored.length,2);
 assert.ok(stored.every(row=>row.complete_at&&row.lease_token===null));
 assert.doesNotMatch(JSON.stringify(stored),/synthetic private text/);
 await db.query("UPDATE telegram_updates SET expires_at=now()-interval '1 minute' WHERE update_id=202");
 await sweepTelegramUpdates(db);
 assert.deepEqual((await db.query('SELECT update_id FROM telegram_updates')).rows.map(r=>Number(r.update_id)),[203]);
});
test('A12 migration leaves synthetic orders, items, payments and product rows unchanged; safe to repeat',async t=>{
 const db=new PGlite();t.after(()=>db.close());await fixtures(db);
 const product=randomUUID(),order=randomUUID(),key=randomUUID(),session='synthetic';
 await db.query("INSERT INTO products VALUES ($1,'QA','Fixture','Fixture',1000,5)",[product]);
 await db.query("INSERT INTO sessions(digest,expires) VALUES ($1,now()+interval '1 day')",[session]);
 await db.query("INSERT INTO orders (id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES ($1,$2,$3,'synthetic','Fixture','+998000000000',1000,'new','click')",[order,session,key]);
 await db.query("INSERT INTO order_items VALUES ($1,$2,'Fixture',1,1000)",[order,product]);
 await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'awaiting_stock',1000)",[order]);
 const snapshot=()=>Promise.all(['orders','order_items','payments','products'].map(async table=>(await db.query('SELECT * FROM '+table)).rows));
 const before=await snapshot();assert.deepEqual(before.map(rows=>rows.length),[1,1,1,1]);
 const sql=await readFile(migration,'utf8');
 await db.exec(sql);await db.exec(sql);
 assert.deepEqual(await snapshot(),before);
});
