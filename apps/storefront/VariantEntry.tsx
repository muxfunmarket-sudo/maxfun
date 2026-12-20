import React,{useRef,useState} from 'react';
import {ProductCodeScanner} from './ProductCodeScanner';
import {translate,type CustomerLocale} from './CustomerUI';
import {preparePhoto} from './preparePhoto';

export type EditableVariant={key:string,label:string,price:string,barcode:string,photo:string};
export const newVariant=():EditableVariant=>({key:crypto.randomUUID(),label:'',price:'',barcode:'',photo:''});

export function VariantEntry({ru,locale,value,index,update,remove,blocked,separate,busy,showScanner,scan}:{ru:boolean,locale?:CustomerLocale,value:EditableVariant,index:number,update:(part:Partial<EditableVariant>)=>void,remove?:()=>void,blocked:boolean,separate:boolean,busy:(state:boolean)=>void,showScanner:boolean,scan:()=>void}){
 const t=(uz:string,rus:string,en:string)=>translate(locale??(ru?'ru':'uz'),uz,rus,en);
 const camera=useRef<HTMLInputElement>(null),file=useRef<HTMLInputElement>(null);
 const [photoError,E]=useState(''),[processing,P]=useState(false);
 async function choose(input?:File){
  if(!input||processing)return;E('');P(true);busy(true);
  try{update({photo:await preparePhoto(input)})}
  catch{E(t('Rasm ochilmadi. JPG, PNG yoki WebP tanlang.','Не удалось открыть фото. Выберите JPG, PNG или WebP.','Could not open the photo. Choose JPG, PNG or WebP.'))}
  finally{P(false);busy(false);if(camera.current)camera.current.value='';if(file.current)file.current.value=''}
 }
 return <fieldset className="variant-entry" aria-busy={processing}>
 <legend>{index+1}. {t('Variant','Вариант','Option')}</legend>
 <div className="variant-fields"><label>{t('Variant nomi yoki hajmi','Название варианта или объём','Option name or size')}<input required disabled={blocked} maxLength={45} placeholder={t('Masalan, 0.5 L','Например, 0.5 л','For example, 0.5 L')} value={value.label} onChange={e=>update({label:e.target.value})}/></label>
 <label>{t('Variant narxi (so‘m)','Цена варианта (сум)','Option price (UZS)')}<input type="number" inputMode="numeric" step={1} required min={1} max={100000000} disabled={blocked} value={value.price} onChange={e=>update({price:e.target.value})}/></label></div>
 <label>{t('Variant kodi (ixtiyoriy)','Код варианта (необязательно)','Option code (optional)')}<input disabled={blocked} maxLength={160} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={value.barcode} onChange={e=>update({barcode:e.target.value})}/></label>
 <button className="workflow-secondary" type="button" disabled={blocked} aria-expanded={showScanner} onClick={scan}>{showScanner?t('Skaner panelini yopish','Закрыть панель сканера','Close scanner'):t('Variant kodini skanerlash','Сканировать код варианта','Scan option code')}</button>
 {showScanner&&<ProductCodeScanner ru={ru} locale={locale} disabled={blocked} onCode={barcode=>{update({barcode});scan()}}/>}
 {separate&&<div className="studio-photo variant-photo">
 <div className="studio-photo-controls"><button className="workflow-secondary" type="button" disabled={blocked||processing} onClick={()=>camera.current?.click()}>{t('Variantni rasmga olish','Сфотографировать вариант','Take an option photo')}</button>
 <input ref={camera} hidden type="file" accept="image/*" capture="environment" aria-label={t('Variant kamera rasmi','Фото варианта с камеры','Option camera photo')} onChange={e=>void choose(e.target.files?.[0])}/>
 <label>{t('Variant rasmi','Фото варианта','Option photo')}<input ref={file} type="file" accept="image/jpeg,image/png,image/webp" disabled={blocked||processing} onChange={e=>void choose(e.target.files?.[0])}/></label></div>
 {processing&&<p role="status" className="workflow-hint">{t('Rasm tayyorlanmoqda…','Готовим фото…','Preparing photo…')}</p>}
 {value.photo&&<div className="studio-photo-preview"><img className="quick-product-preview" decoding="async" src={value.photo} alt={t('Variant rasmi','Фото варианта','Option photo')}/><button type="button" disabled={blocked||processing} onClick={()=>update({photo:''})}>{t('Rasmni olib tashlash','Убрать фото','Remove photo')}</button></div>}
 {photoError&&<p role="alert">{photoError}</p>}
 </div>}
 {remove&&<button className="variant-entry-remove" type="button" disabled={blocked||processing} onClick={remove}>{t('Variantni olib tashlash','Удалить вариант','Remove option')}</button>}
 </fieldset>;
}
