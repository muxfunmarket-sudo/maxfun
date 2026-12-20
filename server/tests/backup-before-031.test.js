import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {backupBefore031} from '../backup-before-031.js';

test('pilot backup commits a private copy, checks retries and skips upgraded databases',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 assert.equal(await backupBefore031(db),undefined);
 await db.exec(`
  CREATE TABLE migrations(id text PRIMARY KEY);
  INSERT INTO migrations VALUES ('030_text_only_delivery_pickup.sql');
  CREATE TABLE products(name text, photo bytea);
  INSERT INTO products VALUES ('QA',decode('00ff','hex')),('QA',decode('00ff','hex'));
  CREATE TABLE orders(id bigint GENERATED ALWAYS AS IDENTITY,cart jsonb);
  INSERT INTO orders(cart) VALUES ('[{"n":1}]');
  CREATE TABLE payments(amount int);
 `);
 const result=await backupBefore031(db);
 assert.equal(result.tables,4);
 assert.equal(result.event,'pilot_backup_verified');
 assert.equal((await db.query("SELECT last_value::int AS n FROM maxfun_before_031._sequences WHERE sequencename='orders_id_seq'")).rows[0].n,1);
 await db.exec('UPDATE public.products SET name=$$changed$$');
 assert.deepEqual(await backupBefore031(db),result);
 assert.equal((await db.query("SELECT * FROM maxfun_before_031.products WHERE name='QA'")).rows.length,2);
 await db.exec('DELETE FROM maxfun_before_031.products');
 await assert.rejects(backupBefore031(db),/Incomplete pre-031 data copy/);
 await db.exec("INSERT INTO migrations VALUES ('031_delivery_accuracy.sql')");
 assert.equal(await backupBefore031(db),undefined);
});
