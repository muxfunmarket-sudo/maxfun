import {createCatalogProduct} from '../catalog.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PGlite} from '@electric-sql/pglite';
import sharp from 'sharp';
import {openDatabase} from '../db.js';

// Configure private storage before the payment module is evaluated. All credentials and data are synthetic.
process.env.RECEIPT_STORAGE='database';
delete process.env.CLICK_INSTRUCTIONS;
const {mountTelegramShop}=await import('../telegram-shop.js');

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

test('Telegram chat CLICK creates no cash fallback and the same authenticated buyer completes manual verification in My Orders',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 const dir=await mkdtemp(join(tmpdir(),'maxfun-chat-click-'));
 const previous=process.env.MAXFUN_TEST_DB;
 process.env.MAXFUN_TEST_DB=dir;
 const db=await openDatabase();let dbOpen=true,server;
 t.after(async()=>{
  if(server?.exitCode===null){const exit=once(server,'exit');server.kill();await exit}
  if(dbOpen)await db.close();
  await rm(dir,{recursive:true,force:true});
  if(previous===undefined)delete process.env.MAXFUN_TEST_DB;else process.env.MAXFUN_TEST_DB=previous;
  delete process.env.CLICK_INSTRUCTIONS;
 });
 const buyerId=77001,otherId=77002,productId=randomUUID(),actor=randomBytes(32).toString('hex'),revision='a'.repeat(12);
 await db.query('INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,$2,$3,$4,5500,5)',[productId,'CHAT-CLICK-SYNTHETIC','Sinov non','Тестовый хлеб']);
 await db.query('INSERT INTO telegram_customers(id,phone) VALUES($1,$2)',[buyerId,'+998000000001']);
 await db.query(`INSERT INTO telegram_shop_drafts(telegram_id,request_key,actor,revision,phase,items,shipping,quote)
  VALUES($1,$2,$3,$4,'review',$5::jsonb,$6::jsonb,$7::jsonb)`,[buyerId,randomUUID(),actor,revision,JSON.stringify([{id:productId,quantity:1}]),JSON.stringify({mode:'pickup'}),JSON.stringify({total:5500,delivery_fee:0,customer_pays_taxi:false,lines:[{id:productId,quantity:1,price:5500,name:'Sinov non'}]})]);
 const commands=new Map(),actions=new Map(),replies=[],notices=[];
 mountTelegramShop({command:(n,f)=>commands.set(n,f),action:(n,f)=>actions.set(n,f),on(){}},db,{publicOrigin:'https://example.test',onOrder:id=>notices.push(id)});
 let seq=0;
 const ctx=(language='uz')=>({chat:{type:'private',id:buyerId},from:{id:buyerId,first_name:'Synthetic',language_code:language},update:{update_id:++seq},reply:async(...args)=>replies.push(args),answerCbQuery:async()=>{}});
 const callback=(key,context=ctx())=>{
  const [pattern,handler]=[...actions].find(([p])=>p instanceof RegExp&&p.test(key));
  return handler({...context,match:pattern.exec(key)});
 };
 const choice=method=>replies.at(-1)[1].reply_markup.inline_keyboard.flat().find(b=>b.callback_data?.endsWith(':confirm:'+method))?.callback_data;
 const count=async()=>Number((await db.query('SELECT count(*) FROM orders')).rows[0].count);
 await commands.get('shop')(ctx());
 assert.ok(choice('cash'));assert.equal(choice('click'),undefined);
 process.env.CLICK_INSTRUCTIONS='SYNTHETIC instructions only';
 // Old unlabeled review button must refresh the choice without placing an order.
 await callback('s:'+revision+':confirm',ctx('en'));
 assert.equal(await count(),0);assert.match(replies.at(-1)[0],/pay after the store confirms/);
 assert.ok(choice('click'));
 const stale=choice('click');
 delete process.env.CLICK_INSTRUCTIONS;
 await callback(stale,ctx('ru'));
 assert.equal(await count(),0);assert.match(replies.at(-1)[0],/Заказ не отправлен/);
 assert.equal(choice('click'),undefined);assert.ok(choice('cash'));
 process.env.CLICK_INSTRUCTIONS='SYNTHETIC instructions only';
 await commands.get('shop')(ctx());
 const outdated=choice('click');
 await db.query('UPDATE products SET price=6500 WHERE id=$1',[productId]);
 await callback(outdated);
 assert.equal(await count(),0);assert.match(replies.at(-1)[0],/6\s500/);assert.match(replies.at(-1)[0],/Narx o‘zgardi/);
 const pickClick=choice('click');assert.notEqual(pickClick,outdated);
 await Promise.all([callback(pickClick),callback(pickClick)]);
 assert.equal(await count(),1);assert.equal(notices.length,1);
 const order=(await db.query('SELECT o.id,o.payment_method,p.status,p.amount,p.destination FROM orders o JOIN payments p ON p.order_id=o.id')).rows[0];
 assert.equal(order.id,notices[0]);assert.equal(order.payment_method,'click');assert.equal(order.status,'awaiting_stock');assert.equal(order.amount,6500);assert.equal(order.destination,null);
 assert.deepEqual(replies.at(-1)[1].reply_markup.inline_keyboard.flat().find(b=>b.web_app)?.web_app,{url:'https://example.test/?tab=orders'});
 assert.doesNotMatch(JSON.stringify(replies),/SYNTHETIC instructions only/);
 assert.deepEqual((await db.query('SELECT items,quote,shipping FROM telegram_shop_drafts')).rows[0],{items:[],quote:null,shipping:null});
 await db.close();dbOpen=false;

 // Open the same data through the real API used by the Mini App; no Telegram API calls.
 const fakeToken='local-bot-'+randomBytes(24).toString('hex'),ownerKey=randomBytes(32).toString('hex');
 server=spawn(process.execPath,['server/index.js'],{env:{PATH:process.env.PATH,NODE_ENV:'test',PORT:'0',MAXFUN_TEST_DB:dir,BOT_TOKEN:fakeToken,
  CLICK_REQUIRE_TELEGRAM:'1',RECEIPT_STORAGE:'database',CLICK_INSTRUCTIONS:process.env.CLICK_INSTRUCTIONS,OWNER_USERNAME:'owner',OWNER_PASSWORD:ownerKey},stdio:['ignore','pipe','inherit']});
 const line=await Promise.race([once(server.stdout,'data').then(([buf])=>JSON.parse(buf)),once(server,'exit').then(()=>{throw Error('Synthetic server did not start')})]);
 const req=(path,body,cookie='')=>fetch('http://localhost:'+line.port+'/api/v1/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});
 async function login(path,body){const r=await req(path,body);assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 const signature=id=>{
  const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});
  const key=createHmac('sha256','WebAppData').update(fakeToken).digest();
  params.set('hash',createHmac('sha256',key).update([...params].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  return params.toString();
 };
 const same=await login('auth/telegram',{initData:signature(buyerId)}),other=await login('auth/telegram',{initData:signature(otherId)}),owner=await login('staff/login',{username:'owner',password:ownerKey});
 const getOrders=async cookie=>(await (await req('orders',undefined,cookie)).json());
 const act=(action,body,cookie)=>req('orders/'+order.id+'/payment/'+action,{key:randomUUID(),...body},cookie);
 assert.equal((await getOrders(same))[0].payment_status,'awaiting_stock');
 assert.equal((await getOrders(same))[0].instructions,null);
 assert.deepEqual(await getOrders(other),[]);
 const image=(await sharp({create:{width:12,height:12,channels:3,background:'orange'}}).png().toBuffer()).toString('base64');
 assert.equal((await act('receipt',{image},same)).status,409);
 assert.equal((await act('confirm-stock',{amount:6500,confirmed:true},owner)).status,200);
 assert.equal((await getOrders(same))[0].instructions,'SYNTHETIC instructions only');
 assert.deepEqual(await getOrders(other),[]);
 assert.equal((await act('receipt',{image},other)).status,404);
 assert.equal((await act('receipt',{image},same)).status,200);
 assert.equal((await getOrders(same))[0].payment_status,'review');
 assert.equal((await act('verify',{amount:6500,funds_received:true,reference:'TEST-REF'},same)).status,403);
 assert.equal((await act('verify',{amount:6500,funds_received:true,reference:'TEST-REF'},owner)).status,200);
 assert.equal((await getOrders(same))[0].payment_status,'verified');
});
