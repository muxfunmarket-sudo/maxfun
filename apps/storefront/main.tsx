import {OrderDetails,type ReceiptLine} from './OrderDetails';
import {OrderHandoff} from './OrderHandoff';
import {StaffOrderSteps} from './StaffOrderSteps';
import {DriverCashLedger} from './DriverCashLedger';
import {useCartAvailability} from './CartAvailability';
import {clearCheckoutAttempt,confirmedOrder,definitelyRejectedOrder,normalizeCheckoutPhone,readCheckoutAttempt,rememberPendingQuickOrder,restorePendingQuickOrder,type PendingQuickOrder,type CheckoutAttempt} from './QuickOrder';
import {VariantChooser,type Variant} from './VariantChooser';
import {StaffLogin,StaffTabs,type StaffTab} from './StaffShell';
import {StaffPreferences} from './StaffPreferences';
import {CatalogOffersEditor} from './CatalogOffers';
import {StoreHome} from './StoreHome';
import {StaffLink} from './StaffLink';
import {DeliveryLive} from './DeliveryLive';
import {DeliveryFields,type Shipping,type DeliveryOptions} from './DeliveryFields';
import {DeliveryBusiness,DeliveryOrderCard,type OrderDelivery} from './DeliveryBusiness';
import {Employees,OrderPayment,ReviewQueue} from './Business';
import {request as api,initNative,tap,native,restoreNativeSession,clearNativeSession,saveNativeSession} from './native';
import {NativeLink,OptionalPermissions} from './NativeLink';
import {telegramLocationReady} from './location';
import {App as NativeApp} from '@capacitor/app';
import {CatalogImport} from './Import';
import {AppendVariant} from './AppendVariant';
import {QuickProduct} from './QuickProduct';
import {UpdateNotice} from './UpdateNotice';
import {Substitution,type Proposal} from './Substitution';
import {CategorySelect,CatalogArt,ManageCatalog} from './CatalogSections';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CustomerNav,CustomerProfile,ShopEmpty,ShopIcon,ShopSkeleton,MarketCategories,readLocale,readTheme,localeNames,translate,type CustomerScreen,type CustomerLocale,type CustomerTheme} from './CustomerUI';
import './style.css';
import './customer.css';
import './checkout.css';
import './staff-theme.css';
import {CheckoutPayment,type PaymentChoices} from './CheckoutChoices';
type Product={id:string,name_uz:string,name_ru:string,price:number,available?:boolean,stock?:number,has_photo?:boolean,photo_id?:string,variants?:Variant[],category?:string,sample?:boolean,sku?:string};
type Order={created?:string,payment_status?:string,payment_method?:string,instructions?:string,rejection?:string,id:string,total:number,status:string,name?:string,phone?:string|null,address_hidden?:boolean,items?:ReceiptLine[],proposal?:Proposal|null,delivery?:OrderDelivery|null,claimed_by?:string|null,claimed_name?:string|null,handoff_revision?:string|null};
type Line={id:string,quantity:number};
function storedObject(key:string){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
function restoreCart(){
 const data=storedObject('cart');
 if(!data||typeof data!=='object')return {};
 const result:Record<string,{p:Product,n:number}>={};
 for(const value of Object.values(data) as Array<{p?:Product,n?:number}|null>){
  if(value?.p&&typeof value.p.id==='string'&&typeof value.p.name_uz==='string'&&Number.isSafeInteger(value.p.price)&&value.p.price>=0&&Number.isSafeInteger(value.n)&&Number(value.n)>0&&Number(value.n)<=999)
   result[value.p.id]={p:value.p,n:Number(value.n)};
 }
 return result;
}
const photoUrl=(id:string)=>{const path='/api/v1/products/'+id+'/photo';return native&&import.meta.env.VITE_API_BASE_URL?new URL(path,import.meta.env.VITE_API_BASE_URL).href:path};
function App(){
 const staff=native?import.meta.env.VITE_MAXFUN_APP==='staff':location.pathname==='/business';
 const [customerLocale,setLocale]=useState<CustomerLocale>(readLocale),[theme,setTheme]=useState<CustomerTheme>(readTheme);
 const [systemDark,setSystemDark]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches);
 const dark=theme==='dark'||theme==='system'&&systemDark;
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const sync=()=>setSystemDark(media.matches);
  if(media.addEventListener){media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync)}
  media.addListener(sync);return()=>media.removeListener(sync);
 },[]);
 const locale=customerLocale,ru=locale==='ru';
 const t=(uz:string,rus:string,en=uz)=>translate(locale,uz,rus,en);
 const money=(n:number)=>new Intl.NumberFormat(t('ru-RU','ru-RU','en-US')).format(Number(n))+t(' so‘m',' сум',' UZS');
 const labels:Record<string,string>={new:t('Yangi','Новый','New'),accepted:t('Qabul qilindi','Принят','Accepted'),ready:t('Tayyor','Готов','Ready'),collected:t('Topshirildi','Выдан','Collected'),cancelled:t('Bekor qilindi','Отменён','Cancelled')};
 function chooseLocale(value:CustomerLocale){localStorage.lang=value;setLocale(value);}
 function chooseTheme(value:CustomerTheme){localStorage.maxfunTheme=value;setTheme(value);}
 useEffect(()=>{document.documentElement.lang=locale},[locale]);
  const [staffTab,ST]=useState<StaffTab>(()=>new URLSearchParams(location.search).get('tab')==='create'?'create':'orders');
 const [staffLoading,SL]=useState(staff),[botName,BN]=useState(''),[orderFilter,OF]=useState<'active'|'all'>('active');
 const [linked,LT]=useState(false),[linkLoading,LL]=useState(native);
 const [products,P]=useState<Product[]>([]),[q,Q]=useState(''),[category,Y]=useState(''),[newCategory,NC]=useState('other'),[offset,O]=useState(0),[orders,H]=useState<Order[]>([]);
 const [cart,C]=useState<Record<string,{p:Product,n:number}>>(restoreCart);
 const [pendingOrder,setPendingOrder]=useState(()=>staff?null:restorePendingQuickOrder());
 const [recovering,setRecovering]=useState(()=>staff||pendingOrder?null:readCheckoutAttempt());
 const [recoveryFailed,setRecoveryFailed]=useState(false);
 const retryKey=useRef<string|null>(null);
 const [orderReceipt,setOrderReceipt]=useState<{id:string;total:number;status:string}|null>(null);
 const [error,E]=useState(''),[busy,B]=useState(false),[logged,L]=useState(''),[screen,S]=useState<CustomerScreen>(()=>new URLSearchParams(location.search).get('tab')==='orders'?'history':pendingOrder||recovering?'cart':'shop');
 const [catalogLoading,CL]=useState(true),[catalogError,CError]=useState(false),[catalogRetry,CR]=useState(0);
 const [name,N]=useState(()=>pendingOrder?.name??''),[phone,F]=useState(()=>pendingOrder?.phone??''),[verifiedPhone,VP]=useState('');
 const [identity,PI]=useState<{connected:boolean;display_name?:string|null;phone_verified?:boolean}>({connected:false});
 const checkoutLock=useRef(false);
 const staffOrderLocks=useRef(new Set<string>());
 const orderRead=useRef(0);
 const [ordersStale,setOrdersStale]=useState(false);
 const [groupNeedsAdmin,setGroupNeedsAdmin]=useState(false);
 const [handoffNotice,HandoffNotice]=useState('');
 const [updatingOrder,SO]=useState<string|null>(null);
 const [checkoutPending,CP]=useState(false),[checkoutError,CHE]=useState('');
 const [shipping,Ship]=useState<Shipping>(()=>pendingOrder?.shipping??{mode:'pickup'}),[deliveryOptions,DO]=useState<DeliveryOptions|null>(null);
 const canWork=['owner','operator','employee'].includes(logged),canCreate=['owner','employee','catalog'].includes(logged),canManage=['owner','catalog','cashier'].includes(logged);
 const activeOrders=orders.filter(o=>!['cancelled','collected'].includes(o.status)&&o.delivery?.status!=='delivered');
 const visibleOrders=staff&&orderFilter==='active'?activeOrders:orders;
 function updateShipping(value:Shipping){if(!checkoutLock.current&&!pendingOrder){Ship(value);CHE('')}}
 async function refreshCheckoutOptions(){
  await Promise.all([
   api('delivery/options').then(value=>{DO(value);if(!value.enabled&&!pendingOrder)Ship(current=>current.mode==='delivery'?{mode:'pickup'}:current)}).catch(()=>{}),
   api('payment-options').then(value=>{CE(value);if(!value.click&&!pendingOrder)M('cash')}).catch(()=>{}),
  ]);
 }

 useEffect(()=>initNative(()=>{if(staff&&staffTab!=='orders')ST('orders');else if(staff||screen==='shop')void NativeApp.minimizeApp();else S('shop')}),[screen,staffTab]);
 const [staffClickGrant,SCG]=useState(false);
 const [method,M]=useState<string>(()=>pendingOrder?.payment_method??'cash'),[paymentChoices,CE]=useState<PaymentChoices|null>(null),[queue,QPay]=useState<{order_id:string,amount:number}[]>([]);
 const entries=Object.values(cart);
 const items:Line[]=entries.map(({p,n})=>({id:p.id,quantity:n}));
 const {unavailable,quote,quoteError,refreshQuote,takeError}=useCartAvailability(!staff&&screen==='cart'&&(!native||linked)&&!busy&&!pendingOrder&&!recovering,items);
 const checkoutFrozen=checkoutPending||!!pendingOrder||!!recovering;
 const pricesChanged=!!quote&&entries.some(({p})=>quote.lines.find(line=>line.id===p.id)?.price!==p.price);
 async function run(work:()=>Promise<void>){B(true);E('');try{await work()}catch(e){
  const code=e instanceof Error?e.message:'error';
  const errors:Record<string,string>={
   substitution_pending:t('Avval xaridor javobini kuting.','Дождитесь ответа покупателя.','Wait for the customer to answer.'),
   substitution_changed:t('Taklifdagi mahsulot yoki narx o‘zgardi. Ro‘yxatni yangilang.','Товар или цена изменились. Обновите список.','The item or price changed. Refresh orders.'),
   stock_or_total:t('Buyurtma holati yoki summasi o‘zgardi. Ro‘yxatni yangilang.','Статус или сумма изменились. Обновите список.','The order or total changed. Refresh orders.'),
   click_total_limit:t('Yangi summa CLICK limitidan oshadi.','Новая сумма превышает лимит CLICK.','The new total exceeds the CLICK limit.'),
  };
  E(errors[code]||code);
 }finally{B(false)}}
 async function history(role=logged,grant=staffClickGrant){
  const seq=++orderRead.current;
  try{
   if(!staff||['owner','operator','employee'].includes(role)){
    const rows:Order[]=await api(staff?'staff/orders':'orders');
    if(seq!==orderRead.current)return;
    H(rows);
    if(!staff)setOrderReceipt(last=>last?rows.find(row=>row.id===last.id)??null:null);
   }
   if(staff&&(['owner','cashier'].includes(role)||role==='employee'&&grant)){
    try{
     const payments=await api('staff/payments');
     if(seq===orderRead.current)QPay(payments);
    }catch(err){
     if(seq!==orderRead.current)return;
     if(role==='employee'&&err instanceof Error&&err.message==='forbidden'){SCG(false);QPay([])}
     else throw err;
    }
   }
   if(seq===orderRead.current){
    setOrdersStale(false);
    if(ordersStale)E(current=>current==='offline'||current==='network'?'':current);
   }
  }catch(err){
   if(seq!==orderRead.current)return;
   const code=err instanceof Error?err.message:'network';
   if(code==='session_required'||code==='forbidden'){
    H([]);QPay([]);setOrderReceipt(null);HandoffNotice('');
    if(staff){L('');SCG(false);if(native)await clearNativeSession().catch(()=>{})}
   }
   setOrdersStale(true);
   throw err;
  }
 }
 async function enableStaff(role:string,flag?:boolean){
  const grant=role==='employee'&&flag===true;SCG(grant);
  if(role==='catalog')ST('create');else if(role==='cashier')ST('manage');
  L(role);await history(role,grant);
 }
 async function finishStaffAndroid(){
  try{const result=await api('auth/staff/android',{});await saveNativeSession(result.token);await enableStaff(result.role,result.can_verify_payments)}
  catch(e){try{await api('logout',{})}catch{}await clearNativeSession();throw e}
 }
 useEffect(()=>{
  if(!staff)return;
  const status=()=>void api('telegram/status').then(({bot,staff_bot,staff_group})=>{
   const username=staff_bot||bot;
   if(/^[A-Za-z0-9_]{5,32}$/.test(username||''))BN(username);
   setGroupNeedsAdmin(staff_group==='bot_not_admin');
  }).catch(()=>{});
  status();
  const interval=window.setInterval(()=>{if(document.visibilityState==='visible')status()},60000);
  void run(async()=>{
   try {
    if(native)await restoreNativeSession();
    const launch=!native?new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'):null;
    if(launch){
     window.history.replaceState(null,'',location.pathname+location.search);
     const result=await api('auth/staff/telegram',{initData:launch});await enableStaff(result.role,result.can_verify_payments);return;
    }
    try{const result=await api('staff/me');await enableStaff(result.role,result.can_verify_payments)}
    catch(e){if(!['session_required','forbidden'].includes(e instanceof Error?e.message:''))throw e;if(native)await clearNativeSession()}
   } finally { SL(false) }
  });
  return()=>clearInterval(interval);
 },[]);
 async function changeStaffOrder(id:string,status:string){
  if(staffOrderLocks.current.has(id))return;
  staffOrderLocks.current.add(id);SO(id);
  try{await run(async()=>{await api('staff/orders/'+id+'/status',{status});await history()})}
  finally{staffOrderLocks.current.delete(id);SO(null)}
 }
 function handoffDone(id:string,recipient:{id:string,label:string}){
  ++orderRead.current;
  H(orders=>orders.map(o=>o.id!==id?o:{...o,claimed_by:recipient.id,claimed_name:recipient.label,handoff_revision:null,
   ...(logged==='owner'?{}:{address_hidden:true,phone:null,delivery:o.delivery?{...o.delivery,address:null,lat:null,lng:null}:null})}));
  HandoffNotice(t('Buyurtma topshirildi.','Заказ передан.','Order handed off.'));
  void history().catch(()=>{});
 }
 function finishCheckout(saved:ReturnType<typeof confirmedOrder>,attempt:CheckoutAttempt){
  ++orderRead.current;
  setOrderReceipt(saved);
  H(current=>[saved,...current.filter(order=>order.id!==saved.id)]);
  // Do not discard a different basket edited in another tab during checkout.
  const matches=(basket:ReturnType<typeof restoreCart>)=>Object.keys(basket).length===attempt.items.length&&
    attempt.items.every(({id,quantity})=>basket[id]?.n===quantity);
  if(matches(cart))C({});
  try{
   const persisted=restoreCart();
   if(matches(persisted))localStorage.removeItem('cart');
   else if(Object.keys(persisted).length)C(persisted);
  }catch{}
  clearCheckoutAttempt(attempt.key);retryKey.current=null;
  rememberPendingQuickOrder(null);setPendingOrder(null);setRecovering(null);
  Ship({mode:'pickup'});CHE('');S('history');window.scrollTo({top:0,behavior:'instant'});
  void history().catch(()=>{});
 }
 async function recoverCheckout(attempt:CheckoutAttempt){
  setRecoveryFailed(false);
  try{
   const result=await api('checkout/status',{key:attempt.key});
   if(result?.order===null){
    // A slow original write could still be in progress. Any explicit retry
    // must reuse the key even if the buyer has re-entered contact details.
    retryKey.current=attempt.key;
    rememberPendingQuickOrder(null);setPendingOrder(null);setRecovering(null);
    refreshQuote();return;
   }
   const order=result?.order;
   if(!Number.isSafeInteger(order?.total)||order.total<0)throw Error('order_unconfirmed');
   finishCheckout(confirmedOrder(order,order.total),attempt);
  }catch{setRecoveryFailed(true)}
 }
 async function loadShop(){
  await Promise.all([
   recovering?recoverCheckout(recovering):undefined,
   refreshCheckoutOptions(),
   history(),
   api('auth/profile').then(value=>{if(value&&typeof value.connected==='boolean'){PI(value);if(typeof value.display_name==='string')N(current=>current||value.display_name)}}).catch(()=>{}),
  ]);
 }
 useEffect(()=>{
 if(staff)return;
 if(native){void run(async()=>{
 try{await restoreNativeSession();const result=await api('auth/android/status');
 if(result.linked){LT(true);if(typeof result.display_name==='string')PI({connected:true,display_name:result.display_name,phone_verified:true});if(/^\+998\d{9}$/.test(result.phone)){F(result.phone);VP(result.phone);}await loadShop()}
 else await clearNativeSession();
 }finally{LL(false)}
 });return;}
 void run(async()=>{const launch=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');if(launch){await api('auth/telegram',{initData:launch});void telegramLocationReady.finally(()=>window.history.replaceState(null,'',location.pathname+location.search))}else await api('session',{});await loadShop()});
 },[]);
 useEffect(()=>{
  if(staff&&!canWork&&logged!=='cashier'||!staff&&(screen!=='history'||native&&!linked))return;
  const refresh=()=>{if(document.visibilityState==='visible')void history().catch(()=>{})};
  const timer=window.setInterval(refresh,18000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  return()=>{
   clearInterval(timer);
   document.removeEventListener('visibilitychange',refresh);
   window.removeEventListener('online',refresh);
  };
 },[staff,screen,logged,linked,staffClickGrant,ordersStale]);
 function go(v:CustomerScreen){
  if(v!==screen){if(screen==='history')setOrderReceipt(null);S(v);window.scrollTo({top:0,behavior:'instant'});}
  if(v==='history')void run(history);
  if(v==='cart')void refreshCheckoutOptions();
 }
 const refreshCatalog=()=>{CL(true);CError(false);CR(v=>v+1)};
 function find(value:string){Q(value);O(0);CL(true);CError(false);if(value===q&&offset===0)CR(n=>n+1);}
 function filter(value:string){if(category===value&&offset===0)return;Y(value);O(0);CL(true);CError(false);}
 function page(value:number){O(value);CL(true);CError(false);document.getElementById('mf-catalog-head')?.scrollIntoView({block:'start',behavior:'instant'});}
 useEffect(()=>{
  if(staff||(native&&!linked)||screen!=='shop')return;
  let current=true;CL(true);CError(false);
  const timer=setTimeout(async()=>{
   try{const result=await api('products?grouped=1&q='+encodeURIComponent(q)+'&offset='+offset+(category?'&category='+encodeURIComponent(category):''));if(current)P(result)}
   catch{if(current)CError(true)}
   finally{if(current)CL(false)}
  },250);
  return()=>{current=false;clearTimeout(timer)};
 },[q,category,offset,screen,linked,catalogRetry]);
 function change(p:Product,delta:number){
  if(checkoutLock.current||pendingOrder||recovering)return;
  if(delta>0&&!cart[p.id]&&Object.keys(cart).length>=100){E('cart_limit');return}
  if(error==='cart_limit')E('');
  tap();
  C(previous=>{const next={...previous},n=Math.max(0,Math.min(999,(previous[p.id]?.n||0)+delta));
   if(n)next[p.id]={p,n};else delete next[p.id];localStorage.cart=JSON.stringify(next);return next});
  CHE('');
 }
 function addPreviousOrder(lines:ReceiptLine[]){
  if(checkoutFrozen||checkoutLock.current)return;
  const next={...cart};
  for(const line of lines){
   const n=(next[line.id]?.n||0)+line.quantity;
   if(n>999||(!next[line.id]&&Object.keys(next).length>=100)){
    E('cart_limit');return;
   }
   const product=next[line.id]?.p??{id:line.id,name_uz:line.name,name_ru:line.name,price:line.price,available:true};
   next[line.id]={p:product,n};
  }
  localStorage.cart=JSON.stringify(next);C(next);CHE('');E('');
  refreshQuote();go('cart');
 }
 function qty(p:Product){
  const n=cart[p.id]?.n||0,available=p.available??(p.stock||0)>0;
  return <div className={'qty mf-qty'+(n?' has-items':'')}>
   {n>0&&<><button type="button" aria-label={t('Kamaytirish','Уменьшить','Decrease')} disabled={checkoutFrozen} onClick={()=>change(p,-1)}>−</button><b key={n} aria-live="polite">{n}</b></>}
   <button type="button" aria-label={n&&available&&!p.sample?t('Ko‘paytirish','Увеличить','Increase'):undefined} disabled={checkoutFrozen||p.sample||!available||n>=999} onClick={()=>change(p,1)}>{p.sample?t('Sotuvga chiqmagan','Не в продаже','Not for sale'):!available?t('Vaqtincha yopiq','Временно недоступен','Temporarily unavailable'):n?'+':<><ShopIcon name="plus"/>{t('Savatga','В корзину','Add to cart')}</>}</button>
  </div>;
 }
 const count=items.reduce((sum,i)=>sum+i.quantity,0);
 if(native&&!staff&&!linked)return <main className="customer-shell customer-polish mf-native-access" data-theme={theme} data-resolved-theme={dark?'dark':'light'}><header><a className="mf-brand-link" href="/"><img src="/maxfun-mark.svg" alt="" width="40" height="40"/><b>MAXFUN</b></a><select className="mf-language" aria-label={t("Ilova tili","Язык приложения","App language")} value={locale} onChange={e=>chooseLocale(e.target.value as CustomerLocale)}>{(Object.keys(localeNames) as CustomerLocale[]).map(id=><option lang={id} key={id} value={id}>{localeNames[id]}</option>)}</select></header>
 {linkLoading?<p>{t('Hisob tekshirilmoqda…','Проверяем аккаунт…','Checking your account…')}</p>:<NativeLink ru={ru} locale={locale} onLinked={(value,displayName)=>{if(/^\+998\d{9}$/.test(value)){F(value);VP(value);}if(displayName){N(displayName);PI({connected:true,display_name:displayName,phone_verified:true})}LT(true);void run(loadShop)}}/>}
 <UpdateNotice locale={locale}/></main>;
 return <main className={staff?'business-shell':'customer-shell customer-polish'} data-theme={theme} data-resolved-theme={dark?'dark':'light'}><header><a className="mf-brand-link" href={staff?(native?"/":"/business"):"/"}><img src={staff?"/maxfun-business-mark.svg":"/maxfun-mark.svg"} alt="" width="40" height="40"/><b>MAXFUN</b></a><small>{staff?'BUSINESS':'MARKET · 24/7'}</small>
 {staff?<StaffPreferences locale={locale} theme={theme} onLocale={chooseLocale} onTheme={chooseTheme}/>:<button type="button" className="mf-language mf-language-icon" aria-label={t('Til sozlamalari','Настройки языка','Language settings')} onClick={()=>go('profile')}><ShopIcon name="globe"/><span>{locale.toUpperCase()}</span></button>}</header>
 {native&&!staff&&<UpdateNotice locale={locale}/>}
 {!staff&&<OptionalPermissions ru={ru} locale={locale} deliveryEnabled={deliveryOptions?.enabled??null}/>}
  {error&&<p role="alert">{error==='cart_limit'?t('Savatga 100 xil mahsulot, har biridan 999 tagacha qo‘shish mumkin.','В корзине может быть до 100 товаров, до 999 единиц каждого.','Your cart can hold 100 different products, up to 999 of each.'):error==='staff_not_appointed'?t('Do‘kon egasi bu Telegram hisobiga hali ruxsat bermagan.','Владелец ещё не дал этому аккаунту Telegram доступ.'):error==='order_claimed'?t('Bu buyurtmani boshqa xodim oldi.','Заказ уже взял другой сотрудник.'):t('Amal bajarilmadi. Qayta tekshiring.','Не удалось выполнить действие. Проверьте данные.','Something went wrong. Please try again.')}</p>}
 {staff?<><div className="staff-title"><div><small>{t('DO‘KON ISH JOYI','РАБОЧЕЕ ПРОСТРАНСТВО')}</small><h1>MAXFUN Business</h1></div>
 {logged&&<button className="staff-signout" onClick={()=>run(async()=>{try{await api('staff/logout',{})}finally{if(native)await clearNativeSession();++orderRead.current;L('');SCG(false);H([]);QPay([])}})}>{t('Chiqish','Выйти','Sign out')}</button>}</div>
 {!logged?<StaffLogin t={t} busy={busy} checking={staffLoading} isNative={native} bot={botName} run={run} nativeLink={<NativeLink staff ru={ru} onLinked={()=>void run(finishStaffAndroid)}/>} onLogin={async(username,password)=>{const result=await api('staff/login',{username,password});await enableStaff(result.role,result.can_verify_payments)}}/>:
 <StaffTabs t={t} tab={staffTab} update={v=>{tap();ST(v);if(v==='orders')void run(history)}} manage={canManage} orders={canWork} create={canCreate} count={activeOrders.filter(o=>o.status==='new').length}/>}</>:<CustomerNav locale={locale} screen={screen} count={count} select={go}/> }
 {staff&&logged&&staffTab==='create'&&canCreate&&<><AppendVariant locale={locale}/><QuickProduct ru={ru} category={newCategory} categoryControl={<label>{t('Toifa','Категория')}<CategorySelect ru={ru} label={t('Toifa','Категория')} value={newCategory} onChange={NC}/></label>}/></>}
 {staff&&logged&&staffTab==='manage'&&canManage&&<section className="staff-management"><h2>{t('Do‘kon boshqaruvi','Управление магазином')}</h2>
 {['owner','catalog'].includes(logged)&&<><ManageCatalog ru={ru}/><CatalogImport ru={ru}/></>}
 {logged==='owner'&&<><CatalogOffersEditor ru={ru}/><Employees run={run}/><StaffLink ru={ru} owner/><DeliveryBusiness ru={ru} locale={locale}/><DriverCashLedger locale={locale}/></>}</section>}
 {staff&&((staffTab==='orders'&&(logged==='owner'||logged==='employee'&&staffClickGrant))||(staffTab==='manage'&&logged==='cashier'))&&<details className="staff-catalog" open={logged==='cashier'||queue.length>0}><summary>{t('CLICK cheklari','Чеки CLICK','CLICK receipts')} ({queue.length})</summary><ReviewQueue rows={queue} run={run} refresh={history}/></details>}
 {!staff&&screen==='shop'&&<div className="mf-view"><StoreHome lang={locale} onSelect={(value:string)=>{Y('');find(value);window.setTimeout(()=>document.getElementById('mf-catalog-head')?.scrollIntoView({block:'start'}),0)}}/>
  <section className="mf-catalog-head" id="mf-catalog-head" aria-labelledby="mf-catalog-title">
   <div className="mf-section-title"><h2 id="mf-catalog-title">{t('Katalog','Каталог','Catalog')}</h2><span>{t('Mahsulotlar','Товары','Products')}</span></div>
   <div className="mf-search"><ShopIcon name="search"/><input type="search" autoComplete="off" aria-label={t('Qidirish','Поиск','Search')} placeholder={t('Mahsulot qidirish...','Найти товар...','Search products...')} value={q} onChange={e=>find(e.target.value)}/>
    {q&&<button type="button" aria-label={t('Qidiruvni tozalash','Очистить поиск','Clear search')} onClick={()=>find('')}><ShopIcon name="close"/></button>}
   </div>
   <MarketCategories locale={locale} selected={category} select={filter}/>
  </section>
  {catalogLoading?<ShopSkeleton label={t('Mahsulotlar yuklanmoqda','Загрузка товаров','Loading products')}/>:catalogError?<ShopEmpty icon="search" title={t('Katalog yuklanmadi','Не удалось загрузить каталог','Could not load the catalog')} description={t('Internet aloqasini tekshirib, qayta urining.','Проверьте интернет и попробуйте снова.','Check your internet connection and try again.')} action={t('Qayta urinish','Повторить','Try again')} onAction={refreshCatalog}/>:<>
  <div className="grid catalog-grid mf-catalog-grid">{products.map(p=>p.variants?.length?<VariantChooser key={p.id} product={p} ru={ru} locale={locale} money={money} photoUrl={photoUrl} placeholder={<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}
  controls={v=>qty({id:v.id,name_uz:p.name_uz+' · '+v.label,name_ru:(p.name_ru||p.name_uz)+' · '+v.label,price:v.price,available:v.available,has_photo:v.has_photo,photo_id:v.photo_id,category:p.category})}/>:<article key={p.id} className={p.sample?'mf-sample':undefined}><div className="mf-product-media">{p.has_photo?<img className="catalog-photo" src={photoUrl(p.photo_id||p.id)} loading="lazy" decoding="async" alt={ru?p.name_ru||p.name_uz:p.name_uz}/>:<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}</div><small>{p.sample?t('Namuna · taxminiy narx','Образец · примерная цена','Sample · estimated price'):p.available?t('Buyurtma asosida','Под заказ','Available to order'):t('Vaqtincha yopiq','Временно недоступен','Temporarily unavailable')}</small><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{money(p.price)}</strong>{qty(p)}</article>)}</div>
  {!products.length&&<ShopEmpty icon="search" title={t('Mahsulot topilmadi','Товары не найдены','No products found')} description={t('Boshqa nom yoki toifani sinab ko‘ring.','Попробуйте другое название или категорию.','Try another name or category.')} action={q||category?t('Filtrlarni tozalash','Сбросить фильтры','Clear filters'):undefined} onAction={()=>{Y('');find('')}}/>}
  {(offset>0||products.length===24)&&<div className="mf-pagination" aria-label={t('Katalog sahifalari','Страницы каталога','Catalog pages')}>
   <button type="button" disabled={offset===0} onClick={()=>page(offset-24)}><ShopIcon name="back"/>{t('Oldingi','Назад','Previous')}</button>
   <span>{offset/24+1}</span>
   <button type="button" disabled={products.length!==24} onClick={()=>page(offset+24)}>{t('Keyingi','Далее','Next')}<ShopIcon name="next"/></button>
  </div>}</>}
 </div>}
 {!staff&&screen==='profile'&&<CustomerProfile locale={locale} theme={theme} onLocale={chooseLocale} onTheme={chooseTheme} phone={verifiedPhone} connected={identity.connected||linked} displayName={identity.display_name}/>}
 {!staff&&screen==='cart'&&<div className="mf-view mf-cart"><div className="mf-screen-title"><p className="mf-eyebrow">MAXFUN / {t('XARID','ПОКУПКИ','SHOPPING')}</p><h1>{t('Savat','Корзина','Cart')}</h1></div>
 {recovering&&<div className="mf-recovery" role="status">
  {recoveryFailed||error?<><p>{t('Avvalgi buyurtmani tekshirib bo‘lmadi. Savatingiz saqlandi.','Не удалось проверить прошлый заказ. Корзина сохранена.','Could not check your previous order. Your cart is saved.')}</p>
   <button type="button" className="mf-quiet" onClick={()=>{if(error)location.reload();else void recoverCheckout(recovering)}}>{t('Holatni tekshirish','Проверить статус','Check order status')}</button></>:
   <p>{t('Avvalgi buyurtma tekshirilmoqda…','Проверяем предыдущий заказ…','Checking your previous order…')}</p>}
 </div>}
 {entries.length>0&&<div className="mf-cart-items">{entries.map(({p,n})=><article key={p.id} className="mf-cart-line"><div className="mf-cart-photo">{p.has_photo?<img className="catalog-photo" src={photoUrl(p.photo_id||p.id)} loading="lazy" decoding="async" alt=""/>:<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}</div><div className="mf-cart-detail"><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{pendingOrder?'':quote?money((quote.lines.find(line=>line.id===p.id)?.price??p.price)*n):money(p.price*n)}</strong>{unavailable.has(p.id)&&<small>{t('Hozir sotuvda yo‘q','Временно недоступен','Temporarily unavailable')}</small>}</div>{unavailable.has(p.id)?<button type="button" className="staff-order-secondary" onClick={()=>change(p,-n)}>{t('Olib tashlash','Удалить','Remove')}</button>:qty(p)}</article>)}
 </div>}
 {entries.length>0&&<p className="checkout-note">{t('Do‘kon mahsulotlarni tekshiradi. Boshqa mahsulot faqat siz rozi bo‘lsangiz qo‘shiladi.','Магазин проверит товары. Замена только с вашего согласия.','The store checks availability. Replacements require your approval.')}</p>}{!entries.length&&!pendingOrder?<ShopEmpty icon="cart" title={t('Savat bo‘sh','Корзина пуста','Your cart is empty')} description={t('Katalogdan mahsulotlarni tanlang.','Выберите товары в каталоге.','Choose products from the catalog.')} action={t('Katalogni ochish','Открыть каталог','Open catalog')} onAction={()=>go('shop')}/>:<form className="mf-checkout" onSubmit={e=>{
  e.preventDefault();
  if(checkoutLock.current||recovering||!pendingOrder&&(!quote||unavailable.size>0))return;
  const normalizedPhone=normalizeCheckoutPhone(phone);
  if(!pendingOrder&&(!name.trim()||!normalizedPhone)){
   CHE(!normalizedPhone?'phone_invalid':'name_required');
   document.getElementById(!normalizedPhone?'mf-checkout-phone':'mf-checkout-name')?.focus();
   return;
  }
  const snapshot:PendingQuickOrder=pendingOrder??{
   key:retryKey.current??crypto.randomUUID(),items,total:quote!.total,name:name.trim(),phone:normalizedPhone!,
   quoted_prices:quote!.lines.map(({id,price})=>({id,price})),
   payment_method:method==='click'?'click':'cash',shipping
  };
  rememberPendingQuickOrder(snapshot);
  setPendingOrder(snapshot);
  checkoutLock.current=true;CP(true);CHE('');
  void (async()=>{
   try{
    const saved=confirmedOrder(await api('orders',snapshot),snapshot.total);
    finishCheckout(saved,snapshot);
   }catch(err){
    const code=err instanceof Error?err.message:'network';
    if(code==='key_conflict'||code==='order_unconfirmed'){
     setRecovering(snapshot);await recoverCheckout(snapshot);return;
    }
    if(definitelyRejectedOrder(code)){
     clearCheckoutAttempt(snapshot.key);retryKey.current=null;
     rememberPendingQuickOrder(null);setPendingOrder(null);
     if(code==='click_login_required'||code==='click_unavailable'){CE({click:false,click_reason:code==='click_login_required'?'telegram_required':'not_configured'});M('cash')}
     if(code==='product_unavailable')takeError(err);
     else refreshQuote();
    }
    CHE(code);
   }finally{checkoutLock.current=false;CP(false)}
  })();
 }}><header className="mf-checkout-head"><span className="mf-choice-icon"><ShopIcon name="history"/></span><div><h2>{t('Buyurtmani rasmiylashtirish','Оформление заказа','Checkout')}</h2><p>{t('Qanday olasiz, kimga va qanday to‘laysiz.','Получение, контакты и оплата.','Delivery, contact details, and payment.')}</p></div></header>
 <fieldset className="mf-checkout-fields" disabled={checkoutFrozen}>
 <DeliveryFields ru={ru} locale={locale} value={shipping} options={deliveryOptions} onChange={updateShipping}/>
 <fieldset className="mf-checkout-step"><legend><span className="mf-step-index">2</span>{t('Aloqa','Контакты','Contact details')}</legend>
 <div className="mf-checkout-contact"><label>{t('Ism','Имя','Name')}<input autoComplete="name" required maxLength={100} id="mf-checkout-name" value={name} onChange={e=>{N(e.target.value);CHE('')}}/></label><label>{t('Telefon','Телефон','Phone')}<input type="tel" autoComplete="tel" required id="mf-checkout-phone" inputMode="tel" maxLength={32} placeholder="+998" value={phone} onChange={e=>{F(e.target.value);CHE('')}}/></label></div>
 </fieldset><CheckoutPayment locale={locale} delivery={shipping.mode==='delivery'} choices={paymentChoices} value={method} onChange={value=>{M(value);CHE('')}}/>
 </fieldset>
 {shipping.mode==='delivery'&&<p className="mf-checkout-info"><ShopIcon name="taxi"/>{t('Taxi haqini haydovchiga alohida to‘laysiz. Jami summa faqat mahsulotlar uchun.','Такси оплачивается водителю отдельно. Итого только за товары.','Pay the taxi driver separately. The total is for goods only.')}</p>}
 {(pricesChanged||checkoutError==='price_changed')&&quote&&!pendingOrder&&<p className="mf-checkout-info" role="status">{t('Narx yangilandi. Yangi summani ko‘rib, buyurtmani tasdiqlang.','Цена обновилась. Проверьте новую сумму и подтвердите заказ.','A price changed. Review the new total before placing the order.')}</p>}
 {pendingOrder&&!checkoutPending&&!recovering&&<p className="mf-checkout-info" role="status">{t('Buyurtma holati hali noma’lum. Xuddi shu buyurtmani xavfsiz qayta tekshiring.','Статус неизвестен. Безопасно повторите запрос для того же заказа.','The order status is not yet known. Safely retry the same order.')}</p>}
 {!pendingOrder&&quoteError&&quoteError!=='product_unavailable'&&<button type="button" className="mf-quiet" onClick={refreshQuote}>{t('Summani qayta tekshirish','Проверить сумму снова','Retry checking total')}</button>}
 {checkoutError&&<p className="mf-checkout-error" role="alert">{({
  product_unavailable:t('Savatdagi mahsulotlardan biri hozir sotuvda yo‘q. Savatni yangilang.','Одного из товаров уже нет в продаже. Обновите корзину.','An item in your cart is unavailable. Update your cart.'),
  price_changed:t('Narx o‘zgardi. Yangilangan summani tekshiring.','Цена изменилась. Проверьте новую сумму.','The price changed. Check the updated total.'),
  phone_invalid:t('O‘zbekiston telefon raqamini kiriting.','Введите номер телефона Узбекистана.','Enter an Uzbekistan phone number.'),
  name_required:t('Ismingizni yozing.','Введите ваше имя.','Enter your name.'),
  open_order_limit:t('Bir vaqtda 3 ta yangi buyurtmadan ortiq yuborib bo‘lmaydi.','Одновременно можно отправить не более трёх новых заказов.','You can have up to three new orders at once.'),
  retry_later:t('Biroz kutib, qayta urinib ko‘ring.','Подождите немного и повторите попытку.','Wait briefly, then try again.'),
  address_required:t('Manzil va mo‘ljalni yozing yoki aniq joylashuvni yuboring.','Введите адрес и ориентир или отправьте точную геолокацию.','Enter an address and a landmark or share a precise location.'),
  delivery_unavailable:t('Yetkazib berish vaqtincha ishlamayapti. Do‘kondan olib ketishni tanlang.','Доставка временно недоступна. Выберите самовывоз.','Delivery is temporarily unavailable. Choose pickup.'),
  click_login_required:t('CLICK uchun Telegram orqali kiring.','Для CLICK войдите через Telegram.','Sign in with Telegram to use CLICK.'),
  click_total_limit:t('CLICK uchun summa katta. Naqd to‘lovni tanlang yoki buyurtmani bo‘ling.','Превышен лимит CLICK. Выберите наличные или разделите заказ.','The order exceeds the CLICK limit. Choose cash or split the order.'),
  click_unavailable:t('CLICK hozir ishlamayapti. Naqd to‘lovni tanlang.','CLICK временно недоступен. Выберите наличные.','CLICK is unavailable. Choose cash.'),
  network:t('Internet aloqasini tekshiring va qayta urining.','Проверьте подключение к интернету и повторите попытку.','Check your internet connection and try again.'),
  order_unconfirmed:t('Buyurtma tasdig‘i yetib kelmadi.','Подтверждение заказа не получено.','The order confirmation did not arrive.'),
  key_conflict:t('Avval «Buyurtmalarim»da bu buyurtma bor-yo‘qligini tekshiring.','Сначала проверьте наличие заказа в «Моих заказах».','First check whether this order is in My orders.'),
  offline:t('Internet aloqasi yo‘q. Ulangandan keyin qayta urining.','Нет подключения к интернету. Подключитесь и повторите попытку.','You’re offline. Reconnect and try again.'),
 } as Record<string,string>)[checkoutError]||t('Buyurtma bajarilmadi. Ma’lumotlarni tekshirib qayta urining.','Не удалось оформить заказ. Проверьте данные и попробуйте снова.','Could not place the order. Check your details and try again.')}</p>}<div className="mf-checkout-footer">
 <div className="mf-quoted-total" aria-live="polite"><small>{t('Mahsulotlar jami','Итого за товары','Goods total')}</small><strong>{pendingOrder?money(pendingOrder.total):quote?money(quote.total):'—'}</strong>
 {!quote&&!pendingOrder&&<small>{quoteError?t('Summa tasdiqlanmadi','Сумма не подтверждена','Total not confirmed'):t('Summa tekshirilmoqda…','Проверяем сумму…','Checking total…')}</small>}
 </div><button type="submit" className="mf-checkout-primary" disabled={!!recovering||checkoutPending||!pendingOrder&&(!quote||unavailable.size>0)} aria-busy={checkoutPending}>{checkoutPending?t('Yuborilmoqda…','Отправляем…','Sending…'):pendingOrder?t('Buyurtmani qayta tekshirish','Проверить тот же заказ','Retry same order'):t('Buyurtma berish','Оформить заказ','Place order')}<ShopIcon name="next"/></button>
 </div></form>}</div>}
 {(staff&&canWork&&staffTab==='orders'||!staff&&screen==='history')&&<section className={staff?'staff-orders':'mf-view mf-history'}><div className={staff?'staff-section-heading':'mf-screen-title'}><h2>{staff?t('Buyurtmalar','Заказы','Orders'):t('Buyurtmalarim','Мои заказы','My orders')}</h2>{staff&&<button className="staff-secondary" onClick={()=>void run(history)}>{t('Yangilash','Обновить')}</button>}</div>
 {!staff&&orderReceipt&&<div className="mf-checkout-info mf-order-receipt" role="status"><ShopIcon name="check"/><div><strong>{t('Buyurtma yuborildi','Заказ отправлен','Order sent')} · #{orderReceipt.id.slice(0,8)}</strong><p>{orderReceipt.status==='new'?t('Do‘kon tasdiqlashi kutilmoqda.','Магазин ещё не подтвердил заказ.','Waiting for the store to confirm.'):t('Holatini quyida ko‘rasiz.','Статус указан ниже.','See the order status below.')}</p></div></div>}
 {staff&&logged==='owner'&&groupNeedsAdmin&&<p className="mf-group-warning">{t('Bot guruhda administrator emas. Yangi buyurtmalarni shu panelda va xodimlar botida tekshiring.','У бота нет прав администратора группы. Проверяйте заказы здесь и в боте сотрудников.','The bot is not a group admin. Check new orders here and in the staff bot.')}</p>}
 {ordersStale&&<div role="alert" className="mf-orders-stale">
  <p>{t('Buyurtmalarni yangilab bo‘lmadi. Ro‘yxat eskirgan bo‘lishi mumkin.','Заказы не обновились. Список может быть устаревшим.','Orders could not refresh. The list may be out of date.')}</p>
  {!staff&&<button type="button" className="mf-quiet" onClick={()=>void run(history)}>{t('Yangilash','Обновить','Refresh')}</button>}
 </div>}
 {staff&&<div className="staff-filters" aria-label={t('Buyurtma filtri','Фильтр заказов')}><button aria-pressed={orderFilter==='active'} onClick={()=>OF('active')}>{t('Jarayonda','В работе')} · {activeOrders.length}</button><button aria-pressed={orderFilter==='all'} onClick={()=>OF('all')}>{t('Oxirgi buyurtmalar','Последние заказы')}</button></div>}
 {staff&&handoffNotice&&<p role="status">{handoffNotice}</p>}{!ordersStale&&!visibleOrders.length&&(staff?<p>{t('Hozircha buyurtma yo‘q','Заказов пока нет','No orders yet')}</p>:busy?<ShopSkeleton label={t('Buyurtmalar yuklanmoqda','Загрузка заказов','Loading orders')}/>:<ShopEmpty icon="history" title={t('Hozircha buyurtma yo‘q','Заказов пока нет','No orders yet')} description={t('Buyurtma holati shu yerda ko‘rinadi.','Здесь будет статус ваших заказов.','Your order status will appear here.')}/>)}{visibleOrders.map(o=><article className={staff?'staff-order':'mf-order'} key={o.id}><small>#{o.id.slice(0,8)}</small><h2>{labels[o.status]}</h2>
 {!staff&&!!o.items?.length&&<OrderDetails locale={locale} created={o.created} method={o.payment_method} delivery={!!o.delivery} items={o.items} disabled={checkoutFrozen} money={money} add={addPreviousOrder}/>}
 {!staff&&<div className="mf-order-total"><span>{t('Jami','Итого','Total')}</span><strong>{money(o.total)}</strong></div>}
 {!staff&&orderReceipt?.id!==o.id&&o.status==='new'&&<p>{t('Do‘kon buyurtmani tekshiryapti.','Магазин проверяет заказ.','The store is reviewing your order.')}</p>}{!staff&&o.status==='new'&&(!o.payment_status||o.payment_status==='awaiting_stock')&&<button type="button" className="mf-order-cancel" disabled={busy} onClick={()=>{if(confirm(t('Buyurtmani bekor qilasizmi?','Отменить заказ?','Cancel your order?')))void run(async()=>{await api('orders/'+o.id+'/cancel',{});await history()})}}>{t('Buyurtmani bekor qilish','Отменить заказ','Cancel order')}</button>}{staff&&<><p>{o.name}{o.phone&&<> · {o.phone}</>}</p>{o.address_hidden&&<p>{t('Mijoz manzili va telefoni yashirilgan.','Адрес и телефон клиента скрыты.','Customer address and phone are hidden.')}</p>}{o.claimed_name&&<p>{t('Tayyorlovchi','Исполнитель')}: {o.claimed_name}</p>}{o.items?.map(i=><p key={i.id}>{i.name} × {i.quantity}</p>)}</>}
 {staff&&<strong>{money(o.total)}</strong>}
 <>{o.delivery&&<DeliveryOrderCard ru={ru} locale={locale} staff={staff} canManage={staff&&o.address_hidden===false} delivery={o.delivery} orderId={o.id} ready={o.status==='ready'} refresh={history}/>}{!staff&&o.delivery&&['picked_up','onroad'].includes(o.delivery.status)&&<DeliveryLive ru={ru} orderId={o.id}/>}</>{(!staff||!o.address_hidden)&&<OrderPayment order={o} staff={staff} run={run} refresh={history}/>}<Substitution locale={locale} staff={staff} id={o.id} items={o.items} proposal={o.proposal} run={run} refresh={history} canPropose={o.status==='new'&&(o.payment_method==='cash'||o.payment_method==='click'&&o.payment_status==='awaiting_stock')&&(!o.address_hidden||!o.claimed_name)}/>{staff&&<StaffOrderSteps order={o} locale={locale} busy={busy||updatingOrder===o.id} canCancel onAction={action=>{
 if(action==='claim')void run(async()=>{await api('staff/orders/'+o.id+'/claim',{});await history()});
 else void changeStaffOrder(o.id,action);
}}/>}{staff&&o.handoff_revision&&['owner','employee'].includes(logged)&&<OrderHandoff key={o.handoff_revision} id={o.id} revision={o.handoff_revision} locale={locale} disabled={busy||updatingOrder===o.id} onDone={value=>handoffDone(o.id,value)} onStale={()=>void history().catch(()=>{})}/>}</article>)}</section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>);
