import {startCancellationNotices} from './customer-cancel.js';
import {sendPrivateTelegramNotice} from './order-notification-worker.js';
import {startCustomerOrderNotices} from './customer-order-notices.js';
import {startStaffOrderReminders} from './staff-order-reminders.js';
import {getStoreLocation} from './store-location.js';
import {initializeTelegramBot,mountDedicatedStaffBot} from './telegram-staff-bot.js';
import {mountTelegramMarketing} from './telegram-marketing.js';
import {listPublicOffers} from './catalog-offers.js';
import {saveTelegramCustomer} from './telegram-profile.js';
import {startStaffAlertWorker} from './staff-alert-outbox.js';
import {mountTelegramShop} from './telegram-shop.js';
import {mountTelegramStaff} from './staff-dispatch.js';
import {mountTelegramDeliveryLive} from './delivery-live.js';
import {resolveDriverQr} from './driver-qr.js';
import {driverFeed} from './delivery.js';
import {taxiOffer,taxiAssigned} from './telegram-delivery.js';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {telegramWebhook,startTelegramUpdateSweep} from './telegram-webhook.js';
import {Telegraf} from 'telegraf';
import {approveAndroidLink,bindAndroidLink,ownPhone} from './android-link.js';
import {mountTelegramDelivery} from './telegram-delivery.js';
export function verifyInitDataUser(raw,token,now=Math.floor(Date.now()/1000)){
 if(typeof raw!=='string'||raw.length>10000||!token)return null;
 const params=new URLSearchParams(raw);
 if(new Set(params.keys()).size!==[...params].length)return null;
 const hash=params.get('hash')||'';
 if(!/^[a-f0-9]{64}$/.test(hash))return null;
 params.delete('hash');params.sort();
 const data=[...params].map(([k,v])=>k+'='+v).join('\n');
 const secret=createHmac('sha256','WebAppData').update(token).digest();
 const expected=createHmac('sha256',secret).update(data).digest();
 if(!timingSafeEqual(expected,Buffer.from(hash,'hex')))return null;
 const timestamp=Number(params.get('auth_date'));
 if(!Number.isInteger(timestamp)||timestamp>now+30||timestamp<now-300)return null;
 try{const user=JSON.parse(params.get('user'));return Number.isSafeInteger(user?.id)&&user.id>0?user:null}catch{return null}
}
export function verifyInitData(raw,token,now){
 const user=verifyInitDataUser(raw,token,now);
 return user?String(user.id):null;
}
export function mountTelegram(api,db,session,{
 token=process.env.BOT_TOKEN,secret=process.env.TELEGRAM_WEBHOOK_SECRET,url=process.env.PUBLIC_BASE_URL,
 staffToken=process.env.STAFF_BOT_TOKEN,register=process.env.NODE_ENV==='production'&&process.env.TELEGRAM_REGISTER_WEBHOOK==='1',
 marketingEnabled=process.env.TELEGRAM_MARKETING_ENABLED==='1',
 makeBot=value=>new Telegraf(value),makeStaffBot
}={}){
 api.post('/auth/telegram',async(req,res)=>{
 const user=verifyInitDataUser(req.body.initData,token);
 if(!user)return res.status(401).json({error:'telegram_auth_failed'});
 await saveTelegramCustomer(db,user);
 await session(res,false,String(user.id));res.json({ok:true});
 });
 const apkUrl=/^https:\/\/github\.com\/muxfunmarket-sudo\/maxfun\/releases\/download\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.apk$/.test(process.env.MAXFUN_APK_URL||'')?process.env.MAXFUN_APK_URL:null;
 const staffBotUsername=mountDedicatedStaffBot(api,db,{
  token:staffToken,customerToken:token,sharedSecret:secret,publicOrigin:url,register,makeBot:makeStaffBot
 });
 let registeredBot=null,groupState='checking',groupTimer,startup;
 api.get('/telegram/status',(_req,res)=>{
 res.set('Cache-Control','no-store');
 res.json({
  ready:!!registeredBot,webhook_registered:startup?.getWebhookRegistered()??false,
  staff_webhook_registered:staffBotUsername.getWebhookRegistered?.()??false,
  ...(registeredBot?{bot:registeredBot,staff_group:groupState,staff_bot:staffBotUsername(),...(apkUrl?{apk:apkUrl}:{})}:{})
 });
 });
 if(!token||!secret||!url?.startsWith('https://'))return {stopAlerts:()=>staffBotUsername.stop?.()};
 const bot=makeBot(token);
 const marketing=mountTelegramMarketing(bot,db,{loadOffers:listPublicOffers,publicOrigin:url,enabled:marketingEnabled});
 const delivery=mountTelegramDelivery(bot,db);
 const staff=mountTelegramStaff(bot,db,{getStaffTelegram:()=>staffBotUsername.getTelegram?.()});
 let alertWorker,reminders,customerNotices,cancelNotices;
 const wakeAlerts=()=>alertWorker?.wake();
 const stopLiveSweep=mountTelegramDeliveryLive(bot,db);
 mountTelegramShop(bot,db,{onOrder:wakeAlerts});
 const isPrivate=ctx=>ctx.chat?.type==='private'&&ctx.chat.id===ctx.from?.id;
 const ru=ctx=>ctx.from?.language_code==='ru';
 const choose=(ctx,uz,rus)=>ru(ctx)?rus:uz;
 const welcome=async ctx=>{
  const buttons=[[{text:choose(ctx,'Do‘konni ochish','Открыть магазин'),web_app:{url}}]];
  if(apkUrl){
    buttons.push([{text:choose(ctx,'Android APK’ni yuklash','Скачать APK для Android'),url:apkUrl}]);
  }
  buttons.push([{text:choose(ctx,'Telefon raqamni tasdiqlash','Подтвердить номер телефона'),callback_data:'verify-phone'}]);
  buttons.push([{text:choose(ctx,'Bot ichida buyurtma','Заказать в боте'),callback_data:'shop:menu'}]);
  const {mapUrl}=getStoreLocation();
  if(mapUrl)buttons.push([{text:choose(ctx,'Oken Market xaritada','Oken Market на карте'),url:mapUrl}]);
  buttons.push([{text:choose(ctx,'Haydovchilar','Водителям'),callback_data:'taxi:menu'}]);
  buttons.push([marketing.settingsButton(ctx)]);
  const staffButtons=await staff.welcomeButtons(ctx),dedicated=staffBotUsername();
  if(dedicated&&staffButtons.length)buttons.push([{text:choose(ctx,'Xodimlar botini ochish','Открыть бот сотрудников'),url:'https://t.me/'+dedicated}]);
  else buttons.push(...staffButtons);
  return ctx.reply(choose(ctx,'MAXFUN · 24/7. Android ilovasiga kirish uchun uni ochib Telegram orqali ulaning.','MAXFUN · 24/7. Для входа откройте Android-приложение и подключитесь через Telegram.'),{reply_markup:{inline_keyboard:buttons}});
 };
 const requestPhone=ctx=>ctx.reply(choose(ctx,
  'MAXFUN ilovasiga ulanish uchun o‘z Telegram raqamingizni tugma orqali yuboring. Biz uni hisobingizni tasdiqlash uchun saqlaymiz.',
  'Для входа в MAXFUN отправьте свой номер Telegram кнопкой. Номер сохраняется для подтверждения аккаунта.'),
  {reply_markup:{keyboard:[[{text:choose(ctx,'Telefon raqamimni yuborish','Отправить мой номер'),request_contact:true}]],resize_keyboard:true,one_time_keyboard:true}});
 const confirmation=(ctx,link)=>ctx.reply(choose(ctx,
   'Ilovada ham '+link.confirmation+' kodi ko‘rinsa, shu qurilmani tasdiqlang. Kod mos kelmasa, tasdiqlamang.',
   'Подтвердите устройство, только если в приложении виден код '+link.confirmation+'.'),
   {reply_markup:{inline_keyboard:[[{text:choose(ctx,'Shu qurilmani tasdiqlash','Подтвердить устройство'),callback_data:'link:'+link.code}]]}});
 bot.start(async ctx=>{
  if(!isPrivate(ctx))return;
  const tg=String(ctx.from.id);
  await saveTelegramCustomer(db,ctx.from);
  if(await staff.handleStaffStart(ctx))return;
  if(/^taxi_[A-Za-z0-9_-]{32}$/.test(ctx.startPayload||'')){
   try{
    const order=await resolveDriverQr(db,ctx.startPayload.slice(5),tg);
    if(order){
     const feed=await driverFeed(db,tg);
     const assigned=feed.assigned.find(x=>x.order_id===order);
     const offer=feed.offers.find(x=>x.order_id===order);
     const card=assigned?taxiAssigned(assigned,ru(ctx)):offer?taxiOffer(offer,ru(ctx)):null;
     if(card)return ctx.reply(card.text,card.options);
    }
   }catch{/* No order, location or reason is revealed to unauthorized scanners. */}
   return ctx.reply(choose(ctx,'QR eskirgan yoki bu taxi topshirig‘iga ruxsatingiz yo‘q. /driver ni oching.','QR истёк либо доставка недоступна для вас. Откройте /driver.'));
  }
  if(!ctx.startPayload?.startsWith('app_')){
   await welcome(ctx);if(!staffBotUsername())void staff.sendWelcomeApk(ctx).catch(()=>{});return;
  }
  const link=await bindAndroidLink(db,ctx.startPayload.slice(4),tg);
  if(!link)return ctx.reply(choose(ctx,'Ulash kodi eskirgan. Ilovada qayta boshlang.','Код истёк. Начните заново в приложении.'));
  const customer=(await db.query('SELECT phone FROM telegram_customers WHERE id=$1',[tg])).rows[0];
  return customer?.phone?confirmation(ctx,link):requestPhone(ctx);
 });
 bot.command('id',ctx=>{if(isPrivate(ctx))return ctx.reply('Telegram ID: '+String(ctx.from.id))});
 bot.command('phone',ctx=>{if(isPrivate(ctx))return requestPhone(ctx)});
 bot.action('verify-phone',async ctx=>{if(!isPrivate(ctx))return;await ctx.answerCbQuery();return requestPhone(ctx)});
 bot.on('contact',async ctx=>{
  if(!isPrivate(ctx))return;
  const phone=ownPhone(ctx.from.id,ctx.message.contact);
  if(!phone)return ctx.reply(choose(ctx,'Faqat tugma orqali o‘z raqamingizni yuboring.','Отправьте свой номер через кнопку.'));
  const tg=String(ctx.from.id);
  await saveTelegramCustomer(db,ctx.from);
  await db.query('INSERT INTO telegram_customers(id,phone) VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET phone=EXCLUDED.phone',[tg,phone]);
  await ctx.reply(choose(ctx,'Telefon raqamingiz tasdiqlandi.','Номер телефона подтверждён.'),{reply_markup:{remove_keyboard:true}});
  const link=(await db.query('SELECT code,confirmation FROM android_links WHERE telegram_id=$1 AND NOT approved AND expires>now() ORDER BY expires DESC LIMIT 1',[tg])).rows[0];
  return link?confirmation(ctx,link):welcome(ctx);
 });
 bot.action(/^link:([A-Za-z0-9_-]{32})$/,async ctx=>{
  if(!isPrivate(ctx))return;
  const ok=await approveAndroidLink(db,ctx.match[1],String(ctx.from.id));
  if(ok)await saveTelegramCustomer(db,ctx.from);
  await ctx.answerCbQuery();
  return ctx.reply(ok?choose(ctx,'Ulandi. MAXFUN ilovasiga qayting.','Подключено. Вернитесь в приложение MAXFUN.'):
    choose(ctx,'Kod eskirgan yoki telefon tasdiqlanmagan.','Код истёк или номер не подтверждён.'));
 });
 bot.command('orders',async ctx=>{
 if(ctx.chat.type!=='private')return;
 const result=await db.query('SELECT o.id,o.status,o.total,d.status AS delivery_status FROM orders o JOIN sessions s ON s.digest=o.customer LEFT JOIN deliveries d ON d.order_id=o.id WHERE s.telegram_id=$1 ORDER BY o.created DESC LIMIT 10',[String(ctx.from.id)]);
 const ru=ctx.from.language_code==='ru';
 const labels={new:['Yangi','Новый'],accepted:['Qabul qilindi','Принят'],ready:['Tayyor','Готов'],collected:['Topshirildi','Выдан'],cancelled:['Bekor qilindi','Отменён']};
 const deliveryLabels={requested:['Do‘kon tekshiryapti','Магазин проверяет'],offered:['Haydovchi qidirilmoqda','Ищем водителя'],assigned:['Taxi qabul qildi','Водитель назначен'],picked_up:['Taxi do‘kondan oldi','Заказ забран'],onroad:['Yo‘lda','В пути'],delivered:['Yetkazildi','Доставлено'],cancelled:['Bekor qilindi','Отменено']};
 const body=result.rows.map(o=>'#'+o.id.slice(0,8)+' · '+(deliveryLabels[o.delivery_status]||labels[o.status])[Number(ru)]+' · '+o.total+' UZS').join('\n');
 if(!body)return ctx.reply(ru?'Заказов пока нет':'Hozircha buyurtma yo‘q');
 return ctx.reply(body,{reply_markup:{inline_keyboard:[[{text:ru?'Статус и карта водителя':'Holat va haydovchi xaritasi',web_app:{url:new URL('/?tab=orders',url).href}}]]}});
 });
 api.post('/telegram/webhook',telegramWebhook(bot,db,{secret,token,source:'customer'}));
 const stopWebhookSweep=startTelegramUpdateSweep(db);
 const webhookUrl=new URL('/api/v1/telegram/webhook',url).href;
 startup=initializeTelegramBot(bot,{
  webhookUrl,secret,register,eventPrefix:'telegram',allowedUpdates:['message','callback_query','edited_message'],
  onIdentity(identity){
   registeredBot=identity.username;
   const checkGroup=async()=>{try{groupState=await staff.groupReadiness(identity.id)}catch{groupState='check_failed'}};
   void checkGroup();
   groupTimer=setInterval(()=>void checkGroup(),60000);
   groupTimer.unref();
   alertWorker=startStaffAlertWorker(db,staff.notifyNewOrder);
   alertWorker.wake();
   reminders=startStaffOrderReminders(db,()=>staffBotUsername.getTelegram?.()??bot.telegram);
   customerNotices=startCustomerOrderNotices(db,bot.telegram,{publicOrigin:url});
   cancelNotices=startCancellationNotices(db,(to,message)=>sendPrivateTelegramNotice(staffBotUsername.getTelegram?.()??bot.telegram,to,message));
   marketing.start();
  }
 });
 return {...delivery,notifyNewOrder:wakeAlerts,getBotUsername:()=>registeredBot,async stopAlerts(){
  startup.stop();staffBotUsername.stop?.();clearInterval(groupTimer);stopLiveSweep();stopWebhookSweep();marketing.stop();await Promise.all([alertWorker?.stop(),reminders?.stop(),customerNotices?.stop(),cancelNotices?.stop()]);
 }};
}
