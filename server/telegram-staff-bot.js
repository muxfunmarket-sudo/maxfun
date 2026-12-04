import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {Telegraf} from 'telegraf';
import {mountTelegramStaff} from './staff-dispatch.js';
import {activeTelegramStaff} from './staff-auth.js';

const hash=value=>createHash('sha256').update(value).digest();

// Identity and workers do not depend on whether this process owns webhook setup.
export function initializeTelegramBot(bot,{webhookUrl,secret,allowedUpdates,register,eventPrefix,onIdentity}){
 let identity=null,registered=false,stopped=false,retry;
 const boot=async(attempt=1)=>{
  if(stopped)return;
  try{
   if(!identity){
    const info=await bot.telegram.getMe();
    if(stopped)return;
    if(!info?.is_bot||!/^[A-Za-z0-9_]{5,32}$/.test(info.username||''))throw Error('telegram_bot_identity_missing');
    bot.botInfo=info;
    onIdentity(info);
    identity=info;
   }
   const existing=await bot.telegram.getWebhookInfo();
   if(stopped)return;
   registered=existing.url===webhookUrl;
   if(!register)return;
   if(existing.url&&!registered){
    console.warn(JSON.stringify({event:eventPrefix+'_webhook_already_in_use'}));return;
   }
   // Refresh the shared secret and allowed updates, even for a matching URL.
   await bot.telegram.setWebhook(webhookUrl,{secret_token:secret,allowed_updates:allowedUpdates,drop_pending_updates:false});
   if(stopped)return;
   registered=(await bot.telegram.getWebhookInfo()).url===webhookUrl;
   if(!registered)throw Error('telegram_webhook_unconfirmed');
   console.log(JSON.stringify({event:eventPrefix+'_webhook_ready'}));
  }catch(error){
   if(stopped)return;
   registered=false;
   const code=Number(error?.response?.error_code);
   console.warn(JSON.stringify({event:eventPrefix+'_startup_check_failed',attempt,...(Number.isInteger(code)?{code}:{})}));
   if(attempt<3&&![400,401,403,404].includes(code)){
    retry=setTimeout(()=>void boot(attempt+1),3000*attempt);
    retry.unref();
   }
  }
 };
 setImmediate(()=>void boot());
 return {getWebhookRegistered:()=>registered,stop(){stopped=true;clearTimeout(retry);}};
}

export function mountDedicatedStaffBot(api,db,{
 token=process.env.STAFF_BOT_TOKEN,customerToken=process.env.BOT_TOKEN,
 sharedSecret=process.env.TELEGRAM_WEBHOOK_SECRET,publicOrigin=process.env.PUBLIC_BASE_URL,
 register=process.env.NODE_ENV==='production'&&process.env.TELEGRAM_REGISTER_WEBHOOK==='1',
 makeBot=value=>new Telegraf(value)
}={}){
 if(!token||token===customerToken||!sharedSecret||!publicOrigin?.startsWith('https://'))return ()=>null;
 const path='/telegram/staff/webhook';
 const webhookUrl=new URL('/api/v1'+path,publicOrigin).href;
 const secret=createHmac('sha256',sharedSecret).update('maxfun-staff-webhook\n'+token).digest('hex');
 let username=null;
 const bot=makeBot(token),staff=mountTelegramStaff(bot,db,{publicOrigin,dedicated:true});
 const privateChat=ctx=>ctx.chat?.type==='private'&&ctx.chat.id===ctx.from?.id;
 bot.start(async ctx=>{
  if(!privateChat(ctx)||await staff.handleStaffStart(ctx))return;
  if(!await activeTelegramStaff(db,String(ctx.from.id)))return ctx.reply('Bu bot faqat MAXFUN xodimlari uchun. Kirish uchun do‘kon egasiga murojaat qiling.',{protect_content:true});
  const buttons=await staff.welcomeButtons(ctx);
  if(!buttons.length)return;
  await ctx.reply(String(ctx.from.language_code||'').startsWith('ru')?'MAXFUN Business. Выберите действие.':'MAXFUN Business. Nima qilamiz?',{
   protect_content:true,reply_markup:{inline_keyboard:buttons}
  });
  void staff.sendWelcomeApk(ctx).catch(()=>{});
 });
 bot.command('id',ctx=>{if(privateChat(ctx))return ctx.reply('Telegram ID: '+String(ctx.from.id),{protect_content:true})});
 api.post(path,async(req,res)=>{
  if(!timingSafeEqual(hash(req.get('X-Telegram-Bot-Api-Secret-Token')||''),hash(secret)))return res.sendStatus(403);
  try{await bot.handleUpdate(req.body);res.sendStatus(200)}
  catch{console.warn(JSON.stringify({event:'telegram_staff_update_failed'}));res.sendStatus(500)}
 });
 const startup=initializeTelegramBot(bot,{
  webhookUrl,secret,register,eventPrefix:'telegram_staff',allowedUpdates:['message','callback_query'],
  onIdentity(identity){username=identity.username;}
 });
 return Object.assign(()=>username,startup);
}
