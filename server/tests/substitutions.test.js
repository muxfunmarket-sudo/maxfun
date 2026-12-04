import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import {getOrderProposals,hasPendingSubstitution,mountSubstitutions,supersedePendingSubstitutions} from '../substitutions.js';

test('cash order substitution preserves quantities and requires the customer’s approval',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','006_catalog_sections.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
 }
 // These are the two production availability fields needed by this module. Run the
 // module independently of catalog expansion or other unrelated migration fixtures.
 await db.exec('ALTER TABLE products ADD COLUMN available boolean NOT NULL DEFAULT true; ALTER TABLE orders ADD COLUMN inventory_reserved boolean NOT NULL DEFAULT true; ALTER TABLE orders ADD COLUMN delivery_fee integer NOT NULL DEFAULT 0');
 await db.exec(await readFile(new URL('../../database/migrations/009_substitutions.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../database/migrations/015_catalog_archive.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL("../../database/migrations/023_catalog_offers.sql",import.meta.url),"utf8"));
 await db.exec(`INSERT INTO telegram_customers VALUES(123,now()),(456,now());
 INSERT INTO sessions(digest,staff,expires,telegram_id) VALUES
 ('owner-order',false,now()+interval '1 day',123),
 ('owner-reconnect',false,now()+interval '1 day',123),
 ('wrong-customer',false,now()+interval '1 day',456),
 ('store',true,now()+interval '1 day',NULL)`);
 const ids={original:randomUUID(),replacement:randomUUID(),other:randomUUID()};
 for(const [key,id] of Object.entries(ids)){
  await db.query('INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,$2,$2,$2,$3,0)',[id,key,key==='original'?5000:7000]);
 }
 async function order(method='cash',legacy=false){
  const id=randomUUID();
  await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,inventory_reserved) VALUES($1,'owner-order',$2,'fp','QA','+998000000000',10000,'new',$3,$4)",[id,randomUUID(),method,legacy]);
  await db.query("INSERT INTO order_items VALUES ($1,$2,'original',2,5000)",[id,ids.original]);
  return id;
 }
 const app=express();
 app.use(express.json());
 app.use((req,res,next)=>{
  req.actor=req.get('x-fixture-actor')||'wrong-customer';
  req.session={staff:req.actor==='store',telegram_id:req.actor.startsWith('owner')?123:req.actor==='store'?null:456};
  next();
 });
 app.use('/staff/orders',(req,res,next)=>req.session.staff?next():res.sendStatus(403));
 mountSubstitutions(app,db);
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 await once(server,'listening');
 const req=(actor,path,body)=>fetch(`http://127.0.0.1:${server.address().port}${path}`,{method:'POST',headers:{'content-type':'application/json','x-fixture-actor':actor},body:JSON.stringify(body)});
 const propose=(id,replacement=ids.replacement,actor='store')=>req(actor,`/staff/orders/${id}/substitution`,{original_product_id:ids.original,replacement_product_id:replacement});
 const decide=(actor,id,p,d='accept')=>req(actor,`/orders/${id}/substitution/${p.id}`,{decision:d});

 const id=await order();
 assert.equal((await propose(id,ids.replacement,'wrong-customer')).status,403);
 const first=await propose(id);
 assert.equal(first.status,201);
 const p=await first.json();
 assert.equal(p.status,'pending');
 assert.equal(p.old_total,10000);
 assert.equal(p.new_total,14000);
 assert.equal(p.quantity,2);
 assert.equal((await (await propose(id)).json()).id,p.id);
 assert.equal((await propose(id,ids.other)).status,409);
 assert.equal((await getOrderProposals(db,[id])).get(id).id,p.id);
 assert.equal(await hasPendingSubstitution(db,id),true);
 assert.equal((await decide('wrong-customer',id,p)).status,404);
 assert.equal((await decide('store',id,p)).status,403);
 assert.equal((await db.query('SELECT total FROM orders WHERE id=$1',[id])).rows[0].total,10000);
 const accepted=await Promise.all([decide('owner-reconnect',id,p),decide('owner-reconnect',id,p)]);
 for(const result of accepted){assert.equal(result.status,200);assert.equal((await result.json()).status,'accepted')}
 assert.equal((await decide('owner-order',id,p,'reject')).status,409);
 assert.equal(await hasPendingSubstitution(db,id),false);
 assert.equal((await db.query('SELECT total FROM orders WHERE id=$1',[id])).rows[0].total,14000);
 assert.deepEqual((await db.query('SELECT product_id,quantity,price FROM order_items WHERE order_id=$1',[id])).rows,[{product_id:ids.replacement,quantity:2,price:7000}]);
 assert.equal((await db.query('SELECT stock FROM products WHERE id=$1',[ids.replacement])).rows[0].stock,0);

 const rejectedId=await order(),rejected=await (await propose(rejectedId)).json();
 assert.equal((await (await decide('owner-order',rejectedId,rejected,'reject')).json()).status,'rejected');
 assert.equal((await db.query('SELECT total FROM orders WHERE id=$1',[rejectedId])).rows[0].total,10000);
 const stale=await (await propose(rejectedId)).json();
 await db.query('UPDATE products SET price=8000 WHERE id=$1',[ids.replacement]);
 assert.equal((await decide('owner-order',rejectedId,stale)).status,409);
 assert.equal((await getOrderProposals(db,[rejectedId])).get(rejectedId).status,'superseded');
 const fresh=await (await propose(rejectedId)).json();
 assert.equal(fresh.new_total,16000);
 await db.transaction(async tx=>{await supersedePendingSubstitutions(tx,rejectedId)});
 assert.equal(await hasPendingSubstitution(db,rejectedId),false);
 assert.equal((await decide('owner-order',rejectedId,fresh)).status,409);

 assert.equal((await propose(await order('cash',true))).status,409);
 assert.equal((await propose(await order('click'))).status,409);
 await db.query('UPDATE products SET available=false WHERE id=$1',[ids.replacement]);
 assert.equal((await propose(await order())).status,409);
});
