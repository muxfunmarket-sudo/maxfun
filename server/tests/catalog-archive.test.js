import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const folder=new URL('../../database/migrations/',import.meta.url);
test('catalog reset archives the cutoff generation without deleting order history or capturing new items',async t=>{
 const d=new PGlite();
 t.after(()=>d.close());
 for(const path of (await readdir(folder)).sort().filter(n=>Number(n.slice(0,3))<15))await d.exec(await readFile(new URL(path,folder),'utf8'));
 const old='11111111-1111-4111-8111-111111111111',fresh='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333';
 await d.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,'CUSTOM-OLD','Asl tovar','Старый товар',7500,0)",[old]);
 await d.query("INSERT INTO sessions(digest,expires) VALUES ('catalog-archive-test',now()+interval '1 hour')");
 await d.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status) VALUES ($1,'catalog-archive-test',$2,'fingerprint','QA','+998000000000',7500,'new')",[order,old]);
 await d.query("INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES ($1,$2,'Asl tovar',1,7500)",[order,old]);
 await d.exec(await readFile(new URL('015_catalog_archive.sql',folder),'utf8'));
 assert.equal((await d.query('SELECT count(*)::int AS n FROM products WHERE archived_at IS NULL')).rows[0].n,0);
 assert.deepEqual((await d.query('SELECT price,available,archive_generation FROM products WHERE id=$1',[old])).rows[0],{price:7500,available:true,archive_generation:'manual-catalog-20261203-v1'});
 assert.equal((await d.query('SELECT product_id FROM order_items WHERE order_id=$1',[order])).rows[0].product_id,old);
 await d.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,'NEW-ITEM','Yangi tovar','Новый товар',9000,0)",[fresh]);
 assert.deepEqual((await d.query('SELECT id FROM products WHERE archived_at IS NULL')).rows,[{id:fresh}]);
 await d.query("UPDATE products SET archived_at=NULL,archive_generation=NULL WHERE archive_generation='manual-catalog-20261203-v1'");
 assert.equal((await d.query('SELECT count(*)::int AS n FROM products WHERE archived_at IS NULL')).rows[0].n,199);
});
