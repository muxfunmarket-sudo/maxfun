import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {openDatabase} from '../db.js';
import {mountOwnerReport,ownerDailySales} from '../telegram-owner-report.js';

test('owner day report uses Tashkent boundaries and real receipt events without leaking private fields',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use an isolated synthetic database');
 process.env.NODE_ENV='test';
 process.env.MAXFUN_TEST_DB='memory://';
 const db=await openDatabase();
 t.after(()=>db.close());
 const actor=randomUUID(),owner=901001,employee=901002,revoked=901003;
 await db.query("INSERT INTO sessions(digest,expires) VALUES($1,now()+interval '1 day')",[actor]);
 for(const [id,role,active] of [[owner,'owner',true],[employee,'employee',true],[revoked,'owner',false]]){
  const staffId=randomUUID();
  await db.query("INSERT INTO employees(id,username,password_hash,role,active) VALUES($1,$2,'fixture',$3,$4)",[staffId,'fixture-'+id,role,active]);
  await db.query('INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,$2)',[staffId,id]);
 }
 const start='2026-11-01T19:00:00Z',end='2026-11-02T19:00:00Z',past='2026-11-01T18:59:59Z',now=new Date('2026-11-02T17:00:00Z');
 const beforeCounts=async()=>Object.fromEntries((await db.query(`
  SELECT 'orders' AS relation,count(*)::text AS rows FROM orders UNION ALL
  SELECT 'order_events',count(*)::text FROM order_events UNION ALL
  SELECT 'payments',count(*)::text FROM payments UNION ALL
  SELECT 'payment_events',count(*)::text FROM payment_events`)).rows.map(row=>[row.relation,row.rows]));
 const fixtureName='=PRIVATE REPORT CUSTOMER';
 const fixturePhone='+998000000007';
 async function order(method,status,value,created,events=[],payStatus=null){
  const id=randomUUID();
  await db.query(`INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method,created)
   VALUES($1,$2,$3,'fixture',$4,$5,$6,$7,$8,$9)`,[id,actor,randomUUID(),fixtureName,fixturePhone,value,status,method,created]);
  if(payStatus)await db.query('INSERT INTO payments(order_id,status,amount,destination) VALUES($1,$2,$3,$4)',[id,payStatus,value,'Fixture transfer destination']);
  for(const [operation,date] of events){
   if(method==='cash')await db.query('INSERT INTO order_events(order_id,actor,status,created) VALUES($1,$2,$3,$4)',[id,actor,operation,date]);
   else await db.query("INSERT INTO payment_events(order_id,actor,operation,request_key,fingerprint,created) VALUES($1,$2,$3,$4,'fixture',$5)",[id,actor,operation,randomUUID(),date]);
  }
 }
 await order('cash','collected',700,past,[['collected',start],['collected',start]]);
 await order('cash','collected','9007199254740993',start,[['collected',start]]);
 await order('cash','collected',1200,start,[['collected',end]]);
 await order('cash','collected',1300,past,[['collected',past],['collected',start]]);
 await order('cash','ready',800,start);
 await order('cash','new',500,start);
 await order('cash','cancelled',100,start);
 await order('cash','new',500,'2026-11-02T18:00:00Z');
 await order('cash','new',500,end);
 await order('click','accepted',1600,past,[['verify',start],['verify',start]],'verified');
 await order('click','accepted',1700,start,[['receipt',start]],'review');
 await order('click','collected',1900,start,[['verify',end]],'verified');

 const counts=await beforeCounts();
 const expected={orders_created:'7',orders_new:'1',orders_accepted:'1',orders_ready:'1',orders_collected:'3',orders_cancelled:'1',
  cash_collected_orders:'2',cash_collected_uzs:'9007199254741693',click_verified_orders:'1',click_verified_uzs:'1600'};
 assert.deepEqual(await ownerDailySales(db,now),{day:'2026-11-02',totals:expected});
 for(const value of Object.values((await ownerDailySales(db,new Date('2026-11-05T02:00:00Z'))).totals))assert.equal(value,'0');

 const commands=new Map(),sent=[];
 const bot={command(name,handler){commands.set(name,handler)},telegram:{async sendDocument(...args){sent.push(args)}}};
 mountOwnerReport(bot,db,{clock:()=>now});
 const handle=commands.get('day_report');
 assert.equal(typeof handle,'function');
 const context=(id,chatId=id,type='private',lang='en')=>({from:{id,language_code:lang},chat:{id:chatId,type}});
 for(const bad of [context(employee),context(revoked),context(owner,-1000,'group'),context(owner,employee),context(901004)])await handle(bad);
 assert.equal(sent.length,0);
 await handle(context(owner));
 const [[to,file,extra]]=sent;
 assert.equal(to,owner);
 assert.equal(file.filename,'MAXFUN-2026-11-02.csv');
 assert.equal(extra.protect_content,true);
 assert.match(extra.caption,/do not mean the driver has settled/);
 const csv=file.source.toString('utf8');
 assert.doesNotMatch(csv,/PRIVATE REPORT CUSTOMER|\+998000000007|Fixture transfer destination/);
 assert.match(csv,/^\uFEFFdate,metric,label,value\r\n/);
 assert.equal(csv.trimEnd().split('\r\n').length,1+Object.keys(expected).length);
 for(const [metric,value] of Object.entries(expected))assert.match(csv,new RegExp(','+metric+',"[^"]+",'+value+'\r\n'));
 await handle(context(owner,owner,'private','ru'));
 await handle(context(owner,owner,'private','uz'));
 assert.match(sent[1][1].source.toString('utf8'),/показатель/);
 assert.match(sent[2][1].source.toString('utf8'),/ko‘rsatkich/);
 assert.deepEqual(await beforeCounts(),counts);
});
