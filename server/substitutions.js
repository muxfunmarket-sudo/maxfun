import {effectivePriceSql} from './catalog-offers.js';
import {guardOrderStaff} from './staff-dispatch.js';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {MAX_CLICK_AMOUNT} from './payment-limits.js';

const proposeSchema=z.object({original_product_id:z.uuid(),replacement_product_id:z.uuid()}).strict();
const decisionSchema=z.object({decision:z.enum(['accept','reject'])}).strict();

const fields='id,order_id,original_product_id,original_name,original_price,replacement_product_id,replacement_name,replacement_price,quantity,old_total,new_total,status';
const present=p=>({...p,old_total:Number(p.old_total),new_total:Number(p.new_total)});
const failure=(status,error)=>({status,error});
const success=(status,proposal)=>({status,proposal:present(proposal)});
const send=(res,result)=>res.status(result.status).json(result.error?{error:result.error}:result.proposal);

async function eligibleOrder(tx,orderId,order){
 if(order?.status!=='new'||order.inventory_reserved!==false)return false;
 if(order.payment_method==='cash')return true;
 if(order.payment_method!=='click')return false;
 // Caller holds the order lock. Payment actions acquire these locks in the same order.
 const payment=(await tx.query('SELECT amount,status FROM payments WHERE order_id=$1 FOR UPDATE',[orderId])).rows[0];
 return payment?.status==='awaiting_stock'&&BigInt(payment.amount)===BigInt(order.total);
}
const exceedsClickLimit=(order,total)=>order.payment_method==='click'&&(total<1n||total>BigInt(MAX_CLICK_AMOUNT));

export async function hasPendingSubstitution(tx,orderId){
 return Boolean((await tx.query("SELECT id FROM order_substitutions WHERE order_id=$1 AND status='pending'",[orderId])).rows[0]);
}

export async function supersedePendingSubstitutions(tx,orderId){
 await tx.query("UPDATE order_substitutions SET status='superseded',resolved_at=now() WHERE order_id=$1 AND status='pending'",[orderId]);
}

export async function getOrderProposals(db,ids){
 if(!ids.length)return new Map();
 const result=await db.query(`SELECT DISTINCT ON (order_id) ${fields}
 FROM order_substitutions WHERE order_id=ANY($1::uuid[])
 ORDER BY order_id,(status='pending') DESC,created DESC,id DESC`,[ids]);
 return new Map(result.rows.map(p=>[p.order_id,present(p)]));
}

async function currentTotal(tx,orderId){
 const value=(await tx.query('SELECT COALESCE(SUM(quantity::bigint * price),0) AS total FROM order_items WHERE order_id=$1',[orderId])).rows[0].total;
 return BigInt(value);
}

export function mountSubstitutions(api,db){
 api.post('/staff/orders/:id/substitution',async(req,res)=>{
  const orderId=z.uuid().parse(req.params.id);
  const {original_product_id:originalId,replacement_product_id:replacementId}=proposeSchema.parse(req.body);
  if(originalId===replacementId)return send(res,failure(400,'identical_replacement'));
  const result=await db.transaction(async tx=>{
   const order=(await tx.query('SELECT status,payment_method,inventory_reserved,total,delivery_fee FROM orders WHERE id=$1 FOR UPDATE',[orderId])).rows[0];
   if(!order)return failure(404,'order_not_found');
   if(!(await eligibleOrder(tx,orderId,order)))return failure(409,'substitution_unavailable');
   const pending=(await tx.query(`SELECT ${fields} FROM order_substitutions WHERE order_id=$1 AND status='pending'`,[orderId])).rows[0];
   if(pending)return pending.original_product_id===originalId&&pending.replacement_product_id===replacementId?success(200,pending):failure(409,'substitution_pending');
   const lines=(await tx.query('SELECT product_id,name,quantity,price FROM order_items WHERE order_id=$1 AND product_id IN ($2,$3)',[orderId,originalId,replacementId])).rows;
   const original=lines.find(p=>p.product_id===originalId);
   if(!original)return failure(404,'original_line_not_found');
   if(lines.some(p=>p.product_id===replacementId))return failure(409,'replacement_already_in_order');
   const replacement=(await tx.query(`SELECT p.id,p.name_uz,${effectivePriceSql('p')} AS price,p.sample,p.available FROM products p WHERE p.id=$1 AND p.archived_at IS NULL FOR UPDATE OF p`,[replacementId])).rows[0];
   if(!replacement?.available||replacement.sample)return failure(409,'replacement_unavailable');
   const oldTotal=await currentTotal(tx,orderId)+BigInt(order.delivery_fee);
   if(oldTotal!==BigInt(order.total))return failure(409,'order_total_changed');
   const newTotal=oldTotal+BigInt(original.quantity)*(BigInt(replacement.price)-BigInt(original.price));
   if(exceedsClickLimit(order,newTotal))return failure(409,'click_total_limit');
   if(req.session.employee_id)await guardOrderStaff(tx,orderId,req,'substitution');
   const saved=(await tx.query(`INSERT INTO order_substitutions
    (id,order_id,original_product_id,original_name,original_price,replacement_product_id,replacement_name,replacement_price,quantity,old_total,new_total,proposed_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${fields}`,
    [randomUUID(),orderId,originalId,original.name,original.price,replacement.id,replacement.name_uz,replacement.price,original.quantity,oldTotal.toString(),newTotal.toString(),req.actor])).rows[0];
   return success(201,saved);
  });
  return send(res,result);
 });

 api.post('/orders/:id/substitution/:proposalId',async(req,res)=>{
  const orderId=z.uuid().parse(req.params.id),proposalId=z.uuid().parse(req.params.proposalId);
  const {decision}=decisionSchema.parse(req.body);
  if(req.session.staff)return send(res,failure(403,'customer_only'));
  const result=await db.transaction(async tx=>{
   const order=(await tx.query(`SELECT o.status,o.payment_method,o.inventory_reserved,o.total,o.delivery_fee
    FROM orders o WHERE o.id=$1 AND (o.customer=$2 OR EXISTS
    (SELECT 1 FROM sessions s WHERE s.digest=o.customer AND s.telegram_id=$3)) FOR UPDATE`,
    [orderId,req.actor,req.session.telegram_id??null])).rows[0];
   if(!order)return failure(404,'order_not_found');
   const proposal=(await tx.query(`SELECT ${fields} FROM order_substitutions WHERE id=$1 AND order_id=$2`,[proposalId,orderId])).rows[0];
   if(!proposal)return failure(404,'substitution_not_found');
   const decided=decision==='accept'?'accepted':'rejected';
   if(proposal.status===decided)return success(200,proposal);
   if(proposal.status!=='pending'||!(await eligibleOrder(tx,orderId,order)))return failure(409,'substitution_unavailable');
   if(decision==='accept'){
    const lines=(await tx.query('SELECT product_id,name,quantity,price FROM order_items WHERE order_id=$1 AND product_id IN ($2,$3)',[orderId,proposal.original_product_id,proposal.replacement_product_id])).rows;
    const original=lines.find(p=>p.product_id===proposal.original_product_id);
    const replacement=(await tx.query(`SELECT p.name_uz,${effectivePriceSql('p')} AS price,p.sample,p.available FROM products p WHERE p.id=$1 AND p.archived_at IS NULL FOR UPDATE OF p`,[proposal.replacement_product_id])).rows[0];
    const actualTotal=await currentTotal(tx,orderId)+BigInt(order.delivery_fee);
    if(!original||original.name!==proposal.original_name||original.quantity!==proposal.quantity||original.price!==proposal.original_price||
       lines.some(p=>p.product_id===proposal.replacement_product_id)||!replacement?.available||replacement.sample||
       replacement.price!==proposal.replacement_price||replacement.name_uz!==proposal.replacement_name||
       actualTotal!==BigInt(proposal.old_total)||actualTotal!==BigInt(order.total)){
     await supersedePendingSubstitutions(tx,orderId);
     return failure(409,'substitution_changed');
    }
    const newTotal=actualTotal+BigInt(original.quantity)*(BigInt(replacement.price)-BigInt(original.price));
    if(newTotal!==BigInt(proposal.new_total)||exceedsClickLimit(order,newTotal)){
     await supersedePendingSubstitutions(tx,orderId);
     return failure(409,'substitution_changed');
    }
    await tx.query('UPDATE order_items SET product_id=$3,name=$4,price=$5 WHERE order_id=$1 AND product_id=$2',
     [orderId,proposal.original_product_id,proposal.replacement_product_id,replacement.name_uz,replacement.price]);
    await tx.query('UPDATE orders SET total=$2 WHERE id=$1',[orderId,newTotal.toString()]);
    if(order.payment_method==='click')await tx.query('UPDATE payments SET amount=$2 WHERE order_id=$1',[orderId,newTotal.toString()]);
   }
   const saved=(await tx.query(`UPDATE order_substitutions SET status=$2,decided_by=$3,resolved_at=now()
    WHERE id=$1 RETURNING ${fields}`,[proposalId,decided,req.actor])).rows[0];
   return success(200,saved);
  });
  return send(res,result);
 });
}
