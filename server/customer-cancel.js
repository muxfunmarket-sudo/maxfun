import {z} from 'zod';
import {cancelDelivery} from './delivery.js';
import {supersedePendingSubstitutions} from './substitutions.js';
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code})};

export function mountCustomerCancel(api,db){
 api.post('/orders/:id/cancel',async(req,res)=>{
  if(req.session.staff)fail(403,'forbidden');
  const id=z.uuid().parse(req.params.id);
  const result=await cancelCustomerOrder(db,{id,actor:req.actor,telegramId:req.session.telegram_id});
  res.json(result);
 });
}
export async function cancelCustomerOrder(db,{id,actor,telegramId}){
 return db.transaction(async tx=>{
  const o=(await tx.query(`SELECT o.status,o.cancel_reason,o.inventory_reserved,o.payment_method
    FROM orders o JOIN sessions s ON s.digest=o.customer
    WHERE o.id=$1 AND (s.digest=$2 OR (NOT s.staff AND s.telegram_id=$3))
    FOR UPDATE OF o`,[id,actor,telegramId??null])).rows[0];
  if(!o)fail(404,'order_missing');
  if(o.status==='cancelled'&&o.cancel_reason==='customer_requested')return {id,status:'cancelled'};
  if(o.status!=='new')fail(409,'transition');
  if(o.payment_method==='click'){
   const p=(await tx.query('SELECT status FROM payments WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
   if(p?.status!=='awaiting_stock')fail(409,'payment_state');
  }
  await cancelDelivery(tx,id);
  await supersedePendingSubstitutions(tx,id);
  if(o.inventory_reserved)await tx.query('UPDATE products p SET stock=p.stock+i.quantity FROM order_items i WHERE i.order_id=$1 AND i.product_id=p.id',[id]);
  await tx.query("UPDATE orders SET status='cancelled',cancel_reason='customer_requested' WHERE id=$1",[id]);
  await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES($1,$2,'cancelled')",[id,actor]);
  await tx.query('INSERT INTO staff_customer_cancellations(order_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  return {id,status:'cancelled'};
 });
}

export async function sendStaffCancellation(db,send){
 // Finish on an ambiguous delivery outcome instead of possibly duplicating the notice.
 const job=await db.transaction(async tx=>{
  const row=(await tx.query(`SELECT c.order_id,c.attempts,
    (SELECT l.telegram_id::text FROM employees e JOIN staff_telegram_links l ON l.employee_id=e.id
    WHERE e.active AND (e.id=o.claimed_by OR e.role='owner')
    ORDER BY (e.id=o.claimed_by) DESC NULLS LAST,e.id LIMIT 1) AS target
    FROM staff_customer_cancellations c JOIN orders o ON o.id=c.order_id
    WHERE c.finished_at IS NULL AND c.next_attempt_at<=now()
    ORDER BY c.created_at LIMIT 1 FOR UPDATE OF c SKIP LOCKED`)).rows[0];
  if(!row)return null;
  await tx.query('UPDATE staff_customer_cancellations SET attempts=attempts+1,finished_at=now() WHERE order_id=$1',[row.order_id]);
  return row;
 });
 if(!job)return false;
 if(!job.target)return true;
 try{await send(job.target,'#'+job.order_id.slice(0,8)+' · Buyurtmani mijoz bekor qildi. / Клиент отменил заказ. / Customer cancelled the order.')}
 catch(error){
  const response=error?.response;
  if(Number(response?.error_code)===429&&job.attempts<5)await db.query(`UPDATE staff_customer_cancellations SET finished_at=NULL,
   next_attempt_at=now()+($2::int*interval '1 second') WHERE order_id=$1`,[job.order_id,Math.max(10,Math.min(3600,Number(response?.parameters?.retry_after)||30))]);
  else console.warn(JSON.stringify({event:'staff_customer_cancellation_notice_not_confirmed'}));
 }
 return true;
}
export function startCancellationNotices(db,send){
 let pending=null;
 const timer=setInterval(()=>{
  if(!pending)pending=sendStaffCancellation(db,send).catch(()=>console.warn(JSON.stringify({event:'staff_cancellation_worker_failed'}))).finally(()=>{pending=null});
 },4500);
 timer.unref();
 return {async stop(){clearInterval(timer);await pending}};
}
