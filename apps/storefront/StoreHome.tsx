import React,{useEffect,useState} from 'react';
import {request} from './native';
import {CatalogOffersSections} from './CatalogOffers';
import './store-home.css';

type Language='uz'|'ru'|'en';
type Contact={name?:string,phone?:string,address?:string,mapUrl?:string};

export function StoreHome({lang,onSelect}:{lang:Language,onSelect:(name:string)=>void}){
 const [contact,C]=useState<Contact>({name:'Oken Market'});
 useEffect(()=>{let active=true;void request('store/contact').then(r=>{if(active&&r?.name==='Oken Market')C(r)}).catch(()=>{});return()=>{active=false}},[]);
 const labels={uz:['MAXFUN DO‘KONI','Bog‘lanish','Xaritada ochish'],ru:['МАГАЗИН MAXFUN','Позвонить','Открыть на карте'],en:['MAXFUN STORE','Call store','Open in Maps']}[lang];
 const phone=contact.phone&&/^\+[1-9]\d{7,14}$/.test(contact.phone)?contact.phone:null;
 return <section className="mf-store-home" aria-label={labels[0]}>
  <div className="mf-store-card">
   <img className="mf-store-mark" src="/maxfun-mark.svg" alt="" width="48" height="48"/>
   <div className="mf-store-details"><small>{labels[0]}</small><strong>{contact.name}</strong>{contact.address&&<span>{contact.address}</span>}</div>
   <div className="mf-store-actions">
    {phone&&<a aria-label={labels[1]+' '+phone} href={'tel:'+phone}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" width="17" height="17" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="M7 3h3l1 5-2 2c1.2 2.4 2.6 3.8 5 5l2-2 5 1v3c0 2-2 4-4 4C9 20 4 15 3 7c0-2 2-4 4-4z"/></svg><span>{phone}</span></a>}
    {contact.mapUrl&&<a target="_blank" rel="noreferrer" href={contact.mapUrl}>{labels[2]}</a>}
   </div>
  </div>
  <div id="mf-active-offers"><CatalogOffersSections lang={lang} onSelect={onSelect}/></div>
 </section>;
}
