import {classifyTelegramDelivery,privateStaffNoticeSender,sendPrivateTelegramNotice,startOrderNotificationWorker} from './order-notification-worker.js';

const copy={
 replacement:['Almashtirish taklifi bor. «Buyurtmalarim»da javob bering.','Предложена замена. Ответьте в «Моих заказах».','A replacement is proposed. Respond in My orders.'],
 click_ready:['Do‘kon summani tasdiqladi. To‘lovdan oldin «Buyurtmalarim»ni oching.','Магазин подтвердил сумму. Откройте «Мои заказы» перед оплатой.','The store confirmed the total. Open My orders before paying.'],
 receipt_review:['Yangi CLICK cheki tekshiruv kutmoqda.','Новый чек CLICK ждёт проверки.','A new CLICK receipt needs review.'],
};

async function claim(db){
 return db.transaction(async tx=>{
  const {rows:[job]}=await tx.query(`SELECT id,order_id,kind,telegram_id,attempts FROM commerce_action_notices
    WHERE state='pending' AND next_attempt_at<=now() ORDER BY next_attempt_at,id
    LIMIT 1 FOR UPDATE SKIP LOCKED`);
  if(!job)return null;
  // Recheck the exact event and current private recipient before committing a send attempt.
  // Do not hold locks during Telegram requests; an unknown result is never auto-resubmitted.
  const {rows}=await tx.query(`SELECT 1 FROM commerce_action_notices n
   JOIN orders o ON o.id=n.order_id AND o.status<>'cancelled'
   LEFT JOIN payments p ON p.order_id=n.order_id
   WHERE n.id=$1 AND n.expires_at>now() AND (
    (n.kind='receipt_review' AND p.status='review' AND p.receipt_key=n.event_id AND EXISTS (
      SELECT 1 FROM staff_telegram_links l JOIN employees e ON e.id=l.employee_id
      WHERE e.id=n.employee_id AND l.telegram_id=n.telegram_id AND e.active
      AND (e.role IN ('owner','cashier') OR (e.role='employee' AND e.can_verify_payments))))
    OR (n.kind IN ('replacement','click_ready') AND EXISTS (
      SELECT 1 FROM sessions s WHERE s.digest=o.customer AND NOT s.staff AND s.telegram_id=n.telegram_id)
     AND ((n.kind='replacement' AND o.status='new' AND EXISTS (
       SELECT 1 FROM order_substitutions x WHERE x.order_id=n.order_id AND x.id=n.event_id AND x.status='pending'))
      OR (n.kind='click_ready' AND o.status='accepted' AND p.status='awaiting_receipt')))
   )`,[job.id]);
  if(rows.length===0){
   await tx.query("UPDATE commerce_action_notices SET state='skipped',finished_at=now() WHERE id=$1",[job.id]);
   return {skip:true};
  }
  await tx.query("UPDATE commerce_action_notices SET state='attempted',attempts=attempts+1 WHERE id=$1",[job.id]);
  return {...job,attempts:job.attempts+1};
 });
}
function shortcut(origin,staff){
 try{
  const uri=new URL(staff?'/business':'/?tab=orders',origin);
  if(uri.protocol==='https:'&&!uri.username&&!uri.password)
   return [[{text:staff?'Cheklarni ochish · Чеки · Receipts':'Buyurtmalarim · Мои заказы · My orders',web_app:{url:uri.href}}]];
 }catch{}
 return undefined;
}
export async function deliverOneCommerceNotice(db,{customerTelegram,staffSender,publicOrigin}){
 if(!customerTelegram||!staffSender)return false;
 const job=await claim(db);
 if(!job)return false;
 if(job.skip)return true;
 const staff=job.kind==='receipt_review';
 const text=['MAXFUN #'+job.order_id.slice(0,8),...copy[job.kind]].join('\n');
 const buttons=shortcut(publicOrigin,staff);
 let outcome={state:'sent',delay:0};
 try{
  if(staff)await staffSender(job.telegram_id,text,buttons);
  else await sendPrivateTelegramNotice(customerTelegram,job.telegram_id,text,buttons);
 }catch(error){outcome=classifyTelegramDelivery(error,job.attempts);}
 await db.query(`UPDATE commerce_action_notices SET state=$2,next_attempt_at=now()+$3::integer*interval '1 second',
   finished_at=CASE WHEN $2='pending' THEN NULL ELSE now() END WHERE id=$1 AND state='attempted'`,
  [job.id,outcome.state,outcome.delay]);
 return true;
}
export function startCommerceActionNotices(db,{customerTelegram,getStaffTelegram,publicOrigin}){
 const staffSender=privateStaffNoticeSender(getStaffTelegram,customerTelegram);
 return startOrderNotificationWorker(
  ()=>deliverOneCommerceNotice(db,{customerTelegram,staffSender,publicOrigin}),'commerce_action_notices_worker_failed');
}
