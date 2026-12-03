import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {mountTelegramMarketing,runMarketingBatch,setOfferConsent} from '../telegram-marketing.js';

test('only a linked owner can preview and approve; persisted subscriber delivery attempts never duplicate',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 for(const f of ['001_core.sql','002_telegram.sql','003_staff_payments.sql','012_staff_dispatch.sql','025_telegram_marketing.sql','028_offer_schedule.sql']){
  await db.exec(await readFile(new URL('../../database/migrations/'+f,import.meta.url),'utf8'));
 }
 const owner=randomUUID();
 await db.query("INSERT INTO employees(id,username,password_hash,role,active) VALUES($1,'test_owner','placeholder','owner',true)",[owner]);
 await db.query("INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,71)",[owner]);
 const promo={id:randomUUID(),title:'Synthetic active promotion'};
 let active=true;
 const loadOffers=async()=>({promotions:active?[promo]:[],bundles:[]});
 const commands=new Map(),actions=new Map(),sent=[],replies=[];
 const telegram={sendMessage:async(...args)=>{sent.push(args);if(args[0]==='94')throw Error('ambiguous synthetic timeout');}};
 mountTelegramMarketing({telegram,command:(n,h)=>commands.set(n,h),action:(n,h)=>actions.set(n,h)},db,{loadOffers,publicOrigin:'https://store.example',enabled:true});
 const context=(id,type='private')=>({from:{id},chat:{id,type},reply:async(...args)=>replies.push(args),answerCbQuery:async()=>{}});
 function callback(id,value,type){
  for(const [p,h] of actions){
   const match=p===value?[]:p instanceof RegExp?p.exec(value):null;
   if(match)return h({...context(id,type),match});
  }
  throw new Error('test callback could not be matched');
 }
 const button=()=>replies.at(-1)[1].reply_markup.inline_keyboard[0][0].callback_data;
 await commands.get('offers_on')(context(91));
 await commands.get('offers_on')(context(92));
 await commands.get('offers_on')(context(93,'group'));
 await commands.get('offers_on')(context(94));
 const count=async table=>Number((await db.query('SELECT count(*) FROM '+table)).rows[0].count);
 assert.equal(await count('telegram_offer_preferences'),3);
 const before=replies.length;
 await commands.get('broadcast')(context(72));
 await commands.get('broadcast')(context(71,'group'));
 assert.equal(replies.length,before);
 await commands.get('broadcast')(context(71));
 const select=button();
 assert.ok(Buffer.byteLength(select)<=64);
 await callback(71,select);
 const plan=button();
 const confirm=plan.replace("offers:plan:","offers:send:");
 assert.match(replies.at(-1)[0],/Synthetic active promotion/);
 assert.equal(await count('telegram_offer_deliveries'),0);
 await callback(72,confirm);
 assert.equal(await count('telegram_offer_deliveries'),0);
 await Promise.all([callback(71,confirm),callback(71,confirm)]);
 assert.equal(await count('telegram_offer_deliveries'),3);
 assert.equal(sent.length,0);
 await commands.get('offers_off')(context(92));
 await commands.get('offers_on')(context(92)); // This is new consent, not consent to this old campaign.
 await Promise.all([runMarketingBatch(db,telegram,loadOffers),runMarketingBatch(db,telegram,loadOffers)]);
 assert.deepEqual(sent.map(s=>s[0]).sort(),['91','94']);
 assert.match(sent[0][1],/Synthetic active promotion/);
 assert.equal(sent[0][2].reply_markup.inline_keyboard[0][0].web_app.url,'https://store.example/?tab=offers');
 assert.equal(sent[0][2].reply_markup.inline_keyboard[1][0].callback_data,'offers:off');
 assert.equal(await runMarketingBatch(db,telegram,loadOffers),0);
 const states=(await db.query('SELECT telegram_id,state FROM telegram_offer_deliveries ORDER BY telegram_id')).rows;
 assert.deepEqual(states.map(s=>s.state),['sent','skipped','failed']);
 await callback(71,select);
 const timed=button();
 await callback(71,timed);
 const scheduled=(await db.query("SELECT id,to_char(scheduled_at AT TIME ZONE 'Asia/Tashkent','HH24:MI') AS hour FROM telegram_offer_campaigns WHERE scheduled_at IS NOT NULL")).rows;
 assert.equal(scheduled.length,1);assert.equal(scheduled[0].hour,'10:00');
 assert.equal(await runMarketingBatch(db,telegram,loadOffers),0);
 await callback(71,select);
 await callback(71,button());
 assert.equal(await count('telegram_offer_deliveries'),6);
 await commands.get('offers_off')(context(91));
 await db.query("UPDATE telegram_offer_campaigns SET scheduled_at=now()-interval '1 minute' WHERE id=$1",[scheduled[0].id]);
 await Promise.all([runMarketingBatch(db,telegram,loadOffers),runMarketingBatch(db,telegram,loadOffers)]);
 assert.equal(sent.filter(s=>s[0]==='91').length,1);
 assert.equal(sent.filter(s=>s[0]==='92').length,1);
 await callback(71,select);
 const expired=button();
 active=false;
 await callback(71,expired);
 assert.equal(await count('telegram_offer_deliveries'),6);
 // Approval is insufficient if the published offer disappears before the morning slot.
 active=true;await callback(71,select);await callback(71,button());
 await db.query("UPDATE telegram_offer_campaigns SET scheduled_at=now()-interval '2 minutes' WHERE scheduled_at>now()");
 active=false;const beforeSkip=sent.length;
 await runMarketingBatch(db,telegram,loadOffers);assert.equal(sent.length,beforeSkip);
 await setOfferConsent(db,'91',false);
 assert.equal((await db.query('SELECT enabled FROM telegram_offer_preferences WHERE telegram_id=91')).rows[0].enabled,false);
});
