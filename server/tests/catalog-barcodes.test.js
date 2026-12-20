import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {once} from 'node:events';
import express from 'express';
import {PGlite} from '@electric-sql/pglite';
import {mountCatalog} from '../catalog.js';

test('optional barcode is normalized, unique per active catalog, and retains archived identities',async t=>{
 const db=new PGlite();
 const folder=new URL('../../database/migrations/',import.meta.url);
 for(const path of (await readdir(folder)).sort().filter(n=>Number(n.slice(0,3))<=23))await db.exec(await readFile(new URL(path,folder),'utf8'));
 const app=express();app.use(express.json());mountCatalog(app,db);
 app.use((err,req,res,next)=>res.status(err?.name==='ZodError'?400:500).json({error:'invalid_request'}));
 const server=app.listen(0,'127.0.0.1');
 t.after(async()=>{await new Promise(r=>server.close(r));await db.close()});
 await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/staff/catalog/products';
 let counter=0;
 const create=(data)=>fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Sinov yogurt '+(++counter),price:8000,category:'dairy',...data})});

 const first=await create({barcode:' 0012345678905 '});assert.equal(first.status,201);
 const a=await first.json();assert.equal(a.barcode,'0012345678905');assert.match(a.sku,/^MF-/);
 assert.deepEqual((await (await fetch(base+'?q=0012345678905')).json()).map(x=>x.id),[a.id]);
 const dupe=await create({barcode:'0012345678905'});assert.equal(dupe.status,409);
 assert.equal((await dupe.json()).error,'duplicate_barcode');
 const alpha=await create({barcode:'mf-qr-204'});assert.equal(alpha.status,201);
 assert.equal((await alpha.json()).barcode,'MF-QR-204');
 assert.equal((await create({barcode:'MF-QR-204'})).status,409);
 assert.equal((await create({barcode:'https://example.com/x?token=secret'})).status,400);
 assert.equal((await create({})).status,201);
 assert.equal((await create({})).status,201);

 await db.query("UPDATE products SET archived_at=now(),archive_generation='qa-rotation' WHERE id=$1",[a.id]);
 const later=await create({barcode:'0012345678905'});assert.equal(later.status,201);
 const b=await later.json();assert.notEqual(a.id,b.id);
 assert.deepEqual((await (await fetch(base+'?q=0012345678905')).json()).map(x=>x.id),[b.id]);
 const saved=(await db.query('SELECT id,barcode,category,stock,available FROM products WHERE id=$1',[a.id])).rows[0];
 assert.deepEqual(saved,{id:a.id,barcode:'0012345678905',category:'dairy',stock:0,available:true});
});
