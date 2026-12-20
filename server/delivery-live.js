import {message,editedMessage} from 'telegraf/filters';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const active=`d.status IN ('picked_up','onroad') AND o.status='ready' AND a.approved`;
const language=ctx=>ctx.from?.language_code==='ru';
const tr=(ru,uz,rus)=>ru?rus:uz;
const privateUser=ctx=>ctx.chat?.type==='private'&&ctx.chat.id===ctx.from?.id&&positive(ctx.from?.id);
const validCoord=(value,max)=>Number.isFinite(value)&&Math.abs(value)<=max;

export async function beginDeliveryLive(db,driverId,orderId,updateId){
 if(!uuid.test(orderId)||!positive(driverId)||!positive(updateId))return false;
 const {rows}=await db.query(`
  WITH eligible AS MATERIALIZED (
   SELECT d.driver_id,d.order_id
   FROM orders o JOIN deliveries d ON d.order_id=o.id JOIN delivery_drivers a ON a.telegram_id=d.driver_id
   WHERE d.order_id=$2 AND a.telegram_id=$1 AND ${active}
   FOR SHARE OF o,d,a
  )
  INSERT INTO delivery_live_share(driver_id,order_id,expires_at,last_update)
  SELECT driver_id,order_id,now()+interval '2 minutes',$3 FROM eligible
  ON CONFLICT(driver_id) DO UPDATE SET order_id=excluded.order_id,offered_at=now(),
   expires_at=excluded.expires_at,last_update=excluded.last_update,message_id=NULL,observed_at=NULL,lat=NULL,lng=NULL,stopped=false
  WHERE delivery_live_share.last_update<excluded.last_update
  RETURNING order_id`,[driverId,orderId,updateId]);
 return rows.length===1;
}

export async function stopDeliveryLive(db,driverId,orderId,updateId){
 if(!uuid.test(orderId)||!positive(driverId)||!positive(updateId))return false;
 const {rows}=await db.query(`UPDATE delivery_live_share SET stopped=true,lat=NULL,lng=NULL,observed_at=NULL,last_update=$3
 WHERE driver_id=$1 AND order_id=$2 AND last_update<$3 AND expires_at>now() AND NOT stopped RETURNING order_id`,[driverId,orderId,updateId]);
 return rows.length===1;
}

export async function recordDeliveryLive(db,msg,{edited,updateId}){
 const source=msg?.from?.id;
 const id=msg?.message_id;
 const sent=msg?.date;
 const updated=edited?msg?.edit_date:sent;
 const location=msg?.location;
 if(msg?.chat?.type!=='private'||msg.chat.id!==source||!positive(source)||!positive(id)||
    !positive(updateId)||!positive(sent)||!positive(updated)||updated<sent||
    msg.forward_origin||msg.forward_date||msg.is_automatic_forward||msg.via_bot||!location)return false;
 const period=location.live_period;
 const stopping=edited&&period==null;
 if(!stopping&&(!positive(period)||!validCoord(location.latitude,90)||!validCoord(location.longitude,180)))return false;
 // Telegram may allow indefinitely shared pins; MAXFUN never shares one for longer than 30 minutes.
 const seconds=stopping?0:Math.min(1800,period);
 const {rows}=await db.query(`
  UPDATE delivery_live_share l SET message_id=$2,last_update=$5,
   expires_at=CASE WHEN $7 THEN l.expires_at ELSE LEAST(to_timestamp($3)+($6 * interval '1 second'),
    CASE WHEN l.message_id IS NULL THEN now()+interval '30 minutes' ELSE l.expires_at END) END,
   stopped=$7,lat=CASE WHEN $7 THEN NULL ELSE $8::double precision END,lng=CASE WHEN $7 THEN NULL ELSE $9::double precision END,
   observed_at=CASE WHEN $7 THEN NULL ELSE to_timestamp($4) END
  FROM deliveries d JOIN orders o ON o.id=d.order_id JOIN delivery_drivers a ON a.telegram_id=d.driver_id
  WHERE l.order_id=d.order_id AND l.driver_id=a.telegram_id AND l.driver_id=$1 AND ${active}
   AND l.expires_at>now() AND NOT l.stopped AND l.last_update<$5
   AND to_timestamp($3)>=date_trunc('second',l.offered_at)
   AND to_timestamp($4)<=now()+interval '5 seconds'
   AND (l.observed_at IS NULL OR to_timestamp($4)>=l.observed_at)
   AND ($7 OR to_timestamp($3)+($6 * interval '1 second')>now())
   AND (($10 AND l.message_id=$2) OR (NOT $10 AND l.message_id IS NULL))
  RETURNING l.order_id`,[source,id,sent,updated,updateId,seconds,stopping,stopping?null:location.latitude,stopping?null:location.longitude,edited]);
 return rows.length===1;
}

export function mountDeliveryLive(api,db){
 api.get('/orders/:id/driver-location',async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!req.actor||!req.session)return res.status(401).json({error:'session_required'});
  if(req.session.staff||!uuid.test(req.params.id))return res.status(404).json({error:'not_found'});
  const {rows}=await db.query(`
   SELECT l.lat,l.lng,l.observed_at FROM orders o
   LEFT JOIN deliveries d ON d.order_id=o.id AND d.status IN ('picked_up','onroad') AND o.status='ready'
   LEFT JOIN delivery_drivers a ON a.telegram_id=d.driver_id AND a.approved
   LEFT JOIN delivery_live_share l ON l.order_id=d.order_id AND l.driver_id=a.telegram_id
    AND l.expires_at>now() AND NOT l.stopped
   WHERE o.id=$1 AND (o.customer=$2 OR ($3::bigint IS NOT NULL AND EXISTS (
     SELECT 1 FROM sessions s JOIN telegram_customers c ON c.id=s.telegram_id
      WHERE s.digest=o.customer AND NOT s.staff AND c.id=$3 AND c.phone IS NOT NULL)))`,
   [req.params.id,req.actor,req.session.telegram_id??null]);
  if(!rows.length)return res.status(404).json({error:'not_found'});
  const p=rows[0];
  return res.json({location:p.observed_at?{lat:p.lat,lng:p.lng,updatedAt:p.observed_at}:null});
 });
}

export function deliveryLiveButtons(order,ru){
 if(!uuid.test(order?.order_id)||!['picked_up','onroad'].includes(order.status))return null;
 return [
  {text:tr(ru,'Jonli joylashuvni ulashish','Делиться геопозицией'),callback_data:'live:start:'+order.order_id},
  {text:tr(ru,'Ulashishni to‘xtatish','Остановить показ'),callback_data:'live:stop:'+order.order_id},
 ];
}

export function mountTelegramDeliveryLive(bot,db){
 bot.action(/^live:(start|stop):([0-9a-f-]{36})$/i,async ctx=>{
  if(!privateUser(ctx))return;
  const ru=language(ctx),[_,action,order]=ctx.match;
  try{await ctx.answerCbQuery()}catch{}
  if(action.toLowerCase()==='start'){
   const started=await beginDeliveryLive(db,ctx.from.id,order,ctx.update.update_id);
   return ctx.reply(started
    ? tr(ru,'Faqat shu buyurtmaning mijozi joylashuvingizni ko‘radi. 2 daqiqa ichida shu chatda 📎 → Joylashuv → Jonli joylashuvni ulashish ni tanlang. MAXFUN ko‘pi bilan 30 daqiqa ko‘rsatadi. Xohlaganda Telegram yoki MAXFUN tugmasi orqali to‘xtating.',
      'Геопозицию увидит только покупатель этого заказа. За 2 минуты выберите в этом чате 📎 → Геопозиция → Транслировать геопозицию. MAXFUN покажет её максимум 30 минут. Остановить показ можно в Telegram или кнопкой MAXFUN.')
    : tr(ru,'Bu buyurtmada ulashishni boshlash imkoni yo‘q.','Нельзя начать трансляцию для этого заказа.'),{protect_content:true});
  }
  const stopped=await stopDeliveryLive(db,ctx.from.id,order,ctx.update.update_id);
  return ctx.reply(stopped
   ? tr(ru,'MAXFUN joylashuvni ko‘rsatishni to‘xtatdi. Telegram uzatishini ham o‘sha xabarda to‘xtating.','MAXFUN больше не показывает геопозицию. Остановите трансляцию и в самом сообщении Telegram.')
   : tr(ru,'Bu buyurtmada faol ulashuv yo‘q.','У этого заказа нет активной трансляции.'));
 });
 bot.on(message('location'),async(ctx,next)=>{
  if(!privateUser(ctx)||!ctx.message.location.live_period)return next();
  const activated=await recordDeliveryLive(db,ctx.message,{edited:false,updateId:ctx.update.update_id});
  if(activated)return ctx.reply(tr(language(ctx),'Jonli joylashuv shu buyurtma uchun yoqildi.','Геопозиция показывается покупателю этого заказа.'),{protect_content:true});
  return next();
 });
 bot.on(editedMessage('location'),async(ctx,next)=>{
  if(privateUser(ctx)&&await recordDeliveryLive(db,ctx.editedMessage,{edited:true,updateId:ctx.update.update_id}))return;
  return next();
 });
 // Reads enforce expiry immediately; the sweep removes the stored point shortly thereafter.
 const timer=setInterval(()=>{void db.query('DELETE FROM delivery_live_share WHERE expires_at<=now()').catch(()=>{});},60_000);
 timer.unref();
 return ()=>clearInterval(timer);
}
