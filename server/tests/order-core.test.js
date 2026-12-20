import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDatabase} from '../db.js';

test('quote and checkout batch 100 cart lines, retain snapshots, and replay once',async t=>{
 const connection=process.env.MAXFUN_LOCAL_ORDER_QA_DATABASE_URL;
 assert.ok(!process.env.DATABASE_URL,'Do not run the order suite against a production database');
 if(connection){
  const url=new URL(connection);
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal(url.pathname,'/maxfun_order_qa');
  process.env.DATABASE_URL=connection;
 }
 process.env.NODE_ENV='test';
 process.env.MAXFUN_TEST_DB='memory://';
 process.env.RECEIPT_TEST_MEMORY='1';
 process.env.CLICK_INSTRUCTIONS='QA ONLY';
 const {calculateOrder,placeOrder}=await import('../order-core.js');
 const db=await openDatabase();
 t.after(()=>db.close());
 const actor='order-fixture-'+randomUUID();
 await db.query("INSERT INTO sessions(digest,expires) VALUES($1,now()+interval '1 day')",[actor]);
 const items=Array.from({length:100},()=>({id:randomUUID(),quantity:3}));
 const names=items.map((_,i)=>`QA item ${i} {text}, "quoted"`);
 await db.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock)
  SELECT id,id::text,name,name,2500,1 FROM unnest($1::uuid[],$2::text[]) AS x(id,name)`,[items.map(x=>x.id),names]);
 let queryCount=0;
 const quote=await calculateOrder({query(...args){queryCount++;return db.query(...args)}},items);
 assert.equal(queryCount,1);
 assert.equal(quote.lines.length,100);
 assert.equal(quote.total,750000);
 const upper={...items[0],id:items[0].id.toUpperCase()};
 await assert.rejects(calculateOrder(db,[items[0],upper]));
 assert.equal((await calculateOrder(db,[upper])).lines[0].id,items[0].id);
 const body={key:randomUUID(),name:'QA Buyer',phone:'+998000000003',items,total:quote.total};
 const measured={
  transaction(work){
   return db.transaction(tx=>work({query(...args){queryCount++;return tx.query(...args)}}));
  }
 };
 queryCount=0;
 const order=await placeOrder(measured,actor,body);
 assert.equal(queryCount,8); // Two bounded quota queries; no per-item reads.
 assert.equal(order.created,true);
 const stored=(await db.query('SELECT product_id,name,quantity,price FROM order_items WHERE order_id=$1',[order.id])).rows;
 assert.equal(stored.length,100);
 assert.equal(stored.find(x=>x.product_id===items[0].id).name,names[0]);
 await db.query("UPDATE products SET price=9000,name_uz='Edited' WHERE id=$1",[items[0].id]);
 assert.equal((await db.query('SELECT name,price FROM order_items WHERE order_id=$1 AND product_id=$2',[order.id,items[0].id])).rows[0].price,2500);
 assert.deepEqual(await placeOrder(db,actor,body),{...order,created:false});
 await assert.rejects(placeOrder(db,actor,{...body,phone:'+998000000004'}),{code:'key_conflict'});
 await assert.rejects(placeOrder(db,actor,{...body,key:randomUUID()}),{code:'price_changed'});
 const other={...body,key:randomUUID(),items:items.slice(1,3),total:15000};
 const parallel=await Promise.all([placeOrder(db,actor,other),placeOrder(db,actor,other)]);
 assert.equal(parallel[0].id,parallel[1].id);
 assert.equal(parallel.filter(x=>x.created).length,1);
 await db.query("UPDATE products SET archived_at=now(),archive_generation='qa-order' WHERE id=$1",[items[3].id]);
 await assert.rejects(calculateOrder(db,[items[3]]),{code:'product_unavailable'});
 await db.query("UPDATE products SET price=100000000 WHERE id=$1",[items[0].id]);
 await db.query("UPDATE delivery_settings SET enabled=true,store_lat=40,store_lng=71,store_address='QA store',fee=8100");
 const shipping={mode:'delivery',address:'QA customer address'};
 const direct=await calculateOrder(db,items.slice(1,3),shipping);
 assert.equal(direct.customer_pays_taxi,true);
 assert.equal(direct.delivery_fee,0);
 assert.equal(direct.total,15000);
 const click=await placeOrder(db,actor,{...other,key:randomUUID(),payment_method:'click',shipping});
 const snapshot=(await db.query('SELECT o.delivery_fee,p.status,p.amount,p.destination,d.customer_pays_taxi FROM orders o JOIN payments p ON p.order_id=o.id JOIN deliveries d ON d.order_id=o.id WHERE o.id=$1',[click.id])).rows[0];
 // The pg driver returns SQL BIGINT as text and PGlite uses numbers for
 // small values. Compare the exact integer without a lossy global parser.
 assert.deepEqual({...snapshot,amount:BigInt(snapshot.amount)},{delivery_fee:0,status:'awaiting_stock',amount:15000n,destination:null,customer_pays_taxi:true});
 // The quote stress edges below are a separate purchase, not a fourth open request.
 await db.query("UPDATE orders SET status='collected' WHERE id=$1",[order.id]);
 const large={...body,key:randomUUID(),items:[{id:items[0].id,quantity:999}],total:99_900_000_000};
 await assert.rejects(placeOrder(db,actor,{...large,payment_method:'click'}),{code:'click_total_limit'});
 assert.equal((await db.query('SELECT id FROM orders WHERE customer=$1 AND request_key=$2',[actor,large.key])).rows.length,0);
 const cash=await placeOrder(db,actor,large);
 assert.equal(cash.total,large.total);
 assert.equal((await placeOrder(db,actor,large)).total,large.total);
});
