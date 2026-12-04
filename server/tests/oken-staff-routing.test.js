import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mountTelegramStaff} from '../staff-dispatch.js';

test('staff-bot subscribers receive new orders directly, not from the customer bot',async()=>{
 const id=randomUUID(),calls=[];
 const group='-870033';
 const prior=process.env.MAXFUN_STAFF_CHAT_ID;
 process.env.MAXFUN_STAFF_CHAT_ID=group;
 try{
  const errors=code=>Object.assign(Error('Synthetic Telegram error'),{response:{error_code:code}});
  const db={async query(sql,values){
   if(sql.includes('SELECT total FROM orders'))return {rows:[{total:5000}]};
   if(sql.includes('ORDER BY l.telegram_id'))return {rows:[{telegram_id:'51'},{telegram_id:'52'},{telegram_id:'53'}]};
   if(sql.includes('WHERE l.telegram_id=$1'))return {rows:values[0]==='53'?[]:[{id:randomUUID(),role:'employee',active:true}]};
   throw Error('Unexpected synthetic query: '+sql);
  }};
  const bot={command(){},action(){},telegram:{
   async getChat(){return {id:Number(group),username:'synthetic_public',type:'supergroup'}},
   async sendMessage(to,text,extras){calls.push(['customer',to,text,extras])}
  }};
  let failure=403;
  const staffTransport={async sendMessage(to,text,extras){
   calls.push(['staff',to,text,extras]);if(to==='52'&&failure)throw errors(failure);
  }};
  const staff=mountTelegramStaff(bot,db,{getStaffTelegram:()=>staffTransport});
  const receipts=new Set(),ledger={alreadySent:async id=>receipts.has(id),markSent:async id=>receipts.add(id)};
  assert.equal(await staff.notifyNewOrder(id,ledger),true);
  assert.deepEqual(calls.map(x=>x.slice(0,2)),[['staff','51'],['staff','52'],['customer','52']]);
  assert.match(calls[0][3].reply_markup.inline_keyboard[0][0].callback_data,/^staff-claim:/);
  assert.equal(calls[2][3].reply_markup.inline_keyboard[0][0].callback_data,'staff:orders');
  assert.ok(calls.every(x=>x[3].protect_content&&!x[2].includes('+998')));
  await staff.notifyNewOrder(id,ledger);assert.equal(calls.length,3);
  calls.length=0;failure=429;receipts.clear();
  await assert.rejects(staff.notifyNewOrder(id,ledger));
  assert.deepEqual(calls.map(x=>x.slice(0,2)),[['staff','51'],['staff','52']]);
  assert.ok(!receipts.has('52')); assert.ok(receipts.has('51'));
 }finally{ if(prior===undefined)delete process.env.MAXFUN_STAFF_CHAT_ID;else process.env.MAXFUN_STAFF_CHAT_ID=prior }
});
