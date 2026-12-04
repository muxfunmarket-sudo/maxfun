import {z} from 'zod';

const task=z.object({key:z.uuid(),amount:z.string().regex(/^[1-9][0-9]{0,18}$/),confirmed:z.literal(true)}).strict();
const driverId=z.string().regex(/^[1-9][0-9]{0,15}$/);
const paging=z.object({
 driver:driverId.optional(),
 offset:z.coerce.number().int().min(0).max(1_000_000).default(0),
}).strict();
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code})};
const owner=req=>{
 if(!req.session?.staff||req.session.role!=='owner'||!req.session.employee_id)fail(403,'forbidden');
 return req.session.employee_id;
};

// Delivery and order completion already run in this same transaction. The customer-paid
// taxi fare never enters the ledger. Old orders used delivery_fee as part of order total.
export async function recordDeliveredGoodsCash(tx,order,delivery){
 if(order.payment_method!=='cash')return;
 const goods=BigInt(order.total)-(delivery.customer_pays_taxi?0n:BigInt(order.delivery_fee));
 if(goods<=0n)return;
 await tx.query(`INSERT INTO driver_cash_entries(order_id,driver_id,kind,amount)
  VALUES($1,$2,'due',$3) ON CONFLICT (order_id) WHERE kind='due' DO NOTHING`,
 [order.id,delivery.driver_id,goods.toString()]);
}

const balancesSql=`SELECT due.order_id,due.driver_id,due.amount AS due,due.created_at,
 COALESCE(SUM(r.amount),0) AS received,due.amount-COALESCE(SUM(r.amount),0) AS outstanding
 FROM driver_cash_entries due
 LEFT JOIN driver_cash_entries r ON r.order_id=due.order_id AND r.kind='received'
 WHERE due.kind='due'
 GROUP BY due.id,due.order_id,due.driver_id,due.amount,due.created_at`;

export function mountDriverCash(api,db){
 api.get('/staff/delivery/cash',async(req,res)=>{
  owner(req);
  const {driver,offset}=paging.parse(req.query);
  const {rows:drivers}=await db.query(`WITH balances AS (${balancesSql})
   SELECT b.driver_id::text AS driver_id,d.name,SUM(b.outstanding)::text AS outstanding
   FROM balances b JOIN delivery_drivers d ON d.telegram_id=b.driver_id
   GROUP BY b.driver_id,d.name ORDER BY SUM(b.outstanding) DESC,d.name,b.driver_id LIMIT 150`);
  const {rows}=await db.query(`WITH balances AS (${balancesSql})
   SELECT b.order_id,b.driver_id::text AS driver_id,d.name,
    b.due::text,b.received::text,b.outstanding::text,b.created_at
   FROM balances b JOIN delivery_drivers d ON d.telegram_id=b.driver_id
   WHERE ($1::bigint IS NULL OR b.driver_id=$1)
   ORDER BY (b.outstanding>0) DESC,b.created_at DESC,b.order_id LIMIT 51 OFFSET $2`,[driver??null,offset]);
  res.set('Cache-Control','private, no-store').json({drivers,orders:rows.slice(0,50),more:rows.length>50});
 });
 api.post('/staff/delivery/cash/:orderId/receive',async(req,res)=>{
  const employee=owner(req);
  const orderId=z.uuid().parse(req.params.orderId);
  const {key,amount}=task.parse(req.body);
  const receipt=await db.transaction(async tx=>{
   // Serialize receipts for the same delivery and confirm the owner remains active.
   const active=(await tx.query("SELECT 1 FROM employees WHERE id=$1 AND active AND role='owner' FOR SHARE",[employee])).rows[0];
   if(!active)fail(403,'forbidden');
   const due=(await tx.query(`SELECT driver_id,amount::text FROM driver_cash_entries
    WHERE order_id=$1 AND kind='due' FOR UPDATE`,[orderId])).rows[0];
   if(!due)fail(404,'cash_due_not_found');
   const existing=(await tx.query(`SELECT id::text,order_id,amount::text FROM driver_cash_entries
    WHERE order_id=$1 AND kind='received' AND request_key=$2`,[orderId,key])).rows[0];
   if(existing){
    if(existing.amount!==amount)fail(409,'cash_receipt_conflict');
    return existing;
   }
   const settled=(await tx.query(`SELECT COALESCE(SUM(amount),0)::text AS amount FROM driver_cash_entries
    WHERE order_id=$1 AND kind='received'`,[orderId])).rows[0];
   if(BigInt(amount)>BigInt(due.amount)-BigInt(settled.amount))fail(409,'cash_exceeds_balance');
   return (await tx.query(`INSERT INTO driver_cash_entries(order_id,driver_id,kind,amount,owner_employee_id,request_key)
    VALUES($1,$2,'received',$3,$4,$5) RETURNING id::text,order_id,amount::text`,[orderId,due.driver_id,amount,employee,key])).rows[0];
  });
  res.set('Cache-Control','private, no-store').json(receipt);
 });
}
