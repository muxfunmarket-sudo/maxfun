import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {deliverOneCommerceNotice} from '../commerce-action-notices.js';
import {privateStaffNoticeSender} from '../order-notification-worker.js';

test('private actions cover replacement, CLICK readiness and current receipt reviewer; stale or duplicate attempts stay quiet',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 const path=new URL('../../database/migrations/',import.meta.url);
 const files=(await readdir(path)).filter(n=>/^\d{3}_.+\.sql$/.test(n)).sort();
 for(const file of files)await db.exec(await readFile(new URL(file,path),'utf8'));
 await db.exec(`INSERT INTO telegram_customers(id) VALUES(770010001),(770010099);
 INSERT INTO sessions(digest,expires,telegram_id,staff) VALUES
 ('qa-buyer',now()+interval '1 day',770010001,false),
 ('qa-staff',now()+interval '1 day',NULL,true),('qa-web',now()+interval '1 day',NULL,false)`);
 const [owner,allowed,ordinary,legacy,original,replacement]=Array.from({length:6},()=>randomUUID());
 for(const [id,role,grant,telegram] of [[owner,'owner',false,770010002],[allowed,'employee',true,770010003],[ordinary,'employee',false,770010004],[legacy,'cashier',false,770010005]]){
  await db.query("INSERT INTO employees(id,username,password_hash,role,can_verify_payments) VALUES($1,$2,'unused-fixture',$3,$4)",[id,'synthetic_'+telegram,role,grant]);
  await db.query("INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,$2)",[id,telegram]);
 }
 for(const [id,sku] of [[original,'synthetic-original'],[replacement,'synthetic-replacement']])
  await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,$2,$2,$2,5000,5)",[id,sku]);

 async function order(customer='qa-buyer'){
  const id=randomUUID();
  await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES($1,$2,$3,'synthetic','Synthetic Person','+998000000000',5000,'new','click')",[id,customer,randomUUID()]);
  await db.query("INSERT INTO payments(order_id,amount,status) VALUES($1,5000,'awaiting_stock')",[id]);return id;
 }
 const proposal=(id,p=randomUUID())=>db.query(`INSERT INTO order_substitutions(id,order_id,original_product_id,original_name,original_price,replacement_product_id,replacement_name,replacement_price,quantity,old_total,new_total,proposed_by)
  VALUES($1,$2,$3,'PRIVATE_ITEM',5000,$4,'OTHER_PRIVATE_ITEM',5000,1,5000,5000,'qa-staff') ON CONFLICT DO NOTHING`,[p,id,original,replacement]);
 const log=(tx,id,op,key)=>tx.query("INSERT INTO payment_events(order_id,actor,operation,request_key,fingerprint) VALUES($1,'qa-staff',$2,$3,'fixture') ON CONFLICT DO NOTHING",[id,op,key]);
 async function approve(id,key=randomUUID()){
  await db.transaction(async tx=>{
   await tx.query("UPDATE orders SET status='accepted' WHERE id=$1",[id]);
   await tx.query("UPDATE payments SET status='awaiting_receipt',destination='PRIVATE_BANK' WHERE order_id=$1",[id]);
   await log(tx,id,'confirm-stock',key);
  });return key;
 }
 async function upload(id,event=randomUUID()){
  const object=randomUUID();
  await db.transaction(async tx=>{
   await tx.query("UPDATE payments SET status='review',receipt_key=$2 WHERE order_id=$1",[id,object]);
   await log(tx,id,'receipt',event);
  });return {object,event};
 }
 const observed=[];
 let limiting=false,uncertain=false;
 const customerTelegram={async sendMessage(to,text,extra){
  if(limiting){limiting=false;throw Object.assign(Error('QA 429'),{response:{error_code:429,parameters:{retry_after:2}}});}
  if(uncertain){uncertain=false;throw Error('QA unknown network result');}
  observed.push({bot:'customer',to,text,extra});
 }};
 const staffTelegram={async sendMessage(to,text,extra){
  if(to==='770010003')throw Object.assign(Error('QA forbidden'),{response:{error_code:403}});
  observed.push({bot:'staff',to,text,extra});
 }};
 const opts={customerTelegram,staffSender:privateStaffNoticeSender(()=>staffTelegram,customerTelegram),publicOrigin:'https://shop.example.test'};
 const send=()=>deliverOneCommerceNotice(db,opts);
 const drain=async()=>{for(let i=0;i<30;i++)if(!(await send()))return;assert.fail('Unexpected queue fanout');};
 const state=async(id,kind)=>(await db.query("SELECT telegram_id::text,state,attempts FROM commerce_action_notices WHERE order_id=$1 AND kind=$2 ORDER BY telegram_id",[id,kind])).rows;

 const id=await order(),p=randomUUID();await proposal(id,p);await proposal(id,p);
 limiting=true;await send();assert.deepEqual(await state(id,'replacement'),[{telegram_id:'770010001',state:'pending',attempts:1}]);
 assert.equal(await send(),false);
 await db.query("UPDATE commerce_action_notices SET next_attempt_at=now() WHERE order_id=$1",[id]);
 await Promise.all([send(),send()]);assert.equal(observed.length,1);assert.match(observed[0].text,/A replacement is proposed/);
 await db.query("UPDATE order_substitutions SET status='accepted' WHERE id=$1",[p]);
 const stockKey=await approve(id);await log(db,id,'confirm-stock',stockKey);
 assert.equal((await db.query("SELECT state FROM customer_order_notices WHERE order_id=$1 AND status='accepted'",[id])).rows[0].state,'skipped');
 await drain();
 assert.match(observed[1].text,/Open My orders before paying/);
 assert.equal(observed[1].extra.reply_markup.inline_keyboard[0][0].web_app.url,'https://shop.example.test/?tab=orders');

 const rec=await upload(id);await log(db,id,'receipt',rec.event);
 await db.query('UPDATE employees SET active=false WHERE id=$1',[legacy]);
 await drain();
 assert.deepEqual(observed.slice(2).map(x=>[x.bot,x.to]),[['staff','770010002'],['customer','770010003']]);
 assert.ok(observed.slice(2).every(x=>x.extra.reply_markup.inline_keyboard[0][0].web_app.url==='https://shop.example.test/business'));
 assert.ok(observed.every(x=>x.extra.protect_content&&!/PRIVATE_|Synthetic Person|998000|5000/.test(x.text)));
 assert.deepEqual((await state(id,'receipt_review')).map(x=>[x.telegram_id,x.state]),
  [['770010002','sent'],['770010003','sent'],['770010005','skipped']]);

 const cancelled=await order();await proposal(cancelled);await db.query("UPDATE orders SET status='cancelled' WHERE id=$1",[cancelled]);
 const stale=await order();await approve(stale);await upload(stale);
 await db.query("UPDATE payments SET status='verified' WHERE order_id=$1",[stale]);
 const web=await order('qa-web');await approve(web);
 const identity=await order();await proposal(identity);await db.query("UPDATE sessions SET telegram_id=770010099 WHERE digest='qa-buyer'");
 await drain();assert.equal(observed.length,4);
 assert.equal((await state(cancelled,'replacement'))[0].state,'skipped');
 assert.equal((await state(stale,'click_ready'))[0].state,'skipped');
 assert.ok((await state(stale,'receipt_review')).every(x=>x.state==='skipped'));
 assert.deepEqual(await state(web,'click_ready'),[]);
 assert.equal((await state(identity,'replacement'))[0].state,'skipped');

 const repeat=await order();await approve(repeat);const old=await upload(repeat);
 await db.query("UPDATE payments SET status='rejected' WHERE order_id=$1",[repeat]);
 const latest=await upload(repeat);assert.notEqual(old.object,latest.object);
 await db.query('UPDATE employees SET can_verify_payments=false WHERE id=$1',[allowed]);
 await drain();assert.equal(observed.length,5);assert.equal(observed.at(-1).to,'770010002');

 const unknown=await order();await proposal(unknown);uncertain=true;await drain();await drain();
 assert.deepEqual(await state(unknown,'replacement'),[{telegram_id:'770010099',state:'failed',attempts:1}]);
});
