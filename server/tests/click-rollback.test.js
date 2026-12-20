import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

// State writes of the pre-pilot confirm-stock transaction (a93034e). Keep this
// deliberately free of the newer application check for a pending substitution.
async function legacyConfirm(tx,orderId,actor,key){
 await tx.query('SELECT id FROM orders WHERE id=$1 FOR UPDATE',[orderId]);
 await tx.query('SELECT order_id FROM payments WHERE order_id=$1 FOR UPDATE',[orderId]);
 await tx.query("UPDATE orders SET status='accepted' WHERE id=$1",[orderId]);
 await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES ($1,$2,'accepted')",[orderId,actor]);
 await tx.query("UPDATE payments SET destination='Synthetic destination' WHERE order_id=$1",[orderId]);
 await tx.query("UPDATE payments SET status='awaiting_receipt' WHERE order_id=$1",[orderId]);
 await tx.query("INSERT INTO payment_events(order_id,actor,operation,request_key,fingerprint) VALUES ($1,$2,'confirm-stock',$3,'fixture')",[orderId,actor,key]);
}
test('a code rollback cannot enable CLICK during pending consent or lose a receipt already in review',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 const dir=new URL('../../database/migrations/',import.meta.url);
 const gate='043_click_consent_on_recovery.sql';
 for(const file of (await readdir(dir)).filter(f=>f<gate).sort())await db.exec(await readFile(new URL(file,dir),'utf8'));
 const legacy=randomUUID(),awaiting=randomUUID(),review=randomUUID(),receipt=randomUUID(),proposal=randomUUID();
 const original=randomUUID(),replacement=randomUUID(),actor='synthetic-buyer';
 await db.query("INSERT INTO sessions(digest,expires) VALUES ($1,now()+interval '1 day')",[actor]);
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,'OLD','Choy','Чай',5000,0),($2,'NEW','Boshqa choy','Другой чай',7000,0)",[original,replacement]);
 for(const [id,status] of [[legacy,'new'],[awaiting,'new'],[review,'accepted']]){
  await db.query(`INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method)
   VALUES ($1,$2,$3,'fixture','QA buyer','+998000000000',5000,$4,'click')`,[id,actor,randomUUID(),status]);
  await db.query("INSERT INTO order_items VALUES ($1,$2,'Choy',1,5000)",[id,original]);
 }
 await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'awaiting_stock',5000),($2,'awaiting_stock',5000),($3,'review',5000)",[legacy,awaiting,review]);
 await db.query("INSERT INTO private_receipts(id,order_id,digest,jpeg_bytes) VALUES ($1,$2,'synthetic-receipt',decode('a1b2c3','hex'))",[receipt,review]);
 await db.query("UPDATE payments SET receipt_key=$2,receipt_digest='synthetic-receipt' WHERE order_id=$1",[review,receipt]);
 await db.query(`INSERT INTO order_substitutions(id,order_id,original_product_id,original_name,original_price,replacement_product_id,replacement_name,replacement_price,quantity,old_total,new_total,proposed_by)
  VALUES ($1,$2,$3,'Choy',5000,$4,'Boshqa choy',7000,1,5000,7000,$5)`,[proposal,awaiting,original,replacement,actor]);
 const tables=['orders','order_items','payments','products','order_events','payment_events','order_substitutions','private_receipts','commerce_action_notices'];
 const snap=async tables=>Object.fromEntries(await Promise.all(tables.map(async table=>[table,(await db.query('SELECT to_jsonb(t) AS row FROM '+table+' t ORDER BY to_jsonb(t)::text')).rows])));
 const before=await snap(tables);
 // Demonstrate the old behavior, but deliberately discard that attempt.
 const rollback=new Error('discard synthetic pre-guard attempt');
 await assert.rejects(db.transaction(async tx=>{
  await legacyConfirm(tx,awaiting,actor,randomUUID());
  assert.equal((await tx.query('SELECT status FROM payments WHERE order_id=$1',[awaiting])).rows[0].status,'awaiting_receipt');
  throw rollback;
 }),error=>error===rollback);
 const ddl=await readFile(new URL(gate,dir),'utf8');
 await db.exec(ddl);await db.exec(ddl);
 assert.deepEqual(await snap(tables),before);
 await assert.rejects(db.transaction(tx=>legacyConfirm(tx,awaiting,actor,randomUUID())),
  {code:'23514',constraint:'click_consent_required'});
 // The attempted order status, payment instructions and events all rolled back.
 assert.deepEqual(await snap(tables),before);
 // An ordinary pre-existing order can still be confirmed.
 await db.transaction(tx=>legacyConfirm(tx,legacy,actor,randomUUID()));
 assert.equal((await db.query('SELECT status FROM payments WHERE order_id=$1',[legacy])).rows[0].status,'awaiting_receipt');
 // Simulate resuming on the compatible build after consent, with the corrected total.
 await db.transaction(async tx=>{
  await tx.query("UPDATE orders SET total=7000 WHERE id=$1",[awaiting]);
  await tx.query("UPDATE payments SET amount=7000 WHERE order_id=$1",[awaiting]);
  await tx.query("UPDATE order_substitutions SET status='accepted' WHERE id=$1",[proposal]);
 });
 await db.transaction(tx=>legacyConfirm(tx,awaiting,actor,randomUUID()));
 assert.deepEqual((await db.query("SELECT status,amount,destination FROM payments WHERE order_id=$1",[awaiting])).rows[0],
  {status:'awaiting_receipt',amount:7000,destination:'Synthetic destination'});
 assert.deepEqual((await db.query('SELECT status,receipt_key FROM payments WHERE order_id=$1',[review])).rows[0],{status:'review',receipt_key:receipt});
});
