import React,{useState} from 'react';

export type Variant={id:string,label:string,price:number,available:boolean,has_photo?:boolean,photo_id?:string};
export type VariantCardProduct={id:string,name_uz:string,name_ru:string,price:number,available?:boolean,has_photo?:boolean,photo_id?:string,variants?:Variant[]};
export function VariantChooser({product,ru,money,photoUrl,placeholder,controls}:{product:VariantCardProduct,ru:boolean,money:(value:number)=>string,photoUrl:(id:string)=>string,placeholder?:React.ReactNode,controls:(value:Variant)=>React.ReactNode}){
 const [open,O]=useState(false),[choice,S]=useState('');
 const t=(uz:string,rus:string)=>ru?rus:uz;
 const name=ru?product.name_ru||product.name_uz:product.name_uz;
 const options=product.variants||[];
 const selected=options.find(v=>v.id===choice);
 const range=options.filter(v=>v.available).map(v=>v.price);
 const lead=range.length?Math.min(...range):null;
 const hasPhoto=selected?.has_photo||product.has_photo;
 const photo=selected?.has_photo?(selected.photo_id||selected.id):(product.photo_id||product.id);
 return <article className="variant-card">
  <div className="mf-product-media">{hasPhoto?<img className="catalog-photo" src={photoUrl(photo)} loading="lazy" decoding="async" alt={selected?name+' '+selected.label:name}/>:placeholder}</div>
  <small>{t(options.length+' xil variant',options.length+' варианта')}</small>
  <h2><button className="variant-title" type="button" aria-expanded={open} aria-controls={'variants-'+product.id} onClick={()=>O(!open)}>{name}</button></h2>
  {selected?<strong>{money(selected.price)}</strong>:lead===null?<p>{t('Vaqtincha yopiq','Временно недоступен')}</p>:<strong>{t(money(lead)+' dan','от '+money(lead))}</strong>}
  <button type="button" className="variant-toggle" aria-expanded={open} aria-controls={'variants-'+product.id} onClick={()=>O(!open)}>{selected?selected.label+' ▾':t('Hajm yoki turini tanlash','Выбрать объём или вид')}</button>
  {open&&<div className="variant-options" id={'variants-'+product.id} role="group" aria-label={t('Variantlar','Варианты')}>
    {options.map(v=><button key={v.id} type="button" aria-pressed={choice===v.id} disabled={!v.available} onClick={()=>{S(v.id);O(false)}}><span>{v.label}</span><small>{v.available?money(v.price):t('Yo‘q','Нет')}</small></button>)}
  </div>}
  {selected&&controls(selected)}
 </article>;
}
