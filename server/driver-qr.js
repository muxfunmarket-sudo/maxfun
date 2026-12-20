import {createHash,randomBytes} from 'node:crypto';
import {guardOrderStaff} from './staff-dispatch.js';
import {canDispatchDelivery,openOfferSql,paidDeliverySql} from './delivery.js';
import QRCode from 'qrcode';
import {z} from 'zod';

const qrCodePattern=/^[A-Za-z0-9_-]{32}$/;
const botUsernamePattern=/^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const privateTelegramId=/^[1-9][0-9]{0,15}$/;
const activeStages=new Set(['offered','assigned','picked_up','onroad']);
const digest=code=>createHash('sha256').update(code,'ascii').digest('hex');
const uuid=z.uuid();
function fail(status,code){throw Object.assign(Error(code),{status,code})}

export async function issueDriverQr(db,orderId,botUsername,req){
 if(typeof botUsername!=='string'||!botUsernamePattern.test(botUsername))fail(503,'driver_qr_bot_unavailable');
 const id=uuid.parse(orderId);
 const code=randomBytes(24).toString('base64url');
 const expiresAt=await db.transaction(async tx=>{
  // Preserve the order/delivery lock acquisition order used by the normal taxi flow.
  const order=(await tx.query('SELECT status,payment_method,total FROM orders WHERE id=$1 FOR UPDATE',[id])).rows[0];
  if(!order)fail(404,'unknown_order');
  const delivery=(await tx.query('SELECT order_id,status,customer_pays_taxi,(offer_expires_at IS NOT NULL AND offer_expires_at<=now()) AS expired FROM deliveries WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
  if(!delivery)fail(404,'unknown_delivery');
  if(order.status!=='ready'||!(await canDispatchDelivery(tx,order,delivery))||(!activeStages.has(delivery.status)||(delivery.status==='offered'&&delivery.expired)))fail(409,'driver_qr_not_ready');
  if(req?.session?.employee_id)await guardOrderStaff(tx,id,req,'qr');
  const r=await tx.query(`INSERT INTO driver_qr_tickets(order_id,token_hash,expires_at)
   VALUES ($1,$2,CURRENT_TIMESTAMP+interval '3 minutes')
   ON CONFLICT(order_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at
   RETURNING expires_at`,[id,digest(code)]);
  return r.rows[0].expires_at;
 });
 return {url:`https://t.me/${botUsername}?start=taxi_${code}`,expires_at:expiresAt};
}

// Caller is the authenticated Telegram private-chat handler, not a consumer-facing URL.
// Scan resolves an order ID only. It does not accept or assign a delivery, and the subsequent
// handler must recheck driver and delivery authorization before displaying any order data.
export async function resolveDriverQr(db,code,telegramId){
 if(typeof code!=='string'||!qrCodePattern.test(code))return null;
 const id=typeof telegramId==='string'||(typeof telegramId==='number'&&Number.isSafeInteger(telegramId))?String(telegramId):'';
 if(!privateTelegramId.test(id))return null;
 const r=(await db.query(`SELECT q.order_id FROM driver_qr_tickets q
  JOIN deliveries d ON d.order_id=q.order_id
  JOIN orders o ON o.id=q.order_id
  JOIN delivery_drivers r ON r.telegram_id=$2 AND r.approved
  WHERE q.token_hash=$1 AND q.expires_at>CURRENT_TIMESTAMP
   AND o.status='ready' AND ${paidDeliverySql('o','d')}
   AND (${openOfferSql('d','r.telegram_id')} OR (d.driver_id=r.telegram_id AND d.status IN ('assigned','picked_up','onroad')))`,[digest(code),id])).rows[0];
 return r?.order_id??null;
}

export function mountDriverQr(api,db,getBotUsername){
 api.post('/staff/orders/:id/delivery/qr',async(req,res)=>{
  if(!['owner','employee','operator'].includes(req.session?.role))fail(403,'forbidden');
  z.object({}).strict().parse(req.body??{});
  const {url,expires_at}=await issueDriverQr(db,req.params.id,await getBotUsername?.(),req);
  const image=await QRCode.toDataURL(url,{type:'image/png',width:288,margin:4,errorCorrectionLevel:'M'});
  res.set('Cache-Control','private, no-store');
  res.status(201).json({image,expires_at});
 });
}
