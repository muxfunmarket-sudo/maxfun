import {createHmac,timingSafeEqual,createHash} from 'node:crypto';
import {Telegraf} from 'telegraf';
const digest=value=>createHash('sha256').update(value).digest();
export function verifyInitData(raw,token,now=Math.floor(Date.now()/1000)){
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
 try{const {id}=JSON.parse(params.get('user'));return Number.isSafeInteger(id)&&id>0?String(id):null}catch{return null}
}
export function mountTelegram(api,db,session){
 api.post('/auth/telegram',async(req,res)=>{
 const id=verifyInitData(req.body.initData,process.env.BOT_TOKEN);
 if(!id)return res.status(401).json({error:'telegram_auth_failed'});
 await db.query('INSERT INTO telegram_customers(id) VALUES ($1) ON CONFLICT DO NOTHING',[id]);
 await session(res,false,id);res.json({ok:true});
 });
 const token=process.env.BOT_TOKEN,secret=process.env.TELEGRAM_WEBHOOK_SECRET,url=process.env.PUBLIC_BASE_URL;
 let registeredBot=null;
 api.get('/telegram/status',(_req,res)=>{
 res.set('Cache-Control','no-store');
 res.json(registeredBot?{ready:true,bot:registeredBot}:{ready:false});
 });
 if(!token||!secret||!url?.startsWith('https://'))return;
 const bot=new Telegraf(token);
 bot.start(ctx=>{if(ctx.chat.type==='private')return ctx.reply('MAXFUN · 24/7',{reply_markup:{inline_keyboard:[[{text:ctx.from.language_code==='ru'?'Открыть магазин':'Do‘konni ochish',web_app:{url}}]]}})});
 bot.command('orders',async ctx=>{
 if(ctx.chat.type!=='private')return;
 const result=await db.query('SELECT o.id,o.status,o.total FROM orders o JOIN sessions s ON s.digest=o.customer WHERE s.telegram_id=$1 ORDER BY o.created DESC LIMIT 10',[String(ctx.from.id)]);
 const ru=ctx.from.language_code==='ru';
 const labels={new:['Yangi','Новый'],accepted:['Qabul qilindi','Принят'],ready:['Tayyor','Готов'],collected:['Topshirildi','Выдан'],cancelled:['Bekor qilindi','Отменён']};
 return ctx.reply(result.rows.map(o=>'#'+o.id.slice(0,8)+' · '+labels[o.status][Number(ru)]+' · '+o.total+' UZS').join('\n')||(ru?'Заказов пока нет':'Hozircha buyurtma yo‘q'));
 });
 api.post('/telegram/webhook',async(req,res)=>{
 if(!timingSafeEqual(digest(req.get('X-Telegram-Bot-Api-Secret-Token')||''),digest(secret)))return res.sendStatus(403);
 await bot.handleUpdate(req.body);res.sendStatus(200);
 });
 if(process.env.NODE_ENV==='production'&&process.env.TELEGRAM_REGISTER_WEBHOOK==='1'){
 const webhookUrl=new URL('/api/v1/telegram/webhook',url).href;
 const register=async (attempt=1)=>{
 try{
 const existing=await bot.telegram.getWebhookInfo();
 if(existing.url&&existing.url!==webhookUrl){
 console.warn(JSON.stringify({event:'telegram_webhook_already_in_use'}));return;
 }
 const identity=await bot.telegram.getMe();
 if(!identity?.is_bot||!identity.username)throw new Error('telegram_bot_identity_missing');
 bot.botInfo=identity;
 await bot.telegram.setWebhook(webhookUrl,{secret_token:secret,allowed_updates:['message'],drop_pending_updates:false});
 const verified=await bot.telegram.getWebhookInfo();
 if(verified.url!==webhookUrl)throw new Error('telegram_webhook_wrong_origin');
 registeredBot=identity.username;
 console.log(JSON.stringify({event:'telegram_webhook_ready'}));
 }catch(e){
 const code=Number(e?.response?.error_code);
 console.warn(JSON.stringify({event:'telegram_webhook_not_ready',attempt,...(Number.isInteger(code)?{code}:{})}));
 if(attempt<3&&![400,401,403,404].includes(code))setTimeout(()=>void register(attempt+1),3000*attempt).unref();
 }
 };
 setImmediate(()=>void register());
 }
}
