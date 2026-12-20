import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDatabase} from '../db.js';
import {placeOrder} from '../order-core.js';

test('two changed unit prices require consent even if their total is unchanged',async t=>{
 assert.ok(!process.env.DATABASE_URL);
 process.env.MAXFUN_TEST_DB='memory://';
 const db=await openDatabase();t.after(()=>db.close());
 await db.query("INSERT INTO sessions(digest,expires) VALUES ('guest',now()+interval '1 day')");
 const a=randomUUID(),b=randomUUID();
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,'A','A','A',1500,0),($2,'B','B','B',2500,0)",[a,b]);
 const body={key:randomUUID(),phone:'+998000000049',name:'QA',items:[{id:a,quantity:1},{id:b,quantity:1}],total:4000};
 await assert.rejects(placeOrder(db,'guest',{...body,quoted_prices:[{id:a,price:2000},{id:b,price:2000}]}),{code:'price_changed'});
 assert.equal((await db.query('SELECT id FROM orders')).rows.length,0);
 const accepted={...body,key:randomUUID(),quoted_prices:[{id:b,price:2500},{id:a,price:1500}]};
 const saved=await placeOrder(db,'guest',accepted);
 await db.query("UPDATE products SET price=2000 WHERE id IN ($1,$2)",[a,b]);
 assert.equal((await placeOrder(db,'guest',accepted)).id,saved.id);
});

test('the same verified Telegram account can replay a checkout after a fresh login',async t=>{
 assert.ok(!process.env.DATABASE_URL);
 process.env.MAXFUN_TEST_DB='memory://';
 const db=await openDatabase();t.after(()=>db.close());
 await db.query('INSERT INTO telegram_customers(id) VALUES(160),(161)');
 await db.query("INSERT INTO sessions(digest,expires,telegram_id) VALUES ('one',now()+interval '1 day',160),('new-device',now()+interval '1 day',160),('other',now()+interval '1 day',161)");
 const product=randomUUID();
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,'QA-REORDER','QA','QA',2000,4)",[product]);
 const body={key:randomUUID(),phone:'+998000000041',name:'QA',items:[{id:product,quantity:1}],total:2000};
 const [a,b]=await Promise.all([placeOrder(db,'one',body),placeOrder(db,'new-device',body)]);
 assert.equal(a.id,b.id);
 assert.equal(Number(a.created)+Number(b.created),1);
 await assert.rejects(placeOrder(db,'new-device',{...body,phone:'+998000000042'}),{code:'key_conflict'});
 const other=await placeOrder(db,'other',body);
 assert.notEqual(other.id,a.id);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM orders WHERE request_key=$1",[body.key])).rows[0].n,2);
});

test('CLICK becoming unavailable is a definitive rejection only after a possible replay',async t=>{
 assert.ok(!process.env.DATABASE_URL);
 process.env.MAXFUN_TEST_DB='memory://';
 const db=await openDatabase();t.after(()=>db.close());
 await db.query("INSERT INTO sessions(digest,expires) VALUES ('guest',now()+interval '1 day')");
 const body={key:randomUUID(),phone:'+998000000041',name:'QA',items:[{id:randomUUID(),quantity:1}],payment_method:'click',total:2000};
 const previous=process.env.CLICK_REQUIRE_TELEGRAM;
 const instructions=process.env.CLICK_INSTRUCTIONS;
 t.after(()=>{
  if(previous==null)delete process.env.CLICK_REQUIRE_TELEGRAM;else process.env.CLICK_REQUIRE_TELEGRAM=previous;
  if(instructions==null)delete process.env.CLICK_INSTRUCTIONS;else process.env.CLICK_INSTRUCTIONS=instructions;
 });
 process.env.CLICK_REQUIRE_TELEGRAM='1';
 await assert.rejects(placeOrder(db,'guest',body),{code:'click_login_required',status:403});
 delete process.env.CLICK_REQUIRE_TELEGRAM;
 delete process.env.CLICK_INSTRUCTIONS;
 await assert.rejects(placeOrder(db,'guest',body),{code:'click_unavailable',status:409});
 assert.equal((await db.query('SELECT id FROM orders')).rows.length,0);
});
