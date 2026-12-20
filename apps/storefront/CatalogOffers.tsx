import React,{useEffect,useState} from 'react';
import {request as api} from './native';
import './catalog-offers.css';

type Lang='uz'|'ru'|'en';
type Product={id:string;name_uz:string;name_ru:string;price:number;regular_price:number;available:boolean;sample:boolean};
type Promo={id:string;title:string;product:Product;ends_at:string};
type Bundle={id:string;title:string;description:string;products:Product[]};
type PublicOffers={promotions:Promo[];bundles:Bundle[]};
type StaffOffers={promotions:{id:string;title:string;product_name:string;sale_price:number;starts_at:string;ends_at:string}[];bundles:Pick<Bundle,'id'|'title'>[]};
type Kind='promotion'|'bundle';
const cash=(n:number)=>new Intl.NumberFormat('ru-RU').format(n);
const tashkent=(date:Date)=>new Date(date.getTime()+5*3600000).toISOString().slice(0,16);

export function CatalogOffersSections({lang,onSelect}:{lang:Lang;onSelect:(name:string)=>void}){
 const t=(uz:string,ru:string,en:string)=>lang==='ru'?ru:lang==='en'?en:uz;
 const label=(p:Product)=>lang==='ru'?p.name_ru:p.name_uz;
 const money=(n:number)=>cash(n)+' '+t('so‘m','сум','UZS');
 const [data,D]=useState<PublicOffers|null>(null),[failed,F]=useState(false),[revision,R]=useState(0);
 useEffect(()=>{
  let live=true;
  const load=()=>{void api('offers').then(result=>{if(live){D(result);F(false)}}).catch(()=>{if(live)F(true)})};
  load();const timer=setInterval(()=>{if(document.visibilityState==='visible')load()},60000);
  return()=>{live=false;clearInterval(timer)};
 },[revision]);
 if(data&&!failed&&!data.promotions?.length&&!data.bundles?.length)return <section className="mf-offer-empty" aria-labelledby="mf-offer-empty-title">
  <svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40"><path fill="#ec7743" d="M6 18h28v13a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"/><rect x="4" y="13" width="32" height="8" rx="3" fill="#f8ad59"/><path d="M18 13h4v21h-4z" fill="#ffdfab"/><path d="M20 14c-11 0-12-8-7-8 3 0 5 4 7 8Zm0 0c11 0 12-8 7-8-3 0-5 4-7 8Z" stroke="#9f4830" strokeWidth="2" fill="none" strokeLinecap="round"/></svg>
  <div><h2 id="mf-offer-empty-title">{t('Aksiyalar va to‘plamlar','Акции и подборки','Offers and collections')}</h2><p>{t('Hozircha faol taklif yo‘q.','Пока нет активных предложений.','No active offers yet.')}</p></div>
 </section>;
 return <div className="mf-offers-home">
  {failed&&<button type="button" onClick={()=>R(n=>n+1)}>{t('Aksiyalarni qayta yuklash','Обновить акции','Retry loading offers')}</button>}
  <section aria-labelledby="mf-promotions"><h2 id="mf-promotions">{t('Aksiyalar','Акции','Offers')}</h2>
  {data?.promotions?.length?<ul className="mf-offers-list">{data.promotions.map(p=><li key={p.id}>
   <button type="button" onClick={()=>onSelect(label(p.product))}><strong>{p.title}</strong><span>{label(p.product)}</span>
   <span className="mf-offer-prices"><b>{money(p.product.price)}</b><del>{money(p.product.regular_price)}</del></span></button>
  </li>)}</ul>:data&&<p>{t('Hozircha faol aksiya yo‘q.','Активных акций пока нет.','There are no active offers right now.')}</p>}
  </section>
  <section aria-labelledby="mf-bundles"><h2 id="mf-bundles">{t('To‘plamlar','Подборки','Collections')}</h2>
  {data?.bundles?.length?<div className="mf-offers-list">{data.bundles.map(b=><article key={b.id}>
   <h3>{b.title}</h3>{b.description&&<p>{b.description}</p>}
   <p>{t('Mahsulotlar savatga alohida qo‘shiladi.','Товары добавляются в корзину отдельно.','Items are added separately.')}</p>
   <ul>{b.products.map(p=><li key={p.id}><button type="button" onClick={()=>onSelect(label(p))}>{label(p)} · {money(p.price)}</button></li>)}</ul>
  </article>)}</div>:data&&<p>{t('Hozircha to‘plam yo‘q.','Подборок пока нет.','There are no collections yet.')}</p>}
  </section>
 </div>;
}

export function CatalogOffersEditor({ru=false}:{ru?:boolean}){
 const t=(uz:string,r:string)=>ru?r:uz;
 const [open,O]=useState(false),[kind,K]=useState<Kind>('promotion'),[title,T]=useState(''),[description,B]=useState(''),[sale,P]=useState('');
 const [starts,S]=useState(()=>tashkent(new Date())),[ends,E]=useState(()=>tashkent(new Date(Date.now()+86400000)));
 const [q,Q]=useState(''),[products,V]=useState<Product[]>([]),[selected,X]=useState<Product[]>([]),[saved,A]=useState<StaffOffers|null>(null);
 const [busy,Y]=useState(false),[message,M]=useState(''),[error,F]=useState(''),[fetchError,FE]=useState(false),[findError,FI]=useState(false),[revision,R]=useState(0);
 function reset(){
  T('');B('');P('');Q('');X([]);V([]);S(tashkent(new Date()));E(tashkent(new Date(Date.now()+86400000)));
 }
 useEffect(()=>{
  if(!open)return;
  let live=true;
  void api('staff/catalog/offers').then(result=>{if(live){A(result);FE(false)}}).catch(()=>{if(live)FE(true)});
  return()=>{live=false};
 },[open,revision]);
 useEffect(()=>{
  if(!open||q.trim().length<1){V([]);FI(false);return}
  let live=true;
  const i=setTimeout(()=>{void api('staff/catalog/products?q='+encodeURIComponent(q.trim())+'&sellable=1').then(rows=>{
   if(live){V((rows as Product[]).filter(p=>p.available&&!p.sample));FI(false)}
  }).catch(()=>{if(live){V([]);FI(true)}})},200);
  return()=>{live=false;clearTimeout(i)};
 },[q,open]);
 async function save(){
  if(busy||selected.length<(kind==='promotion'?1:2))return;
  M('');F('');Y(true);
  try{
   await api('staff/catalog/offers',kind==='promotion'?
    {kind,title,product_id:selected[0].id,sale_price:Number(sale),starts_at:starts+':00+05:00',ends_at:ends+':00+05:00'}:
    {kind,title,description,product_ids:selected.map(p=>p.id)});
   M(t('Saqlandi.','Сохранено.'));reset();R(n=>n+1);
  }catch(e){
   const code=e instanceof Error?e.message:'';
   F(code==='existing_offer'?t('Bu mahsulotda aksiya bor. Avval uni o‘chiring.','У товара уже есть акция. Сначала отключите её.'):
    code==='invalid_offer_dates'?t('Tugash vaqti boshlanishdan keyin va kelajakda bo‘lsin.','Время окончания должно быть позже начала и не в прошлом.'):
    code==='invalid_sale_price'?t('Aksiya narxi odatdagi narxdan past bo‘lishi kerak.','Акционная цена должна быть ниже обычной.'):
    code==='product_unavailable'?t('Mahsulot hozir buyurtmaga ochiq emas.','Один из товаров недоступен для заказа.'):t('Saqlanmadi. Qayta urinib ko‘ring.','Не удалось сохранить. Повторите попытку.'));
  }finally{Y(false)}
 }
 async function disable(type:Kind,id:string){
  if(busy||!window.confirm(t('Mijozlardan yashirilsinmi?','Скрыть от покупателей?')))return;
  M('');F('');Y(true);
  try{await api('staff/catalog/offers/'+type+'/'+id+'/disable',{});M(t('Mijozlardan yashirildi.','Скрыто от покупателей.'));R(n=>n+1)}
  catch{F(t('O‘chirishda xato.','Не удалось отключить.'))}finally{Y(false)}
 }
 return <details className="staff-catalog mf-offers-editor" onToggle={e=>O(e.currentTarget.open)}>
  <summary>{t('Aksiya va to‘plamlarni boshqarish','Управление акциями и подборками')}</summary>
  <form onSubmit={e=>{e.preventDefault();void save()}}>
   <label>{t('Tur','Тип')}<select value={kind} disabled={busy} onChange={e=>{K(e.target.value as Kind);reset();M('');F('')}}>
    <option value="promotion">{t('Aksiya','Акция')}</option><option value="bundle">{t('To‘plam','Подборка')}</option>
   </select></label>
   <label>{t('Nomi','Название')}<input value={title} required maxLength={120} disabled={busy} onChange={e=>T(e.target.value)}/></label>
   {kind==='bundle'&&<><p>{t('2–8 ta mahsulot tanlang. Maxsus umumiy narx bo‘lmaydi, xaridor har birini alohida oladi.','Выберите 2–8 товаров. Общей скидки нет: покупатель добавляет товары по отдельности.')}</p>
    <label>{t('Izoh (ixtiyoriy)','Описание (необязательно)')}<textarea maxLength={300} value={description} disabled={busy} onChange={e=>B(e.target.value)}/></label></>}
   <label>{t('Mahsulotni qidiring','Найти товар')}<input value={q} maxLength={100} disabled={busy} onChange={e=>{V([]);Q(e.target.value)}}/></label>
   {findError&&<p role="alert">{t('Qidiruv ishlamadi. Qayta yozib ko‘ring.','Не удалось выполнить поиск. Попробуйте снова.')}</p>}
   <div className="mf-offer-select">{products.filter(p=>!selected.some(x=>x.id===p.id)).map(p=><button key={p.id} type="button" disabled={busy||selected.length===8} onClick={()=>{X(old=>kind==='promotion'?[p]:[...old,p]);Q('');V([])}}>{ru?p.name_ru:p.name_uz} · {cash(p.price)}</button>)}</div>
   {!!selected.length&&<ul>{selected.map(p=><li key={p.id}>{ru?p.name_ru:p.name_uz} · {cash(p.price)} <button type="button" disabled={busy} onClick={()=>X(old=>old.filter(x=>x.id!==p.id))}>{t('Olib tashlash','Убрать')}</button></li>)}</ul>}
   {kind==='promotion'&&<>
    <label>{t('Aksiya narxi (so‘m)','Цена акции (сум)')}<input type="number" inputMode="numeric" min={1} max={Math.max(1,(selected[0]?.price??100000001)-1)} required value={sale} disabled={busy} onChange={e=>P(e.target.value)}/></label>
    <label>{t('Boshlanish (Toshkent vaqti)','Начало (время Ташкента)')}<input type="datetime-local" required value={starts} disabled={busy} onChange={e=>S(e.target.value)}/></label>
    <label>{t('Tugash (Toshkent vaqti)','Окончание (время Ташкента)')}<input type="datetime-local" required value={ends} disabled={busy} onChange={e=>E(e.target.value)}/></label>
   </>}
   <button type="submit" disabled={busy||selected.length<(kind==='promotion'?1:2)}>{t('Saqlash','Сохранить')}</button>
  </form>
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {fetchError&&<button type="button" onClick={()=>R(n=>n+1)}>{t('Ro‘yxatni qayta yuklash','Повторить загрузку')}</button>}
  {saved&&<><h3>{t('Saqlanganlar','Сохранённое')}</h3>
   <ul>{saved.promotions.map(p=><li key={p.id}>{p.title} · {p.product_name} · {cash(p.sale_price)} <button type="button" disabled={busy} onClick={()=>void disable('promotion',p.id)}>{t('O‘chirish','Отключить')}</button></li>)}
   {saved.bundles.map(b=><li key={b.id}>{b.title} <button type="button" disabled={busy} onClick={()=>void disable('bundle',b.id)}>{t('O‘chirish','Отключить')}</button></li>)}</ul>
  </>}
 </details>;
}
