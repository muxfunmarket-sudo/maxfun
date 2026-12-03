import type {ReactNode} from 'react';
import {tap} from './native';

export type CustomerScreen='shop'|'cart'|'history';
type IconName=CustomerScreen|'search'|'close'|'back'|'next'|'check'|'globe'|'plus';
const paths:Record<IconName,ReactNode>={
 shop:<><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></>,
 cart:<><path d="M2 4h3l2.6 11.5a1 1 0 0 0 1 .8H18a1 1 0 0 0 1-.8L21 7H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
 history:<><path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2-4 2-4-2-3 2V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6m-6 4h6"/></>,
 search:<><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></>,
 close:<path d="m7 7 10 10M17 7 7 17"/>,
 back:<path d="m14 6-6 6 6 6"/>,next:<path d="m10 6 6 6-6 6"/>,check:<path d="m5 12 4 4L19 6"/>,
 plus:<path d="M12 5v14M5 12h14"/>,
 globe:<><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.5" ry="8"/><path d="M4 12h16"/></>,
};
export function ShopIcon({name}:{name:IconName}){
 return <svg className="mf-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
export function ShopHero({ru}:{ru:boolean}){
 return <section className="mf-hero" aria-labelledby="mf-hero-title">
  <div className="mf-hero-copy"><p className="mf-eyebrow"><span/> OLTIARIQ / 24·7</p>
   <h1 id="mf-hero-title">{ru?'Что купим сегодня?':'Bugun nima xarid qilamiz?'}</h1>
   <p>{ru?'Повседневные покупки рядом с домом.':'Kundalik xaridlar uyingizga yaqin.'}</p></div>
  <svg className="mf-hero-art" aria-hidden="true" viewBox="0 0 210 200" fill="none">
   <circle cx="117" cy="101" r="87" fill="#ff8738"/>
   <circle cx="117" cy="101" r="72" stroke="#ffc18a" strokeWidth="1.3"/>
   <circle cx="117" cy="101" r="56" stroke="#ffc18a" strokeWidth="1.3"/>
   <path d="M98 104 90 43q-2-14 12-15h18q13 0 13 14l-2 41" fill="#a24e32" stroke="#40233b" strokeWidth="3"/>
   <path d="M99 44h27m-25 9h23m-21 9h19" stroke="#e8a566" strokeWidth="2" strokeLinecap="round"/>
   <path d="M79 109 61 64q-3-8 6-10l16-3q8-2 11 6l18 42" fill="#fade96" stroke="#40233b" strokeWidth="3"/>
   <path d="M128 98q-1-22 17-24t25 13q10 15-2 28" fill="#f9c051" stroke="#40233b" strokeWidth="3"/>
   <path d="M149 74q5-20 22-22-2 19-22 22Z" fill="#829b58" stroke="#40233b" strokeWidth="3"/>
   <path d="m61 95 11 55q2 12 13 12h70q11 0 13-12l11-55z" fill="#fff0dc" stroke="#40233b" strokeWidth="4"/>
   <path d="M61 95h118M91 111l5 37m24-37v37m29-37-5 37" stroke="#40233b" strokeWidth="4" strokeLinecap="round"/>
   <path d="M37 78v18m-9-9h18m145 29v14m-7-7h14M158 29v14m-7-7h14" stroke="#ffdfa6" strokeWidth="2" strokeLinecap="round"/>
  </svg>
 </section>;
}
export function CustomerNav({ru,screen,count,select}:{ru:boolean;screen:CustomerScreen;count:number;select:(v:CustomerScreen)=>void}){
 const labels={shop:ru?'Каталог':'Katalog',cart:ru?'Корзина':'Savat',history:ru?'Заказы':'Buyurtmalar'};
 return <nav className="customer-nav mf-dock" aria-label={ru?'Основные разделы':'Asosiy bo‘limlar'}>
  {(Object.keys(labels) as CustomerScreen[]).map(id=><button type="button" key={id} aria-label={labels[id]+(id==='cart'?' · '+count:'')} aria-current={id===screen?'page':undefined} onClick={()=>{tap();select(id)}}>
   <span className="mf-dock-icon"><ShopIcon name={id}/>{id==='cart'&&count>0&&<span className="mf-cart-count" key={count} aria-hidden="true">{count>99?'99+':count}</span>}</span>
   <span>{labels[id]}</span>
  </button>)}
 </nav>;
}
export function ShopEmpty({icon,title,description,action,onAction}:{icon:IconName;title:string;description:string;action?:string;onAction?:()=>void}){
 return <section className="mf-empty"><span className="mf-empty-icon"><ShopIcon name={icon}/></span>
  <h2>{title}</h2><p>{description}</p>{action&&<button type="button" className="mf-quiet" onClick={onAction}>{action}</button>}
 </section>;
}
export function ShopSkeleton({label}:{label:string}){
 return <div className="mf-skeletons" role="status" aria-label={label}>{[1,2,3,4].map(k=><div key={k} aria-hidden="true"><i/><i/><i/></div>)}</div>;
}
