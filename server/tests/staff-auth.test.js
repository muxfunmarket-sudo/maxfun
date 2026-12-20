import assert from 'node:assert/strict';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import {activeTelegramStaff,appointTelegramEmployee,mountStaffAuth,revokeTelegramEmployee} from '../staff-auth.js';
import {bootstrap,permit} from '../staff.js';
import {verifyInitData} from '../telegram.js';

test('staff email-free appointments require owner, signed Telegram and active linked identity',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','012_staff_dispatch.sql','017_staff_telegram_auth.sql','040_employee_click_verification.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
 }
 const owner=randomUUID(),member=randomUUID();
 await db.query("INSERT INTO employees(id,username,password_hash,role) VALUES($1,'owner','test','owner'),($2,'legacy','test','operator')",[owner,member]);
 const initialOwner=process.env.OWNER_TELEGRAM_ID;
 try {
  process.env.OWNER_TELEGRAM_ID='100';await bootstrap(db);
  process.env.OWNER_TELEGRAM_ID='199';await bootstrap(db);
 } finally { if(initialOwner===undefined)delete process.env.OWNER_TELEGRAM_ID;else process.env.OWNER_TELEGRAM_ID=initialOwner }
 assert.equal((await activeTelegramStaff(db,100)).id,owner);
 assert.equal(await activeTelegramStaff(db,199),null);
 await db.query('INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,101)',[member]);
 assert.equal(await activeTelegramStaff(db,101),null);
 await assert.rejects(appointTelegramEmployee(db,member,101),{code:'forbidden'});
 await assert.rejects(appointTelegramEmployee(db,owner,200,666),{code:'forbidden'});
 await assert.rejects(appointTelegramEmployee(db,owner,100),{code:'owner_protected'});
 assert.equal((await appointTelegramEmployee(db,owner,101,100)).id,member);
 assert.equal((await activeTelegramStaff(db,101)).role,'employee');
 assert.doesNotThrow(()=>permit({session:{role:'employee'}},'orders'));
 assert.doesNotThrow(()=>permit({session:{role:'employee'}},'catalog.create'));
 for(const grant of ['employees','payments','catalog'])assert.throws(()=>permit({session:{role:'employee'}},grant),{code:'forbidden'});
 const prod=process.env.BOT_TOKEN,token='qa:'+randomBytes(32).toString('hex'),hash=value=>createHash('sha256').update(value).digest('hex');
 process.env.BOT_TOKEN=token;
 t.after(()=>{if(prod===undefined)delete process.env.BOT_TOKEN;else process.env.BOT_TOKEN=prod});
 const phone='+998000000003',bearer=randomBytes(32).toString('hex');
 await db.query('INSERT INTO telegram_customers(id,phone) VALUES(101,$1)',[phone]);
 await db.query("INSERT INTO sessions(digest,telegram_id,android_client,expires) VALUES($1,101,true,now()+interval '1 day')",[hash(bearer)]);
 const app=express();
 app.use(express.json());
 app.use(async(req,res,next)=>{
  const a=req.get('authorization');
  if(a){
   req.actor=hash(a.slice(7));
   req.session=(await db.query('SELECT * FROM sessions WHERE digest=$1 AND expires>now()',[req.actor])).rows[0];
  }
  next();
 });
 mountStaffAuth(app,db,null,verifyInitData);
 app.use((err,req,res,next)=>res.status(err.status||400).json({error:err.code||'invalid'}));
 const listening=app.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>listening.close(resolve)));
 await once(listening,'listening');
 const req=(path,body,auth)=>fetch(`http://127.0.0.1:${listening.address().port}/auth/staff/${path}`,{
  method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},body:JSON.stringify(body)
 });
 const sign=(id,date=Math.floor(Date.now()/1000),key=token)=>{
  const input=new URLSearchParams({auth_date:String(date),user:JSON.stringify({id})});
  const secret=createHmac('sha256','WebAppData').update(key).digest();
  input.set('hash',createHmac('sha256',secret).update([...input].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  return input.toString();
 };
 assert.equal((await req('telegram',{initData:sign(998)})).status,403);
 assert.equal((await req('telegram',{initData:sign(101,undefined,'wrong') } )).status,401);
 assert.equal((await req('telegram',{initData:sign(101,1)})).status,401);
 const employee=await req('telegram',{initData:sign(101)});
 assert.deepEqual(await employee.json(),{role:'employee'});
 assert.match(employee.headers.get('set-cookie'),/HttpOnly/);
 assert.match(employee.headers.get('set-cookie'),/^maxfun_staff=/);
 assert.equal((await req('android',{})).status,401);
 assert.equal((await req('android',{},randomBytes(32).toString('hex'))).status,401);
 const staff=await (await req('android',{},bearer)).json();
 assert.equal(staff.role,'employee');
 const row=(await db.query('SELECT staff,employee_id,android_client FROM sessions WHERE digest=$1',[hash(staff.token)])).rows[0];
 assert.deepEqual(row,{staff:true,employee_id:member,android_client:true});
 assert.equal((await db.query('SELECT staff FROM sessions WHERE digest=$1',[hash(bearer)])).rows[0].staff,false);
 await assert.rejects(revokeTelegramEmployee(db,owner,100),{code:'inactive_or_owner'});
 await revokeTelegramEmployee(db,owner,101,100);
 assert.equal((await req('android',{},bearer)).status,403);
 assert.equal((await req('telegram',{initData:sign(101)})).status,403);
 assert.equal((await db.query('SELECT 1 FROM sessions WHERE employee_id=$1 AND expires>now()',[member])).rows.length,0);
 assert.equal((await appointTelegramEmployee(db,owner,101)).id,member);
 assert.equal((await db.query('SELECT 1 FROM sessions WHERE employee_id=$1 AND expires>now()',[member])).rows.length,0);
});
