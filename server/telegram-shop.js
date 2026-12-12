import {randomBytes,randomUUID} from 'node:crypto';
import {calculateOrder,placeOrder} from './order-core.js';
import {listPublicProducts} from './catalog.js';
import {effectivePriceSql} from './catalog-offers.js';
import {ownPhone} from './android-link.js';
import {isAccurateAddressGps} from './delivery.js';
import {clickEnabled} from './payments.js';

const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const TG=/^[1-9]\d{0,15}$/;
const SHOP_PHONE=/^\+998\d{9}$/;
const MAX_LINES=20,MAX_QUANTITY=30;
const categories={
 drinks:['Ichimliklar','Напитки'],
 water:['Suv','Вода'],'soft-drinks':['Gazli ichimliklar','Газированные напитки'],
 juices:['Sharbatlar','Соки'],dairy:['Sut mahsulotlari','Молочные продукты'],meat:['Go‘sht va kolbasa','Мясо и колбаса'],
 bakery:['Non','Хлеб'],oils:['Yog‘lar','Масла'],chocolate:['Shokolad','Шоколад'],fresh:['Meva va sabzavot','Овощи и фрукты'],
 pantry:['Makaron va yorma','Макароны и крупы'],snacks:['Gazaklar','Закуски'],tea:['Choy va qahva','Чай и кофе'],
 household:['Uy-ro‘zg‘or','Товары для дома'],other:['Boshqa','Другое'],
};
const displayCategories=Object.entries(categories).filter(([id])=>!['water','soft-drinks','juices'].includes(id));
const isPrivate=c=>c.chat?.type==='private'&&String(c.chat.id)===String(c.from?.id)&&TG.test(String(c.from?.id));
const say=(c,u,r,e)=>{const language=String(c.from?.language_code||'');return language.startsWith('ru')?r:language.startsWith('en')&&e?e:u;};
const tidy=(v,n)=>String(v??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,n);
const money=(c,a)=>Number(a).toLocaleString('ru-RU')+say(c,' so‘m',' сум',' UZS');
const rev=()=>randomBytes(6).toString('hex');
const fresh=()=>({request_key:randomUUID(),actor:randomBytes(32).toString('hex'),revision:rev(),phase:'cart',items:[],shipping:null,quote:null,placed_order:null});
const label=(c,p)=>tidy(say(c,p.name_uz,p.name_ru||p.name_uz),60);
const btn=(c,d,op,u,r,id,e)=>({text:say(c,u,r,e),callback_data:'s:'+d.revision+':'+op+(id?':'+id:'')});
const keyboard=rows=>({reply_markup:{inline_keyboard:rows}});
const markup=s=>s?JSON.stringify(s):null;
const once=ctx=>Number.isSafeInteger(ctx.update?.update_id)?ctx.update.update_id:null;
const cartButton=(c,d)=>btn(c,d,'cart','Savat','Корзина',null,'Cart');
const resetButton=(c,d)=>btn(c,d,'ship','Yetkazish turini tanlash','Выбрать способ получения',null,'Change delivery method');
const choiceButtons=(c,d)=>[[btn(c,d,'pickup','Do‘kondan olish','Самовывоз')],[btn(c,d,'delivery','Yetkazib berish','Доставка')],[cartButton(c,d)]];

async function save(tx,id,d,update){
 await tx.query(`UPDATE telegram_shop_drafts SET request_key=$2,actor=$3,revision=$4,phase=$5,items=$6::jsonb,shipping=$7::jsonb,
 quote=$8::jsonb,placed_order=$9,last_update=COALESCE($10,last_update),updated_at=now() WHERE telegram_id=$1`,
 [id,d.request_key,d.actor,d.revision,d.phase,JSON.stringify(d.items),markup(d.shipping),markup(d.quote),d.placed_order,update]);
}
async function find(tx,q,c){
 return (await listPublicProducts(tx,{q:tidy(q,70),category:c,availableOnly:true})).slice(0,8);
}
async function variants(tx,c,d,id){
 const group=(await tx.query('SELECT name_uz,name_ru FROM product_groups WHERE id=$1',[id])).rows[0];
 const rows=group?(await tx.query(`SELECT p.id,p.variant_label,${effectivePriceSql('p')} AS price FROM products p WHERE p.group_id=$1 AND p.archived_at IS NULL AND p.available AND NOT p.sample ORDER BY p.variant_position,p.id LIMIT 8`,[id])).rows:[];
 const text=rows.length?label(c,group)+': '+say(c,'hajm yoki turini tanlang.','выберите объём или вид.'):say(c,'Bu mahsulot variantlari hozir sotuvda yo‘q.','Варианты этого товара сейчас недоступны.');
 return [text,keyboard([...rows.map(v=>[btn(c,d,'add',tidy(v.variant_label,45)+' · '+money(c,v.price),tidy(v.variant_label,45)+' · '+money(c,v.price),v.id)]),[cartButton(c,d),btn(c,d,'search','Qidirish','Поиск')]])];
}
async function cart(tx,c,d){
 const rows=[[btn(c,d,'search','Mahsulot qidirish','Поиск товара'),btn(c,d,'categories','Toifalar','Категории')]];
 const ps=new Map((d.items.length?(await tx.query(`SELECT p.id,p.name_uz,p.name_ru,${effectivePriceSql('p')} AS price,p.available,p.sample FROM products p WHERE p.id=ANY($1::uuid[]) AND p.archived_at IS NULL`,[d.items.map(p=>p.id)])).rows:[]).map(p=>[p.id,p]));
 const list=[say(c,'🛒 MAXFUN · Savat','🛒 MAXFUN · Корзина')];
 let subtotal=0,invalid=false;
 for(const {id,quantity} of d.items){
  const p=ps.get(id),ready=p?.available&&!p.sample;
  if(ready)subtotal+=Number(p.price)*quantity;else invalid=true;
  list.push((p?label(c,p):'—')+' × '+quantity+' · '+(ready?money(c,p.price*quantity):say(c,'mavjud emas','нет в наличии')));
  rows.push([btn(c,d,'remove','− '+(p?label(c,p):'—'),'− '+(p?label(c,p):'—'),id),...(ready&&quantity<MAX_QUANTITY?[btn(c,d,'add','+','+',id)]:[])]);
 }
 if(!d.items.length)list.push(say(c,'Savat bo‘sh. Qidiruvdan boshlang.','Корзина пуста. Начните с поиска.'));
 else if(invalid)list.push(say(c,'Mavjud bo‘lmagan mahsulotlarni savatdan olib tashlang.','Удалите из корзины недоступные товары.'));
 else {list.push(say(c,'Mahsulotlar jami: ','Товары: ')+money(c,subtotal));rows.push([btn(c,d,'ship','Buyurtma berish','Оформить заказ')]);}
 return [list.join('\n'),keyboard(rows)];
}
function results(c,d,rows){
 return [rows.length?say(c,'Mahsulotni tanlang. Bir necha xil bo‘lsa, keyin variantni tanlaysiz.','Выберите товар, затем вариант, если их несколько.'):say(c,'Sotuvda bunday mahsulot topilmadi.','Нет товаров в продаже по этому запросу.'),
 keyboard([...rows.map(p=>p.variants?.length?[btn(c,d,'var',label(c,p)+' · '+say(c,'Variantlar','Варианты'),label(c,p)+' · '+say(c,'Variantlar','Варианты'),p.id)]:[btn(c,d,'add',label(c,p)+' · '+money(c,p.price),label(c,p)+' · '+money(c,p.price),p.id)]),[cartButton(c,d),btn(c,d,'search','Qidirish','Поиск')]])];
}
const returnLabel=c=>say(c,'Savatga qaytish','Вернуться в корзину');
const phonePrompt=c=>[say(c,'Buyurtma uchun o‘z raqamingizni tugma orqali yuboring. Faqat o‘zingizning raqamingiz qabul qilinadi.','Отправьте свой номер кнопкой. Подтвердить можно только собственный номер.'),
 {reply_markup:{keyboard:[[{text:say(c,'O‘z raqamimni yuborish','Отправить мой номер'),request_contact:true}],[{text:returnLabel(c)}]],one_time_keyboard:true,resize_keyboard:true}}];
const addressPrompt=(c,weak=false)=>[weak
 ?say(c,'Lokatsiya yetarlicha aniq emas. Manzil va mo‘ljalni yozing.','Геолокация недостаточно точная. Введите адрес и ориентир.','The location is not accurate enough. Enter your address and a landmark.')
 :say(c,'Aniq lokatsiyani yuboring yoki mahalla, ko‘cha, uy va mo‘ljalni bitta xabarda yozing.','Отправьте точную геолокацию или напишите район, улицу, дом и ориентир одним сообщением.','Send your precise location or enter your address and a landmark in one message.'),
 {reply_markup:{keyboard:[[{text:say(c,'Lokatsiyamni yuborish','Отправить геолокацию','Send my location'),request_location:true}],[{text:returnLabel(c)}]],one_time_keyboard:true,resize_keyboard:true}}];
function reviewCard(c,d,{click=false,warning}={}){
 const q=d.quote;
 const list=[say(c,'Buyurtmani tekshiring','Проверьте заказ','Review your order'),...q.lines.map(line=>tidy(line.name,70)+' × '+line.quantity+' · '+money(c,line.price*line.quantity))];
 if(d.shipping.mode==='delivery'){
  list.push(d.shipping.address?say(c,'Manzil: ','Адрес: ','Address: ')+tidy(d.shipping.address,170):say(c,'Yetkazish lokatsiyasi olindi.','Геолокация доставки получена.','Delivery location received.'));
  list.push(q.customer_pays_taxi?say(c,'Taxi haqini haydovchiga alohida to‘laysiz. Narxini haydovchi bilan kelishasiz.','Такси оплачивается отдельно водителю. Стоимость согласуйте с водителем.','Pay the taxi driver separately. Agree the fare with the driver.'):say(c,'Yetkazish: ','Доставка: ','Delivery: ')+money(c,q.delivery_fee??0));
 }else list.push(say(c,'Do‘kondan olib ketish','Самовывоз','Store pickup'));
 list.push((q.customer_pays_taxi?say(c,'Mahsulotlar jami: ','Итого за товары: ','Goods total: '):say(c,'Jami: ','Итого: ','Total: '))+money(c,q.total));
 if(warning)list.push(warning);
 if(click)list.push(say(c,'CLICK: do‘kon tasdiqlagach to‘laysiz.','CLICK: оплатите после подтверждения магазина.','CLICK: pay after the store confirms.'));
 const methods=[[btn(c,d,'confirm','Naqd buyurtma berish','Заказать с оплатой наличными','cash','Order with cash')]];
 if(click)methods.push([btn(c,d,'confirm','CLICK bilan buyurtma berish','Заказать с оплатой через CLICK','click','Order with CLICK')]);
 return [list.join('\n'),{...keyboard([...methods,[cartButton(c,d),resetButton(c,d)]]),protect_content:true}];
}
function ordersUrl(origin){
 try{const url=new URL(origin);return url.protocol==='https:'&&!url.username&&!url.password?new URL('/?tab=orders',url).href:null;}
 catch{return null;}
}
function success(c,d,url){
 const rows=[[btn(c,d,'new','Yangi buyurtma','Новый заказ',null,'New order')]];
 if(url)rows.unshift([{text:say(c,'Buyurtma holati va to‘lov','Статус заказа и оплата','Order status and payment'),web_app:{url}}]);
 return [say(c,'Buyurtma qabul qilindi: #','Заказ принят: #','Order received: #')+String(d.placed_order).slice(0,8),{...keyboard(rows),protect_content:true}];
}
const nextShipping=(c,d)=>[say(c,'Buyurtmani qanday olasiz?','Как получите заказ?'),keyboard(choiceButtons(c,d))];
async function phoneOf(tx,id){
 const phone=(await tx.query('SELECT phone FROM telegram_customers WHERE id=$1',[id])).rows[0]?.phone;
 return SHOP_PHONE.test(phone)?phone:null;
}
const recoverable=e=>['price_changed','product_unavailable','delivery_unavailable','address_required'].includes(e?.code||e?.message);

export function mountTelegramShop(bot,db,{onOrder,publicOrigin,calculate=calculateOrder,place=placeOrder}={}){
 const url=ordersUrl(publicOrigin);
 const canClick=()=>!!url&&clickEnabled();
 const clickUnavailable=c=>say(c,'CLICK hozir mavjud emas. Buyurtma yuborilmadi.','CLICK сейчас недоступен. Заказ не отправлен.','CLICK is currently unavailable. The order was not placed.');
 const safe=fn=>async(ctx,next)=>{
  if(!isPrivate(ctx))return next?.();
  let result;
  try{result=await fn(ctx,String(ctx.from.id));}
  catch{return ctx.reply(say(ctx,'Amal bajarilmadi. /shop orqali qayta urinib ko‘ring.','Не удалось выполнить действие. Попробуйте ещё раз через /shop.'));}
  if(!result)return next?.();
  if(result.order?.created&&onOrder){try{await onOrder(result.order.id);}catch{/* The order is committed and must still be acknowledged. */}}
  if(result.clear)await ctx.reply(say(ctx,'Qabul qilindi.','Данные получены.'),{reply_markup:{remove_keyboard:true}});
  if(result.reply)await ctx.reply(...result.reply);
 };
 async function run(ctx,id,operation,{create=false,expected}={}){
  return db.transaction(async tx=>{
   if(create){
    await tx.query('INSERT INTO telegram_customers(id) VALUES ($1) ON CONFLICT DO NOTHING',[id]);
    const d=fresh();
    await tx.query('INSERT INTO telegram_shop_drafts(telegram_id,request_key,actor,revision) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,d.request_key,d.actor,d.revision]);
   }
   const d=(await tx.query('SELECT * FROM telegram_shop_drafts WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0];
   if(!d||expected&&!expected.includes(d.phase))return;
   const update=once(ctx);
   if(update!=null&&d.last_update!=null&&BigInt(update)<=BigInt(d.last_update)&&Date.now()-new Date(d.updated_at).getTime()<86400000)return {};
   const result=await operation(tx,d,id);
   if(result)await save(tx,id,d,update);
   return result;
  });
 }
 const priceChanged=c=>say(c,'Narx o‘zgardi. Yangi summani tekshirib, to‘lov usulini qayta tanlang.','Цена изменилась. Проверьте сумму и снова выберите способ оплаты.','The price changed. Review the total and choose a payment method again.');
 async function showReview(tx,c,d,warning){
  try{
   const q=await calculate(tx,d.items,d.shipping);
   d.quote={total:q.total,delivery_fee:q.delivery_fee??0,customer_pays_taxi:!!q.customer_pays_taxi,lines:q.lines};
   d.phase='review';
   return reviewCard(c,d,{click:canClick(),warning});
  }catch(e){
   if(!recoverable(e))throw e;
   if(e.code==='address_required'){d.phase='address';d.quote=null;d.shipping=null;return addressPrompt(c,true);}
   d.phase='cart';d.quote=null;d.shipping=null;
   return [say(c,'Buyurtma shartlari o‘zgardi. Savatni tekshiring yoki boshqa usulni tanlang.','Условия заказа изменились. Проверьте корзину или выберите другой способ получения.'),keyboard([[cartButton(c,d),resetButton(c,d)]])];
  }
 }
 function revise(d,phase='cart'){d.revision=rev();d.phase=phase;if(phase==='cart'){d.quote=null;d.shipping=null;}}
 async function menu(c,id){
  return run(c,id,async(tx,d)=>{
   if(d.phase==='done')return {reply:success(c,d,url)};
   if(d.phase==='review')return {reply:reviewCard(c,d,{click:canClick()})};
   if(d.phase==='phone')return {reply:phonePrompt(c)};
   if(d.phase==='address')return {reply:addressPrompt(c)};
   return {reply:await cart(tx,c,d)};
  },{create:true});
 }
 bot.command('shop',safe(menu));
 bot.action('shop:menu',safe(async(c,id)=>{await c.answerCbQuery().catch(()=>{});return menu(c,id)}));
 bot.action(/^s:([0-9a-f]{12}):(cart|new|search|categories|category|var|add|remove|ship|pickup|delivery|confirm)(?::([0-9a-z-]{1,36}))?$/,safe(async(c,id)=>{
  await c.answerCbQuery().catch(()=>{});
  return run(c,id,async(tx,d)=>{
   const [,version,op,key]=c.match;
   if(d.phase==='done'&&op!=='new')return {reply:success(c,d,url)};
   if(d.revision!==version)return {reply:[say(c,'Bu tugma eskirgan. /shop orqali davom eting.','Эта кнопка устарела. Продолжите через /shop.')]};
   if(op==='confirm'){
    if(d.phase!=='review'||!d.quote)return {};
    if(!key){
     d.revision=rev();
     return {reply:reviewCard(c,d,{click:canClick()})};
    }
    if(!['cash','click'].includes(key))return {};
    const paymentMethod=key;
    if(paymentMethod==='click'&&!canClick()){
     d.revision=rev();
     return {reply:reviewCard(c,d,{warning:clickUnavailable(c)})};
    }
    const phone=await phoneOf(tx,id);
    if(!phone){revise(d,'phone');return {reply:phonePrompt(c)};}
    await tx.query('SELECT id FROM products WHERE id=ANY($1::uuid[]) AND archived_at IS NULL ORDER BY id FOR UPDATE',[d.items.map(i=>i.id)]);
    if(d.shipping.mode==='delivery')await tx.query('SELECT singleton FROM delivery_settings WHERE singleton FOR SHARE');
    let current;
    try{current=await calculate(tx,d.items,d.shipping);}
    catch(e){if(!recoverable(e))throw e;d.revision=rev();return {reply:await showReview(tx,c,d,e.code==='price_changed'?priceChanged(c):undefined)};}
    if(current.total!==d.quote.total||(current.delivery_fee??0)!==d.quote.delivery_fee||!!current.customer_pays_taxi!==!!d.quote.customer_pays_taxi||
     JSON.stringify(current.lines.map(i=>[i.id,i.quantity,i.price,i.name]))!==JSON.stringify(d.quote.lines.map(i=>[i.id,i.quantity,i.price,i.name]))){
     d.revision=rev();
     return {reply:await showReview(tx,c,d,priceChanged(c))};
    }
    const data={key:d.request_key,name:tidy([c.from.first_name,c.from.last_name].filter(Boolean).join(' '),100)||say(c,'Xaridor','Покупатель'),phone,items:d.items,payment_method:paymentMethod,total:d.quote.total,shipping:d.shipping};
    // Use the same connection and transaction as the locked draft. The order and completion marker commit together.
    await tx.query('INSERT INTO sessions(digest,expires,telegram_id) VALUES($1,now()+interval \'180 days\',$2) ON CONFLICT DO NOTHING',[d.actor,id]);
    let order;
    try{order=await place({query:tx.query.bind(tx),transaction:f=>f(tx)},d.actor,data);}
    catch(e){
     if(e.code==='click_unavailable'||e.code==='click_total_limit'){
      d.revision=rev();
      const warning=e.code==='click_unavailable'?clickUnavailable(c):say(c,'Buyurtma summasi CLICK limitidan oshdi. Buyurtma yuborilmadi.','Сумма превышает лимит CLICK. Заказ не отправлен.','The total exceeds the CLICK limit. The order was not placed.');
      return {reply:reviewCard(c,d,{warning})};
     }
     if(!recoverable(e))throw e;d.revision=rev();return {reply:await showReview(tx,c,d,e.code==='price_changed'?priceChanged(c):undefined)};
    }
    d.placed_order=order.id;d.phase='done';d.quote=null;d.items=[];d.shipping=null;
    return {reply:success(c,d,url),order};
   }
   if(op==='new'){
    if(d.phase!=='done')return {};
    Object.assign(d,fresh());
    return {reply:await cart(tx,c,d)};
   }
   const wasKeyboard=['address','phone'].includes(d.phase);
   revise(d);
   if(op==='cart')return {reply:await cart(tx,c,d),clear:wasKeyboard};
   if(op==='search'){d.phase='search';return {reply:[say(c,'Mahsulot nomi yoki SKU kodini yozing.','Введите название товара или артикул.'),keyboard([[cartButton(c,d)]])],clear:wasKeyboard};}
   if(op==='categories')return {reply:[say(c,'Toifani tanlang.','Выберите категорию.'),keyboard([...displayCategories.map(([id,v])=>[btn(c,d,'category',...v,id)]),[cartButton(c,d)]])],clear:wasKeyboard};
   if(op==='category'&&Object.hasOwn(categories,key))return {reply:results(c,d,await find(tx,null,key))};
   if(op==='var'&&ID.test(key))return {reply:await variants(tx,c,d,key),clear:wasKeyboard};
   if((op==='add'||op==='remove')&&ID.test(key)){
    const item=d.items.find(i=>i.id===key);
    if(op==='remove'&&item){item.quantity--;if(!item.quantity)d.items=d.items.filter(i=>i.id!==key);}
    if(op==='add'){
     const valid=(await tx.query('SELECT 1 FROM products WHERE id=$1 AND available=true AND sample=false AND archived_at IS NULL',[key])).rows.length;
     if(valid&&item&&item.quantity<MAX_QUANTITY)item.quantity++;
     if(valid&&!item&&d.items.length<MAX_LINES)d.items.push({id:key,quantity:1});
    }
    return {reply:await cart(tx,c,d),clear:wasKeyboard};
   }
   if(!d.items.length)return {reply:await cart(tx,c,d)};
   if(op==='ship'){
    if(!await phoneOf(tx,id)){d.phase='phone';return {reply:phonePrompt(c)};}
    return {reply:nextShipping(c,d),clear:wasKeyboard};
   }
   if(op==='pickup'){d.shipping={mode:'pickup'};return {reply:await showReview(tx,c,d),clear:wasKeyboard};}
   if(op==='delivery'){d.phase='address';return {reply:addressPrompt(c)};}
   return {};
  });
 }));
 bot.on('text',safe((c,id)=>c.message.text.startsWith('/')?undefined:run(c,id,async(tx,d)=>{
  if(c.message.text===returnLabel(c)){revise(d);return {reply:await cart(tx,c,d),clear:true};}
  if(d.phase==='phone')return;
  const q=tidy(c.message.text,d.phase==='address'?400:70);
  if(d.phase==='search'){
   if(q.length<2)return {reply:[say(c,'Kamida 2 belgi yozing.','Введите не менее двух символов.')]};
   if(Date.now()-new Date(d.updated_at).getTime()<350)return {};
   d.revision=rev();
   return {reply:results(c,d,await find(tx,q))};
  }
  if(q.length<5)return {reply:[say(c,'Manzilni batafsilroq yozing.','Укажите адрес подробнее.')]};
  d.revision=rev();d.shipping={mode:'delivery',address:q};
  return {reply:await showReview(tx,c,d),clear:true};
 },{expected:['search','address','phone']})));
 bot.on('location',safe((c,id)=>run(c,id,async(tx,d)=>{
  if(c.message.location.live_period)return; // Driver live updates are never a checkout address.
  const {latitude:lat,longitude:lng,horizontal_accuracy:accuracy_m}=c.message.location;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return {};
  if(!isAccurateAddressGps(accuracy_m))return {reply:addressPrompt(c,true)};
  d.revision=rev();d.shipping={mode:'delivery',lat,lng,accuracy_m};
  return {reply:await showReview(tx,c,d),clear:true};
 },{expected:['address']})));
 bot.on('contact',safe((c,id)=>run(c,id,async(tx,d)=>{
  const phone=ownPhone(c.from.id,c.message.contact);
  if(!SHOP_PHONE.test(phone))return {reply:[say(c,'O‘zbekistondagi o‘z +998 raqamingizni tugma orqali yuboring.','Отправьте свой номер +998 кнопкой.'),phonePrompt(c)[1]]};
  await tx.query('UPDATE telegram_customers SET phone=$2 WHERE id=$1',[id,phone]);
  revise(d);
  return {reply:nextShipping(c,d),clear:true};
 },{expected:['phone']})));
}
