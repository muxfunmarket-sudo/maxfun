import {createCatalogProduct} from '../catalog.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {mountTelegramShop} from '../telegram-shop.js';

test('Telegram chat verifies own phone, hides sample items, and confirms the latest total exactly once',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const f of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','004_product_photos.sql','005_android_link.sql','006_catalog_sections.sql','007_on_request_catalog.sql','010_delivery.sql','026_customer_paid_taxi.sql','011_telegram_shop.sql','015_catalog_archive.sql','016_catalog_barcodes.sql','019_product_variants.sql','023_catalog_offers.sql','031_delivery_accuracy.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+f,import.meta.url),'utf8'));
 }
 await db.exec(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,available,sample) VALUES
 ('7f475424-9d6e-486a-8350-5c39909e47bd','test-a','Sinov suvi','Тестовая вода',5500,0,'water',true,false),
 ('0eba3722-5a09-43a5-8372-74e62daede78','test-b','Sinov namuna','Тестовый образец',7000,0,'water',true,true),
 ('0eba3722-5a09-43a5-8372-74e62daede99','test-c','Sinov yo‘q','Недоступен',8000,0,'water',false,false);
 UPDATE delivery_settings SET enabled=true,fee=1000,store_lat=40,store_lng=71,store_address='Test store';`);
 const commands=new Map(),actions=new Map(),events=new Map(),replies=[],notices=[];
 mountTelegramShop({command:(n,f)=>commands.set(n,f),action:(n,f)=>actions.set(n,f),on:(n,f)=>events.set(n,f)},db,{onOrder:id=>notices.push(id)});
 let seq=0,passed=0;
 const context=(props={},type='private')=>({chat:{type,id:77},from:{id:77,first_name:'Synthetic'},update:{update_id:++seq},reply:async(...args)=>replies.push(args),answerCbQuery:async()=>{},...props});
 const callback=(key,ctx=context())=>{
  for(const [expr,action] of actions){
   const match=expr===key?[]:expr instanceof RegExp?expr.exec(key):null;
   if(match)return action({...ctx,match},()=>passed++);
  }
  throw Error('invalid test callback '+key);
 };
 const button=op=>replies.at(-1)[1].reply_markup.inline_keyboard.flat().find(b=>b.callback_data.split(':')[2]===op&&(op!=='category'||b.callback_data.endsWith(':drinks'))).callback_data;
 const count=async()=>Number((await db.query('SELECT count(*) FROM orders')).rows[0].count);
 await commands.get('shop')(context({},'group'),()=>passed++);
 await events.get('location')(context({message:{location:{latitude:40,longitude:71}}}),()=>passed++);
 assert.equal(passed,2);
 assert.equal(replies.length,0);
 await commands.get('shop')(context());
 await callback(button('search'));
 await db.exec("UPDATE telegram_shop_drafts SET updated_at=now()-interval '2 seconds'");
 await events.get('text')(context({message:{text:'Sinov'}}),()=>passed++);
 let result=replies.at(-1);
 assert.match(JSON.stringify(result),/Sinov suvi/);
 assert.doesNotMatch(JSON.stringify(result),/namuna|yo‘q/);
 const add=button('add'),first=context();
 assert.ok(Buffer.byteLength(add)<=64);
 await Promise.all([callback(add,first),callback(add,first)]);
 assert.match(replies.at(-1)[0],/Sinov suvi × 1/);
 await callback(button('ship'));
 assert.ok(replies.at(-1)[1].reply_markup.keyboard[0][0].request_contact);
 await events.get('contact')(context({message:{contact:{user_id:78,phone_number:'998901234567'}}}),()=>passed++);
 assert.equal((await db.query('SELECT phone FROM telegram_customers WHERE id=77')).rows[0].phone,null);
 await events.get('contact')(context({message:{contact:{user_id:77,phone_number:'998901234567'}}}),()=>passed++);
 await callback(button('delivery'));
 assert.ok(replies.at(-1)[1].reply_markup.keyboard[0][0].request_location);
 for(const weak of [{},{horizontal_accuracy:101}]){
  await events.get('location')(context({message:{location:{latitude:40.1,longitude:71.2,...weak}}}),()=>passed++);
  assert.match(replies.at(-1)[0],/yetarlicha aniq emas/);
  assert.equal((await db.query('SELECT phase FROM telegram_shop_drafts')).rows[0].phase,'address');
 }
 await events.get('location')(context({message:{location:{latitude:40.1,longitude:71.2,horizontal_accuracy:35}}}),()=>passed++);
 assert.match(replies.at(-1)[0],/5\s500/);
 assert.match(replies.at(-1)[0],/Taxi haqini haydovchiga alohida/);
 assert.doesNotMatch(replies.at(-1)[0],/Yetkazish: 0/);
 assert.equal(await count(),0);
 const outdated=button('confirm');
 await db.query("UPDATE products SET price=6000 WHERE sku='test-a'");
 await callback(outdated);
 assert.equal(await count(),0);
 assert.match(replies.at(-1)[0],/6\s000/);
 const confirm=button('confirm');
 const a=context(),b=context();
 await Promise.all([callback(confirm,a),callback(confirm,b)]);
 assert.equal(await count(),1);
 assert.equal(notices.length,1);
 const order=(await db.query('SELECT o.*,s.telegram_id,d.lat,d.lng,d.accuracy_m FROM orders o JOIN sessions s ON o.customer=s.digest JOIN deliveries d ON d.order_id=o.id')).rows[0];
 assert.equal(order.phone,'+998901234567');
 assert.equal(Number(order.total),6000);
 assert.equal(Number(order.telegram_id),77);
 assert.equal(Number(order.lat),40.1);
 assert.equal(Number(order.lng),71.2);
 assert.equal(order.accuracy_m,35);
 assert.match(order.customer,/^[a-f0-9]{64}$/);
 const draft=(await db.query('SELECT items,shipping,quote FROM telegram_shop_drafts')).rows[0];
 assert.deepEqual(draft,{items:[],shipping:null,quote:null});
 await callback(button('new'));
 await callback(button('categories'));
 await callback(button('category'));
 await callback(button('add'));
 await callback(button('ship'));
 await callback(button('delivery'));
 const address='Sinov mahallasi, Sinov ko‘chasi 12';
 await events.get('text')(context({message:{text:address}}),()=>passed++);
 assert.ok(replies.at(-1)[0].includes(address));
 await callback(button('confirm'));
 assert.equal(await count(),2);
 assert.equal((await db.query('SELECT address FROM deliveries WHERE lat IS NULL')).rows[0].address,address);
 await callback(button('new'));
 await callback(button('categories'));
 await callback(button('category'));
 await callback(button('add'));
 await callback(button('ship'));
 await callback(button('pickup'));
 assert.match(replies.at(-1)[0],/6\s000/);
 await callback(button('confirm'));
 assert.equal(await count(),3);
 assert.equal(Number((await db.query('SELECT count(*) FROM deliveries')).rows[0].count),2);

 const family=await createCatalogProduct(db,{name:'QA Cola',category:'soft-drinks',variants:[{label:'0.5 L',price:5000},{label:'1 L',price:8000}]});
 assert.equal(family.code,201);
 await callback(button('new'));
 await callback(button('search'));
 await db.exec("UPDATE telegram_shop_drafts SET updated_at=now()-interval '2 seconds'");
 await events.get('text')(context({message:{text:'QA Cola'}}),()=>passed++);
 const choices=replies.at(-1)[1].reply_markup.inline_keyboard.flat();
 assert.equal(choices.filter(x=>x.text.includes('QA Cola')).length,1);
 await callback(button('var'));
 assert.match(JSON.stringify(replies.at(-1)),/0.5 L/);
 const large=replies.at(-1)[1].reply_markup.inline_keyboard.flat().find(b=>b.text.startsWith('1 L')).callback_data;
 await callback(large);
 assert.match(replies.at(-1)[0],/QA Cola · 1 L/);
 assert.match(replies.at(-1)[0],/8\s000/);

});
