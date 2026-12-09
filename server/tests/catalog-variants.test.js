import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {once} from 'node:events';
import express from 'express';
import sharp from 'sharp';
import {PGlite} from '@electric-sql/pglite';
import {listPublicProducts,mountCatalog,mountPublicProductPhotos} from '../catalog.js';
import {randomUUID} from 'node:crypto';
import {placeOrder} from '../order-core.js';

test('one card with real selectable option ids, photos, atomic creation and normalized name guards',async t=>{
 const db=new PGlite();
 const folder=new URL('../../database/migrations/',import.meta.url);
 for(const path of (await readdir(folder)).sort())await db.exec(await readFile(new URL(path,folder),'utf8'));
 const app=express();app.use(express.json({limit:'3400kb'}));mountCatalog(app,db);mountPublicProductPhotos(app,db);
 app.use((err,req,res,next)=>res.status(err?.name==='ZodError'?400:500).json({error:err?.name==='ZodError'?'invalid_request':err.message}));
 const server=app.listen(0,'127.0.0.1');
 t.after(async()=>{await new Promise(r=>server.close(r));await db.close()});await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const post=async data=>{const r=await fetch(base+'/staff/catalog/products',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]};
 const photo=(await sharp({create:{width:32,height:32,channels:3,background:'#f00'}}).png().toBuffer()).toString('base64');
 const blue=(await sharp({create:{width:32,height:32,channels:3,background:'#00f'}}).png().toBuffer()).toString('base64');
 const group={name:'Coca-Cola',category:'soft-drinks',image:photo,variants:[
  {label:'0.5 L',price:7000,barcode:'000600'}, {label:'1 L',price:11000},{label:'1.5 L',price:12500},{label:'2 L',price:15000}]};
 const [created,card]=await post(group);assert.equal(created,201,JSON.stringify(card));
 const result=await listPublicProducts(db,{q:'000600',category:'soft-drinks'});
 assert.equal(result.length,1);assert.equal(result[0].id,card.id);assert.equal(result[0].name_uz,'Coca-Cola');
 assert.equal(result[0].photo_id,card.id);assert.deepEqual(result[0].variants.map(x=>[x.label,x.price,x.photo_id]),group.variants.map(x=>[x.label,x.price,card.id]));
 assert.deepEqual(await listPublicProducts(db,{q:'Coca-Cola',offset:1}),[]);
 const variant=card.variants[0].id;
 const name=(await db.query('SELECT name_uz FROM products WHERE id=$1',[variant])).rows[0].name_uz;
 assert.equal(name,'Coca-Cola · 0.5 L');
 assert.equal((await fetch(base+'/products/'+card.id+'/photo')).status,200);
 assert.equal((await fetch(base+'/products/'+variant+'/photo')).status,200);

 assert.deepEqual(await post({name:'ＣＯＣＡ COLA',price:1000}),[409,{error:'duplicate_name'}]);
 assert.deepEqual(await post({name:'coca—cola',price:1000}),[409,{error:'duplicate_name'}]);
 // Another shift can add a size without rewriting existing catalog or order rows.
 const groups=await fetch(base+'/staff/catalog/groups?q=000600');
 assert.equal(groups.status,200);
 assert.deepEqual((await groups.json()).map(g=>[g.id,g.labels]),[[card.id,group.variants.map(v=>v.label)]]);
 const append=async(id,option)=>{
  const r=await fetch(base+'/staff/catalog/groups/'+id+'/variants',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(option)});
  return [r.status,await r.json()];
 };
 const actor='synthetic-catalog-buyer';
 await db.query("INSERT INTO sessions(digest,expires) VALUES ($1,now()+interval '1 day')",[actor]);
 const order=await placeOrder(db,actor,{key:randomUUID(),name:'Synthetic buyer',phone:'+998000000255',
  items:[{id:variant,quantity:1}],total:7000});
 const snapshot=async()=>(await db.query(`SELECT o.total,i.product_id,i.name,i.quantity,i.price
  FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.id=$1`,[order.id])).rows;
 const before=await snapshot();
 const extra={label:'3 L',price:21000,barcode:'QA6003',image:blue};
 const race=await Promise.all([append(card.id,extra),append(card.id,extra)]);
 assert.deepEqual(race.map(r=>r[0]).sort(),[201,409]);
 assert.deepEqual(race.find(r=>r[0]===409)[1],{error:'duplicate_variant'});
 const newId=race.find(r=>r[0]===201)[1].id;
 const withExtra=(await listPublicProducts(db,{q:'QA6003'}))[0];
 assert.equal(withExtra.id,card.id);
 assert.deepEqual(withExtra.variants.slice(0,4),result[0].variants);
 assert.deepEqual(await snapshot(),before);
 assert.deepEqual(withExtra.variants.slice(4).map(v=>[v.id,v.label,v.price,v.photo_id]),[[newId,'3 L',21000,newId]]);
 assert.deepEqual(await append(card.id,{label:'4 L',price:23000,barcode:'000600'}),[409,{error:'duplicate_barcode'}]);
 assert.deepEqual(await append(card.id,{label:'4 L',price:23000,image:'AAAA'}),[400,{error:'invalid_photo'}]);
 assert.deepEqual(await append(randomUUID(),extra),[404,{error:'unknown_group'}]);
 assert.deepEqual(await append(card.id,{label:'0,5 L',price:99}),[409,{error:'duplicate_variant'}]);
 const existing=randomUUID();
 await db.query('INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,$2,$3,$3,1000,0)',[existing,'fixture','Old   Name']);
 assert.deepEqual(await post({...group,name:' OLD Name '}),[409,{error:'duplicate_name'}]);
 const [a,b]=await Promise.all([post({name:'Lemon Drink',price:1000}),post({...group,name:' LEMON  DRINK '})]);
 assert.deepEqual([a[0],b[0]].sort(),[201,409]);

 const noPhoto={name:'Other',variants:[{label:'Large',price:2000},{label:' large ',price:2500}]};
 assert.deepEqual(await post(noPhoto),[409,{error:'duplicate_variant'}]);
 assert.deepEqual(await post({...noPhoto,variants:[{label:'0,5 L',price:2000},{label:'0.5 L',price:2500}]}),[409,{error:'duplicate_variant'}]);
 assert.deepEqual(await post({...noPhoto,name:'Other',variants:[{label:'A',price:2000},{label:'B',price:2500,barcode:'000600'}]}),[409,{error:'duplicate_barcode'}]);
 assert.equal((await db.query("SELECT count(*)::integer AS n FROM product_groups WHERE name_uz='Other'")).rows[0].n,0);
 assert.equal((await db.query("SELECT count(*)::integer AS n FROM products WHERE name_uz LIKE 'Other · %'")).rows[0].n,0);
 assert.deepEqual(await post({...group,name:'Mixed',variants:[{...group.variants[0],image:blue},group.variants[1]]}),[400,{error:'invalid_photo_mode'}]);
 const [separate,card2]=await post({name:'Fanta',variants:[{label:'1 L',price:10000,image:blue},{label:'2 L',price:19000}]});
 assert.equal(separate,201,JSON.stringify(card2));
 const fanta=(await listPublicProducts(db,{q:'Fanta'}))[0];
 assert.deepEqual(fanta.variants.map(v=>v.photo_id),[card2.variants[0].id,null]);
 assert.equal(fanta.photo_id,card2.variants[0].id);
 await db.query('UPDATE products SET available=false WHERE id=$1',[variant]);
 assert.equal((await listPublicProducts(db,{q:'Coca-Cola'}))[0].price,11000);
 assert.deepEqual((await listPublicProducts(db,{q:'Coca-Cola',availableOnly:true}))[0].variants.map(x=>x.label),['1 L','1.5 L','2 L','3 L']);
 assert.equal((await post({name:'No photos',variants:[{label:'one',price:1},{label:'two',price:2}]}))[0],201);
 const edit=await fetch(base+'/staff/catalog/products/'+variant+'/update',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({price:8000,available:true,expected_price:7000,expected_available:false,category:'other',image:blue})});
 assert.equal(edit.status,200,await edit.text());
 assert.equal((await listPublicProducts(db,{q:'Coca-Cola',category:'soft-drinks'})).length,0);
 const moved=(await listPublicProducts(db,{q:'Coca-Cola',category:'other'}))[0];
 assert.deepEqual(moved.variants.map(x=>x.price),[8000,11000,12500,15000,21000]);
 const changed=Buffer.from(await (await fetch(base+'/products/'+card.id+'/photo')).arrayBuffer());
 const pixels=await sharp(changed).raw().toBuffer();
 assert.ok(pixels[2]>pixels[0]);
 const individualBefore=Buffer.from(await (await fetch(base+'/products/'+newId+'/photo')).arrayBuffer());
 const replaceOwn=await fetch(base+'/staff/catalog/products/'+newId+'/update',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({price:21000,available:true,expected_price:21000,expected_available:true,category:'other',image:photo})});
 assert.equal(replaceOwn.status,200);
 assert.deepEqual(Buffer.from(await (await fetch(base+'/products/'+card.id+'/photo')).arrayBuffer()),changed);
 assert.notDeepEqual(Buffer.from(await (await fetch(base+'/products/'+newId+'/photo')).arrayBuffer()),individualBefore);
 for(const label of ['4 L','5 L','6 L'])assert.equal((await append(card.id,{label,price:25000}))[0],201);
 assert.equal((await listPublicProducts(db,{q:'Coca-Cola'}))[0].variants.at(-1).photo_id,card.id);
 assert.deepEqual(await append(card.id,{label:'7 L',price:25000}),[409,{error:'variant_limit'}]);
 assert.equal((await listPublicProducts(db,{q:'Coca-Cola'}))[0].variants.length,8);
});
