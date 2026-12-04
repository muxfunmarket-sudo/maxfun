import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {Telegraf} from 'telegraf';
import {mountTelegramStaff} from './staff-dispatch.js';
import {activeTelegramStaff} from './staff-auth.js';

const hash=value=>createHash('sha256').update(value).digest();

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
 async function boot(attempt=1){
  try{
   const existing=await bot.telegram.getWebhookInfo();
   if(existing.url&&existing.url!==webhookUrl){
    console.warn(JSON.stringify({event:'telegram_staff_webhook_already_in_use'}));return;
   }
   const identity=await bot.telegram.getMe();
   if(!identity?.is_bot||!/^[A-Za-z0-9_]{5,32}$/.test(identity.username||''))throw Error('staff_bot_identity_missing');
   bot.botInfo=identity;
   await bot.telegram.setWebhook(webhookUrl,{secret_token:secret,allowed_updates:['message','callback_query'],drop_pending_updates:false});
   if((await bot.telegram.getWebhookInfo()).url!==webhookUrl)throw Error('staff_bot_webhook_unconfirmed');
   username=identity.username;
   console.log(JSON.stringify({event:'telegram_staff_webhook_ready'}));
  }catch(e){
   const code=Number(e?.response?.error_code);
   console.warn(JSON.stringify({event:'telegram_staff_webhook_not_ready',attempt,...(Number.isInteger(code)?{code}:{})}));
   if(attempt<3&&![400,401,403,404].includes(code))setTimeout(()=>void boot(attempt+1),3000*attempt).unref();
  }
 }
 if(register)setImmediate(()=>void boot());
 return Object.assign(()=>username,{getTelegram:()=>username?bot.telegram:null});
}
