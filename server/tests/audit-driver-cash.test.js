import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import test from 'node:test';
import {openDatabase} from '../db.js';
import {driverAdvance} from '../delivery.js';

test('driver cash is an owner-only append-only balance for delivered goods; taxi fare and CLICK are not settlement entries',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Run only against isolated local data');
 await mkdir('.runtime',{recursive:true});
 const previous=process.env.MAXFUN_TEST_DB;
 const dir=await mkdtemp('.runtime/driver-cash-');
 process.env.MAXFUN_TEST_DB=dir;
 t.after(async()=>{if(previous===undefined)delete process.env.MAXFUN_TEST_DB;else process.env.MAXFUN_TEST_DB=previous;await rm(dir,{recursive:true,force:true})});
 const db=await openDatabase();let dbOpen=true;
 t.after(async()=>{if(dbOpen)await db.close()});
 const customer=randomBytes(32).toString('hex'),staff=randomBytes(32).toString('hex'),owner=randomBytes(32).toString('hex'),owId=randomUUID(),employeeId=randomUUID();
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const product=randomUUID();
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES ($1,'QA-CASH','Synthetic goods','Synthetic goods',15000,8)",[product]);
 await db.query("INSERT INTO employees(id,username,password_hash,role) VALUES ($1,'qa_driver_cash_owner','fixture','owner'),($2,'qa_driver_cash_employee','fixture','employee')",[owId,employeeId]);
 await db.query("INSERT INTO sessions(digest,staff,expires,employee_id) VALUES ($1,false,now()+interval '1 day',NULL),($2,true,now()+interval '1 day',$3),($4,true,now()+interval '1 day',$5)",[hash(customer),hash(owner),owId,hash(staff),employeeId]);
 await db.exec("INSERT INTO telegram_customers(id,phone) VALUES (710,'+998000000004'); INSERT INTO delivery_drivers(telegram_id,name,approved) VALUES (710,'Synthetic cash driver',true)");
 async function order({click=false,legacy=false,mode='onroad',total=15000}={}){
  const id=randomUUID(),fee=legacy?3000:0;
  await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,delivery_fee,claimed_by) VALUES($1,$2,$3,'synthetic','Synthetic customer','+998000000008',$4,'ready',$5,$6,$7)", [id,hash(customer),randomUUID(),total+fee,click?'click':'cash',fee,employeeId]);
  await db.query("INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES ($1,$2,'Synthetic goods',1,$3)",[id,product,total]);
  if(click)await db.query("INSERT INTO payments(order_id,status,amount) VALUES ($1,'verified',$2)",[id,total]);
  if(mode)await db.query("INSERT INTO deliveries(order_id,driver_id,status,address,fee,store_address,customer_pays_taxi) VALUES ($1,710,$2,'Synthetic street',$3,'Synthetic store',$4)",[id,mode,fee,!legacy]);
  return id;
 }
 const direct=await order(),legacy=await order({legacy:true}),click=await order({click:true}),awaiting=await order({mode:'assigned'}),pickup=await order({mode:null});
 const rows=async()=>Object.fromEntries(await Promise.all(['orders','order_items','payments','products'].map(async table=>[table,(await db.query('SELECT * FROM '+table+' ORDER BY 1')).rows])));
 // Run the additive migration twice with a nonempty legacy-shaped business database.
 const exists=(await db.query("SELECT to_regclass('driver_cash_entries') AS name")).rows[0].name;
 if(exists){
  await db.exec('DROP TABLE driver_cash_entries'); // Test fixture only, never in the production migration.
  const from=await rows(),sql=await readFile(new URL('../../database/migrations/039_driver_cash_entries.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);assert.deepEqual(await rows(),from);
 }
 for(const id of [direct,legacy,click]){
  const results=await Promise.all([driverAdvance(db,710,id,'delivered'),driverAdvance(db,710,id,'delivered')]);
  assert.deepEqual(results.map(x=>x.status),['delivered','delivered']);
  assert.ok(results.every(x=>!Object.hasOwn(x,'outstanding')));
 }
 assert.ok(exists,'Expected the driver cash migration to exist');
 const entries=(await db.query("SELECT order_id,kind,amount::text FROM driver_cash_entries ORDER BY order_id")).rows;
 assert.deepEqual(entries,[direct,legacy].sort().map(id=>({order_id:id,kind:'due',amount:'15000'})));
 await db.close();dbOpen=false;
 const child=spawn(process.execPath,['server/index.js'],{env:{...process.env,NODE_ENV:'test',PORT:'0',BOT_TOKEN:'',STAFF_BOT_TOKEN:'',TELEGRAM_WEBHOOK_SECRET:'',RECEIPT_STORAGE:'database',OWNER_USERNAME:'',OWNER_PASSWORD:'',OWNER_TELEGRAM_ID:''},stdio:['ignore','pipe','inherit']});
 t.after(async()=>{if(child.exitCode===null){const result=once(child,'exit');child.kill();await result}});
 const port=await new Promise((resolve,reject)=>{
  let buffer='';
  child.once('exit',code=>reject(Error('Test server exited: '+code)));
  child.stdout.on('data',chunk=>{
   buffer+=String(chunk);
   let at;
   while((at=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,at);buffer=buffer.slice(at+1);
    try{const parsed=JSON.parse(line);if(parsed.event==='listening')resolve(parsed.port)}catch{}
   }
  });
 });
 const base='http://127.0.0.1:'+port+'/api/v1/';
 const req=(path,token,body)=>fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{cookie:'maxfun='+token}:{})},body:body&&JSON.stringify(body)});
 const receive=(id,token,amt,key=randomUUID(),confirm=true)=>req('staff/delivery/cash/'+id+'/receive',token,{amount:amt,key,confirmed:confirm});
 assert.equal((await req('staff/delivery/cash')).status,401);
 assert.equal((await req('staff/delivery/cash',customer)).status,403);
 assert.equal((await req('staff/delivery/cash',staff)).status,403);
 assert.equal((await receive(direct,staff,'5000')).status,403);
 assert.equal((await receive(awaiting,owner,'5000')).status,404);
 assert.equal((await receive(pickup,owner,'5000')).status,404);
 assert.equal((await receive(click,owner,'5000')).status,404);
 assert.equal((await receive(direct,owner,'5000',randomUUID(),false)).status,400);
 assert.equal((await receive(direct,owner,'0')).status,400);
 assert.equal((await receive(direct,owner,'15001')).status,409);
 const key=randomUUID();
 const repeats=await Promise.all([receive(direct,owner,'5000',key),receive(direct,owner,'5000',key)]);
 assert.deepEqual(repeats.map(r=>r.status),[200,200]);
 const repeatsJSON=await Promise.all(repeats.map(r=>r.json()));
 assert.deepEqual(repeatsJSON[0],repeatsJSON[1]);
 assert.equal((await receive(direct,owner,'4999',key)).status,409);
 const concurrent=await Promise.all([receive(direct,owner,'10000'),receive(direct,owner,'10000')]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
 assert.equal((await receive(direct,owner,'1')).status,409);
 const ledger=await (await req('staff/delivery/cash',owner)).json();
 assert.equal(ledger.drivers[0].outstanding,'15000');
 assert.equal(ledger.orders.find(r=>r.order_id===legacy).outstanding,'15000');
 assert.equal(ledger.orders.find(r=>r.order_id===direct).outstanding,'0');
 assert.ok(!JSON.stringify(ledger).includes('Synthetic customer'));
 const forbiddenFields=/"(?:outstanding|driver_cash|cash_entry|amount_due|received_amount|owner_employee_id|request_key)"\s*:/;
 const getPaths=[
  'products','products?grouped=1','products/'+product+'/photo','offers','store/contact',
  'delivery/options','telegram/status','app/update','auth/android/status','auth/profile',
  'payment-options','orders','orders/'+direct+'/driver-location',
  'orders/'+direct+'/driver-cash','driver-cash',
 ];
 const postPaths=[
  ['session',{}],['auth/telegram',{initData:'invalid'}],['auth/android/link',{}],['auth/android/poll',{}],
  ['checkout/quote',{items:[{id:product,quantity:1}]}],['orders',{}],
  ['orders/'+direct+'/payment/receipt',{}],['orders/'+direct+'/substitution/'+randomUUID(),{}],
  ['orders/'+direct+'/cancel',{}],['logout',{}],
 ];
 // Exercise storefront public and session routes, including authorized reads of the same
 // customer’s order. The private ledger is deliberately not included in any response.
 for(const [path,body] of [...getPaths.map(path=>[path,undefined]),...postPaths]){
  const response=await req(path,customer,body);
  const output=await response.text();
  assert.ok(response.status<500,path+' should not fail on the test server');
  assert.doesNotMatch(output,forbiddenFields,path);
  assert.doesNotMatch(output,/Synthetic cash driver/,path);
 }
 const staffOrders=await req('staff/orders',staff);
 assert.equal(staffOrders.status,200);
 assert.doesNotMatch(await staffOrders.text(),forbiddenFields);
});
