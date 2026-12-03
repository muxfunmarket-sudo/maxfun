import {randomUUID} from 'node:crypto';
import {activeTelegramStaff} from './staff-auth.js';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isPrivate=c=>c.chat?.type==='private'&&String(c.chat.id)===String(c.from?.id)&&/^[1-9][0-9]{0,15}$/.test(String(c.from?.id));
const choose=(c,uz,ru)=>String(c.from?.language_code||'').startsWith('ru')?ru:uz;
const tidy=(v,n=100)=>Array.from(String(v??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim()).slice(0,n).join('');
const opts=rows=>({reply_markup:{inline_keyboard:rows}});
const promoCaption=(kind,offer)=>[kind==='promotion'?'MAXFUN · Aksiya / Акция':'MAXFUN · To‘plam / Набор',tidy(offer.title)].join('\n');
const selectOffer=(result,type,id)=>(type==='promotion'?result.promotions:result.bundles).find(o=>o.id===id);
const marketingKeyboard=url=>opts([[{text:'Ko‘rish / Смотреть',web_app:{url}}],[{text:'Obunani bekor qilish / Отписаться',callback_data:'offers:off'}]]);
const acceptable=c=>!!c?.title&&uuid.test(c.id);

export async function setOfferConsent(db,id,enabled){
 await db.transaction(async tx=>{
  await tx.query('INSERT INTO telegram_customers(id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  await tx.query(`INSERT INTO telegram_offer_preferences(telegram_id,enabled,consent_id) VALUES ($1,$2,$3)
    ON CONFLICT(telegram_id) DO UPDATE SET enabled=EXCLUDED.enabled,consent_id=EXCLUDED.consent_id,changed_at=now()
    WHERE telegram_offer_preferences.enabled<>EXCLUDED.enabled`,[id,enabled,randomUUID()]);
 });
}

export async function runMarketingBatch(db,telegram,loadOffers,{limit=3}={}){
 const candidates=(await db.query(`SELECT d.campaign_id,d.telegram_id,c.offer_type,c.offer_id,c.promotional_text,c.public_url
  FROM telegram_offer_deliveries d JOIN telegram_offer_campaigns c ON c.id=d.campaign_id
  WHERE d.state='pending' AND c.confirmed_at IS NOT NULL AND c.expires_at>now() AND (c.scheduled_at IS NULL OR c.scheduled_at<=now())
  ORDER BY c.confirmed_at,d.telegram_id LIMIT $1`,[limit])).rows;
 if(!candidates.length)return 0;
 const current=await loadOffers(db);
 for(const row of candidates){
  const offer=selectOffer(current,row.offer_type,row.offer_id);
  if(!acceptable(offer)||promoCaption(row.offer_type,offer)!==row.promotional_text){
   await db.query(`UPDATE telegram_offer_deliveries SET state='skipped',finished_at=now() WHERE campaign_id=$1 AND state='pending'`,[row.campaign_id]);
   continue;
  }
  // Commit the unique attempt before invoking Telegram. If the process crashes or the
  // response is lost after Telegram accepts, never resend the same campaign/recipient.
  const claim=(await db.query(`UPDATE telegram_offer_deliveries d SET state='attempted',attempted_at=now()
   FROM telegram_offer_campaigns c,telegram_offer_preferences p,employees e,staff_telegram_links l
   WHERE d.campaign_id=$1 AND d.telegram_id=$2 AND d.state='pending' AND c.id=d.campaign_id
     AND c.confirmed_at IS NOT NULL AND c.expires_at>now() AND (c.scheduled_at IS NULL OR c.scheduled_at<=now())
     AND p.telegram_id=d.telegram_id AND p.enabled AND p.consent_id=d.consent_id
     AND e.id=c.owner_id AND e.active AND e.role='owner' AND l.employee_id=e.id AND l.telegram_id=c.owner_telegram_id
   RETURNING d.telegram_id`,[row.campaign_id,row.telegram_id])).rows[0];
  if(!claim){
   await db.query("UPDATE telegram_offer_deliveries SET state='skipped',finished_at=now() WHERE campaign_id=$1 AND telegram_id=$2 AND state='pending'",[row.campaign_id,row.telegram_id]);
   continue;
  }
  let state='sent';
  try{
   await telegram.sendMessage(String(claim.telegram_id),row.promotional_text,marketingKeyboard(row.public_url));
  }catch{state='failed';}
  await db.query("UPDATE telegram_offer_deliveries SET state=$3,finished_at=now() WHERE campaign_id=$1 AND telegram_id=$2 AND state='attempted'",[row.campaign_id,row.telegram_id,state]);
 }
 return candidates.length;
}

export function mountTelegramMarketing(bot,db,{loadOffers,publicOrigin,enabled=false}){
 let url;
 try{const parsed=new URL('/?tab=offers',publicOrigin);if(parsed.protocol==='https:')url=parsed.href;}catch{}
 let working=false,timer;
 const wake=async()=>{
  if(!timer||working)return;
  working=true;
  try{await runMarketingBatch(db,bot.telegram,loadOffers);}
  catch{console.warn(JSON.stringify({event:'telegram_marketing_batch_failed'}));}
  finally{working=false;}
 };
 const start=()=>{
  if(timer||!enabled||!url)return;
  timer=setInterval(wake,1800);timer.unref();
  void wake();
 };
 const stop=()=>{clearInterval(timer);timer=undefined;};
 const safe=fn=>async ctx=>{
  if(!isPrivate(ctx))return;
  try{return await fn(ctx,String(ctx.from.id));}
  catch{
   console.warn(JSON.stringify({event:'telegram_marketing_action_failed'}));
   return ctx.reply(choose(ctx,'Aksiya bo‘limida amal bajarilmadi.','Не удалось выполнить действие с акциями.'));
  }
 };
 const openPreferences=safe(async(ctx,id)=>{
  const isOn=(await db.query('SELECT enabled FROM telegram_offer_preferences WHERE telegram_id=$1',[id])).rows[0]?.enabled;
  return ctx.reply(choose(ctx,
   isOn?'Aksiya xabarlariga obuna yoqilgan. Buyurtma xabarlari bu sozlamaga bog‘liq emas.':'Aksiya xabarlariga obuna o‘chiq. Xohlasangiz, yoqing.',
   isOn?'Вы подписаны на акции. Уведомления о заказах от этого не зависят.':'Вы не подписаны на акции. Подписку можно включить по желанию.'),
   opts([[{text:isOn?choose(ctx,'Obunani bekor qilish','Отписаться'):choose(ctx,'Aksiyalarga obuna bo‘lish','Подписаться на акции'),callback_data:isOn?'offers:off':'offers:on'}]]));
 });
 const setPreference=enabled=>safe(async(ctx,id)=>{
  await setOfferConsent(db,id,enabled);
  return ctx.reply(enabled
   ?choose(ctx,'Aksiya xabarlari yoqildi. Bekor qilish: /offers_off','Рассылки акций включены. Отписка: /offers_off')
   :choose(ctx,'Aksiya xabarlari bekor qilindi. Buyurtma xabarlari o‘zgarmaydi.','Вы отписались от акций. Уведомления о заказах не изменятся.'));
 });
 const ack=async c=>{try{await c.answerCbQuery()}catch{}};
 bot.command('offers',openPreferences);
 bot.command('offers_on',setPreference(true));
 bot.command('offers_off',setPreference(false));
 bot.action('offers:settings',async ctx=>{if(isPrivate(ctx)){await ack(ctx);return openPreferences(ctx)}});
 for(const mode of ['on','off'])bot.action('offers:'+mode,async ctx=>{if(isPrivate(ctx)){await ack(ctx);return setPreference(mode==='on')(ctx)}});
 const ownerAction=fn=>safe(async(ctx,id)=>{
  const owner=await activeTelegramStaff(db,id);
  if(owner?.role!=='owner')return;
  if(!enabled||!url)return ctx.reply(choose(ctx,'Jo‘natish hozir yoqilmagan.','Рассылка сейчас выключена.'));
  return fn(ctx,id,owner);
 });
 bot.command('broadcast',ownerAction(async ctx=>{
  const current=await loadOffers(db),items=[
   ...current.promotions.slice(0,12).map(v=>['promotion',v]),...current.bundles.slice(0,12).map(v=>['bundle',v])
  ].filter(([,v])=>acceptable(v));
  if(!items.length)return ctx.reply(choose(ctx,'Yuboriladigan faol aksiya yoki to‘plam yo‘q.','Нет активных акций или наборов для рассылки.'));
  return ctx.reply(choose(ctx,'Xabarni tayyorlash uchun faol aksiya yoki to‘plamni tanlang. Hozir hech kimga yuborilmaydi.','Выберите действующую акцию или набор для черновика. Сейчас сообщение никому не отправится.'),
   opts(items.map(([type,v])=>[{text:tidy(v.title,52),callback_data:'offers:pick:'+type+':'+v.id}])));
 }));
 bot.action(/^offers:pick:(promotion|bundle):([0-9a-f-]{36})$/,ownerAction(async(ctx,id,owner)=>{
  await ack(ctx);
  const [,type,offerId]=ctx.match;
  if(!uuid.test(offerId))return;
  const offer=selectOffer(await loadOffers(db),type,offerId);
  if(!acceptable(offer))return ctx.reply(choose(ctx,'Aksiya endi faol emas.','Акция больше не действует.'));
  const campaign=randomUUID(),caption=promoCaption(type,offer);
  await db.query(`INSERT INTO telegram_offer_campaigns(id,owner_id,owner_telegram_id,offer_type,offer_id,promotional_text,public_url,expires_at)
   VALUES($1,$2,$3,$4,$5,$6,$7,now()+interval '10 minutes')`,[campaign,owner.id,id,type,offerId,caption,url]);
  const {count}=(await db.query('SELECT count(*) FROM telegram_offer_preferences WHERE enabled')).rows[0];
  return ctx.reply([choose(ctx,'Xabar ko‘rinishi','Предпросмотр'),caption,url,
   choose(ctx,'Hozir obuna bo‘lganlar: ','Сейчас подписано: ')+count,
   choose(ctx,'10 daqiqa ichida tasdiqlasangiz, faqat obunachilarga yuboriladi.','Подтвердите в течение 10 минут. Сообщение получат только подписчики.')].join('\n'),
   {...opts([[{text:choose(ctx,'10:00 Toshkent · rejalash','Назначить на 10:00 Ташкента'),callback_data:'offers:plan:'+campaign}],[{text:choose(ctx,'Hozir yuborish','Отправить сейчас'),callback_data:'offers:send:'+campaign}]]),link_preview_options:{is_disabled:true},protect_content:true});
 }));
 bot.action(/^offers:(send|plan):([0-9a-f-]{36})$/,ownerAction(async(ctx,id,owner)=>{
  await ack(ctx);
  if(!uuid.test(ctx.match[2]))return;
  const scheduled=ctx.match[1]==='plan';
  const queued=await db.transaction(async tx=>{
   const c=(await tx.query(`SELECT c.* FROM telegram_offer_campaigns c JOIN employees e ON e.id=c.owner_id JOIN staff_telegram_links l ON l.employee_id=e.id
    WHERE c.id=$1 AND c.owner_id=$2 AND c.owner_telegram_id=$3 AND l.telegram_id=$3 AND e.role='owner' AND e.active
     AND c.expires_at>now() AND c.confirmed_at IS NULL FOR UPDATE OF c,e`,[ctx.match[2],owner.id,id])).rows[0];
   if(!c)return null;
   const offer=selectOffer(await loadOffers(tx),c.offer_type,c.offer_id);
   if(!acceptable(offer)||promoCaption(c.offer_type,offer)!==c.promotional_text)return null;
   if(scheduled){
    // One approved offer per morning across all owners and worker replicas.
    await tx.query('SELECT pg_advisory_xact_lock(610058)');
    const slot=(await tx.query(`SELECT ((local_day+CASE WHEN local_time>=time '10:00' THEN 1 ELSE 0 END)+time '10:00') AT TIME ZONE 'Asia/Tashkent' AS at FROM (SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date AS local_day,(now() AT TIME ZONE 'Asia/Tashkent')::time AS local_time) clock`)).rows[0].at;
    if((await tx.query('SELECT 1 FROM telegram_offer_campaigns WHERE scheduled_at=$1',[slot])).rows.length)return null;
    await tx.query("UPDATE telegram_offer_campaigns SET confirmed_at=now(),scheduled_at=$2,expires_at=$2::timestamptz+interval '30 minutes' WHERE id=$1",[c.id,slot]);
   }else await tx.query("UPDATE telegram_offer_campaigns SET confirmed_at=now(),expires_at=now()+interval '12 hours' WHERE id=$1",[c.id]);
   return (await tx.query(`INSERT INTO telegram_offer_deliveries(campaign_id,telegram_id,consent_id)
    SELECT $1,telegram_id,consent_id FROM telegram_offer_preferences WHERE enabled AND changed_at<=now()
    RETURNING telegram_id`,[c.id])).rows.length;
  });
  void wake();
  return ctx.reply(queued===null
   ?choose(ctx,'Xabar avval tasdiqlangan, eskirgan yoki aksiya o‘zgargan. /broadcast orqali yangisini tayyorlang.','Рассылка уже подтверждена, истекла или акция изменилась. Создайте новую командой /broadcast.')
   :scheduled?choose(ctx,'Toshkent vaqti bilan keyingi 10:00 ga rejalandi. Obunachilar: ','Запланировано на ближайшие 10:00 Ташкента. Подписчиков: ')+queued
   :choose(ctx,'Jo‘natish navbatidagi obunachilar: ','Подписчиков в очереди: ')+queued);
 }));
 return {start,stop,settingsButton:c=>({text:choose(c,'Aksiya xabarlari','Уведомления об акциях'),callback_data:'offers:settings'})};
}
