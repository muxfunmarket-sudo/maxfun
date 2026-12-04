import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDatabase} from '../db.js';
import {placeOrder} from '../order-core.js';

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
