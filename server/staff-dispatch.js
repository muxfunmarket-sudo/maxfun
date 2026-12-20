import {mountOwnerReport} from './telegram-owner-report.js';
import {createHash,randomBytes} from 'node:crypto';
import {z} from 'zod';
import {permit} from './staff.js';
import {activeTelegramStaff,appointTelegramEmployee,revokeTelegramEmployee} from './staff-auth.js';
import {sendStaffApk} from './staff-apk.js';
import {retryableStaffAlert} from './staff-alert-outbox.js';
import {routePrivateStaffTelegram} from './order-notification-worker.js';

const digest=token=>createHash('sha256').update(token).digest('hex');
const eligible=role=>['owner','employee'].includes(role);
const telegramID=z.string().regex(/^[1-9][0-9]{0,15}$/);
const claimPrefix='staff-claim:';
const openOrder=status=>['new','accepted','ready'].includes(status);
const startPrefix='staff_';
const claimAction=/^staff-claim:([0-9a-f-]{36})$/i;
const startCode=/^staff_[A-Za-z0-9_-]{32}$/;
function fail(status,code){throw Object.assign(Error(code),{status,code})}
async function activeEmployee(tx,id){
 if(!id)fail(403,'forbidden');
 const employee=(await tx.query('SELECT id,role,active FROM employees WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!employee?.active||!eligible(employee.role))fail(403,'forbidden');
 return employee;
}
async function lockedOrder(tx,id,lock=true){
 const row=(await tx.query(`SELECT o.id,o.status,o.claimed_by,o.claimed_at::text AS revision, EXISTS (SELECT 1 FROM employees e WHERE e.id=o.claimed_by AND e.active AND e.role IN ('owner','employee')) AS claimant_active FROM orders o WHERE id=$1${lock?' FOR UPDATE OF o':''}`,[id])).rows[0];
 if(!row)fail(404,'unknown_order');
 return row;
}
async function assign(tx,order,employee){
 await tx.query('UPDATE orders SET claimed_by=$2,claimed_at=clock_timestamp() WHERE id=$1',[order.id,employee.id]);
 return {id:order.id,claimed_by:employee.id};
}
export async function claimOrder(tx,{id,employeeId,telegramId}){
 const order=await lockedOrder(tx,id),employee=await activeEmployee(tx,employeeId);
 if(telegramId&&!(await tx.query('SELECT 1 FROM staff_telegram_links WHERE employee_id=$1 AND telegram_id=$2',[employeeId,telegramId])).rows.length)fail(403,'forbidden');
 if(!openOrder(order.status))fail(409,'transition');
 if(order.claimed_by===employee.id)return {id,claimed_by:employee.id};
 if(order.claimed_by&&order.claimant_active)fail(409,'order_claimed');
 return assign(tx,order,employee);
}
export async function guardOrderStaff(tx,id,req,_nextStatus){
 permit(req,'orders');
 const order=await lockedOrder(tx,id),employee=await activeEmployee(tx,req.session.employee_id);
 if(order.claimed_by&&order.claimant_active&&order.claimed_by!==employee.id&&employee.role!=='owner')fail(409,'order_claimed');
 if(!order.claimed_by||!order.claimant_active)await assign(tx,order,employee);
}

function canHandoff(order,actor){
 if(!actor?.active||!eligible(actor.role)||actor.role!=='owner'&&order.claimed_by!==actor.id)fail(403,'forbidden');
 if(!openOrder(order.status)||!order.claimed_by||!order.revision)fail(409,'handoff_unavailable');
}
async function handoffOrder(tx,id,actorId,{to,revision}){
 const order=await lockedOrder(tx,id);
 // Match owner-first ordering used by staff administration; lock both eligible
 // actors consistently for transfers on different orders.
 const {rows}=await tx.query(`SELECT e.id,e.role,e.active,
  EXISTS(SELECT 1 FROM staff_telegram_links l WHERE l.employee_id=e.id) AS linked
  FROM employees e WHERE e.id=ANY($1::uuid[]) ORDER BY (e.role='owner') DESC,e.id FOR UPDATE OF e`,[[actorId,to]]);
 const actor=rows.find(e=>e.id===actorId),target=rows.find(e=>e.id===to);
 canHandoff(order,actor);
 if(order.revision!==revision)fail(409,'assignment_changed');
 if(target?.role!=='employee'||!target.active||!target.linked||order.claimed_by===to)fail(409,'handoff_target');
 const result=await assign(tx,order,target);
 await tx.query('INSERT INTO order_handoffs(order_id,from_employee,to_employee,actor) VALUES ($1,$2,$3,$4)',[id,order.claimed_by,to,actorId]);
 return result;
}

export function mountStaffDispatch(api,db){
 const authenticated=(req,res,next)=>{permit(req,'orders');next()};
 const owner=(req,res,next)=>{permit(req,'employees');next()};
 api.get('/staff/telegram-link',authenticated,async(req,res)=>{
  const row=(await db.query('SELECT telegram_id FROM staff_telegram_links WHERE employee_id=$1',[req.session.employee_id])).rows[0];
  res.json({telegram_id:row?String(row.telegram_id):null});
 });
 api.post('/staff/telegram-link',owner,async(req,res)=>{
  const {telegram_id}=z.object({telegram_id:telegramID}).strict().parse(req.body);
  const token=startPrefix+randomBytes(24).toString('base64url');
  await db.transaction(async tx=>{
   const employee=await activeEmployee(tx,req.session.employee_id);
   await tx.query(`INSERT INTO staff_telegram_link_codes(employee_id,telegram_id,digest) VALUES($1,$2,$3)
    ON CONFLICT(employee_id) DO UPDATE SET telegram_id=EXCLUDED.telegram_id,digest=EXCLUDED.digest,expires_at=EXCLUDED.expires_at`,[employee.id,telegram_id,digest(token)]);
  });
  res.set('Cache-Control','no-store').json({start:token,expires_in:300});
 });
 api.delete('/staff/telegram-link',owner,async(req,res)=>{
  await db.transaction(async tx=>{
   const employee=await activeEmployee(tx,req.session.employee_id);
   await tx.query('DELETE FROM staff_telegram_link_codes WHERE employee_id=$1',[employee.id]);
   await tx.query('DELETE FROM staff_telegram_links WHERE employee_id=$1',[employee.id]);
   await tx.query('UPDATE sessions SET expires=now() WHERE employee_id=$1 AND telegram_id IS NOT NULL',[employee.id]);
  });
  res.json({ok:true});
 });
 api.get('/staff/orders/:id/handoff',authenticated,async(req,res)=>{
  const id=z.uuid().parse(req.params.id),actorId=req.session.employee_id;
  const order=await lockedOrder(db,id,false);
  const actor=(await db.query('SELECT id,role,active FROM employees WHERE id=$1',[actorId])).rows[0];
  canHandoff(order,actor);
  const {rows}=await db.query(`SELECT e.id,COALESCE(NULLIF(trim(concat_ws(' ',c.telegram_first_name,c.telegram_last_name)),''),
     CASE WHEN e.username LIKE 'telegram-%' THEN '#'||right(l.telegram_id::text,6) ELSE e.username END) AS label
   FROM employees e JOIN staff_telegram_links l ON l.employee_id=e.id
   LEFT JOIN telegram_customers c ON c.id=l.telegram_id
   WHERE e.active AND e.role='employee' AND e.id<>$1
   ORDER BY label,e.id LIMIT 100`,[order.claimed_by]);
  res.json(rows);
 });
 api.post('/staff/orders/:id/handoff',authenticated,async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  const payload=z.object({to:z.uuid().transform(v=>v.toLowerCase()),revision:z.string().min(1).max(80)}).strict().parse(req.body);
  res.json(await db.transaction(tx=>handoffOrder(tx,id,req.session.employee_id,payload)));
 });
 api.post('/staff/orders/:id/claim',authenticated,async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  res.json(await db.transaction(tx=>claimOrder(tx,{id,employeeId:req.session.employee_id})));
 });
}

async function linkEmployee(db,token,telegramId){
 const key=digest(token);
 try{
  return await db.transaction(async tx=>{
   const peek=(await tx.query('SELECT employee_id FROM staff_telegram_link_codes WHERE digest=$1 AND telegram_id=$2 AND expires_at>now()',[key,telegramId])).rows[0];
   if(!peek)return false;
   const employee=await activeEmployee(tx,peek.employee_id);
   if(employee.role!=='owner')return false;
   const consumed=(await tx.query('DELETE FROM staff_telegram_link_codes WHERE employee_id=$1 AND digest=$2 AND telegram_id=$3 AND expires_at>now() RETURNING employee_id',[employee.id,key,telegramId])).rows[0];
   if(!consumed)return false;
   await tx.query('UPDATE sessions SET expires=now() WHERE employee_id=$1 AND telegram_id IS NOT NULL AND telegram_id<>$2',[employee.id,telegramId]);
   await tx.query(`INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES($1,$2)
    ON CONFLICT(employee_id) DO UPDATE SET telegram_id=EXCLUDED.telegram_id,linked_at=now()`,[employee.id,telegramId]);
   return true;
  });
 }catch(err){
  if(err.code==='23505'||err.status===403)return false;
  throw err;
 }
}

const safeItem=name=>Array.from(String(name??'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim()).slice(0,56).join('');
const allowedGroup=chat=>['group','supergroup'].includes(chat?.type)&&!chat.username&&!chat.active_usernames?.length&&!chat.is_forum;
const isPrivate=ctx=>ctx.chat?.type==='private'&&String(ctx.chat.id)===String(ctx.from?.id)&&telegramID.safeParse(String(ctx.from?.id)).success;
const choose=(ctx,uz,ru,en=uz)=>{
 const language=String(ctx.from?.language_code||'');
 return language.startsWith('ru')?ru:language.startsWith('en')?en:uz;
};
export function mountTelegramStaff(bot,db,{publicOrigin=process.env.PUBLIC_BASE_URL,deliverApk=sendStaffApk,dedicated=false,getStaffTelegram,getStaffUsername}={}){
 mountOwnerReport(bot,db);
 function appButton(ctx){
  let url;try{url=new URL('/business',publicOrigin);}catch{return null;}
  return url.protocol==='https:'?{text:choose(ctx,'MAXFUN Business paneli','Панель MAXFUN Business'),web_app:{url:url.href}}:null;
 }
 function staffMenu(ctx,staff){
  if(!staff)return [];
  const app=appButton(ctx);
  return [
   ...(dedicated?[[{text:choose(ctx,'Yangi va faol buyurtmalar','Новые и активные заказы'),callback_data:'staff:orders'}]]:[]),
   ...(app?[[dedicated?{...app,text:choose(ctx,'Mahsulotlar va boshqaruv','Товары и управление')}:app]]:[]),
   [{text:choose(ctx,'Xodimlar APK’sini olish','Получить APK для сотрудников'),callback_data:'staff:apk'}],
   ...(!dedicated&&eligible(staff.role)?[[{text:choose(ctx,'Xodimlar buyurtmalari','Заказы сотрудников'),callback_data:'staff:orders'}]]:[]),
  ];
 }
 async function welcomeButtons(ctx){
  if(!isPrivate(ctx))return [];
  return staffMenu(ctx,await activeTelegramStaff(db,String(ctx.from.id)));
 }
 const appSent=new Map();
 async function sendWelcomeApk(ctx){
  if(!isPrivate(ctx))return;
  const id=String(ctx.from.id);
  if(!await activeTelegramStaff(db,id))return;
  const now=Date.now();
  for(const [key,time] of appSent)if(time<=now)appSent.delete(key);
  if(appSent.has(id))return;
  appSent.set(id,now+60_000);
  try{if(!await deliverApk(bot.telegram,id,id,db))appSent.delete(id)}
  catch{appSent.delete(id);console.warn(JSON.stringify({event:'staff_apk_welcome_failed'}))}
 }
 const unavailable=c=>choose(c,'Bu bo‘lim faqat faol MAXFUN xodimlari uchun.','Этот раздел доступен только действующим сотрудникам MAXFUN.');
 for(const [command,change,success] of [
  ['staff_add',appointTelegramEmployee],
  ['staff_remove',revokeTelegramEmployee,['Xodim ruxsati bekor qilindi.','Доступ сотрудника отозван.']],
 ]){
  bot.command(command,async ctx=>{
   if(!isPrivate(ctx))return;
   const who=await activeTelegramStaff(db,String(ctx.from.id));
   if(who?.role!=='owner')return ctx.reply(choose(ctx,'Bu amal faqat do‘kon egasi uchun.','Эта команда только для владельца.'));
   const args=String(ctx.message?.text||'').trim().split(/\s+/).slice(1);
   if(args.length!==1||!telegramID.safeParse(args[0]).success)return ctx.reply('/'+command+' TELEGRAM_ID');
   try{
    await change(db,who.id,args[0],String(ctx.from.id));
    if(command==='staff_add'){
     const username=getStaffUsername?.();
     if(!/^[A-Za-z0-9_]{5,32}$/.test(username??''))return ctx.reply(choose(ctx,
      'Xodimga ruxsat berildi. Xodimlar boti hali tayyor emas; havola chiqqach, xodim o‘sha botda Start tugmasini bosishi kerak.',
      'Сотрудник добавлен. Бот для сотрудников пока не готов; когда будет ссылка, сотруднику нужно нажать Start именно в нём.',
      'Staff access granted. The staff bot is not ready yet; when its link is available, the employee should press Start there.'
     ),{protect_content:true});
     const url='https://t.me/'+username;
     // The access reply stays private; its link can be copied without forwarding any ID.
     return ctx.reply(choose(ctx,
      'Xodimga ruxsat berildi. Xodimga '+url+' havolasini yuboring. U xodimlar botida Start tugmasini bossin.',
      'Сотрудник добавлен. Отправьте ему ссылку '+url+'. Пусть нажмёт Start в боте для сотрудников.',
      'Staff access granted. Share '+url+' with the employee so they can press Start in the staff bot.'
     ),{protect_content:true,reply_markup:{inline_keyboard:[[{text:choose(ctx,'Xodimlar botini ochish','Открыть бот для сотрудников','Open staff bot'),url}]]}});
    }
    return ctx.reply(choose(ctx,...success),{protect_content:true});
   }catch(err){
    if([400,403,404,409].includes(err?.status))return ctx.reply(choose(ctx,'Bu ID uchun amal bajarilmadi. Telegram ID va xodim holatini tekshiring.','Не удалось выполнить действие для этого ID. Проверьте ID и статус сотрудника.'));
    console.warn(JSON.stringify({event:'staff_telegram_access_change_failed'}));
    return ctx.reply(choose(ctx,'Amal bajarilmadi. Keyinroq qayta urinib ko‘ring.','Не удалось изменить доступ. Попробуйте позже.'));
   }
  });
 }
 async function privateOrders(ctx){
  if(!isPrivate(ctx))return;
  const who=await activeTelegramStaff(db,String(ctx.from.id));
  if(!eligible(who?.role))return ctx.reply(unavailable(ctx));
  const {rows}=await db.query(`SELECT o.id,o.status,o.total,(o.claimed_by IS NULL OR NOT EXISTS (SELECT 1 FROM employees e WHERE e.id=o.claimed_by AND e.active AND e.role IN ('owner','employee'))) AS claimable, COALESCE((SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id=o.id),0) AS quantity
   FROM orders o WHERE o.status IN ('new','accepted','ready') AND ($1::boolean OR o.claimed_by IS NULL OR o.claimed_by=$2 OR NOT EXISTS (SELECT 1 FROM employees e WHERE e.id=o.claimed_by AND e.active AND e.role IN ('owner','employee')))
   ORDER BY CASE WHEN NOT $1::boolean AND o.claimed_by=$2 THEN o.claimed_at END DESC NULLS LAST,o.created DESC LIMIT 10`,[who.role==='owner',who.id]);
  const states={new:['Yangi','Новый'],accepted:['Qabul qilingan','Принят'],ready:['Tayyor','Готов']};
  const lines=rows.map(o=>'#'+o.id.slice(0,8)+' · '+choose(ctx,...states[o.status])+' · '+Number(o.total).toLocaleString('ru-RU')+choose(ctx,' so‘m',' сум')+' · '+o.quantity+choose(ctx,' dona',' шт.'));
  const panel=appButton(ctx);
  const actions=dedicated?rows.filter(o=>o.claimable).slice(0,10).map(o=>[{text:choose(ctx,'Olish #','Взять #')+o.id.slice(0,8),callback_data:claimPrefix+o.id}]):[];
  if(panel)actions.push([panel]);
  return ctx.reply(lines.length?[choose(ctx,'Faol MAXFUN buyurtmalari','Активные заказы MAXFUN'),...lines].join('\n'):choose(ctx,'Hozircha faol buyurtmalar yo‘q.','Активных заказов пока нет.'),{
   protect_content:true,...(actions.length?{reply_markup:{inline_keyboard:actions}}:{})
  });
 }
 bot.command('staff_orders',privateOrders);
 bot.action('staff:orders',async ctx=>{
  if(!isPrivate(ctx))return;
  try{await ctx.answerCbQuery()}catch{}
  return privateOrders(ctx);
 });
 bot.action('staff:apk',async ctx=>{
  if(!isPrivate(ctx))return;
  try{await ctx.answerCbQuery()}catch{}
  const who=await activeTelegramStaff(db,String(ctx.from.id));
  if(!who)return ctx.reply(unavailable(ctx));
  try{
   const sent=await deliverApk(bot.telegram,String(ctx.chat.id),String(ctx.from.id),db);
   if(sent)return;
  }catch{console.warn(JSON.stringify({event:'staff_apk_delivery_failed'}))}
  return ctx.reply(choose(ctx,'Xodimlar APK’si hozir mavjud emas. Biznes panelini Telegram ichida ochishingiz mumkin.','APK для сотрудников пока недоступен. Откройте панель прямо в Telegram.'));
 });
 // Enable only for the store's invite-only staff group. The bot verifies its current
 // group type and absence of public usernames before any order notification.
 const raw=process.env.MAXFUN_STAFF_CHAT_ID;
 const validGroupID=value=>/^-[1-9][0-9]{0,15}$/.test(value??'');
 async function currentGroup(){
  if(raw)return validGroupID(raw)?raw:null;
  const row=(await db.query('SELECT chat_id FROM staff_telegram_group WHERE singleton')).rows[0];
  return row?String(row.chat_id):null;
 }
 if(!dedicated)bot.command('staff_here',async ctx=>{
  const id=String(ctx.chat?.id),actor=telegramID.safeParse(String(ctx.from?.id));
  if(!actor.success||!validGroupID(id)||!allowedGroup(ctx.chat))return;
  const linked=(await db.query(`SELECT e.id FROM employees e JOIN staff_telegram_links a ON a.employee_id=e.id
    WHERE e.role='owner' AND e.active AND a.telegram_id=$1`,[actor.data])).rows[0];
  if(!linked)return;
  if(raw){await ctx.reply('Xodimlar guruhi muhit sozlamasi orqali boshqarilmoqda.');return}
  try{
   const chat=await bot.telegram.getChat(id);
   if(String(chat.id)!==id||!allowedGroup(chat))return;
   const membership=await bot.telegram.getChatMember(id,Number(actor.data));
   if(!['creator','administrator'].includes(membership.status)){
    await ctx.reply('Guruhni ulash uchun siz shu yopiq guruhning administratori bo‘lishingiz kerak.');return;
   }
   await db.transaction(async tx=>{
    const employee=await activeEmployee(tx,linked.id);
    if(employee.role!=='owner'||!(await tx.query('SELECT 1 FROM staff_telegram_links WHERE employee_id=$1 AND telegram_id=$2',[employee.id,actor.data])).rows.length)fail(403,'forbidden');
    await tx.query(`INSERT INTO staff_telegram_group(singleton,chat_id,employee_id) VALUES(true,$1,$2)
     ON CONFLICT(singleton) DO UPDATE SET chat_id=EXCLUDED.chat_id,employee_id=EXCLUDED.employee_id,linked_at=now()`,[id,employee.id]);
   });
   await ctx.reply('MAXFUN xodimlar guruhi ulandi. Yangi buyurtma xabarlari shu yopiq guruhga keladi.');
  }catch{console.warn(JSON.stringify({event:'staff_group_link_failed'}))}
 });
 async function handleStaffStart(ctx){
  const token=ctx.startPayload;
  if(typeof token!=='string'||!token.startsWith(startPrefix))return false;
  if(!isPrivate(ctx))return true;
  const id=telegramID.safeParse(String(ctx.from?.id));
  const linked=!!(id.success&&startCode.test(token)&&await linkEmployee(db,token,id.data));
  const buttons=linked?await welcomeButtons(ctx):[];
  await ctx.reply(linked?'MAXFUN xodim akkauntingiz bog‘landi.':'Havola yaroqsiz yoki muddati tugagan. Biznes panelidan yangi havola yarating.',{
   protect_content:true,...(buttons.length?{reply_markup:{inline_keyboard:buttons}}:{})
  });
  return true;
 }
 bot.action(claimAction,async ctx=>{
  const id=ctx.match?.[1],from=telegramID.safeParse(String(ctx.from?.id));
  const chatId=dedicated?null:await currentGroup();
  const validChat=dedicated?isPrivate(ctx):!!(chatId&&String(ctx.chat?.id)===chatId&&allowedGroup(ctx.chat));
  if(!validChat||!from.success||!z.uuid().safeParse(id).success){
   await ctx.answerCbQuery(dedicated?'Bu amal faqat xodimlar botining shaxsiy chatida ishlaydi.':'Bu amal faqat MAXFUNning yopiq xodimlar guruhida ishlaydi.',{show_alert:true});return;
  }
  const link=(await db.query('SELECT employee_id FROM staff_telegram_links WHERE telegram_id=$1',[from.data])).rows[0];
  if(!link){await ctx.answerCbQuery('Avval Biznes panelidagi xodim akkauntingizni Telegram bilan bog‘lang.',{show_alert:true});return}
  try{
   if(!dedicated){
    const chat=await bot.telegram.getChat(chatId);
    if(String(chat.id)!==chatId||!allowedGroup(chat)||await currentGroup()!==chatId)fail(403,'forbidden');
   }
   await db.transaction(tx=>claimOrder(tx,{id,employeeId:link.employee_id,telegramId:from.data}));
  }
  catch(err){
   if(![403,404,409].includes(err.status))throw err;
   await ctx.answerCbQuery(err.code==='order_claimed'?'Buyurtmani boshqa xodim qabul qilgan.':'Bu buyurtmani qabul qilib bo‘lmadi.',{show_alert:true});return;
  }
  await ctx.answerCbQuery('Buyurtma sizga biriktirildi. Holatini Biznes panelidan boshqaring.');
  if(dedicated)return privateOrders(ctx);
  try{await ctx.editMessageReplyMarkup({inline_keyboard:[]})}catch{}
 });
 function sendStaffAlert(chat,text,extra,bounded,transport=bot.telegram){
  if(bounded&&typeof transport.callApi==='function')
   return transport.callApi('sendMessage',{chat_id:chat,text,...extra},{signal:AbortSignal.timeout(12000)});
  return transport.sendMessage(chat,text,extra);
 }
 async function sendPrivateStaffAlert(to,text,id,ledger){
  const options=(label,data)=>({protect_content:true,reply_markup:{inline_keyboard:[[{text:label,callback_data:data}]]}});
  return routePrivateStaffTelegram(getStaffTelegram?.(),bot.telegram,(transport,dedicated)=>sendStaffAlert(
   to,text,dedicated?options('Buyurtmani olish',claimPrefix+id):options('Buyurtmalar','staff:orders'),ledger,transport
  ));
 }
 async function notifyNewOrder(id,ledger){
  if(!z.uuid().safeParse(id).success)return false;
  let sent=false,retry=false;
  try{
   const order=(await db.query("SELECT total FROM orders WHERE id=$1 AND status='new' AND claimed_by IS NULL",[id])).rows[0];
   if(!order)return false;
   const title='Yangi MAXFUN buyurtmasi: #'+id.slice(0,8);
   const alert=[title,'Jami: '+Number(order.total).toLocaleString('ru-RU')+' so‘m'].join('\n');
   const {rows:staff}=await db.query(`SELECT l.telegram_id FROM staff_telegram_links l JOIN employees e ON e.id=l.employee_id
    WHERE e.active AND e.role IN ('owner','employee') ORDER BY l.telegram_id LIMIT 40`);
   for(let i=0;i<staff.length;i+=5){
    const results=await Promise.allSettled(staff.slice(i,i+5).map(async row=>{
     const to=String(row.telegram_id);
     // Recheck after fanout selection, so newly revoked staff are skipped.
     if(ledger&&await ledger.alreadySent(to))return false;
     const who=await activeTelegramStaff(db,to);
     if(!eligible(who?.role))return false;
     await sendPrivateStaffAlert(to,alert,id,ledger);
     if(ledger)await ledger.markSent(to);
     return true;
    }));
    if(results.some(r=>r.status==='fulfilled'&&r.value))sent=true;
    if(ledger&&results.some(r=>r.status==='rejected'&&retryableStaffAlert(r.reason)))retry=true;
   }
   const chatId=await currentGroup();
   if(!chatId||ledger&&await ledger.alreadySent(chatId)){if(retry)throw Error('staff_sender_retry');return sent}
   const chat=ledger&&typeof bot.telegram.callApi==='function'?
    await bot.telegram.callApi('getChat',{chat_id:chatId},{signal:AbortSignal.timeout(12000)}):await bot.telegram.getChat(chatId);
   if(String(chat.id)!==chatId||!allowedGroup(chat)||await currentGroup()!==chatId){if(retry)throw Error('staff_sender_retry');return sent}
   const {rows}=await db.query('SELECT name,quantity FROM order_items WHERE order_id=$1 ORDER BY product_id LIMIT 9',[id]);
   const lines=rows.slice(0,8).map(row=>`• ${safeItem(row.name)} × ${row.quantity}`);
   if(rows.length>8)lines.push('• Boshqa mahsulotlar Biznes panelida');
   await sendStaffAlert(chatId,[title,...lines].join('\n'),{
    protect_content:true,reply_markup:{inline_keyboard:[[{text:'Buyurtmani olish',callback_data:claimPrefix+id}]]}
   },ledger);
   if(ledger)await ledger.markSent(chatId);
   if(retry)throw Error('staff_sender_retry');
   return true;
  }catch(error){
   if(ledger&&(retry||retryableStaffAlert(error)))throw error;
   if(!ledger)console.warn(JSON.stringify({event:'staff_order_notification_failed'}));
   return sent;
  }
 }
 async function groupReadiness(botId){
  const chatId=await currentGroup();
  if(!chatId)return 'not_configured';
  try{
   const call=(method,data)=>bot.telegram.callApi(method,data,{signal:AbortSignal.timeout(5000)});
   const chat=await call('getChat',{chat_id:chatId});
   if(String(chat.id)!==chatId||!allowedGroup(chat))return 'not_private';
   const member=await call('getChatMember',{chat_id:chatId,user_id:botId});
   return ['creator','administrator'].includes(member.status)?'ready':'bot_not_admin';
  }catch(e){
   return [400,403,404].includes(Number(e?.response?.error_code))?'group_unreachable':'check_failed';
  }
 }
 return {notifyNewOrder,handleStaffStart,welcomeButtons,sendWelcomeApk,groupReadiness};
}
