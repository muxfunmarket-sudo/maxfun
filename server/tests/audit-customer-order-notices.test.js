import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {deliverOneCustomerNotice} from '../customer-order-notices.js';

const read=name=>readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8');
test('customer notices are durable and marketing-independent, retry 429 only, and never disclose private details',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 for(const name of ['001_core.sql','002_telegram.sql','003_staff_payments.sql'])await db.exec(await read(name));
 const product=randomUUID();
 await db.query("INSERT INTO products VALUES($1,'fixture','QA','QA',1000,20)",[product]);
 await db.query("INSERT INTO telegram_customers(id) VALUES (201),(202),(203)");
 await db.query("INSERT INTO sessions(digest,expires,telegram_id,staff) VALUES ('qa',now()+interval '1 day',201,false),('none',now()+interval '1 day',NULL,false),('staff',now()+interval '1 day',203,true)");
 const makeOrder=async(owner='qa',payment='cash')=>{
  const id=randomUUID();
  await db.query("INSERT INTO orders (id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES ($1,$2,$3,'qa','Fixture buyer','+998000000000',1000,'new',$4)",[id,owner,randomUUID(),payment]);
  await db.query("INSERT INTO order_items VALUES ($1,$2,'Fixture',1,1000)",[id,product]);
  if(payment==='click')await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'awaiting_stock',1000)",[id]);
  return id;
 };
 const old=await makeOrder('qa','click');
 const snapshot=()=>Promise.all(['orders','order_items','payments','products'].map(async name=>(await db.query('SELECT * FROM '+name)).rows));
 const before=await snapshot();assert.deepEqual(before.map(rows=>rows.length),[1,1,1,1]);
 const sql=await read('037_customer_order_notices.sql');await db.exec(sql);await db.exec(sql);
 assert.deepEqual(await snapshot(),before);
 assert.equal((await db.query('SELECT 1 FROM customer_order_notices WHERE order_id=$1',[old])).rows.length,0);

 const order=await makeOrder();
 await makeOrder('none');await makeOrder('staff');
 for(const status of ['accepted','accepted','ready','collected']){
  await db.query('UPDATE orders SET status=$2 WHERE id=$1',[order,status]);
 }
 const observed=[];
 let limited=false;
 const telegram={async sendMessage(to,text,extra){
  if(!limited){
   limited=true;
   throw Object.assign(Error('synthetic flood control rejection'),{response:{error_code:429,parameters:{retry_after:5}}});
  }
  observed.push({to,text,extra});
 }};
 const send=()=>deliverOneCustomerNotice(db,telegram,{publicOrigin:'https://maxfun.example.test'});
 assert.equal(await send(),true);
 assert.equal(await send(),false); // later statuses cannot overtake the pending retry
 await db.query("UPDATE customer_order_notices SET next_attempt_at=now()-interval '1 second' WHERE status='new'");
 while(await send());
 assert.deepEqual(observed.map(x=>x.to),['201','201','201','201']);
 assert.deepEqual(observed.map(x=>x.text.split('\n').at(-1)),[
  'Order received.','Order confirmed by the store.','Order ready.','Order handed over.'
 ]);
 assert.ok(observed.every(x=>x.extra.protect_content&&!/Fixture buyer|998000000000/.test(x.text)));
 assert.equal(observed[0].extra.reply_markup.inline_keyboard[0][0].web_app.url,'https://maxfun.example.test/?tab=orders');

 const ambiguous=await makeOrder();
 let attempted=0;
 const failAfterSend={async sendMessage(){attempted++;throw Error('synthetic uncertain network failure');}};
 assert.equal(await deliverOneCustomerNotice(db,failAfterSend),true);
 assert.equal(await send(),false);
 assert.equal(attempted,1);
 assert.equal((await db.query('SELECT state FROM customer_order_notices WHERE order_id=$1',[ambiguous])).rows[0].state,'failed');

 const crash=await makeOrder();
 // Simulate process loss after committing the attempt and before recording Telegram's answer.
 await db.query("UPDATE customer_order_notices SET state='attempted',attempts=1,hold_until=now()-interval '1 second' WHERE order_id=$1",[crash]);
 await db.query("UPDATE orders SET status='cancelled' WHERE id=$1",[crash]);
 assert.equal(await send(),true);
 assert.match(observed.at(-1).text,/Order cancelled/);
 assert.equal(await send(),false);
 assert.deepEqual((await db.query('SELECT status,state FROM customer_order_notices WHERE order_id=$1 ORDER BY sequence',[crash])).rows,
  [{status:'new',state:'attempted'},{status:'cancelled',state:'sent'}]);
});
