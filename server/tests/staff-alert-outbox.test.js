import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {deliverOneStaffAlert,retryableStaffAlert} from '../staff-alert-outbox.js';

test('committed order alerts retry failed recipients across workers, without replaying earlier deliveries',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 const base=new URL('../../database/migrations/',import.meta.url);
 await db.exec(await readFile(new URL('001_core.sql',base),'utf8'));
 await db.query("INSERT INTO sessions(digest,expires) VALUES ('qa',now()+interval '1 day')");
 const create=(tx,id,state='new')=>tx.query("INSERT INTO orders(id,customer,request_key,fingerprint,name,phone,total,status) VALUES ($1,'qa',$2,'fp','QA','+998000000000',6000,$3)",[id,randomUUID(),state]);
 await create(db,randomUUID()); // historical orders must not create fresh notifications
 await db.exec(await readFile(new URL('021_staff_order_alerts.sql',base),'utf8'));
 const count=async()=>Number((await db.query('SELECT count(*) FROM staff_order_alerts')).rows[0].count);
 assert.equal(await count(),0);
 await assert.rejects(db.transaction(async tx=>{await create(tx,randomUUID());throw Error('rollback')}));
 assert.equal(await count(),0);
 await create(db,randomUUID(),'cancelled');
 assert.equal(await count(),0);
 const id=randomUUID();
 await create(db,id);
 assert.equal(await count(),1);
 const sent=[];
 let release,entered;
 const gate=new Promise(r=>{release=r}),started=new Promise(r=>{entered=r});
 const first=deliverOneStaffAlert(db,async(order,ledger)=>{
  assert.equal(order,id);
  assert.equal(await ledger.alreadySent('123'),false);
  entered();await gate;
  sent.push('123');await ledger.markSent('123');
  throw Error('retryable network');
 });
 await started;
 assert.equal(await deliverOneStaffAlert(db,()=>assert.fail('concurrent lease')),false);
 release();await first;
 assert.equal(await deliverOneStaffAlert(db,()=>assert.fail('retry before backoff')),false);
 await db.query('UPDATE staff_order_alerts SET next_attempt_at=now() WHERE order_id=$1',[id]);
 assert.equal(await deliverOneStaffAlert(db,async(order,ledger)=>{
  assert.equal(order,id);
  for(const chat of ['123','456']){
   if(await ledger.alreadySent(chat))continue;
   sent.push(chat);await ledger.markSent(chat);
  }
 }),true);
 assert.deepEqual(sent,['123','456']);
 assert.equal(await deliverOneStaffAlert(db,()=>assert.fail('finished order')),false);
 const old=randomUUID();await create(db,old);
 await db.query("UPDATE staff_order_alerts SET created_at=now()-interval '2 days' WHERE order_id=$1",[old]);
 assert.equal(await deliverOneStaffAlert(db,()=>assert.fail('old alert')),true);
 assert.equal(retryableStaffAlert({response:{error_code:403}}),false);
 assert.equal(retryableStaffAlert({response:{error_code:429}}),true);
});
