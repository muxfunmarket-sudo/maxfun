import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {openDatabase} from '../db.js';
import {calculateOrder,placeOrder} from '../order-core.js';

test('quote and order report every requested unavailable product ID without creating an order',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use a synthetic database');
 process.env.NODE_ENV='test';
 process.env.MAXFUN_TEST_DB='memory://';
 const db=await openDatabase();
 t.after(()=>db.close());
 const actor='cart-fixture-'+randomUUID();
 await db.query("INSERT INTO sessions(digest,expires) VALUES($1,now()+interval '1 day')",[actor]);
 const [archived,blocked,sample,valid,missing,unrequested]=Array.from({length:6},()=>randomUUID());
 for(const id of [archived,blocked,sample,valid,unrequested]){
  await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,$1::uuid::text,'Catalog fixture','Catalog fixture',2,0)",[id]);
 }
 await db.query("UPDATE products SET archived_at=now(),archive_generation='fixture' WHERE id=$1",[archived]);
 await db.query("UPDATE products SET available=false WHERE id=ANY($1::uuid[])",[[blocked,unrequested]]);
 await db.query("UPDATE products SET sample=true WHERE id=$1",[sample]);
 const items=[valid,archived.toUpperCase(),blocked,sample,missing].map(id=>({id,quantity:1}));
 const expected={code:'product_unavailable',status:409,ids:[archived,blocked,sample,missing]};
 await assert.rejects(calculateOrder(db,items),expected);
 await assert.rejects(placeOrder(db,actor,{key:randomUUID(),name:'Fixture',phone:'+998000000000',items,total:2}),expected);
 assert.equal((await db.query('SELECT id FROM orders WHERE customer=$1',[actor])).rows.length,0);
 assert.equal((await calculateOrder(db,[{id:valid,quantity:1}])).total,2);
});
