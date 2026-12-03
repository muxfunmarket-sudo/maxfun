import React,{useEffect,useState} from 'react';
import {request as api} from './native';
import {DriverQr} from './DriverQr';

type Driver={telegram_id:string,name:string,approved:boolean};
type Settings={enabled:boolean,fee:number,store_address:string,store_lat:number|null,store_lng:number|null};
export type OrderDelivery={handover_pin?:string,status:string,fee:number,customer_pays_taxi?:boolean,address?:string|null,lat?:number|null,lng?:number|null,store_address?:string|null,store_lat?:number|null,store_lng?:number|null,driver_id?:string|null,driver_name?:string|null};
const label=(status:string,ru:boolean)=>({
 requested:ru?'Ожидает подтверждения':'Do‘kon tasdiqlashi kutilmoqda',
 offered:ru?'Предложено водителям':'Haydovchilarga taklif yuborildi',
 assigned:ru?'Водитель назначен':'Haydovchi qabul qildi',
 picked_up:ru?'Водитель забрал заказ':'Taxi do‘kondan olib ketdi',
 pickup:ru?'Водитель забрал заказ':'Taxi do‘kondan olib ketdi',
 onroad:ru?'В пути':'Yo‘lda',
 on_road:ru?'В пути':'Yo‘lda',
 delivered:ru?'Доставлено':'Yetkazildi',
 cancelled:ru?'Отменено':'Bekor qilindi',
}[status]??status);
function point(lat:unknown,lng:unknown){
 if(lat==null||lng==null)return null;
 const a=Number(lat),b=Number(lng);
 return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180?a+','+b:null;
}
function mapUrl(loc:string){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(loc)}

export function DeliveryBusiness({ru,onSaved}:{ru:boolean,onSaved?:()=>void}){
 const t=(uz:string,rus:string)=>ru?rus:uz;
 const [open,O]=useState(false),[enabled,E]=useState(false),[address,A]=useState(''),[lat,L]=useState(''),[lng,G]=useState('');
 const [balances,balancesSet]=useState<{order_id:string,remaining:string,driver_id:string}[]>([]);
 const [drivers,D]=useState<Driver[]>([]),[busy,B]=useState(false),[loading,W]=useState(true),[message,M]=useState(''),[error,X]=useState('');
 async function load(){
  W(true);
  try{
   const [state,list,ledger]=await Promise.all([api('staff/delivery/settings'),api('staff/delivery/drivers'),api('staff/delivery/balances')]);balancesSet(ledger);
   const s:Settings=state.settings??state;
   E(s.enabled);A(s.store_address??'');L(s.store_lat==null?'':String(s.store_lat));G(s.store_lng==null?'':String(s.store_lng));D(list.drivers??list);X('');
  }catch{X(t('Sozlamalarni ochib bo‘lmadi.','Не удалось открыть настройки.'))}
  finally{W(false)}
 }
 useEffect(()=>{if(open)void load()},[open]);
 async function save(){
  B(true);X('');M('');
  try{
   if(enabled&&(!lat.trim()||!lng.trim()||!address.trim()))throw Error('incomplete');
   await api('staff/delivery/settings',{enabled,fee:0,store_lat:lat===''?null:Number(lat),store_lng:lng===''?null:Number(lng),store_address:address.trim()});
   M(t('Yetkazish sozlamalari saqlandi.','Настройки доставки сохранены.'));onSaved?.();
  }catch{X(t('Manzil va koordinatani tekshiring.','Проверьте адрес и координаты.'))}
  finally{B(false)}
 }
 function current(){
  if(!navigator.geolocation){X(t('GPS ishlamasa, koordinatani qo‘lda kiriting.','Если GPS недоступен, введите координаты вручную.'));return}
  X('');navigator.geolocation.getCurrentPosition(p=>{L(p.coords.latitude.toFixed(6));G(p.coords.longitude.toFixed(6));M(t('Nuqta olindi. Bu do‘kon joyi ekanini tekshirib, saqlang.','Точка получена. Убедитесь, что это магазин, и сохраните.'))},()=>X(t('GPS olinmadi. Koordinatani qo‘lda kiriting.','Не удалось получить GPS. Введите координаты вручную.')),{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }
 async function approve(driver:Driver){
  B(true);X('');M('');
  try{await api('staff/delivery/drivers/'+encodeURIComponent(driver.telegram_id),{approved:!driver.approved});await load();M(t('Haydovchi holati saqlandi.','Статус водителя сохранён.'))}
  catch{X(t('Haydovchi holatini o‘zgartirib bo‘lmadi.','Не удалось изменить статус водителя.'))}
  finally{B(false)}
 }
 return <details className="staff-catalog" onToggle={e=>O(e.currentTarget.open)}><summary>{t('Yetkazish va haydovchilar','Доставка и водители')}</summary>
 <form onSubmit={e=>{e.preventDefault();if(!busy&&!loading)void save()}}><fieldset className="delivery-fieldset" disabled={loading||busy}>
 <p>{t('Do‘konda turganingizda GPS nuqtasini oling yoki koordinatalarni kiriting. Eski bot manzili avtomatik olinmagan.','Получите точку GPS в магазине или введите координаты. Адрес старого бота не импортирован.')}</p>
 <label>{t('Do‘kon manzili va mo‘ljali','Адрес магазина и ориентир')}<input maxLength={240} value={address} onChange={e=>A(e.target.value)}/></label>
 <div className="delivery-coords"><label>{t('Kenglik (lat)','Широта (lat)')}<input type="number" min="-90" max="90" step="any" inputMode="decimal" value={lat} onChange={e=>L(e.target.value)}/></label><label>{t('Uzunlik (lng)','Долгота (lng)')}<input type="number" min="-180" max="180" step="any" inputMode="decimal" value={lng} onChange={e=>G(e.target.value)}/></label></div>
 <button type="button" onClick={current}>{t('Do‘kon GPS nuqtasini olish','Получить GPS магазина')}</button>
 {point(lat||null,lng||null)&&<p><a href={mapUrl(point(lat,lng)!)} target="_blank" rel="noopener noreferrer">{t('Nuqtani xaritada tekshirish','Проверить точку на карте')}</a></p>}
 <p>{t('Taxi haqini mijoz haydovchiga bevosita to‘laydi. MAXFUN buyurtmasiga bu haq qo‘shilmaydi.','Клиент платит за такси напрямую водителю. Магазин не включает поездку в заказ.')}</p>
 <label className="check-line"><input type="checkbox" checked={enabled} onChange={e=>E(e.target.checked)}/>{t('Yetkazish buyurtmalarini ochish','Открыть доставку')}</label>
 <button disabled={busy}>{t('Yetkazishni saqlash','Сохранить доставку')}</button></fieldset></form>
 <h3>{t('Haydovchilar','Водители')}</h3><p>{t('Haydovchi maxfunmarket_bot’ga /driver yuboradi. Faqat siz tasdiqlagan haydovchilarga taklif boradi.','Водитель отправляет /driver боту maxfunmarket_bot. Предложения получают только одобренные водители.')}</p>
 <button onClick={()=>void load()} disabled={busy}>{t('Haydovchilarni yangilash','Обновить водителей')}</button>
 {balances.map(b=><article key={b.order_id}><p>#{b.order_id.slice(0,8)} · {drivers.find(d=>String(d.telegram_id)===String(b.driver_id))?.name} · {b.remaining} UZS</p><button disabled={busy} onClick={async()=>{
 const amount=Number(window.prompt(t('Do‘konga amalda topshirilgan mahsulot puli','Фактически сданные деньги за товары')));
 if(!Number.isSafeInteger(amount)||amount<=0||amount>Number(b.remaining)||!window.confirm(t('Pul qabul qilinganini tasdiqlaysizmi?','Подтвердить получение денег?')))return;
 B(true);try{await api('staff/delivery/settle/'+b.order_id,{amount,expected:Number(b.remaining),received:true,key:crypto.randomUUID()});await load()}catch{X(t('Qoldiqni yangilang','Обновите остаток'))}finally{B(false)}
 }}>{t('Pulni qabul qilish','Принять наличные')}</button></article>)}
 {drivers.map(driver=><article key={driver.telegram_id}><p>{driver.name} · {driver.approved?t('Tasdiqlangan','Одобрен'):t('Kutilmoqda','Ожидает')}</p><button disabled={busy} onClick={()=>void approve(driver)}>{driver.approved?t('Ruxsatni bekor qilish','Отозвать допуск'):t('Haydovchini tasdiqlash','Одобрить водителя')}</button></article>)}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>;
}

export function DeliveryOrderCard({ru,locale,staff,owner,delivery,orderId,ready,refresh}:{ru:boolean,locale?:'uz'|'ru'|'en',staff:boolean,owner:boolean,delivery:OrderDelivery,orderId:string,ready:boolean,refresh:()=>Promise<void>}){
 const t=(uz:string,rus:string,en=uz)=>locale==='en'?en:ru?rus:uz;
 const [busy,B]=useState(false),[message,M]=useState(''),[error,E]=useState('');
 async function offer(){
  B(true);E('');M('');
  try{
   const r=await api('staff/orders/'+orderId+'/delivery/offer',{});
   const sent=typeof r.notified==='number'?r.notified:typeof r.sent==='number'?r.sent:undefined;
   M(r.notified===false||sent===0||r.notification_failed?t('Taklif navbatda. Haydovchi botda /driver orqali ko‘ra oladi.','Предложение в списке. Водитель увидит его через /driver.'):t('Taxi taklifi ochildi.','Предложение для водителей открыто.'));
   await refresh();
  }catch(e){
   E(e instanceof Error&&e.message==='no_approved_drivers'?t('Avval /driver orqali ariza bergan haydovchini tasdiqlang.','Сначала одобрите водителя, подавшего заявку через /driver.'):t('Taxi taklifi ochilmadi. Holatni tekshiring.','Не удалось открыть предложение. Проверьте статус.'));
  }finally{B(false)}
 }
 const buyer=point(delivery.lat,delivery.lng),shop=point(delivery.store_lat,delivery.store_lng);
 return <aside className="order-proposal">
 <strong>{locale==='en'?'Delivery':t('Yetkazish','Доставка')} · {locale==='en'?({requested:'Awaiting store confirmation',offered:'Finding a driver',assigned:'Driver accepted',picked_up:'Collected by taxi',pickup:'Collected by taxi',onroad:'On the way',on_road:'On the way',delivered:'Delivered',cancelled:'Cancelled'} as Record<string,string>)[delivery.status]||delivery.status:label(delivery.status,ru)}</strong><p>{delivery.customer_pays_taxi?(locale==='en'?'The taxi fare is paid directly to the driver and is not included.':t('Taxi haqini mijoz haydovchiga alohida to‘laydi. Narxi buyurtmaga kiritilmagan.','Клиент платит водителю отдельно. Цена поездки не входит в заказ.')):<>{t('Yetkazish haqi','Стоимость доставки')}: {Number(delivery.fee).toLocaleString('ru-RU')} {t('so‘m','сум')}</>}</p>
 {!staff&&delivery.handover_pin&&<p>{t('Faqat buyurtmani olganda ayting','Назовите только при получении','Share only when you receive your order')} · PIN {delivery.handover_pin}</p>}
 {owner&&delivery.status==='assigned'&&<button disabled={busy} onClick={async()=>{if(!confirm(t('Buyurtmani boshqa haydovchiga taklif qilasizmi?','Предложить заказ другому водителю?')))return;
 B(true);try{await api('staff/orders/'+orderId+'/delivery/reassign',{previous_driver:delivery.driver_id});await refresh()}catch{E(t('Holatni yangilang','Обновите статус'))}finally{B(false)}
 }}>{t('Haydovchini qayta tanlash','Переназначить водителя','Reopen driver assignment')}</button>}
 {staff&&<>
 {delivery.address&&<p>{t('Mijoz manzili','Адрес клиента')}: {delivery.address}</p>}
 {delivery.store_address&&<p>{t('Do‘kon manzili','Адрес магазина')}: {delivery.store_address}</p>}
 <div className="proposal-actions">{shop&&<a href={mapUrl(shop)} target="_blank" rel="noopener noreferrer">{t('Do‘kon xaritada','Магазин на карте')}</a>}{buyer&&<a href={mapUrl(buyer)} target="_blank" rel="noopener noreferrer">{t('Mijoz nuqtasi','Точка клиента')}</a>}</div>
 {delivery.driver_name&&<p>{t('Haydovchi','Водитель')}: {delivery.driver_name}</p>}
 {delivery.status==='requested'&&<button onClick={()=>void offer()} disabled={!ready||busy}>{t('Haydovchilarga taklif qilish','Предложить водителям')}</button>}
 <DriverQr ru={ru} staff={staff} orderId={orderId} status={delivery.status} ready={ready}/>
 {delivery.status==='requested'&&!ready&&<p>{t('Avval buyurtmani «Tayyor» qiling.','Сначала отметьте заказ готовым.')}</p>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </>}</aside>;
}
