import {getStoreLocation,getStorePhone} from './store-location.js';

const choose=(ctx,uz,ru,en)=>{
 const lang=String(ctx.from?.language_code||'').split('-')[0];
 return lang==='ru'?ru:lang==='en'?en:uz;
};
const isPrivate=ctx=>ctx.chat?.type==='private'&&String(ctx.chat.id)===String(ctx.from?.id);

export function makeCustomerWelcome({url,staff,staffBotUsername,marketing,apkUrl}){
 const title=ctx=>choose(ctx,'Oken Market · Oltiariq · 24/7','Oken Market · Алтыарык · 24/7','Oken Market · Oltiariq · 24/7');
 const shop=ctx=>({text:choose(ctx,'Buyurtma berish','Сделать заказ','Shop & order'),web_app:{url}});
 const orders=ctx=>({text:choose(ctx,'Buyurtmalarim','Мои заказы','My orders'),web_app:{url:new URL('/?tab=orders',url).href}});
 const chat=ctx=>({text:choose(ctx,'Bot ichida buyurtma','Заказ в чате','Order in chat'),callback_data:'shop:menu'});
 const help=ctx=>({text:choose(ctx,'Yordam','Помощь','Help'),callback_data:'maxfun:help'});
 async function open(ctx){
  if(!isPrivate(ctx))return;
  const buttons=[[shop(ctx)],[orders(ctx),help(ctx)],[chat(ctx)]];
  const staffButtons=await staff.welcomeButtons(ctx),dedicated=staffBotUsername();
  if(dedicated&&staffButtons.length)buttons.push([{text:choose(ctx,'Xodimlar botini ochish','Открыть бот сотрудников','Open staff bot'),url:'https://t.me/'+dedicated}]);
  else buttons.push(...staffButtons);
  return ctx.reply(title(ctx)+'\n'+choose(ctx,
   'Mahsulotni tanlang. Do‘kondan olib ketish yoki taxi orqali yuborish mumkin.',
   'Выберите товары. Доступны самовывоз и доставка на такси.',
   'Choose your items for store pickup or taxi delivery.'
  ),{reply_markup:{inline_keyboard:buttons}});
 }
 async function showHelp(ctx){
  if(!isPrivate(ctx))return;
  const phone=getStorePhone(),{mapUrl}=getStoreLocation();
  const lines=[choose(ctx,
   'Mahsulot puli va taxi haqi alohida. Taxi haqini haydovchiga to‘laysiz.',
   'Стоимость товаров и такси оплачивается отдельно. За поездку платите водителю.',
   'Goods and the taxi fare are separate. Pay the fare to the driver.'
  ),...(phone?[choose(ctx,'Do‘kon telefoni: ','Телефон магазина: ','Store phone: ')+phone]:[])];
  const keyboard=[[shop(ctx)],[chat(ctx)],[{text:choose(ctx,'Telefonni tasdiqlash','Подтвердить телефон','Verify phone'),callback_data:'verify-phone'}]];
  if(mapUrl)keyboard.push([{text:choose(ctx,'Do‘kon xaritada','Магазин на карте','Store location'),url:mapUrl}]);
  if(apkUrl)keyboard.push([{text:choose(ctx,'Android APK','APK для Android','Android APK'),url:apkUrl}]);
  keyboard.push([{text:choose(ctx,'Haydovchilar','Водителям','For drivers'),callback_data:'taxi:menu'}]);
  const privacy=marketing.settingsButton(ctx);
  if(privacy)keyboard.push([privacy]);
  return ctx.reply(lines.join('\n'),{reply_markup:{inline_keyboard:keyboard}});
 }
 function mount(bot){
  bot.command('help',showHelp);
  bot.action('maxfun:help',async ctx=>{if(!isPrivate(ctx))return;try{await ctx.answerCbQuery()}catch{}return showHelp(ctx)});
 }
 return {open,mount};
}
