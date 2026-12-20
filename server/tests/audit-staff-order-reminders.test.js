import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {deliverOneStaffReminder} from '../staff-order-reminders.js';

const migration='036_staff_order_reminders.sql';
const read=name=>readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8');
test('staff reminders escalate at synthetic minutes 5 and 10, stop at claim or cancellation and preserve data',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 for(const name of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','012_staff_dispatch.sql','017_staff_telegram_auth.sql'])await db.exec(await read(name));
 const product=randomUUID(),worker=randomUUID(),owner=randomUUID(),revoked=randomUUID();
 await db.query("INSERT INTO products VALUES($1,'fixture','QA','QA',1000,20)",[product]);
 await db.query("INSERT INTO sessions (digest,expires) VALUES ('qa',now()+interval '1 day')");
 for(const [id,name,role,active,tg] of [[worker,'helper','employee',true,101],[owner,'boss','owner',true,102],[revoked,'revoked','employee',false,103]]){
  await db.query('INSERT INTO employees(id,username,password_hash,role,active) VALUES ($1,$2,$2,$3,$4)',[id,name,role,active]);
  await db.query('INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES ($1,$2)',[id,tg]);
 }
 const makeOrder=async(payment='cash')=>{
  const id=randomUUID();
  await db.query("INSERT INTO orders (id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES ($1,'qa',$2,'qa','Fixture buyer','+998000000000',1000,'new',$3)",[id,randomUUID(),payment]);
  await db.query("INSERT INTO order_items VALUES ($1,$2,'Fixture',1,1000)",[id,product]);
  if(payment==='click')await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'awaiting_stock',1000)",[id]);
  return id;
 };
 const old=await makeOrder('click');
 const snapshot=()=>Promise.all(['orders','order_items','payments','products'].map(async name=>(await db.query('SELECT * FROM '+name)).rows));
 const before=await snapshot();assert.deepEqual(before.map(rows=>rows.length),[1,1,1,1]);
 const sql=await read(migration);await db.exec(sql);await db.exec(sql);
 assert.deepEqual(await snapshot(),before);
 assert.equal((await db.query('SELECT 1 FROM staff_order_reminders WHERE order_id=$1',[old])).rows.length,0);

 const order=await makeOrder(),taken=await makeOrder(),cancelled=await makeOrder();
 await db.query('UPDATE orders SET claimed_by=$2 WHERE id=$1',[taken,worker]);
 await db.query("UPDATE orders SET status='cancelled' WHERE id=$1",[cancelled]);
 const calls=[];
 const bot={async sendMessage(to,text,extra){calls.push({to,text,extra});}};
 const telegramError=code=>Object.assign(Error('synthetic response'),{response:{error_code:code,parameters:{retry_after:5}}});
 const routeCalls=[];
 const staffBot={async callApi(method,payload,{signal}){
  assert.equal(method,'sendMessage'); assert.ok(signal instanceof AbortSignal);
  routeCalls.push(payload.chat_id);
  if(payload.chat_id==='101')throw telegramError(403);
  calls.push({to:payload.chat_id,text:payload.text,extra:payload});
 }};
 const drain=async()=>{for(let i=0;i<15;i++)if(!await deliverOneStaffReminder(db,staffBot,{customerTelegram:bot}))return;throw Error('reminders did not drain');};
 assert.equal(await deliverOneStaffReminder(db,bot),false);
 await db.query("UPDATE staff_order_reminders SET due_at=now()-interval '1 second' WHERE stage=5");
 await drain();await drain();
 assert.deepEqual(calls.map(x=>x.to),['101']);
 assert.match(calls[0].text,new RegExp(order.slice(0,8)));
 await db.query("UPDATE staff_order_reminders SET due_at=now()-interval '1 second' WHERE stage=10");
 await drain();await drain();
 assert.deepEqual(calls.map(x=>x.to),['101','102']);
 assert.deepEqual(routeCalls,['101','102']);
 assert.ok(calls.every(x=>x.extra.protect_content&&!/Fixture buyer|998000000000/.test(x.text)));
 assert.equal((await db.query("SELECT count(*)::int AS n FROM staff_order_reminder_deliveries WHERE state='sent'")).rows[0].n,2);

 const retry=await makeOrder();
 await db.query("UPDATE staff_order_reminders SET due_at=now()-interval '1 second' WHERE stage=5 AND order_id=$1",[retry]);
 let retries=0;
 const rateLimited={async sendMessage(){retries++;throw Object.assign(Error('synthetic rate limit'),{response:{error_code:429,parameters:{retry_after:5}}});}};
 assert.equal(await deliverOneStaffReminder(db,rateLimited,{customerTelegram:bot}),true);
 assert.equal(await deliverOneStaffReminder(db,rateLimited,{customerTelegram:bot}),false);
 assert.equal(retries,1);assert.equal(calls.length,2);
 // A claim during the retry interval must stop later messages.
 await db.query('UPDATE orders SET claimed_by=$2 WHERE id=$1',[retry,worker]);
 await db.query("UPDATE staff_order_reminder_deliveries SET next_attempt_at=now()-interval '1 second' WHERE order_id=$1",[retry]);
 assert.equal(await deliverOneStaffReminder(db,rateLimited,{customerTelegram:bot}),true);
 assert.equal(retries,1);assert.equal(calls.length,2);
 assert.equal((await db.query('SELECT state FROM staff_order_reminder_deliveries WHERE order_id=$1',[retry])).rows[0].state,'skipped');
 const timeoutOrder=await makeOrder();
 await db.query("UPDATE staff_order_reminders SET due_at=now()-interval '1 second' WHERE stage=10 AND order_id=$1",[timeoutOrder]);
 let attempts=0;
 const ambiguous={async sendMessage(){attempts++;throw new DOMException('synthetic timeout','TimeoutError');}};
 const processTimeout=()=>deliverOneStaffReminder(db,ambiguous,{customerTelegram:bot});
 assert.equal(await processTimeout(),true);
 assert.equal(await processTimeout(),false);
 assert.equal(attempts,1);assert.equal(calls.length,2);
 assert.equal((await db.query('SELECT state FROM staff_order_reminder_deliveries WHERE order_id=$1',[timeoutOrder])).rows[0].state,'failed');
});
