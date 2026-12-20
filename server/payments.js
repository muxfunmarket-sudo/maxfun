import {randomUUID,createHash} from 'node:crypto';
import {z} from 'zod';
import {guardOrderStaff} from './staff-dispatch.js';
import {permit} from './staff.js';
import {hasPendingSubstitution} from './substitutions.js';
import {configured,normalizeReceipt,saveReceipt,readReceipt} from './receipts.js';
const sha=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code})};
export const clickEnabled=()=>Boolean(configured&&process.env.CLICK_INSTRUCTIONS?.trim());
const owner=(req,p)=>!req.session.staff&&(p.customer===req.actor||(req.session.telegram_id!=null&&String(req.session.telegram_id)===String(p.telegram_id)));
async function payment(tx,id){
 const order=(await tx.query(`SELECT o.customer,o.status AS order_status,o.total AS order_total,s.telegram_id
  FROM orders o JOIN sessions s ON s.digest=o.customer WHERE o.id=$1 FOR UPDATE OF o`,[id])).rows[0];
 if(!order)return;
 const row=(await tx.query('SELECT * FROM payments WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
 if(row)return {...order,...row};
}
export function mountPayments(api,db){
 api.get('/payment-options',(req,res)=>{
  const setup=clickEnabled(),signedIn=process.env.CLICK_REQUIRE_TELEGRAM!=='1'||!!req.session?.telegram_id;
  res.json({cash:true,click:setup&&signedIn,click_reason:!setup?'not_configured':!signedIn?'telegram_required':null});
 });
 api.get('/staff/payments',async(req,res)=>{
 permit(req,'payments');
 res.json((await db.query("SELECT p.order_id,p.amount,p.status FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.status='review' AND o.status<>'cancelled' ORDER BY o.created LIMIT 100")).rows);
 });
 api.get('/staff/payments/:id/receipt',async(req,res)=>{
 permit(req,'payments');const id=z.uuid().parse(req.params.id);
 const row=(await db.query('SELECT receipt_key FROM payments WHERE order_id=$1',[id])).rows[0];
 if(!row?.receipt_key)fail(404,'missing_receipt');
 const bytes=await readReceipt(row.receipt_key,db);if(!bytes)fail(503,'storage_unavailable');
 if(req.query.view==='inline')return res.json({image:Buffer.from(bytes).toString('base64')});
 res.set('Content-Type','image/jpeg').send(bytes);
 });
 api.post('/orders/:id/payment/:action',async(req,res)=>{
 const id=z.uuid().parse(req.params.id);
 const action=z.enum(['confirm-stock','receipt','verify','reject']).parse(req.params.action);
 const key=z.uuid().parse(req.body.key);
 if(action==='confirm-stock')permit(req,'orders');
 if(action==='verify'||action==='reject')permit(req,'payments');
 const fingerprint=sha(JSON.stringify(req.body));
 const result=await db.transaction(async tx=>{
 const p=await payment(tx,id);
 if(!p||action==='receipt'&&!owner(req,p))fail(404,'order_missing');
 if(p.order_status==='cancelled'&&action==='receipt')fail(409,'cancelled');
 const replay=(await tx.query('SELECT actor,fingerprint FROM payment_events WHERE order_id=$1 AND request_key=$2',[id,key])).rows[0];
 if(replay){if(replay.actor!==req.actor||replay.fingerprint!==fingerprint)fail(409,'key_conflict');return {status:p.status}}
 if(p.order_status==='cancelled')fail(409,'cancelled');
 let status;
 if(action==='confirm-stock'){
 if(!clickEnabled())fail(503,'click_unavailable');
 const data=z.object({key:z.uuid(),amount:z.number().int(),confirmed:z.literal(true)}).strict().parse(req.body);
 if(p.status!=='awaiting_stock'||p.order_status!=='new'||BigInt(p.amount)!==BigInt(p.order_total)||Number(p.amount)!==data.amount)fail(409,'stock_or_total');
 if(await hasPendingSubstitution(tx,id))fail(409,'substitution_pending');
 await guardOrderStaff(tx,id,req,'accepted');
 status='awaiting_receipt';
 await tx.query("UPDATE orders SET status='accepted' WHERE id=$1",[id]);
 await tx.query("INSERT INTO order_events(order_id,actor,status) VALUES ($1,$2,'accepted')",[id,req.actor]);
 await tx.query('UPDATE payments SET destination=$2 WHERE order_id=$1',[id,process.env.CLICK_INSTRUCTIONS]);
 }else if(action==='receipt'){
 if(!['awaiting_receipt','rejected'].includes(p.status))fail(409,'payment_state');
 let bytes;try{bytes=await normalizeReceipt(req.body.image)}catch{fail(400,'invalid_receipt')}
 const digest=sha(bytes),object=randomUUID();
 const used=await tx.query('INSERT INTO private_receipts(id,order_id,digest) VALUES ($1,$2,$3) ON CONFLICT(digest) DO NOTHING RETURNING id',[object,id,digest]);
 if(!used.rows.length)fail(409,'receipt_used');
 await saveReceipt(object,bytes,tx);
 await tx.query('UPDATE payments SET receipt_key=$2,receipt_digest=$3,rejection=NULL WHERE order_id=$1',[id,object,digest]);
 status='review';
 }else{
 if(p.status!=='review')fail(409,'payment_state');
 if(action==='verify'){
 const data=z.object({key:z.uuid(),funds_received:z.literal(true),amount:z.number().int(),reference:z.string().trim().min(3).max(100)}).strict().parse(req.body);
 if(Number(p.amount)!==data.amount)fail(409,'amount_mismatch');
 try{await tx.query('UPDATE payments SET transfer_reference=$2 WHERE order_id=$1',[id,data.reference.toUpperCase()])}catch(e){if(e.code==='23505')fail(409,'reference_used');throw e}
 status='verified';
 }else{
 const reason=z.string().trim().min(3).max(240).parse(req.body.reason);
 await tx.query('UPDATE payments SET rejection=$2 WHERE order_id=$1',[id,reason]);status='rejected';
 }
 }
 await tx.query('UPDATE payments SET status=$2 WHERE order_id=$1',[id,status]);
 await tx.query('INSERT INTO payment_events(order_id,actor,operation,request_key,fingerprint) VALUES ($1,$2,$3,$4,$5)',[id,req.actor,action,key,fingerprint]);
 return {status};
 });res.json(result);
 });
}
