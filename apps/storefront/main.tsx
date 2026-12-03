import {request as api,initNative,tap} from './native';
import {App as NativeApp} from '@capacitor/app';
import {CatalogImport} from './Import';
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Product={id:string,name_uz:string,name_ru:string,price:number,stock:number};
type Order={id:string,total:number,status:string,name?:string,phone?:string,items?:{name:string,quantity:number}[]};
type Line={id:string,quantity:number};
const ru=localStorage.lang==='ru';
const t=(uz:string,rus:string)=>ru?rus:uz;
const money=(n:number)=>Number(n).toLocaleString('ru-RU')+t(' so‘m',' сум');
const labels:Record<string,string>={new:t('Yangi','Новый'),accepted:t('Qabul qilindi','Принят'),ready:t('Tayyor','Готов'),collected:t('Topshirildi','Выдан'),cancelled:t('Bekor qilindi','Отменён')};
function App(){
 const staff=location.pathname==='/business';
 const [products,P]=useState<Product[]>([]),[q,Q]=useState(''),[offset,O]=useState(0),[orders,H]=useState<Order[]>([]);
 const [cart,C]=useState<Record<string,{p:Product,n:number}>>(()=>JSON.parse(localStorage.cart||'{}'));
 const [review,R]=useState<{total:number,lines:{id:string,name:string,quantity:number,price:number}[]}|null>(null);
 const [error,E]=useState(''),[busy,B]=useState(false),[logged,L]=useState(false),[screen,S]=useState('shop');
 const [name,N]=useState(''),[phone,F]=useState(''),[key,K]=useState('');
 useEffect(()=>initNative(()=>{if(screen==='shop')void NativeApp.minimizeApp();else S('shop')}),[screen]);
 const entries=Object.values(cart);
 const items:Line[]=entries.map(({p,n})=>({id:p.id,quantity:n}));
 async function run(work:()=>Promise<void>){B(true);E('');try{await work()}catch(e){E(e instanceof Error?e.message:'error')}finally{B(false)}}
 async function history(){H(await api(staff?'staff/orders':'orders'))}
 useEffect(()=>{if(!staff)run(async()=>{const launch=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');if(launch){await api('auth/telegram',{initData:launch});window.history.replaceState(null,'',location.pathname)}else await api('session',{});await history()})},[]);
 useEffect(()=>{if(staff)return;let current=true;const timer=setTimeout(async()=>{try{const result=await api('products?q='+encodeURIComponent(q)+'&offset='+offset);if(current)P(result)}catch{if(current)E('network')}},250);return()=>{current=false;clearTimeout(timer)}},[q,offset,screen]);
 function change(p:Product,n:number){tap();const next={...cart};if(n>0)next[p.id]={p,n};else delete next[p.id];C(next);localStorage.cart=JSON.stringify(next);R(null);delete localStorage.checkoutKey}
 function qty(p:Product){const n=cart[p.id]?.n||0;return <div className="qty">{n>0&&<><button aria-label={t('Kamaytirish','Уменьшить')} onClick={()=>change(p,n-1)}>−</button><b>{n}</b></>}<button disabled={n>=p.stock} onClick={()=>change(p,n+1)}>{n?'+':t('Savatga','В корзину')}</button></div>}
 return <main><header><a href="/"><img src="/maxfun.svg" alt="MAXFUN" width="132" height="40"/></a><small>MARKET · 24/7</small><button onClick={()=>{localStorage.lang=ru?'uz':'ru';location.reload()}}>{ru?'O‘zbekcha':'Русский'}</button></header>
 {error&&<p role="alert">{t('Amal bajarilmadi. Qayta tekshiring.','Не удалось выполнить действие. Проверьте данные.')} ({error})</p>}
 {staff?<><h1>MAXFUN Business</h1>{!logged?<form onSubmit={e=>{e.preventDefault();run(async()=>{await api('staff/login',{key});K('');await history();L(true)})}}><label>{t('Operator kaliti','Ключ оператора')}<input type="password" required value={key} onChange={e=>K(e.target.value)}/></label><button disabled={busy}>{t('Kirish','Войти')}</button></form>:<button onClick={()=>run(history)}>{t('Yangilash','Обновить')}</button>}</>:<nav>{[['shop',t('Katalog','Каталог')],['cart',t('Savat','Корзина')+' · '+items.reduce((s,i)=>s+i.quantity,0)],['history',t('Buyurtmalar','Заказы')]].map(([v,label])=><button key={v} aria-current={screen===v?'page':undefined} onClick={()=>{S(v);if(v==='history')run(history)}}>{label}</button>)}</nav>}
 {staff&&logged&&<CatalogImport ru={ru}/>}
 {!staff&&screen==='shop'&&<><section className="intro"><small>OLTIARIQ · MAXFUN MARKET</small><h1>{t('Bugun nima xarid qilamiz?','Что купим сегодня?')}</h1><p>{t('Do‘kondan olib ketish · Naqd to‘lov','Самовывоз · Оплата наличными')}</p></section><input aria-label={t('Qidirish','Поиск')} placeholder={t('Mahsulot qidirish...','Найти товар...')} value={q} onChange={e=>{Q(e.target.value);O(0)}}/><div className="grid">{products.map(p=><article key={p.id}><small>{t('Mahsulot','Товар')}</small><h2>{ru?p.name_ru||p.name_uz:p.name_uz}</h2><strong>{money(p.price)}</strong>{qty(p)}</article>)}</div>{!products.length&&<p>{t('Mahsulot topilmadi','Товары не найдены')}</p>}<div>{offset>0&&<button onClick={()=>O(offset-24)}>←</button>}{products.length===24&&<button onClick={()=>O(offset+24)}>{t('Keyingi','Далее')} →</button>}</div></>}
 {!staff&&screen==='cart'&&<><h1>{t('Savat','Корзина')}</h1>{entries.map(({p})=><article key={p.id}><h2>{ru?p.name_ru:p.name_uz}</h2>{qty(p)}</article>)}{!entries.length?<p>{t('Savat bo‘sh','Корзина пуста')}</p>:<form onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!review){R(await api('checkout/quote',{items}));return}
 const payload={items,total:review.total,name,phone};const serialized=JSON.stringify(payload);
 const last=JSON.parse(localStorage.checkoutKey||'null');const id=last?.payload===serialized?last.key:crypto.randomUUID();
 localStorage.checkoutKey=JSON.stringify({key:id,payload:serialized});
 await api('orders',{...payload,key:id});C({});delete localStorage.cart;delete localStorage.checkoutKey;R(null);S('history');await history();
 })}}><label>{t('Ism','Имя')}<input required maxLength={100} value={name} onChange={e=>N(e.target.value)}/></label><label>{t('Telefon','Телефон')}<input type="tel" required pattern="[+]998[0-9]{9}" placeholder="+998" value={phone} onChange={e=>F(e.target.value)}/></label>
 {review&&<section><h2>{t('Olib ketish · Naqd','Самовывоз · Наличные')}</h2>{review.lines.map(i=><p key={i.id}>{i.name} × {i.quantity} · {money(i.price*i.quantity)}</p>)}<strong>{t('Jami','Итого')} {money(review.total)}</strong></section>}<button disabled={busy}>{review?t('Buyurtmani tasdiqlash','Подтвердить заказ'):t('Tekshirish','Проверить')}</button></form>}</>}
 {(staff&&logged||!staff&&screen==='history')&&<section><h2>{t('Buyurtmalar','Заказы')}</h2>{!orders.length&&<p>{t('Hozircha buyurtma yo‘q','Заказов пока нет')}</p>}{orders.map(o=><article key={o.id}><small>#{o.id.slice(0,8)}</small><h2>{labels[o.status]}</h2>{staff&&<><p>{o.name} · {o.phone}</p>{o.items?.map(i=><p key={i.name}>{i.name} × {i.quantity}</p>)}</>}<strong>{money(o.total)}</strong>{staff&&['new','accepted','ready'].includes(o.status)&&<div>{[({new:'accepted',accepted:'ready',ready:'collected'} as Record<string,string>)[o.status],'cancelled'].map(s=><button disabled={busy} key={s} onClick={()=>run(async()=>{await api('staff/orders/'+o.id+'/status',{status:s});await history()})}>{labels[s]}</button>)}</div>}</article>)}</section>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>);
