import {randomUUID} from 'node:crypto';

const pauseBetweenScans=4500;
const maxAttempts=7;
const warning=event=>console.warn(JSON.stringify({event}));

export function retryableStaffAlert(error){
 const code=Number(error?.response?.error_code??error?.status);
 return ![400,403,404].includes(code); // departed chats and blocked bot are permanent for this alert
}

export async function deliverOneStaffAlert(db,deliver){
 const token=randomUUID();
 const job=await db.transaction(async tx=>{
  const claim=await tx.query(`SELECT order_id,attempts,created_at FROM staff_order_alerts
    WHERE finished_at IS NULL AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<=now())
    ORDER BY next_attempt_at,created_at LIMIT 1 FOR UPDATE SKIP LOCKED`);
  const row=claim.rows[0];
  if(!row)return null;
  if(row.attempts>=maxAttempts||Date.now()-Date.parse(row.created_at)>24*60*60*1000){
   await tx.query('UPDATE staff_order_alerts SET finished_at=now(),lease_token=NULL,lease_until=NULL WHERE order_id=$1',[row.order_id]);
   return {skip:true};
  }
  await tx.query(`UPDATE staff_order_alerts SET attempts=attempts+1,lease_token=$2,lease_until=now()+interval '4 minutes'
    WHERE order_id=$1`,[row.order_id,token]);
  return row;
 });
 if(!job)return false;
 if(job.skip)return true;
 const id=job.order_id;
 const ledger={
  async alreadySent(chat){
   return (await db.query('SELECT 1 FROM staff_order_alert_receipts WHERE order_id=$1 AND chat_id=$2',[id,chat])).rows.length>0;
  },
  async markSent(chat){
   await db.query('INSERT INTO staff_order_alert_receipts(order_id,chat_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',[id,chat]);
  },
 };
 try{
  const delivered=await deliver(id,ledger);
  if(delivered===false)warning('staff_alert_no_new_destination');
  await db.query('UPDATE staff_order_alerts SET finished_at=now(),lease_token=NULL,lease_until=NULL WHERE order_id=$1 AND lease_token=$2',[id,token]);
 }catch{
  const attempt=job.attempts+1;
  if(attempt>=maxAttempts){
   await db.query('UPDATE staff_order_alerts SET finished_at=now(),lease_token=NULL,lease_until=NULL WHERE order_id=$1 AND lease_token=$2',[id,token]);
   warning('staff_alert_attempts_exhausted');
  }else{
   const seconds=Math.min(3600,15*4**(attempt-1));
   await db.query(`UPDATE staff_order_alerts SET lease_token=NULL,lease_until=NULL,next_attempt_at=now()+interval '1 second' * $3
    WHERE order_id=$1 AND lease_token=$2`,[id,token,seconds]);
  }
 }
 return true;
}

export function startStaffAlertWorker(db,deliver){
 let stopped=false,working=null,idleTicks=0;
 async function sweep(){
  for(let i=0;i<5&&!stopped;i++)if(!await deliverOneStaffAlert(db,deliver))break;
  if(++idleTicks>=120){
   idleTicks=0;
   await db.query(`DELETE FROM staff_order_alerts WHERE order_id IN (
    SELECT order_id FROM staff_order_alerts WHERE finished_at < now()-interval '14 days' LIMIT 200)`);
  }
 }
 function wake(){
  if(stopped||working)return;
  working=sweep().catch(()=>warning('staff_alert_worker_failed')).finally(()=>{working=null});
 }
 const timer=setInterval(wake,pauseBetweenScans);timer.unref();
 return {wake,async stop(){stopped=true;clearInterval(timer);await working}};
}
