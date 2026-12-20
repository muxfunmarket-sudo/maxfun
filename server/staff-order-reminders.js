import {classifyTelegramDelivery,privateStaffNoticeSender,startOrderNotificationWorker} from './order-notification-worker.js';

async function expandStaffReminder(db){
 return db.transaction(async tx=>{
  const job=(await tx.query(`SELECT order_id,stage FROM staff_order_reminders
    WHERE expanded_at IS NULL AND due_at<=now() ORDER BY due_at,order_id,stage LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
  if(!job)return false;
  await tx.query(`INSERT INTO staff_order_reminder_deliveries(order_id,stage,telegram_id)
   SELECT o.id,$2::smallint,l.telegram_id FROM orders o JOIN employees e ON e.active
   JOIN staff_telegram_links l ON l.employee_id=e.id
   WHERE o.id=$1 AND o.status='new' AND o.claimed_by IS NULL
    AND e.role=CASE $2::smallint WHEN 5 THEN 'employee' ELSE 'owner' END
   ORDER BY l.telegram_id LIMIT 40 ON CONFLICT DO NOTHING`,[job.order_id,job.stage]);
  await tx.query('UPDATE staff_order_reminders SET expanded_at=now() WHERE order_id=$1 AND stage=$2',[job.order_id,job.stage]);
  return true;
 });
}

async function claimStaffDelivery(db){
 return db.transaction(async tx=>{
  const job=(await tx.query(`SELECT order_id,stage,telegram_id,attempts FROM staff_order_reminder_deliveries
   WHERE state='pending' AND next_attempt_at<=now()
   ORDER BY next_attempt_at,order_id,stage,telegram_id LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
  if(!job)return null;
  const key=[job.order_id,job.stage,job.telegram_id];
  const allows=(await tx.query(`SELECT 1 FROM orders o JOIN staff_telegram_links l ON l.telegram_id=$3
   JOIN employees e ON e.id=l.employee_id AND e.active
   JOIN staff_order_reminders r ON r.order_id=o.id AND r.stage=$2
   WHERE o.id=$1 AND o.status='new' AND o.claimed_by IS NULL AND r.due_at>now()-interval '1 hour'
   AND e.role=CASE $2::smallint WHEN 5 THEN 'employee' ELSE 'owner' END`,key)).rows.length===1;
  if(!allows){
   await tx.query(`UPDATE staff_order_reminder_deliveries SET state='skipped',finished_at=now()
    WHERE order_id=$1 AND stage=$2 AND telegram_id=$3`,key);
   return {skip:true};
  }
  // Commit the attempt before the external send, so reply-timeout/crash cannot cause a duplicate.
  await tx.query(`UPDATE staff_order_reminder_deliveries SET state='attempted',attempts=attempts+1,finished_at=now()
   WHERE order_id=$1 AND stage=$2 AND telegram_id=$3`,key);
  return {...job,key,attempts:job.attempts+1};
 });
}

export async function deliverOneStaffReminder(db,telegram,{customerTelegram}={}){
 if(!telegram&&!customerTelegram)return false;
 const expanded=await expandStaffReminder(db);
 const job=await claimStaffDelivery(db);
 if(!job)return expanded;
 if(job.skip)return true;
 const ref='#'+job.order_id.slice(0,8);
 const text='MAXFUN '+ref+'\n'+job.stage+' daqiqa: buyurtma olinmagan.\n'+job.stage+' мин.: заказ не принят.\n'+job.stage+' min: order still unclaimed.';
 let outcome={state:'sent',delay:0};
 try{
  const buttons=[[{text:'MAXFUN Business',callback_data:'staff:orders'}]];
  await privateStaffNoticeSender(()=>telegram,customerTelegram)(job.telegram_id,text,buttons);
 }
 catch(error){outcome=classifyTelegramDelivery(error,job.attempts);}
 await db.query(`UPDATE staff_order_reminder_deliveries SET state=$4,next_attempt_at=now()+$5::integer*interval '1 second',
   finished_at=CASE WHEN $4='pending' THEN NULL ELSE now() END
   WHERE order_id=$1 AND stage=$2 AND telegram_id=$3 AND state='attempted'`,[...job.key,outcome.state,outcome.delay]);
 return true;
}
export function startStaffOrderReminders(db,telegram,options){
 const resolve=typeof telegram==='function'?telegram:()=>telegram;
 return startOrderNotificationWorker(()=>deliverOneStaffReminder(db,resolve(),options),'staff_order_reminders_worker_failed');
}
