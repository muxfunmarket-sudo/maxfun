import {deliveryLiveButtons} from './delivery-live.js';
import {driverRegister,driverFeed,driverAccept,driverAdvance,getApprovedDriverIds} from './delivery.js';

const privateUser=ctx=>ctx.chat?.type==='private'&&ctx.from?.id===ctx.chat.id&&Number.isSafeInteger(ctx.from.id)&&ctx.from.id>0;
const language=ctx=>ctx.from?.language_code==='ru';
const msg=(ru,uz,rus)=>ru?rus:uz;
const tidy=(v,limit=180)=>String(v??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,limit);
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const coord=(lat,lng)=>{
 if(lat==null||lng==null||lat===''||lng==='')return null;
 const y=Number(lat),x=Number(lng);
 if(!Number.isFinite(y)||!Number.isFinite(x)||Math.abs(y)>90||Math.abs(x)>180)return null;
 return y.toFixed(6)+','+x.toFixed(6);
};
const amount=(ru,v)=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v).toLocaleString('ru-RU')+msg(ru,' so‘m',' сум'):'—';
const keyboard=rows=>({reply_markup:{inline_keyboard:rows}});
const action=(text,callback_data)=>({text,callback_data});
const link=(text,url)=>({text,url});
const ref=id=>'#'+String(id).slice(0,8);
const safeAck=async ctx=>{try{await ctx.answerCbQuery()}catch{/* A stale Telegram callback must not change the authorization path. */}};
const statusLabel=(ru,status)=>({
 assigned:msg(ru,'Haydovchi tayinlandi','Водитель назначен'),
 picked_up:msg(ru,'Do‘kondan olindi','Забран из магазина'),
 onroad:msg(ru,'Yo‘lda','В пути'),
 delivered:msg(ru,'Yetkazildi','Доставлен'),
})[status]??msg(ru,'Yangilandi','Обновлено');

export function taxiOffer(offer,ru=false){
 return {
  text:msg(ru,'🚕 MAXFUN · Yangi yetkazish','🚕 MAXFUN · Новая доставка')+' '+ref(offer.order_id)+'\n'+
   (offer.customer_pays_taxi?msg(ru,'Taxi haqini mijoz sizga alohida to‘laydi.','Клиент оплатит поездку вам отдельно.'):msg(ru,'Yetkazish haqi: ','Стоимость доставки: ')+amount(ru,offer.fee))+'\n'+
   msg(ru,'Manzil faqat buyurtma sizga biriktirilgach ko‘rinadi.','Адрес откроется только назначенному водителю.'),
  options:keyboard([[action(msg(ru,'Qabul qilish','Принять заказ'),'taxi:accept:'+offer.order_id)]])
 };
}

export function taxiAssigned(order,ru=false){
 const pickup=coord(order.store_lat,order.store_lng),destination=coord(order.lat,order.lng);
 const rows=[];
 if(pickup)rows.push([link(msg(ru,'Do‘kon xaritasi','Магазин на карте'),'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pickup))]);
 if(destination){
  if(pickup)rows.push([
   link('Google Maps','https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(pickup)+'&destination='+encodeURIComponent(destination)+'&travelmode=driving'),
   link('Yandex Maps','https://yandex.com/maps/?rtext='+encodeURIComponent(pickup+'~'+destination)+'&rtt=auto'),
  ]);
  else rows.push([link(msg(ru,'Mijoz xaritasi','Адрес клиента на карте'),'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(destination))]);
 }
 const next={
  assigned:['pickup',msg(ru,'Do‘kondan oldim','Забрал из магазина')],
  picked_up:['onroad',msg(ru,'Yo‘lga chiqdim','Выехал к клиенту')],
  onroad:['delivered',msg(ru,'Yetkazdim','Доставил')],
 }[order.status];
 if(next)rows.push([action(next[1],'taxi:'+next[0]+':'+order.order_id)]);
 const live=deliveryLiveButtons(order,ru);if(live)rows.push(live);
 const text=[
  '🚕 MAXFUN '+ref(order.order_id)+' · '+statusLabel(ru,order.status),
  msg(ru,'Do‘kon: ','Магазин: ')+(tidy(order.store_address)||pickup||'—'),
  msg(ru,'Mijoz manzili: ','Адрес клиента: ')+(tidy(order.address)||destination||'—'),
 ];
 if(tidy(order.name))text.push(msg(ru,'Mijoz: ','Клиент: ')+tidy(order.name,100));
 if(tidy(order.phone))text.push(msg(ru,'Telefon: ','Телефон: ')+tidy(order.phone,30));
 if(order.customer_pays_taxi){
  if(order.payment_method==='click')text.push(msg(ru,'Mahsulotlar CLICK orqali to‘langan. Mahsulot uchun pul olmang.','Товары оплачены через CLICK. Не берите за них оплату.'));
  else text.push(msg(ru,'Do‘kon uchun olinadigan mahsulot puli: ','За товары к получению для магазина: ')+amount(ru,order.collect_amount));
  text.push(msg(ru,'Taxi haqini mijoz sizga alohida to‘laydi.','Клиент оплатит поездку вам отдельно.'));
 }else{
  if(order.total!=null)text.push(msg(ru,'Olinadigan jami: ','Сумма к оплате: ')+amount(ru,order.total));
  text.push(msg(ru,'Yetkazish haqi: ','Стоимость доставки: ')+amount(ru,order.fee));
 }
 return {text:text.join('\n'),options:{...keyboard(rows),protect_content:true}};
}

function driverError(ru,error){
 const code=String(error?.code||'');
 if(code==='driver_phone_required')return msg(ru,'Avval /phone orqali o‘z Telegram raqamingizni tasdiqlang, keyin /driver ni qayta oching.','Сначала подтвердите свой номер командой /phone, затем снова откройте /driver.');
 if(code==='driver_not_approved'||code==='driver_forbidden')return msg(ru,'Haydovchiga do‘kon egasi ruxsati kerak.','Нужно одобрение владельца магазина.');
 if(error?.status===404||error?.status===409)return msg(ru,'Bu taklif eskirgan yoki boshqa haydovchi olgan. /driver orqali ro‘yxatni yangilang.','Предложение устарело или уже принято. Обновите список командой /driver.');
 return msg(ru,'Amal bajarilmadi. /driver orqali yana urinib ko‘ring.','Не удалось выполнить действие. Попробуйте снова через /driver.');
}

export function mountTelegramDelivery(bot,db,backend={driverRegister,driverFeed,driverAccept,driverAdvance,getApprovedDriverIds}){
 const safe=fn=>async ctx=>{
  if(!privateUser(ctx))return;
  const ru=language(ctx);
  try{return await fn(ctx,String(ctx.from.id),ru)}
  catch(error){return ctx.reply(driverError(ru,error));}
 };
 const show=safe(async(ctx,id,ru)=>{
  const {driver,offers=[],assigned=[]}=await backend.driverFeed(db,id);
  if(!driver)return ctx.reply(
   msg(ru,'Haydovchi sifatida ariza yuborishdan oldin /phone orqali o‘z raqamingizni tasdiqlang. Arizani do‘kon egasi ko‘rib chiqadi.','Подтвердите свой номер через /phone перед подачей заявки. Заявку рассмотрит владелец магазина.'),
   keyboard([[action(msg(ru,'Haydovchilikka ariza yuborish','Подать заявку водителя'),'taxi:register')]]));
  if(!driver.approved)return ctx.reply(msg(ru,'Haydovchilik arizangiz ko‘rib chiqilmoqda.','Ваша заявка на рассмотрении.'));
  if(!offers.length&&!assigned.length)return ctx.reply(msg(ru,'Hozircha yetkazish topshiriqlari yo‘q.','Пока нет заказов на доставку.'));
  for(const o of assigned.slice(0,6)){
   if(!uuid.test(o.order_id))continue;
   const card=taxiAssigned(o,ru);await ctx.reply(card.text,card.options);
  }
  for(const o of offers.slice(0,6)){
   if(!uuid.test(o.order_id))continue;
   const card=taxiOffer(o,ru);await ctx.reply(card.text,card.options);
  }
 });
 bot.command('taxi_balance',safe(async(ctx,id,ru)=>{
  const rows=(await db.query(`SELECT e.kind,e.amount,e.order_id,sum(CASE WHEN e.kind='collection' THEN e.amount ELSE -e.amount END) OVER() AS balance
   FROM delivery_cash_entries e JOIN delivery_drivers r ON r.telegram_id=e.driver_id WHERE e.driver_id=$1 AND r.approved
   ORDER BY e.created_at DESC,e.id DESC LIMIT 10`,[id])).rows;
  const title=msg(ru,'Do‘konga topshiriladigan pul','К возврату в магазин');
  const lines=rows.map(r=>ref(r.order_id)+' · '+(r.kind==='collection'?'+':'−')+amount(ru,r.amount));
  return ctx.reply([title+' · '+amount(ru,rows[0]?.balance??0),...lines].join('\n'),{protect_content:true});
 }));
 bot.command('handover',safe(async(ctx,id,ru)=>{
  const [,order,pin,amount,...extra]=String(ctx.message?.text||'').trim().split(/\s+/);
  if(extra.length||!uuid.test(order)||!/^\d{6}$/.test(pin)||!/^\d{1,15}$/.test(amount))return ctx.reply('/handover ORDER-ID PIN UZS');
  await backend.driverAdvance(db,id,order,'delivered',{pin,cash:Number(amount)});
  return ctx.reply(msg(ru,'Yetkazildi','Доставлено'));
 }));
 bot.command('driver',show);
 bot.action('taxi:menu',async ctx=>{if(privateUser(ctx)){await safeAck(ctx);return show(ctx)}});
 bot.action('taxi:register',safe(async(ctx,id,ru)=>{
  await safeAck(ctx);
  const name=tidy([ctx.from.first_name,ctx.from.last_name].filter(Boolean).join(' '),80)||msg(ru,'Haydovchi','Водитель');
  const driver=await backend.driverRegister(db,id,name);
  if(driver.approved)return show(ctx);
  return ctx.reply(msg(ru,'Ariza do‘kon egasiga yuborildi. Tasdiqdan keyin shu botda buyurtmalar ko‘rinadi.','Заявка передана владельцу. После одобрения здесь появятся заказы.'));
 }));
 bot.action(/^taxi:(accept|pickup|onroad|delivered):([0-9a-f-]{36})$/i,safe(async(ctx,id,ru)=>{
  await safeAck(ctx);
  const operation=ctx.match[1].toLowerCase(),orderId=ctx.match[2];
  if(!uuid.test(orderId))return ctx.reply(driverError(ru,{status:404}));
  if(operation==='delivered')return ctx.reply(msg(ru,'Qabul qilishda xaridor PIN kodini va do‘kon uchun olingan summani kiriting. Taxi haqini qo‘shmang.','При вручении введите PIN покупателя и наличные для магазина без стоимости такси.')+'\n/handover '+orderId+' PIN UZS',{protect_content:true});
  const row=operation==='accept'?await backend.driverAccept(db,id,orderId):await backend.driverAdvance(db,id,orderId,operation);
  if(row.status==='delivered')return ctx.reply('🚕 MAXFUN '+ref(row.order_id)+' · '+statusLabel(ru,row.status));
  const card=taxiAssigned(row,ru);
  return ctx.reply(card.text,card.options);
 }));
 return {notifyOffer:async(orderId,approvedTelegramIds,offer)=>{
  if(!uuid.test(orderId))return {sent:0,failed:0};
  // Intersection prevents a driver whose approval was removed after dispatch from receiving the offer.
  const currentlyApproved=new Set((await backend.getApprovedDriverIds(db)).map(String));
  const recipients=[...new Set((approvedTelegramIds??[]).map(String))].filter(id=>/^[1-9][0-9]{0,15}$/.test(id)&&currentlyApproved.has(id));
  // This card deliberately cannot forward anything beyond a reference and the delivery fee.
  const card=taxiOffer({order_id:orderId,fee:offer?.fee,customer_pays_taxi:offer?.customer_pays_taxi===true});
  let sent=0,failed=0;
  for(let i=0;i<recipients.length;i+=6){
   const answers=await Promise.allSettled(recipients.slice(i,i+6).map(id=>bot.telegram.sendMessage(id,card.text,card.options)));
   for(const a of answers)if(a.status==='fulfilled')sent++;else failed++;
  }
  return {sent,failed};
 }};
}
