import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {readdir,readFile} from 'node:fs/promises';
import {calculateOrder,placeOrder} from '../order-core.js';
import {driverAccept,driverFeed} from '../delivery.js';
import {taxiAssigned,taxiOffer} from '../telegram-delivery.js';

const migrations=new URL('../../database/migrations/',import.meta.url);
const apply=async(db,file)=>db.exec(await readFile(new URL(file,migrations),'utf8'));

test('audit A4: checkout requires 5 characters or a location accurate to 100 m, preserving old rows',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const file of (await readdir(migrations)).sort())if(file.slice(0,3)<'031')await apply(db,file);
 const order=randomUUID(),product=randomUUID(),key=randomUUID();
 await db.exec(`UPDATE delivery_settings SET enabled=true,store_address='Synthetic test store';
  INSERT INTO sessions(digest,expires) VALUES ('qa-gps',now()+interval '1 day');
  INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ('${product}','QA-GPS','QA GPS','QA GPS',1500,1);
  INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method)
   VALUES ('${order}','qa-gps','${key}','qa','QA customer','+998000000001',1500,'new','click');
  INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES ('${order}','${product}','QA GPS',1,1500);
  INSERT INTO payments(order_id,status,amount) VALUES ('${order}','awaiting_stock',1500);
  INSERT INTO deliveries(order_id,lat,lng,fee,store_address) VALUES ('${order}',40,70,0,'Synthetic test store')`);
 const items=[{id:product,quantity:1}],point={mode:'delivery',lat:40,lng:70};
 const payload={key:randomUUID(),items,total:1500,name:'QA Buyer',phone:'+998000000002',shipping:point};
 const failed={status:400,code:'address_required'};
 await assert.rejects(calculateOrder(db,items,point),failed);
 await assert.rejects(placeOrder(db,'qa-gps',payload),failed);
 const snapshot=async()=>{
  const rows=[];
  for(const table of ['orders','order_items','payments','products'])rows.push((await db.query('SELECT to_jsonb(t) data FROM '+table+' t')).rows);
  return rows;
 };
 const before=await snapshot();
 assert.ok(before.every(rows=>rows.length>0));
 for(let i=0;i<2;i++)await apply(db,'031_delivery_accuracy.sql');
 assert.deepEqual(await snapshot(),before);
 assert.equal((await db.query('SELECT accuracy_m FROM deliveries WHERE order_id=$1',[order])).rows[0].accuracy_m,null);
 for(const accuracy_m of [101,1350]){
  await assert.rejects(calculateOrder(db,items,{...point,accuracy_m}),failed);
  await assert.rejects(placeOrder(db,'qa-gps',{...payload,shipping:{...point,accuracy_m}}),failed);
 }
 await assert.rejects(calculateOrder(db,items,{mode:'delivery',address:'  abc '}),failed);
 assert.equal((await calculateOrder(db,items,{mode:'delivery',address:'QA street'})).total,1500);
 assert.equal((await calculateOrder(db,items,{...point,address:'QA landmark',accuracy_m:230})).total,1500);
 const placed=await placeOrder(db,'qa-gps',{...payload,shipping:{...point,accuracy_m:100}});
 assert.equal((await db.query('SELECT accuracy_m FROM deliveries WHERE order_id=$1',[placed.id])).rows[0].accuracy_m,100);
 await db.query("UPDATE orders SET status='ready' WHERE id=$1",[placed.id]);
 await db.query("UPDATE deliveries SET status='offered' WHERE order_id=$1",[placed.id]);
 await db.exec(`INSERT INTO telegram_customers(id,phone) VALUES (101,'+998000000003'),(102,'+998000000004');
 INSERT INTO delivery_drivers(telegram_id,name,approved) VALUES (101,'QA Driver One',true),(102,'QA Driver Two',true)`);
 for(const file of (await readdir(migrations)).sort())if(['033','034'].includes(file.slice(0,3)))await apply(db,file);
 const feed=await driverFeed(db,101);
 assert.equal(feed.offers.find(o=>o.order_id===placed.id).accuracy_m,undefined);
 assert.ok(!taxiOffer(feed.offers.find(o=>o.order_id===placed.id)).text.includes('±'));
 const assigned=await driverAccept(db,101,placed.id);
 assert.equal(assigned.accuracy_m,100);
 assert.match(taxiAssigned(assigned).text,/±100 m/);
 assert.deepEqual((await driverFeed(db,102)).assigned,[]);
});
