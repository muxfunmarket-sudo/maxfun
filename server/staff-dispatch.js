import {createHash,randomBytes} from 'node:crypto';
import {z} from 'zod';
import {permit} from './staff.js';

const digest=token=>createHash('sha256').update(token).digest('hex');
const eligible=role=>role==='owner'||role==='operator';
const telegramID=z.string().regex(/^[1-9][0-9]{0,15}$/);
const claimPrefix='staff-claim:';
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
async function lockedOrder(tx,id){
 const row=(await tx.query('SELECT id,status,claimed_by FROM orders WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!row)fail(404,'unknown_order');
 return row;
}
async function assign(tx,order,employee){
 await tx.query('UPDATE orders SET claimed_by=$2,claimed_at=now() WHERE id=$1',[order.id,employee.id]);
 return {id:order.id,claimed_by:employee.id};
}
export async function claimOrder(tx,{id,employeeId,telegramId}){
 const order=await lockedOrder(tx,id),employee=await activeEmployee(tx,employeeId);
 if(telegramId&&!(await tx.query('SELECT 1 FROM staff_telegram_links WHERE employee_id=$1 AND telegram_id=$2',[employeeId,telegramId])).rows.length)fail(403,'forbidden');
 if(!['new','accepted','ready'].includes(order.status))fail(409,'transition');
 if(order.claimed_by===employee.id)return {id,claimed_by:employee.id};
 if(order.claimed_by)fail(409,'order_claimed');
 return assign(tx,order,employee);
}
export async function guardOrderStaff(tx,id,req,_nextStatus){
 permit(req,'orders');
 const order=await lockedOrder(tx,id),employee=await activeEmployee(tx,req.session.employee_id);
 if(order.claimed_by&&order.claimed_by!==employee.id&&employee.role!=='owner')fail(409,'order_claimed');
 if(!order.claimed_by)await assign(tx,order,employee);
}

export function mountStaffDispatch(api,db){
 const authenticated=(req,res,next)=>{permit(req,'orders');next()};
 api.get('/staff/telegram-link',authenticated,async(req,res)=>{
  const row=(await db.query('SELECT telegram_id FROM staff_telegram_links WHERE employee_id=$1',[req.session.employee_id])).rows[0];
  res.json({telegram_id:row?String(row.telegram_id):null});
 });
 api.post('/staff/telegram-link',authenticated,async(req,res)=>{
  const {telegram_id}=z.object({telegram_id:telegramID}).strict().parse(req.body);
  const token=startPrefix+randomBytes(24).toString('base64url');
  await db.transaction(async tx=>{
   const employee=await activeEmployee(tx,req.session.employee_id);
   await tx.query(`INSERT INTO staff_telegram_link_codes(employee_id,telegram_id,digest) VALUES($1,$2,$3)
    ON CONFLICT(employee_id) DO UPDATE SET telegram_id=EXCLUDED.telegram_id,digest=EXCLUDED.digest,expires_at=EXCLUDED.expires_at`,[employee.id,telegram_id,digest(token)]);
  });
  res.set('Cache-Control','no-store').json({start:token,expires_in:300});
 });
 api.delete('/staff/telegram-link',authenticated,async(req,res)=>{
  await db.transaction(async tx=>{
   const employee=await activeEmployee(tx,req.session.employee_id);
   await tx.query('DELETE FROM staff_telegram_link_codes WHERE employee_id=$1',[employee.id]);
   await tx.query('DELETE FROM staff_telegram_links WHERE employee_id=$1',[employee.id]);
  });
  res.json({ok:true});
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
   const consumed=(await tx.query('DELETE FROM staff_telegram_link_codes WHERE employee_id=$1 AND digest=$2 AND telegram_id=$3 AND expires_at>now() RETURNING employee_id',[employee.id,key,telegramId])).rows[0];
   if(!consumed)return false;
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
export function mountTelegramStaff(bot,db){
 // Enable only for the store's invite-only staff group. The bot verifies its current
 // group type and absence of public usernames before any order notification.
 const raw=process.env.MAXFUN_STAFF_CHAT_ID;
 const validGroupID=value=>/^-[1-9][0-9]{0,15}$/.test(value??'');
 async function currentGroup(){
  if(raw)return validGroupID(raw)?raw:null;
  const row=(await db.query('SELECT chat_id FROM staff_telegram_group WHERE singleton')).rows[0];
  return row?String(row.chat_id):null;
 }
 bot.command('staff_here',async ctx=>{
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
  if(ctx.chat?.type!=='private')return true;
  const id=telegramID.safeParse(String(ctx.from?.id));
  const linked=!!(id.success&&startCode.test(token)&&await linkEmployee(db,token,id.data));
  await ctx.reply(linked?'MAXFUN xodim akkauntingiz bog‘landi.':'Havola yaroqsiz yoki muddati tugagan. Biznes panelidan o‘z Telegram ID raqamingizga yangi havola yarating.');
  return true;
 }
 bot.action(claimAction,async ctx=>{
  const id=ctx.match?.[1],from=telegramID.safeParse(String(ctx.from?.id));
  const chatId=await currentGroup();
  if(!chatId||String(ctx.chat?.id)!==chatId||!allowedGroup(ctx.chat)||!from.success||!z.uuid().safeParse(id).success){
   await ctx.answerCbQuery('Bu amal faqat MAXFUNning yopiq xodimlar guruhida ishlaydi.',{show_alert:true});return;
  }
  const link=(await db.query('SELECT employee_id FROM staff_telegram_links WHERE telegram_id=$1',[from.data])).rows[0];
  if(!link){await ctx.answerCbQuery('Avval Biznes panelidagi xodim akkauntingizni Telegram bilan bog‘lang.',{show_alert:true});return}
  try{
   const chat=await bot.telegram.getChat(chatId);
   if(String(chat.id)!==chatId||!allowedGroup(chat)||await currentGroup()!==chatId)fail(403,'forbidden');
   await db.transaction(tx=>claimOrder(tx,{id,employeeId:link.employee_id,telegramId:from.data}));
  }
  catch(err){
   if(![403,404,409].includes(err.status))throw err;
   await ctx.answerCbQuery(err.code==='order_claimed'?'Buyurtmani boshqa xodim qabul qilgan.':'Bu buyurtmani qabul qilib bo‘lmadi.',{show_alert:true});return;
  }
  await ctx.answerCbQuery('Buyurtma sizga biriktirildi. Holatini Biznes panelidan boshqaring.');
  try{await ctx.editMessageReplyMarkup({inline_keyboard:[]})}catch{}
 });
 async function notifyNewOrder(id){
  if(!z.uuid().safeParse(id).success)return false;
  try{
   const chatId=await currentGroup();
   if(!chatId)return false;
   const chat=await bot.telegram.getChat(chatId);
   if(String(chat.id)!==chatId||!allowedGroup(chat))return false;
   const exists=(await db.query("SELECT 1 FROM orders WHERE id=$1 AND status='new' AND claimed_by IS NULL",[id])).rows.length;
   if(!exists)return false;
   const {rows}=await db.query('SELECT name,quantity FROM order_items WHERE order_id=$1 ORDER BY product_id LIMIT 9',[id]);
   const lines=rows.slice(0,8).map(row=>`• ${safeItem(row.name)} × ${row.quantity}`);
   if(rows.length>8)lines.push('• Boshqa mahsulotlar Biznes panelida');
   await bot.telegram.sendMessage(chatId,[`Yangi MAXFUN buyurtmasi: #${id.slice(0,8)}`,...lines].join('\n'),{
    protect_content:true,reply_markup:{inline_keyboard:[[{text:'Buyurtmani olish',callback_data:claimPrefix+id}]]}
   });
   return true;
  }catch{console.warn(JSON.stringify({event:'staff_order_notification_failed'}));return false}
 }
 return {notifyNewOrder,handleStaffStart};
}
