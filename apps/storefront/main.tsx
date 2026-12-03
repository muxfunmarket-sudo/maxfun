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
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Product={id:string,name_uz:string,name_ru:string,price:number,available?:boolean,stock?:number,has_photo?:boolean,photo_id?:string,variants?:Variant[],category?:string,sample?:boolean,sku?:string};
type Order={payment_status?:string,payment_method?:string,instructions?:string,rejection?:string,id:string,total:number,status:string,name?:string,phone?:string,items?:OrderedLine[],proposal?:Proposal|null,delivery?:OrderDelivery|null,claimed_by?:string|null,claimed_name?:string|null};
type Line={id:string,quantity:number};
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
 const [cart,C]=useState<Record<string,{p:Product,n:number}>>(()=>JSON.parse(localStorage.cart||'{}'));
 const [review,R]=useState<{total:number,delivery_fee?:number,lines:{id:string,name:string,quantity:number,price:number}[]}|null>(null);
 const [error,E]=useState(''),[busy,B]=useState(false),[logged,L]=useState(''),[screen,S]=useState(()=>new URLSearchParams(location.search).get('tab')==='orders'?'history':'shop');
 const [name,N]=useState(''),[phone,F]=useState('');
 const [shipping,Ship]=useState<Shipping>({mode:'pickup'}),[deliveryOptions,DO]=useState<DeliveryOptions>({enabled:false,fee:0});
 const canWork=['owner','operator','employee'].includes(logged),canCreate=['owner','employee','catalog'].includes(logged),canManage=['owner','catalog','cashier'].includes(logged);
 const activeOrders=orders.filter(o=>!['cancelled','collected'].includes(o.status)&&o.delivery?.status!=='delivered');
 const visibleOrders=staff&&orderFilter==='active'?activeOrders:orders;
 function updateShipping(value:Shipping){Ship(value);R(null);if(value.mode==='delivery')M('cash')}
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
 useEffect(()=>{if(staff||(native&&!linked))return;let current=true;const timer=setTimeout(async()=>{try{const result=await api('products?grouped=1&q='+encodeURIComponent(q)+'&offset='+offset+(category?'&category='+encodeURIComponent(category):''));if(current)P(result)}catch{if(current)E('network')}},250);return()=>{current=false;clearTimeout(timer)}},[q,category,offset,screen,linked]);
 function change(p:Product,n:number){tap();const next={...cart};if(n>0)next[p.id]={p,n};else delete next[p.id];C(next);localStorage.cart=JSON.stringify(next);R(null);delete localStorage.checkoutKey}
 function qty(p:Product){const n=cart[p.id]?.n||0;return <div className="qty">{n>0&&<><button aria-label={t('Kamaytirish','Уменьшить')} onClick={()=>change(p,n-1)}>−</button><b>{n}</b></>}<button disabled={p.sample||!(p.available??(p.stock||0)>0)||n>=999} onClick={()=>change(p,n+1)}>{p.sample?t('Sotuvga chiqmagan','Не в продаже'):!(p.available??(p.stock||0)>0)?t('Vaqtincha yopiq','Временно недоступен'):n?'+':t('Savatga','В корзину')}</button></div>}
 if(native&&!staff&&!linked)return <main><img src="/maxfun.svg" alt="MAXFUN" width="132" height="40"/>
 {linkLoading?<p>{t('Hisob tekshirilmoqda…','Проверяем аккаунт…')}</p>:<NativeLink ru={ru} onLinked={value=>{if(/^\+998\d{9}$/.test(value))F(value);LT(true);void run(loadShop)}}/>}
 <OptionalPermissions ru={ru}/><UpdateNotice ru={ru}/></main>;
 return <main className={staff?'business-shell':'customer-shell'}><header><a href={staff?(native?"/":"/business"):"/"}><img src="/maxfun.svg" alt="MAXFUN" width="132" height="40"/></a><small>{staff?'BUSINESS':'MARKET · 24/7'}</small><button onClick={()=>{localStorage.lang=ru?'uz':'ru';location.reload()}}>{ru?'O‘zbekcha':'Русский'}</button></header>
 {native&&!staff&&<><UpdateNotice ru={ru}/><button onClick={()=>void run(async()=>{try{await api('logout',{})}finally{await clearNativeSession();LT(false);F('');H([]);C({});delete localStorage.cart}})}>{t('Hisobdan chiqish','Выйти из аккаунта')}</button><OptionalPermissions ru={ru}/></>}
 {error&&<p role="alert">{error==='staff_not_appointed'?t('Do‘kon egasi bu Telegram hisobiga hali ruxsat bermagan.','Владелец ещё не дал этому аккаунту Telegram доступ.'):error==='order_claimed'?t('Bu buyurtmani boshqa xodim oldi.','Заказ уже взял другой сотрудник.'):t('Amal bajarilmadi. Qayta tekshiring.','Не удалось выполнить действие. Проверьте данные.')}{error==='order_claimed'?'':' ('+error+')'}</p>}
 {staff?<><div className="staff-title"><div><small>{t('DO‘KON ISH JOYI','РАБОЧЕЕ ПРОСТРАНСТВО')}</small><h1>MAXFUN Business</h1></div>
 {logged&&<button className="staff-signout" onClick={()=>run(async()=>{try{await api('logout',{})}finally{if(native)await clearNativeSession();L('');H([]);QPay([])}})}>{t('Chiqish','Выйти')}</button>}</div>
 {!logged?<StaffLogin t={t} busy={busy} checking={staffLoading} isNative={native} bot={botName} run={run} nativeLink={<NativeLink ru={ru} onLinked={()=>void run(finishStaffAndroid)}/>} onLogin={async(username,password)=>{const result=await api('staff/login',{username,password});await enableStaff(result.role)}}/>:
 <StaffTabs t={t} tab={staffTab} update={v=>{tap();ST(v);if(v==='orders')void run(history)}} manage={canManage} orders={canWork} create={canCreate} count={activeOrders.filter(o=>o.status==='new').length}/>}</>:<nav className={screen==='shop'?'customer-nav':'customer-nav checkout-nav'} aria-label={t('Asosiy bo‘limlar','Основные разделы')}>{[['shop',t('Katalog','Каталог')],['cart',t('Savat','Корзина')+' · '+items.reduce((s,i)=>s+i.quantity,0)],['history',t('Buyurtmalar','Заказы')]].map(([v,label])=><button key={v} aria-current={screen===v?'page':undefined} onClick={()=>{S(v);if(v==='history')run(history)}}>{label}</button>)}</nav>}
 {staff&&logged&&staffTab==='create'&&canCreate&&<QuickProduct ru={ru} category={newCategory} categoryControl={<label>{t('Toifa','Категория')}<CategorySelect ru={ru} label={t('Toifa','Категория')} value={newCategory} onChange={NC}/></label>}/>}
 {staff&&logged&&staffTab==='manage'&&canManage&&<section className="staff-management"><h2>{t('Do‘kon boshqaruvi','Управление магазином')}</h2>
 {['owner','catalog'].includes(logged)&&<><ManageCatalog ru={ru}/><CatalogImport ru={ru}/></>}
 {logged==='owner'&&<><Employees run={run}/><StaffLink ru={ru} owner/><DeliveryBusiness ru={ru}/></>}</section>}
 {staff&&['owner','cashier'].includes(logged)&&((staffTab==='orders'&&logged==='owner')||(staffTab==='manage'&&logged==='cashier'))&&<details className="staff-catalog" open={logged==='cashier'||queue.length>0}><summary>{t('CLICK cheklari','Чеки CLICK')} ({queue.length})</summary><ReviewQueue rows={queue} run={run} refresh={history}/></details>}
 {!staff&&screen==='shop'&&<><section className="intro"><small>OLTIARIQ · MAXFUN MARKET</small><h1>{t('Bugun nima xarid qilamiz?','Что купим сегодня?')}</h1><p>{t('Do‘kon buyurtmani tasdiqlaydi','Магазин подтверждает заказ')}</p></section><div className="catalog-categories" aria-label={t('Mahsulot toifalari','Категории товаров')}><button aria-pressed={!category} onClick={()=>{Y('');O(0)}}>{t('Barchasi','Все')}</button>{categories.map(([key,uz,rus])=><button key={key} aria-pressed={category===key} onClick={()=>{Y(key);O(0)}}>{ru?rus:uz}</button>)}</div><input aria-label={t('Qidirish','Поиск')} placeholder={t('Mahsulot qidirish...','Найти товар...')} value={q} onChange={e=>{Q(e.target.value);O(0)}}/><div className="grid catalog-grid">{products.map(p=>p.variants?.length?<VariantChooser key={p.id} product={p} ru={ru} money={money} photoUrl={photoUrl} placeholder={p.category?<CatalogArt category={p.category} sku={p.sku||''}/>:undefined}
  controls={v=>qty({id:v.id,name_uz:p.name_uz+' · '+v.label,name_ru:(p.name_ru||p.name_uz)+' · '+v.label,price:v.price,available:v.available,has_photo:v.has_photo,photo_id:v.photo_id,category:p.category})}/>:<article key={p.id}>{p.has_photo&&<img className="catalog-photo" src={photoUrl(p.photo_id||p.id)} loading="lazy" decoding="async" alt={ru?p.name_ru||p.name_uz:p.name_uz}/>} {!p.has_photo&&p.category&&p.category!=='other'&&<CatalogArt category={p.category} sku={p.sku||''}/>}<small>{p.sample?t('Namuna · taxminiy narx','Образец · примерная цена'):p.available?t('Buyurtma asosida','Под заказ'):t('Vaqtincha yopiq','Временно недоступен')}</small><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{money(p.price)}</strong>{qty(p)}</article>)}</div>{!products.length&&<p>{t('Mahsulot topilmadi','Товары не найдены')}</p>}<div>{offset>0&&<button onClick={()=>O(offset-24)}>←</button>}{products.length===24&&<button onClick={()=>O(offset+24)}>{t('Keyingi','Далее')} →</button>}</div></>}
 {!staff&&screen==='cart'&&<><h1>{t('Savat','Корзина')}</h1>{entries.map(({p})=><article key={p.id}><h2>{ru?p.name_ru:p.name_uz}</h2>{qty(p)}</article>)}{entries.length>0&&<p className="checkout-note">{t('Do‘kon mahsulotlarni tekshiradi. Boshqa mahsulot faqat siz rozi bo‘lsangiz qo‘shiladi.','Магазин проверит товары. Замена только с вашего согласия.')}</p>}{!entries.length?<p>{t('Savat bo‘sh','Корзина пуста')}</p>:<form onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!review){R(await api('checkout/quote',{items,shipping}));return}
 const payload={items,total:review.total,name,phone,payment_method:shipping.mode==='delivery'?'cash':method,shipping};const serialized=JSON.stringify(payload);
 const last=JSON.parse(localStorage.checkoutKey||'null');const id=last?.payload===serialized?last.key:crypto.randomUUID();
 localStorage.checkoutKey=JSON.stringify({key:id,payload:serialized});
 await api('orders',{...payload,key:id});C({});delete localStorage.cart;delete localStorage.checkoutKey;R(null);Ship({mode:'pickup'});S('history');await history();
 })}}><label>{t('Ism','Имя')}<input required maxLength={100} value={name} onChange={e=>N(e.target.value)}/></label><label>{t('Telefon','Телефон')}<input type="tel" required pattern="[+]998[0-9]{9}" placeholder="+998" value={phone} onChange={e=>F(e.target.value)}/></label>
 <DeliveryFields ru={ru} value={shipping} options={deliveryOptions} onChange={updateShipping}/>{clickEnabled&&shipping.mode==='pickup'&&<label>{t('To‘lov usuli','Способ оплаты')}<select value={method} onChange={e=>{M(e.target.value);R(null)}}><option value="cash">{t('Naqd','Наличные')}</option><option value="click">CLICK</option></select></label>}{review&&<section><h2>{shipping.mode==='delivery'?t('Yetkazib berish · Naqd','Доставка · Наличные'):method==='click'?'CLICK':t('Olib ketish · Naqd','Самовывоз · Наличные')}</h2>{review.lines.map(i=><p key={i.id}>{i.name} × {i.quantity} · {money(i.price*i.quantity)}</p>)}{review.delivery_fee!==undefined&&<p>{t('Yetkazish haqi','Стоимость доставки')}: {money(review.delivery_fee)}</p>}<strong>{t('Jami','Итого')} {money(review.total)}</strong></section>}<button disabled={busy}>{review?t('Buyurtmani tasdiqlash','Подтвердить заказ'):t('Tekshirish','Проверить')}</button></form>}</>}
 {(staff&&canWork&&staffTab==='orders'||!staff&&screen==='history')&&<section className={staff?'staff-orders':undefined}><div className={staff?'staff-section-heading':undefined}><h2>{t('Buyurtmalar','Заказы')}</h2>{staff&&<button className="staff-secondary" onClick={()=>void run(history)}>{t('Yangilash','Обновить')}</button>}</div>
 {staff&&<div className="staff-filters" aria-label={t('Buyurtma filtri','Фильтр заказов')}><button aria-pressed={orderFilter==='active'} onClick={()=>OF('active')}>{t('Jarayonda','В работе')} · {activeOrders.length}</button><button aria-pressed={orderFilter==='all'} onClick={()=>OF('all')}>{t('Oxirgi buyurtmalar','Последние заказы')}</button></div>}
 {!visibleOrders.length&&<p>{t('Hozircha buyurtma yo‘q','Заказов пока нет')}</p>}{visibleOrders.map(o=><article className={staff?'staff-order':undefined} key={o.id}><small>#{o.id.slice(0,8)}</small><h2>{labels[o.status]}</h2>{!staff&&o.status==='new'&&<p>{t('Do‘kon buyurtmani tekshiryapti.','Магазин проверяет заказ.')}</p>}{staff&&<><p>{o.name} · {o.phone}</p>{o.claimed_name&&<p>{t('Tayyorlovchi','Исполнитель')}: {o.claimed_name}</p>}{o.items?.map(i=><p key={i.name}>{i.name} × {i.quantity}</p>)}</>}<strong>{money(o.total)}</strong><>{o.delivery&&<DeliveryOrderCard ru={ru} staff={staff} delivery={o.delivery} orderId={o.id} ready={o.status==='ready'} refresh={history}/>}{!staff&&o.delivery&&['picked_up','onroad'].includes(o.delivery.status)&&<DeliveryLive ru={ru} orderId={o.id}/>}</><OrderPayment order={o} staff={staff} run={run} refresh={history}/><Substitution ru={ru} staff={staff} id={o.id} items={o.items} proposal={o.proposal} run={run} refresh={history} canPropose={o.status==='new'&&o.payment_method==='cash'}/>{staff&&(!o.payment_status||o.payment_status==='verified')&&['new','accepted','ready'].includes(o.status)&&<div>{[({new:'accepted',accepted:'ready',ready:'collected'} as Record<string,string>)[o.status],...(o.payment_status?[]:['cancelled'])].filter(s=>!(o.delivery&&s==='collected')&&!(o.delivery&&s==='cancelled'&&!['requested','offered'].includes(o.delivery.status))).map(s=><button disabled={busy||(s!=='cancelled'&&o.proposal?.status==='pending')} key={s} onClick={()=>run(async()=>{await api('staff/orders/'+o.id+'/status',{status:s});await history()})}>{labels[s]}</button>)}</div>}</article>)}</section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>);
