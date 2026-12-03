import {VariantChooser,type Variant} from './VariantChooser';
import {StaffLogin,StaffTabs,type StaffTab} from './StaffShell';
import {StaffLink} from './StaffLink';
import {DeliveryLive} from './DeliveryLive';
import {DeliveryFields,type Shipping,type DeliveryOptions} from './DeliveryFields';
import {DeliveryBusiness,DeliveryOrderCard,type OrderDelivery} from './DeliveryBusiness';
import {Employees,OrderPayment,ReviewQueue} from './Business';
import {request as api,initNative,tap,native,restoreNativeSession,clearNativeSession,saveNativeSession} from './native';
import {NativeLink,OptionalPermissions} from './NativeLink';
import {App as NativeApp} from '@capacitor/app';
import {CatalogImport} from './Import';
import {QuickProduct} from './QuickProduct';
import {UpdateNotice} from './UpdateNotice';
import {Substitution,type Proposal,type OrderedLine} from './Substitution';
import {categories,CategorySelect,CatalogArt,ManageCatalog} from './CatalogSections';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CustomerNav,ShopEmpty,ShopHero,ShopIcon,ShopSkeleton,type CustomerScreen} from './CustomerUI';
import './style.css';
import './customer.css';
type Product={id:string,name_uz:string,name_ru:string,price:number,available?:boolean,stock?:number,has_photo?:boolean,photo_id?:string,variants?:Variant[],category?:string,sample?:boolean,sku?:string};
type Order={payment_status?:string,payment_method?:string,instructions?:string,rejection?:string,id:string,total:number,status:string,name?:string,phone?:string,items?:OrderedLine[],proposal?:Proposal|null,delivery?:OrderDelivery|null,claimed_by?:string|null,claimed_name?:string|null};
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
const ru=localStorage.lang==='ru';
const t=(uz:string,rus:string)=>ru?rus:uz;
const money=(n:number)=>Number(n).toLocaleString('ru-RU')+t(' so‘m',' сум');
const photoUrl=(id:string)=>{const path='/api/v1/products/'+id+'/photo';return native&&import.meta.env.VITE_API_BASE_URL?new URL(path,import.meta.env.VITE_API_BASE_URL).href:path};
const labels:Record<string,string>={new:t('Yangi','Новый'),accepted:t('Qabul qilindi','Принят'),ready:t('Tayyor','Готов'),collected:t('Topshirildi','Выдан'),cancelled:t('Bekor qilindi','Отменён')};
function App(){
 const staff=native?import.meta.env.VITE_MAXFUN_APP==='staff':location.pathname==='/business';
 const [staffTab,ST]=useState<StaffTab>(()=>new URLSearchParams(location.search).get('tab')==='create'?'create':'orders');
 const [staffLoading,SL]=useState(staff),[botName,BN]=useState(''),[orderFilter,OF]=useState<'active'|'all'>('active');
 const [linked,LT]=useState(false),[linkLoading,LL]=useState(native);
 const [products,P]=useState<Product[]>([]),[q,Q]=useState(''),[category,Y]=useState(''),[newCategory,NC]=useState('other'),[offset,O]=useState(0),[orders,H]=useState<Order[]>([]);
 const [cart,C]=useState<Record<string,{p:Product,n:number}>>(restoreCart);
 const [review,R]=useState<{total:number,delivery_fee?:number,lines:{id:string,name:string,quantity:number,price:number}[]}|null>(null);
 const [error,E]=useState(''),[busy,B]=useState(false),[logged,L]=useState(''),[screen,S]=useState<CustomerScreen>(()=>new URLSearchParams(location.search).get('tab')==='orders'?'history':'shop');
 const [catalogLoading,CL]=useState(true),[catalogError,CError]=useState(false),[catalogRetry,CR]=useState(0);
 const [name,N]=useState(''),[phone,F]=useState('');
 const checkoutLock=useRef(false);
 const staffOrderLocks=useRef(new Set<string>());
 const [updatingOrder,SO]=useState<string|null>(null);
 const [checkoutPending,CP]=useState(false),[checkoutError,CHE]=useState('');
 const [shipping,Ship]=useState<Shipping>({mode:'pickup'}),[deliveryOptions,DO]=useState<DeliveryOptions>({enabled:false,fee:0});
 const canWork=['owner','operator','employee'].includes(logged),canCreate=['owner','employee','catalog'].includes(logged),canManage=['owner','catalog','cashier'].includes(logged);
 const activeOrders=orders.filter(o=>!['cancelled','collected'].includes(o.status)&&o.delivery?.status!=='delivered');
 const visibleOrders=staff&&orderFilter==='active'?activeOrders:orders;
 function updateShipping(value:Shipping){Ship(value);R(null);CHE('');if(value.mode==='delivery')M('cash')}
 async function deliveryChoices(){try{DO(await api('delivery/options'))}catch{DO({enabled:false,fee:0})}}

 useEffect(()=>initNative(()=>{if(staff&&staffTab!=='orders')ST('orders');else if(staff||screen==='shop')void NativeApp.minimizeApp();else S('shop')}),[screen,staffTab]);
 const [method,M]=useState('cash'),[clickEnabled,CE]=useState(false),[queue,QPay]=useState<{order_id:string,amount:number}[]>([]);
 const entries=Object.values(cart);
 const items:Line[]=entries.map(({p,n})=>({id:p.id,quantity:n}));
 async function run(work:()=>Promise<void>){B(true);E('');try{await work()}catch(e){E(e instanceof Error?e.message:'error')}finally{B(false)}}
 async function history(role=logged){if(!staff){H(await api('orders'));return}if(['owner','operator','employee'].includes(role))H(await api('staff/orders'));if(['owner','cashier'].includes(role))QPay(await api('staff/payments'))}
 async function enableStaff(role:string){
  if(role==='catalog')ST('create');else if(role==='cashier')ST('manage');
  L(role);await history(role);
 }
 async function finishStaffAndroid(){
  try{const result=await api('auth/staff/android',{});await saveNativeSession(result.token);await enableStaff(result.role)}
  catch(e){try{await api('logout',{})}catch{}await clearNativeSession();throw e}
 }
 useEffect(()=>{
  if(!staff)return;
  void api('telegram/status').then(({bot})=>{if(/^[A-Za-z0-9_]{5,32}$/.test(bot||''))BN(bot)}).catch(()=>{});
  void run(async()=>{
   try {
    if(native)await restoreNativeSession();
    const launch=!native?new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'):null;
    if(launch){
     window.history.replaceState(null,'',location.pathname+location.search);
     const result=await api('auth/staff/telegram',{initData:launch});await enableStaff(result.role);return;
    }
    try{const result=await api('staff/me');await enableStaff(result.role)}
    catch(e){if(!['session_required','forbidden'].includes(e instanceof Error?e.message:''))throw e;if(native)await clearNativeSession()}
   } finally { SL(false) }
  });
 },[]);
 async function changeStaffOrder(id:string,status:string){
  if(staffOrderLocks.current.has(id))return;
  staffOrderLocks.current.add(id);SO(id);
  try{await run(async()=>{await api('staff/orders/'+id+'/status',{status});await history()})}
  finally{staffOrderLocks.current.delete(id);SO(null)}
 }
 async function loadShop(){await deliveryChoices();CE((await api('payment-options')).click);await history()}
 useEffect(()=>{
 if(staff)return;
 if(native){void run(async()=>{
 try{await restoreNativeSession();const result=await api('auth/android/status');
 if(result.linked){LT(true);if(/^\+998\d{9}$/.test(result.phone))F(result.phone);await loadShop()}
 else await clearNativeSession();
 }finally{LL(false)}
 });return;}
 void run(async()=>{const launch=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');if(launch){await api('auth/telegram',{initData:launch});window.history.replaceState(null,'',location.pathname)}else await api('session',{});await loadShop()});
 },[]);
 useEffect(()=>{
  if(staff&&!canWork||!staff&&(screen!=='history'||native&&!linked))return;
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void history().catch(()=>{})},18000);
  return()=>clearInterval(timer);
 },[staff,screen,logged,linked]);
 function go(v:CustomerScreen){
  if(v!==screen){S(v);window.scrollTo({top:0,behavior:'instant'});}
  if(v==='history')void run(history);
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
  if(checkoutLock.current)return;
  tap();
  C(previous=>{const next={...previous},n=Math.max(0,Math.min(999,(previous[p.id]?.n||0)+delta));
   if(n)next[p.id]={p,n};else delete next[p.id];localStorage.cart=JSON.stringify(next);return next});
  R(null);CHE('');delete localStorage.checkoutKey;
 }
 function qty(p:Product){
  const n=cart[p.id]?.n||0,available=p.available??(p.stock||0)>0;
  return <div className={'qty mf-qty'+(n?' has-items':'')}>
   {n>0&&<><button type="button" aria-label={t('Kamaytirish','Уменьшить')} disabled={checkoutPending} onClick={()=>change(p,-1)}>−</button><b key={n} aria-live="polite">{n}</b></>}
   <button type="button" aria-label={n&&available&&!p.sample?t('Ko‘paytirish','Увеличить'):undefined} disabled={checkoutPending||p.sample||!available||n>=999} onClick={()=>change(p,1)}>{p.sample?t('Sotuvga chiqmagan','Не в продаже'):!available?t('Vaqtincha yopiq','Временно недоступен'):n?'+':<><ShopIcon name="plus"/>{t('Savatga','В корзину')}</>}</button>
  </div>;
 }
 const count=items.reduce((sum,i)=>sum+i.quantity,0),subtotal=entries.reduce((sum,l)=>sum+l.p.price*l.n,0);
 if(native&&!staff&&!linked)return <main className="customer-shell customer-polish mf-native-access"><img src="/maxfun.svg" alt="MAXFUN" width="132" height="40"/>
 {linkLoading?<p>{t('Hisob tekshirilmoqda…','Проверяем аккаунт…')}</p>:<NativeLink ru={ru} onLinked={value=>{if(/^\+998\d{9}$/.test(value))F(value);LT(true);void run(loadShop)}}/>}
 <OptionalPermissions ru={ru}/><UpdateNotice ru={ru}/></main>;
 return <main className={staff?'business-shell':'customer-shell customer-polish'}><header><a href={staff?(native?"/":"/business"):"/"}><img src="/maxfun.svg" alt="MAXFUN" width="132" height="40"/></a><small>{staff?'BUSINESS':'MARKET · 24/7'}</small><button className={staff?undefined:"mf-language"} onClick={()=>{localStorage.lang=ru?'uz':'ru';location.reload()}}>{!staff&&<ShopIcon name="globe"/>}{ru?'O‘zbekcha':'Русский'}</button></header>
 {native&&!staff&&<><UpdateNotice ru={ru}/><details className="mf-account"><summary>{t("Hisob sozlamalari","Настройки аккаунта")}</summary><button onClick={()=>void run(async()=>{try{await api('logout',{})}finally{await clearNativeSession();LT(false);F('');H([]);C({});delete localStorage.cart}})}>{t('Hisobdan chiqish','Выйти из аккаунта')}</button><OptionalPermissions ru={ru}/></details></>}
 {error&&<p role="alert">{error==='staff_not_appointed'?t('Do‘kon egasi bu Telegram hisobiga hali ruxsat bermagan.','Владелец ещё не дал этому аккаунту Telegram доступ.'):error==='order_claimed'?t('Bu buyurtmani boshqa xodim oldi.','Заказ уже взял другой сотрудник.'):t('Amal bajarilmadi. Qayta tekshiring.','Не удалось выполнить действие. Проверьте данные.')}{error==='order_claimed'?'':' ('+error+')'}</p>}
 {staff?<><div className="staff-title"><div><small>{t('DO‘KON ISH JOYI','РАБОЧЕЕ ПРОСТРАНСТВО')}</small><h1>MAXFUN Business</h1></div>
 {logged&&<button className="staff-signout" onClick={()=>run(async()=>{try{await api('logout',{})}finally{if(native)await clearNativeSession();L('');H([]);QPay([])}})}>{t('Chiqish','Выйти')}</button>}</div>
 {!logged?<StaffLogin t={t} busy={busy} checking={staffLoading} isNative={native} bot={botName} run={run} nativeLink={<NativeLink ru={ru} onLinked={()=>void run(finishStaffAndroid)}/>} onLogin={async(username,password)=>{const result=await api('staff/login',{username,password});await enableStaff(result.role)}}/>:
 <StaffTabs t={t} tab={staffTab} update={v=>{tap();ST(v);if(v==='orders')void run(history)}} manage={canManage} orders={canWork} create={canCreate} count={activeOrders.filter(o=>o.status==='new').length}/>}</>:<CustomerNav ru={ru} screen={screen} count={count} select={go}/> }
 {staff&&logged&&staffTab==='create'&&canCreate&&<QuickProduct ru={ru} category={newCategory} categoryControl={<label>{t('Toifa','Категория')}<CategorySelect ru={ru} label={t('Toifa','Категория')} value={newCategory} onChange={NC}/></label>}/>}
 {staff&&logged&&staffTab==='manage'&&canManage&&<section className="staff-management"><h2>{t('Do‘kon boshqaruvi','Управление магазином')}</h2>
 {['owner','catalog'].includes(logged)&&<><ManageCatalog ru={ru}/><CatalogImport ru={ru}/></>}
 {logged==='owner'&&<><Employees run={run}/><StaffLink ru={ru} owner/><DeliveryBusiness ru={ru}/></>}</section>}
 {staff&&['owner','cashier'].includes(logged)&&((staffTab==='orders'&&logged==='owner')||(staffTab==='manage'&&logged==='cashier'))&&<details className="staff-catalog" open={logged==='cashier'||queue.length>0}><summary>{t('CLICK cheklari','Чеки CLICK')} ({queue.length})</summary><ReviewQueue rows={queue} run={run} refresh={history}/></details>}
 {!staff&&screen==='shop'&&<div className="mf-view"><ShopHero ru={ru}/>
  <section className="mf-catalog-head" id="mf-catalog-head" aria-labelledby="mf-catalog-title">
   <div className="mf-section-title"><h2 id="mf-catalog-title">{t('Katalog','Каталог')}</h2><span>{t('Mahsulotlar','Товары')}</span></div>
   <div className="mf-search"><ShopIcon name="search"/><input type="search" autoComplete="off" aria-label={t('Qidirish','Поиск')} placeholder={t('Mahsulot qidirish...','Найти товар...')} value={q} onChange={e=>find(e.target.value)}/>
    {q&&<button type="button" aria-label={t('Qidiruvni tozalash','Очистить поиск')} onClick={()=>find('')}><ShopIcon name="close"/></button>}
   </div>
   <div className="catalog-categories mf-categories" aria-label={t('Mahsulot toifalari','Категории товаров')}><button type="button" aria-pressed={!category} onClick={()=>filter('')}>{t('Barchasi','Все')}</button>{categories.map(([key,uz,rus])=><button type="button" key={key} aria-pressed={category===key} onClick={()=>filter(key)}>{ru?rus:uz}</button>)}</div>
  </section>
  {catalogLoading?<ShopSkeleton label={t('Mahsulotlar yuklanmoqda','Загрузка товаров')}/>:catalogError?<ShopEmpty icon="search" title={t('Katalog yuklanmadi','Не удалось загрузить каталог')} description={t('Internet aloqasini tekshirib, qayta urining.','Проверьте интернет и попробуйте снова.')} action={t('Qayta urinish','Повторить')} onAction={refreshCatalog}/>:<>
  <div className="grid catalog-grid mf-catalog-grid">{products.map(p=>p.variants?.length?<VariantChooser key={p.id} product={p} ru={ru} money={money} photoUrl={photoUrl} placeholder={<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}
  controls={v=>qty({id:v.id,name_uz:p.name_uz+' · '+v.label,name_ru:(p.name_ru||p.name_uz)+' · '+v.label,price:v.price,available:v.available,has_photo:v.has_photo,photo_id:v.photo_id,category:p.category})}/>:<article key={p.id} className={p.sample?'mf-sample':undefined}><div className="mf-product-media">{p.has_photo?<img className="catalog-photo" src={photoUrl(p.photo_id||p.id)} loading="lazy" decoding="async" alt={ru?p.name_ru||p.name_uz:p.name_uz}/>:<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}</div><small>{p.sample?t('Namuna · taxminiy narx','Образец · примерная цена'):p.available?t('Buyurtma asosida','Под заказ'):t('Vaqtincha yopiq','Временно недоступен')}</small><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{money(p.price)}</strong>{qty(p)}</article>)}</div>
  {!products.length&&<ShopEmpty icon="search" title={t('Mahsulot topilmadi','Товары не найдены')} description={t('Boshqa nom yoki toifani sinab ko‘ring.','Попробуйте другое название или категорию.')} action={q||category?t('Filtrlarni tozalash','Сбросить фильтры'):undefined} onAction={()=>{Y('');find('')}}/>}
  {(offset>0||products.length===24)&&<div className="mf-pagination" aria-label={t('Katalog sahifalari','Страницы каталога')}>
   <button type="button" disabled={offset===0} onClick={()=>page(offset-24)}><ShopIcon name="back"/>{t('Oldingi','Назад')}</button>
   <span>{offset/24+1}</span>
   <button type="button" disabled={products.length!==24} onClick={()=>page(offset+24)}>{t('Keyingi','Далее')}<ShopIcon name="next"/></button>
  </div>}</>}
 </div>}
 {!staff&&screen==='cart'&&<div className="mf-view mf-cart"><div className="mf-screen-title"><p className="mf-eyebrow">MAXFUN / {t('XARID','ПОКУПКИ')}</p><h1>{t('Savat','Корзина')}</h1></div>
 {entries.length>0&&<div className="mf-cart-items">{entries.map(({p,n})=><article key={p.id} className="mf-cart-line"><div className="mf-cart-photo">{p.has_photo?<img className="catalog-photo" src={photoUrl(p.photo_id||p.id)} loading="lazy" decoding="async" alt=""/>:<CatalogArt category={p.category||'other'} sku={p.sku||''}/>}</div><div className="mf-cart-detail"><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{money(p.price*n)}</strong></div>{qty(p)}</article>)}
 <p className="mf-cart-subtotal"><span>{t('Mahsulotlar summasi','Стоимость товаров')}</span><strong>{money(subtotal)}</strong></p></div>}
 {entries.length>0&&<p className="checkout-note">{t('Do‘kon mahsulotlarni tekshiradi. Boshqa mahsulot faqat siz rozi bo‘lsangiz qo‘shiladi.','Магазин проверит товары. Замена только с вашего согласия.')}</p>}{!entries.length?<ShopEmpty icon="cart" title={t('Savat bo‘sh','Корзина пуста')} description={t('Katalogdan mahsulotlarni tanlang.','Выберите товары в каталоге.')} action={t('Katalogni ochish','Открыть каталог')} onAction={()=>go('shop')}/>:<form className="mf-checkout" onSubmit={e=>{
  e.preventDefault();
  if(checkoutLock.current)return;
  checkoutLock.current=true;CP(true);CHE('');
  void (async()=>{
   try{
    if(!review){R(await api('checkout/quote',{items,shipping}));return}
    const payload={items,total:review.total,name,phone,payment_method:shipping.mode==='delivery'?'cash':method,shipping};
    const serialized=JSON.stringify(payload);
    const last=storedObject('checkoutKey');const id=last?.payload===serialized?last.key:crypto.randomUUID();
    localStorage.checkoutKey=JSON.stringify({key:id,payload:serialized});
    await api('orders',{...payload,key:id});
    C({});delete localStorage.cart;delete localStorage.checkoutKey;R(null);Ship({mode:'pickup'});S('history');window.scrollTo({top:0,behavior:'instant'});
    await history().catch(()=>{E('network')});
   }catch(err){
    const code=err instanceof Error?err.message:'network';
    if(['price_changed','product_unavailable','delivery_unavailable','key_conflict'].includes(code))R(null);
    if(code==='key_conflict')delete localStorage.checkoutKey;
    CHE(code);
   }finally{checkoutLock.current=false;CP(false)}
  })();
 }}><h2>{t('Buyurtmani rasmiylashtirish','Оформление заказа')}</h2><fieldset className="mf-checkout-fields" disabled={checkoutPending}><label>{t('Ism','Имя')}<input autoComplete="name" required maxLength={100} value={name} onChange={e=>{N(e.target.value);R(null);CHE('')}}/></label><label>{t('Telefon','Телефон')}<input type="tel" autoComplete="tel" required pattern="[+]998[0-9]{9}" placeholder="+998" value={phone} onChange={e=>{F(e.target.value);R(null);CHE('')}}/></label>
 <DeliveryFields ru={ru} value={shipping} options={deliveryOptions} onChange={updateShipping}/>{clickEnabled&&shipping.mode==='pickup'&&<label>{t('To‘lov usuli','Способ оплаты')}<select value={method} onChange={e=>{M(e.target.value);R(null);CHE('')}}><option value="cash">{t('Naqd','Наличные')}</option><option value="click">CLICK</option></select></label>}</fieldset>{review&&<section className="mf-review" aria-live="polite"><h2>{shipping.mode==='delivery'?t('Yetkazib berish · Naqd','Доставка · Наличные'):method==='click'?'CLICK':t('Olib ketish · Naqd','Самовывоз · Наличные')}</h2>{review.lines.map(i=><p key={i.id}>{i.name} × {i.quantity} · {money(i.price*i.quantity)}</p>)}{review.delivery_fee!==undefined&&<p>{t('Yetkazish haqi','Стоимость доставки')}: {money(review.delivery_fee)}</p>}<strong>{t('Jami','Итого')} {money(review.total)}</strong></section>}{checkoutError&&<p className="mf-checkout-error" role="alert">{({
  product_unavailable:t('Savatdagi mahsulotlardan biri hozir sotuvda yo‘q. Savatni yangilang.','Одного из товаров уже нет в продаже. Обновите корзину.'),
  price_changed:t('Narx o‘zgardi. Buyurtmani qayta tekshiring.','Цена изменилась. Проверьте заказ ещё раз.'),
  delivery_unavailable:t('Yetkazib berish vaqtincha ishlamayapti. Do‘kondan olib ketishni tanlang.','Доставка временно недоступна. Выберите самовывоз.'),
  click_total_limit:t('CLICK uchun summa katta. Naqd to‘lovni tanlang yoki buyurtmani bo‘ling.','Превышен лимит CLICK. Выберите наличные или разделите заказ.'),
  click_unavailable:t('CLICK hozir ishlamayapti. Naqd to‘lovni tanlang.','CLICK временно недоступен. Выберите наличные.'),
  network:t('Internet aloqasini tekshiring va qayta urining.','Проверьте подключение к интернету и повторите попытку.'),
  offline:t('Internet aloqasi yo‘q. Ulangandan keyin qayta urining.','Нет подключения к интернету. Подключитесь и повторите попытку.'),
 } as Record<string,string>)[checkoutError]||t('Buyurtma bajarilmadi. Ma’lumotlarni tekshirib qayta urining.','Не удалось оформить заказ. Проверьте данные и попробуйте снова.')}</p>}<button type="submit" className="mf-checkout-primary" disabled={checkoutPending} aria-busy={checkoutPending}>{review?t('Buyurtmani tasdiqlash','Подтвердить заказ'):t('Tekshirish','Проверить')}</button></form>}</div>}
 {(staff&&canWork&&staffTab==='orders'||!staff&&screen==='history')&&<section className={staff?'staff-orders':'mf-view mf-history'}><div className={staff?'staff-section-heading':'mf-screen-title'}><h2>{t('Buyurtmalar','Заказы')}</h2>{staff&&<button className="staff-secondary" onClick={()=>void run(history)}>{t('Yangilash','Обновить')}</button>}</div>
 {staff&&<div className="staff-filters" aria-label={t('Buyurtma filtri','Фильтр заказов')}><button aria-pressed={orderFilter==='active'} onClick={()=>OF('active')}>{t('Jarayonda','В работе')} · {activeOrders.length}</button><button aria-pressed={orderFilter==='all'} onClick={()=>OF('all')}>{t('Oxirgi buyurtmalar','Последние заказы')}</button></div>}
 {!visibleOrders.length&&(staff?<p>{t('Hozircha buyurtma yo‘q','Заказов пока нет')}</p>:busy?<ShopSkeleton label={t('Buyurtmalar yuklanmoqda','Загрузка заказов')}/>:<ShopEmpty icon="history" title={t('Hozircha buyurtma yo‘q','Заказов пока нет')} description={t('Buyurtma holati shu yerda ko‘rinadi.','Здесь будет статус ваших заказов.')}/>)}{visibleOrders.map(o=><article className={staff?'staff-order':'mf-order'} key={o.id}><small>#{o.id.slice(0,8)}</small><h2>{labels[o.status]}</h2>{!staff&&o.status==='new'&&<p>{t('Do‘kon buyurtmani tekshiryapti.','Магазин проверяет заказ.')}</p>}{staff&&<><p>{o.name} · {o.phone}</p>{o.claimed_name&&<p>{t('Tayyorlovchi','Исполнитель')}: {o.claimed_name}</p>}{o.items?.map(i=><p key={i.name}>{i.name} × {i.quantity}</p>)}</>}<strong>{money(o.total)}</strong><>{o.delivery&&<DeliveryOrderCard ru={ru} staff={staff} delivery={o.delivery} orderId={o.id} ready={o.status==='ready'} refresh={history}/>}{!staff&&o.delivery&&['picked_up','onroad'].includes(o.delivery.status)&&<DeliveryLive ru={ru} orderId={o.id}/>}</><OrderPayment order={o} staff={staff} run={run} refresh={history}/><Substitution ru={ru} staff={staff} id={o.id} items={o.items} proposal={o.proposal} run={run} refresh={history} canPropose={o.status==='new'&&o.payment_method==='cash'}/>{staff&&(!o.payment_status||o.payment_status==='verified')&&['new','accepted','ready'].includes(o.status)&&<div className="staff-order-actions">{[({new:'accepted',accepted:'ready',ready:'collected'} as Record<string,string>)[o.status],...(o.payment_status?[]:['cancelled'])].filter(s=>!(o.delivery&&s==='collected')&&!(o.delivery&&s==='cancelled'&&!['requested','offered'].includes(o.delivery.status))).map(s=><button type="button" className={s==='cancelled'?'staff-order-secondary':'staff-order-primary'} disabled={busy||updatingOrder===o.id||(s!=='cancelled'&&o.proposal?.status==='pending')} aria-busy={updatingOrder===o.id} key={s} onClick={()=>{if(s==='cancelled'&&!confirm(t('Bu buyurtma bekor qilinsinmi?','Отменить этот заказ?')))return;void changeStaffOrder(o.id,s)}}>{labels[s]}</button>)}</div>}</article>)}</section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>);
