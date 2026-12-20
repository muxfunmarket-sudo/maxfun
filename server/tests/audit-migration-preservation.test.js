import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
const path=new URL('../../database/migrations/',import.meta.url);

test('all new audit migrations are repeatable and preserve existing commerce rows',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 const files=(await readdir(path)).filter(x=>/^\d{3}_.+\.sql$/.test(x)).sort();
 const apply=async f=>db.exec(await readFile(new URL(f,path),'utf8'));
 for(const file of files.filter(f=>f.slice(0,3)<'031'))await apply(file);
 const o=randomUUID(),product=randomUUID(),archive=randomUUID();
 await db.query("INSERT INTO sessions(digest,expires) VALUES('qa-preserve',now()+interval '1 day')");
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,'QA-LIVE','QA','QA',1500,10)",[product]);
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock,archived_at,archive_generation) VALUES($1,'QA-ARCHIVE','QA','QA',1500,10,now(),'qa-preserve')",[archive]);
 await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES($1,'qa-preserve',$2,'synthetic','QA','+998000000099',3000,'accepted','click')",[o,randomUUID()]);
 await db.query("INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES($1,$2,'QA',2,1500)",[o,archive]);
 await db.query("INSERT INTO payments(order_id,status,amount) VALUES($1,'verified',3000)",[o]);
 const tables=['orders','order_items','payments','products'];
 const keys=Object.fromEntries(await Promise.all(tables.map(async table=>[table,(await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,[table])).rows.map(x=>x.column_name)])));
 const snapshot=()=>Promise.all(tables.map(async table=>(await db.query(`SELECT ${keys[table].map(k=>'"'+k+'"').join(',')} FROM ${table} ORDER BY 1`)).rows));
 const before=await snapshot();assert.ok(before.every(rows=>rows.length));
 for(const file of files.filter(f=>f.slice(0,3)>='031')){
  await apply(file); assert.deepEqual(await snapshot(),before,file+' first application');
  await apply(file); assert.deepEqual(await snapshot(),before,file+' second application');
 }
});
