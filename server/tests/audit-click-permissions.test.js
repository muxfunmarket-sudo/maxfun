import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import {mountEmployees,permit} from '../staff.js';
import {appointTelegramEmployee} from '../staff-auth.js';
import {mountPayments} from '../payments.js';

test('only a specifically granted employee gains payments and no additional role permissions',()=>{
 const granted={session:{role:'employee',can_verify_payments:true}};
 assert.doesNotThrow(()=>permit(granted,'payments'));
 assert.throws(()=>permit({session:{role:'employee'}},'payments'),{code:'forbidden'});
 assert.throws(()=>permit(granted,'employees'),{code:'forbidden'});
 assert.throws(()=>permit(granted,'catalog'),{code:'forbidden'});
 for(const role of ['owner','cashier'])assert.doesNotThrow(()=>permit({session:{role}},'payments'));
 for(const role of ['operator','catalog'])assert.throws(()=>permit({session:{role,can_verify_payments:true}},'payments'),{code:'forbidden'});
});

test('owner grants/revokes CLICK with confirmation and audit; migration preserves populated records',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 const readFileSQL=name=>readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8');
 for(const file of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','005_android_link.sql','012_staff_dispatch.sql','017_staff_telegram_auth.sql']){
  await db.exec(await readFileSQL(file));
 }
 const owner=randomUUID(),cashier=randomUUID(),product=randomUUID(),a=randomUUID(),b=randomUUID(),actor=randomUUID();
 await db.query("INSERT INTO employees(id,username,password_hash,role) VALUES($1,'fixture-owner','fixture','owner'),($2,'fixture-cashier','fixture','cashier')",[owner,cashier]);
 await db.query("INSERT INTO sessions(digest,staff,expires) VALUES($1,true,now()+interval '1 day')",[actor]);
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,'QA','Sinov','Тест',2500,1)",[product]);
 for(const id of [a,b]){
  await db.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status,payment_method) VALUES($1,$2,$3,'fixture','Fixture','+998000000001',2500,'accepted','click')",[id,actor,randomUUID()]);
  await db.query("INSERT INTO order_items(order_id,product_id,name,quantity,price) VALUES($1,$2,'QA',1,2500)",[id,product]);
  await db.query("INSERT INTO payments(order_id,status,amount) VALUES($1,'review',2500)",[id]);
 }
 const {id:member}=await appointTelegramEmployee(db,owner,'770000009');
 const counts=async()=>(await db.query("SELECT (SELECT count(*) FROM orders)::int AS orders,(SELECT count(*) FROM order_items)::int AS order_items,(SELECT count(*) FROM payments)::int AS payments,(SELECT count(*) FROM products)::int AS products")).rows[0];
 const before=await counts();
 assert.deepEqual(before,{orders:2,order_items:2,payments:2,products:1});
 const migration=await readFileSQL('040_employee_click_verification.sql');
 await db.exec(migration);
 await db.exec(migration);
 assert.deepEqual(await counts(),before);

 const api=express();
 api.use(express.json());
 api.use(async(req,_res,next)=>{
  req.actor=actor;
  const id=req.get('x-fixture-employee');
  if(id)req.session=(await db.query("SELECT id AS employee_id,role,can_verify_payments,true AS staff FROM employees WHERE id=$1 AND active",[id])).rows[0];
  next();
 });
 mountEmployees(api,db);mountPayments(api,db);
 api.use((err,_req,res,_next)=>res.status(err.status||400).json({error:err.code||'invalid'}));
 const http=api.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>http.close(resolve)));
 await once(http,'listening');
 const req=(path,id,body)=>fetch('http://127.0.0.1:'+http.address().port+path,{
  method:body===undefined?'GET':'POST',headers:{'x-fixture-employee':id,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)
 });
 const grant=(target,caller,body)=>req('/staff/employees/'+target+'/click-verification',caller,body);
 const payments=(id)=>req('/staff/payments',id);
 const reject=()=>req('/orders/'+a+'/payment/reject',member,{key:randomUUID(),reason:'Fixture did not arrive'});
 const verify=()=>req('/orders/'+b+'/payment/verify',member,{key:randomUUID(),reference:'FIXTURE-'+randomUUID(),amount:2500,funds_received:true});
 assert.equal((await (await req('/staff/me',member)).json()).can_verify_payments,false);
 assert.equal((await payments(member)).status,403);
 assert.equal((await reject()).status,403);
 assert.equal((await verify()).status,403);
 assert.equal((await payments(cashier)).status,200);
 assert.equal((await grant(member,member,{enabled:true,confirm:true})).status,403);
 assert.equal((await grant(member,cashier,{enabled:true,confirm:true})).status,403);
 assert.equal((await grant(member,owner,{enabled:true})).status,400);
 assert.equal((await grant(member,owner,{enabled:'yes',confirm:true})).status,400);
 assert.equal((await grant(cashier,owner,{enabled:true,confirm:true})).status,409);
 assert.equal((await grant(owner,owner,{enabled:true,confirm:true})).status,409);
 assert.equal((await grant(member,owner,{enabled:true,confirm:true})).status,200);
 assert.equal((await grant(member,owner,{enabled:true,confirm:true})).status,200);
 assert.equal((await (await req('/staff/me',member)).json()).can_verify_payments,true);
 assert.equal((await req('/staff/employees',member)).status,403);
 assert.equal((await payments(member)).status,200);
 assert.equal((await reject()).status,200);
 assert.equal((await verify()).status,200);
 assert.equal((await grant(member,owner,{enabled:false,confirm:true})).status,200);
 assert.equal((await payments(member)).status,403);
 assert.equal((await grant(member,owner,{enabled:true,confirm:true})).status,200);
 assert.equal((await req('/staff/employees/'+member+'/revoke',owner,{confirm:true})).status,200);
 assert.equal((await grant(member,owner,{enabled:true,confirm:true})).status,409);
 assert.equal((await appointTelegramEmployee(db,owner,'770000009')).id,member);
 assert.equal((await payments(member)).status,403);
 const events=(await db.query("SELECT action FROM employee_events WHERE actor=$1 AND employee_id=$2 AND action LIKE 'click_verification_%' ORDER BY id",[owner,member])).rows.map(e=>e.action);
 assert.deepEqual(events,['click_verification_grant','click_verification_revoke','click_verification_grant','click_verification_revoke']);
 assert.deepEqual(await counts(),before);
});
