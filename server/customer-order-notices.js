import {classifyTelegramDelivery,sendPrivateTelegramNotice,startOrderNotificationWorker} from './order-notification-worker.js';

const copy={
 new:['Buyurtma qabul qilindi.','Заказ получен.','Order received.'],
 accepted:['Do‘kon buyurtmani tasdiqladi.','Магазин подтвердил заказ.','Order confirmed by the store.'],
 ready:['Buyurtma tayyor.','Заказ готов.','Order ready.'],
 collected:['Buyurtma topshirildi.','Заказ выдан.','Order handed over.'],
 cancelled:['Buyurtma bekor qilindi.','Заказ отменён.','Order cancelled.'],
};

async function claimNotice(db){
 return db.transaction(async tx=>{
  const job=(await tx.query(`SELECT n.sequence,n.order_id,n.status,n.telegram_id,n.attempts
   FROM customer_order_notices n WHERE n.state='pending' AND n.next_attempt_at<=now()
   AND NOT EXISTS (SELECT 1 FROM customer_order_notices prior
    WHERE prior.order_id=n.order_id AND prior.telegram_id=n.telegram_id AND prior.sequence<n.sequence
    AND (prior.state='pending' OR (prior.state='attempted' AND prior.hold_until>now())))
   ORDER BY n.next_attempt_at,n.sequence LIMIT 1 FOR UPDATE OF n SKIP LOCKED`)).rows[0];
  if(!job)return null;
  const allows=(await tx.query(`SELECT 1 FROM customer_order_notices n JOIN orders o ON o.id=n.order_id
   JOIN sessions s ON s.digest=o.customer AND NOT s.staff AND s.telegram_id=n.telegram_id
   WHERE n.sequence=$1 AND n.expires_at>now()`,[job.sequence])).rows.length===1;
  if(!allows){
   await tx.query("UPDATE customer_order_notices SET state='skipped',finished_at=now() WHERE sequence=$1",[job.sequence]);
   return {skip:true};
  }
  // A timed-out request may have arrived. Hold later statuses briefly and never repeat this
  // attempt unless Telegram explicitly rejects it (flood control).
  await tx.query(`UPDATE customer_order_notices SET state='attempted',attempts=attempts+1,
   hold_until=now()+interval '30 seconds' WHERE sequence=$1`,[job.sequence]);
  return {...job,attempts:job.attempts+1};
 });
}
function ordersShortcut(publicOrigin){
 try{
  const url=new URL('/?tab=orders',publicOrigin);
  if(url.protocol==='https:')return [[{text:'MAXFUN · Orders',web_app:{url:url.href}}]];
 }catch{}
 return undefined;
}
export async function deliverOneCustomerNotice(db,telegram,{publicOrigin}={}){
 if(!telegram)return false;
 const job=await claimNotice(db);
 if(!job)return false;
 if(job.skip)return true;
 const text=['MAXFUN #'+job.order_id.slice(0,8),...copy[job.status]].join('\n');
 let outcome={state:'sent',delay:0};
 try{await sendPrivateTelegramNotice(telegram,job.telegram_id,text,ordersShortcut(publicOrigin));}
 catch(error){outcome=classifyTelegramDelivery(error,job.attempts);}
 await db.query(`UPDATE customer_order_notices SET state=$2,next_attempt_at=now()+$3::integer*interval '1 second',
  hold_until=NULL,finished_at=CASE WHEN $2='pending' THEN NULL ELSE now() END
  WHERE sequence=$1 AND state='attempted'`,[job.sequence,outcome.state,outcome.delay]);
 return true;
}
export function startCustomerOrderNotices(db,telegram,{publicOrigin}={}){
 return startOrderNotificationWorker(()=>deliverOneCustomerNotice(db,telegram,{publicOrigin}),'customer_order_notices_worker_failed');
}
