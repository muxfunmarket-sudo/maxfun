import {mountCustomerCancel} from './customer-cancel.js';
import {requestLimit,cleanExpiredSessions} from './request-limits.js';
import {getStoreLocation,getStorePhone} from './store-location.js';
import {effectivePriceSql,mountPublicCatalogOffers,mountStaffCatalogOffers} from './catalog-offers.js';
import {mountStaffDispatch,guardOrderStaff} from './staff-dispatch.js';
import {mountDriverQr} from './driver-qr.js';
import {mountDeliveryLive} from './delivery-live.js';
import {calculateOrder,checkoutStatus,placeOrder} from './order-core.js';
import {getDeliveries,mountDeliveryPublic,mountDeliveryStaff,cancelDelivery} from './delivery.js';
import {mountStaffAuth} from './staff-auth.js';
import {mountStaffApkUpload} from './staff-apk.js';
import {mountTelegram,verifyInitData} from './telegram.js';
import {mountAndroidLink} from './android-link.js';
import {mountAppUpdate} from './app-update.js';
import {mountSubstitutions,getOrderProposals,hasPendingSubstitution,supersedePendingSubstitutions} from './substitutions.js';
import {mountCatalog,mountPublicProductPhotos,listPublicProducts,productCategory} from './catalog.js';
import express from 'express';
import {randomBytes,createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {openDatabase} from './db.js';
import {bootstrap,mountEmployees,mountStaffLogin,permit} from './staff.js';
import {clickEnabled,mountPayments} from './payments.js';
const db=await openDatabase();
await bootstrap(db);
const app=express();
const prod=process.env.NODE_ENV==='production';
const hash=s=>createHash('sha256').update(s).digest('hex');
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code})};
app.disable('x-powered-by');
// Hosted behind one ingress hop. For direct deployments explicitly set TRUST_PROXY=0.
app.set('trust proxy',process.env.TRUST_PROXY==='0'?false:1);
const sweep=setInterval(()=>void cleanExpiredSessions(db).catch(()=>console.warn(JSON.stringify({event:'expired_session_cleanup_failed'}))),300_000);
sweep.unref();
app.use((req,res,next)=>{
  res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self' https://telegram.org/js/telegram-web-app.js; img-src 'self' data: blob:; style-src 'self'; frame-ancestors 'self' https://web.telegram.org"});
  if(req.path.startsWith('/api'))res.set('Cache-Control','no-store');
  if(req.method==='POST' && (!req.is('application/json') || req.headers.origin && req.headers.origin!==(process.env.PUBLIC_BASE_URL||'http://'+req.get('host'))))return res.status(403).json({error:'origin'});
  next();
});
app.use('/api/v1/orders/:id/payment/receipt',express.json({limit:'1450kb'}));
const normalJson=express.json({limit:'600kb'});
app.use((req,res,next)=>{
 if(req.method==='POST'&&/^\/api\/v1\/staff\/catalog\/products\/?$/i.test(req.path))return next();
 return normalJson(req,res,next);
});
app.get('/health',(_,res)=>res.json({ok:true}));
app.get('/ready',async(_,res)=>{await db.query('SELECT 1');res.json({ok:true})});
const api=express.Router();app.use('/api/v1',api);
api.use(async(req,res,next)=>{
 const bearer=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1];
 // The storefront and Business can share one browser. Resolve the intended
 // session by route, including the staff-only actions on the payment URL.
 const cookies=req.headers.cookie||'';
 const customer=/(?:^|;\s*)maxfun=([a-f0-9]{64})(?:;|$)/.exec(cookies)?.[1];
 const staff=/(?:^|;\s*)maxfun_staff=([a-f0-9]{64})(?:;|$)/.exec(cookies)?.[1];
 const business=/^\/staff(?:\/|$)/i.test(req.path)||/^\/orders\/[^/]+\/payment\/(?:confirm-stock|verify|reject)\/?$/i.test(req.path);
 // Older Business clients had only maxfun. The database role and permission
 // checks still apply, including when the new cookie has expired or was revoked.
 req.sessionCookie=business&&staff?'maxfun_staff':'maxfun';
 const token=bearer||(business&&staff?staff:customer);
 req.actor=token?hash(token):null;
 req.session=req.actor?(await db.query('SELECT s.staff,s.telegram_id,s.employee_id,e.role,e.can_verify_payments,s.android_client FROM sessions s LEFT JOIN employees e ON e.id=s.employee_id WHERE s.digest=$1 AND s.expires>now() AND s.android_client=$2 AND (NOT s.staff OR e.active)',[req.actor,!!bearer])).rows[0]:null;
 next();
});
async function session(res,staff,telegramId=null,employeeId=null){
 const token=randomBytes(32).toString('hex');
 await db.query("INSERT INTO sessions(digest,staff,expires,telegram_id,employee_id) VALUES ($1,$2,now()+ interval '7 days',$3,$4)",[hash(token),staff,telegramId,employeeId]);
 res.cookie(staff?'maxfun_staff':'maxfun',token,{httpOnly:true,secure:prod,sameSite:'strict',maxAge:604800000,path:'/'});
}
const telegram=mountTelegram(api,db,session);
mountStaffAuth(api,db,session,verifyInitData);
mountStaffApkUpload(api,db);
mountDeliveryPublic(api,db);
mountAndroidLink(api,db);
mountAppUpdate(api);
mountPublicCatalogOffers(api,db);
api.get('/store/contact',(_req,res)=>{
 const {address,mapUrl}=getStoreLocation();
 const phone=getStorePhone();
 res.json({name:'Oken Market',...(phone?{phone}:{}),...(address?{address}:{}),...(mapUrl?{mapUrl}:{})});
});
api.post('/session',requestLimit(25,req=>(!req.session||req.session.staff)&&req.ip),async(req,res)=>{
 if(!req.session||req.session.staff)await session(res,false);
 res.json({ok:true});
});
const staffIpLimit=requestLimit(30,req=>req.ip);
const staffLoginLimit=requestLimit(10,req=>req.ip+'|'+String(req.body?.username??'').slice(0,40).toLowerCase());
mountStaffLogin(api,db,session,(req,res,next)=>staffIpLimit(req,res,()=>staffLoginLimit(req,res,next)));
mountPublicProductPhotos(api,db);
api.get('/products',async(req,res)=>{
 const q=z.string().max(100).parse(req.query.q||'');
 const offset=z.coerce.number().int().min(0).max(1000000).parse(req.query.offset||0);
 const category=z.union([productCategory,z.literal('drinks')]).optional().parse(req.query.category);
 // Small compatibility window for installed APK 1.0.5 and earlier: send real purchasable IDs.
 if(req.query.grouped==='1')return res.json(await listPublicProducts(db,{q,offset,category:category??null}));
 const rows=(await db.query(`SELECT p.id,p.sku,p.name_uz,p.name_ru,${effectivePriceSql('p')} AS price,p.category,p.sample,p.available,
 CASE WHEN p.available AND NOT p.sample THEN 999 ELSE 0 END AS stock,
 (g.shared_jpeg_base64 IS NOT NULL OR EXISTS (SELECT 1 FROM product_photos WHERE product_id=p.id)) AS has_photo
 FROM products p LEFT JOIN product_groups g ON g.id=p.group_id WHERE p.archived_at IS NULL
 AND (p.name_uz ILIKE $1 OR p.name_ru ILIKE $1 OR p.sku=$2 OR p.barcode=upper(trim($2)))
 AND ($4::text IS NULL OR p.category=$4 OR ($4='drinks' AND p.category IN ('water','soft-drinks','juices'))) ORDER BY p.sample,p.sku LIMIT 24 OFFSET $3`,['%'+q+'%',q,offset,category??null])).rows;
 res.json(rows);
});
api.use((req,res,next)=>{if(!req.session)fail(401,'session_required');next()});
api.use('/staff',(req,res,next)=>{if(!req.session.staff)fail(403,'forbidden');next()});
api.post(['/logout','/staff/logout'],async(req,res)=>{
 await db.query('UPDATE sessions SET expires=now() WHERE digest=$1',[req.actor]);
 if(!req.session.android_client)res.clearCookie(req.sessionCookie,{path:'/'});
 res.json({ok:true});
});
api.use('/staff/catalog',(req,res,next)=>{permit(req,(req.method==='POST'&&/^\/(products|groups\/[a-f0-9-]+\/variants)\/?$/i.test(req.path)||req.method==='GET'&&/^\/groups\/?$/i.test(req.path))?'catalog.create':'catalog');next()});
api.use('/staff/orders',(req,res,next)=>{permit(req,'orders');next()});
mountEmployees(api,db);
mountPayments(api,db);
mountCustomerCancel(api,db);
api.post('/staff/catalog/products',express.json({limit:'3400kb'}));
mountCatalog(api,db);
api.use('/staff/catalog/offers',(req,res,next)=>{permit(req,'employees');next()});
mountStaffCatalogOffers(api,db);
mountSubstitutions(api,db);
mountDeliveryStaff(api,db,telegram?.notifyOffer);
mountStaffDispatch(api,db);
mountDriverQr(api,db,()=>telegram?.getBotUsername?.());
mountDeliveryLive(api,db);
api.post('/checkout/quote',async(req,res)=>res.json(await calculateOrder(db,req.body.items,req.body.shipping)));
api.post('/checkout/status',requestLimit(30,req=>req.actor),async(req,res)=>{
 res.json(await checkoutStatus(db,req.actor,req.session,req.body));
});
api.post('/orders',requestLimit(60,req=>req.ip),requestLimit(15,req=>req.actor),async(req,res)=>{
 const {created,...order}=await placeOrder(db,req.actor,req.body);
 if(created&&telegram?.notifyNewOrder)void Promise.resolve(telegram.notifyNewOrder(order.id)).catch(()=>{});
 res.json(order);
});
async function withProposals(rows,staff=false){
 const ids=rows.map(o=>o.id);
 const [proposals,deliveries]=await Promise.all([getOrderProposals(db,ids),getDeliveries(db,ids,{staff})]);
 return rows.map(o=>{
  const delivery=deliveries.get(o.id)??null;
  return {...o,proposal:proposals.get(o.id)??null,delivery:delivery&&o.address_hidden?{...delivery,address:null,lat:null,lng:null}:delivery};
 });
}
api.get('/orders',async(req,res)=>{
 if(req.session.staff)fail(403,'forbidden');
 const {rows}=await db.query(`SELECT o.id,o.total,o.status,o.created,o.payment_method,
  p.status AS payment_status,p.rejection,
  CASE WHEN o.status<>'cancelled' AND p.status IN ('awaiting_receipt','rejected') THEN p.destination END AS instructions,
  (SELECT json_agg(json_build_object('id',i.product_id,'name',i.name,'quantity',i.quantity,'price',i.price)
   ORDER BY i.name,i.product_id) FROM order_items i WHERE i.order_id=o.id) AS items
  FROM orders o LEFT JOIN payments p ON p.order_id=o.id
  WHERE o.customer=$1 OR o.customer IN (SELECT digest FROM sessions WHERE NOT staff AND telegram_id=$2)
  ORDER BY o.created DESC LIMIT 50`,[req.actor,req.session.telegram_id]);
 res.json(await withProposals(rows));
});
api.get('/staff/orders',async(req,res)=>res.json(await withProposals((await db.query(`SELECT o.id,o.name,
 CASE WHEN access.customer_details THEN o.phone END AS phone,NOT access.customer_details AS address_hidden,o.total,o.status,o.payment_method,o.claimed_by,
 CASE WHEN access.customer_details AND o.status IN ('new','accepted','ready') THEN o.claimed_at::text END AS handoff_revision,
 (SELECT e.username FROM employees e WHERE e.id=o.claimed_by AND e.active AND e.role IN ('owner','employee')) AS claimed_name,
 (SELECT status FROM payments WHERE order_id=o.id) AS payment_status,
 (SELECT json_agg(json_build_object('id',i.product_id,'name',i.name,'quantity',i.quantity)) FROM order_items i WHERE i.order_id=o.id) AS items
 FROM orders o
 CROSS JOIN LATERAL (SELECT ($1::boolean OR (o.claimed_by IS NOT NULL AND o.claimed_by=$2::uuid AND
   (o.status NOT IN ('collected','cancelled') OR coalesce(
    (SELECT oe.created FROM order_events oe WHERE oe.order_id=o.id AND oe.status=o.status ORDER BY oe.id DESC LIMIT 1),o.created
   )>now()-interval '24 hours'))) AS customer_details) access
 ORDER BY (o.status IN ('new','accepted','ready')) DESC,o.created DESC LIMIT 100`,[req.session.role==='owner',req.session.employee_id])).rows,true)));
api.post('/staff/orders/:id/status',async(req,res)=>{
 const id=z.uuid().parse(req.params.id);
 const status=z.enum(['accepted','ready','collected','cancelled']).parse(req.body.status);
 const allowed={accepted:['new'],ready:['accepted'],collected:['ready'],cancelled:['new','accepted','ready']};
 await db.transaction(async tx=>{
 const old=(await tx.query('SELECT status,payment_method,inventory_reserved FROM orders WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!old||!allowed[status].includes(old.status))fail(409,'transition');
 await guardOrderStaff(tx,id,req,status);
 if(status!=='cancelled'&&await hasPendingSubstitution(tx,id))fail(409,'substitution_pending');
 if(status==='collected'&&(await getDeliveries(tx,[id],{staff:true})).has(id))fail(409,'delivery_driver_required');
 if(old.payment_method==='click'){
 const payment=(await tx.query('SELECT status FROM payments WHERE order_id=$1 FOR UPDATE',[id])).rows[0];
 if(!payment||status==='accepted'||(status==='cancelled'? !['awaiting_stock','awaiting_receipt','rejected'].includes(payment.status):payment.status!=='verified'))fail(409,'payment_state');
 }
 if(status==='cancelled'){await cancelDelivery(tx,id);await supersedePendingSubstitutions(tx,id);}
 await tx.query('UPDATE orders SET status=$2 WHERE id=$1',[id,status]);
 if(status==='cancelled'&&old.inventory_reserved)await tx.query('UPDATE products p SET stock=p.stock+i.quantity FROM order_items i WHERE i.order_id=$1 AND i.product_id=p.id',[id]);
 await tx.query('INSERT INTO order_events(order_id,actor,status) VALUES ($1,$2,$3)',[id,req.actor,status]);
 });res.json({id,status});
});
app.use(express.static('dist'));
app.get('/business',(req,res)=>res.sendFile('index.html',{root:'dist'}));
app.use((err,req,res,next)=>{const status=err instanceof z.ZodError?400:err.status||500;if(status===429&&!res.hasHeader('Retry-After'))res.set('Retry-After','60');res.status(status).json({error:err instanceof z.ZodError?'invalid':status<500?err.code||'invalid':'server_error',...(status===409&&err.code==='product_unavailable'&&Array.isArray(err.ids)?{ids:err.ids}:{})});});
const server=app.listen(Number(process.env.PORT||3000),()=>console.log(JSON.stringify({event:'listening',port:server.address().port})));
let stopping=false;
function shutdown(){
 if(stopping)return;
 stopping=true;
 clearInterval(sweep);
 server.close(async()=>{
  try{await telegram?.stopAlerts?.();await db.close();process.exitCode=0}
  catch{console.warn(JSON.stringify({event:'shutdown_failed'}));process.exitCode=1}
 });
}
process.on('SIGTERM',shutdown);
process.on('SIGINT',shutdown);
