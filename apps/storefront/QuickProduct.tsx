import React,{useEffect,useRef,useState} from 'react';
import {request as api} from './native';
import {VariantEntry,newVariant,type EditableVariant} from './VariantEntry';
import {normalizeProductCode,ProductCodeScanner} from './ProductCodeScanner';

import {preparePhoto} from './preparePhoto';
export {preparePhoto} from './preparePhoto';

export function QuickProduct({ru,category='other',categoryControl}:{ru:boolean,category?:string,categoryControl?:React.ReactNode}){
 const t=(uz:string,rus:string)=>ru?rus:uz;
 const [name,N]=useState(''),[price,P]=useState(''),[barcode,C]=useState(''),[photo,I]=useState(''),[note,M]=useState(''),[error,E]=useState(''),[busy,B]=useState(false),[processing,J]=useState(false);
 const [multi,V]=useState(false),[separate,X]=useState(false),[variants,W]=useState<EditableVariant[]>(()=>[newVariant(),newVariant()]),[scanKey,SK]=useState(''),[variantProcessing,VP]=useState(0);
 const pending=processing||variantProcessing>0;
 const fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null),selection=useRef(0),saving=useRef(false);
 useEffect(()=>()=>{selection.current++},[]);
 async function choose(file?:File){
  const seq=++selection.current;I('');E('');M('');J(!!file);
  if(!file)return;
  try{const data=await preparePhoto(file);if(seq===selection.current)I(data)}
  catch(e){if(seq===selection.current){E(e instanceof Error&&e.message==='photo_size'?t('Rasm katta. Kichikroq rasm tanla.','Фото слишком большое. Выберите другое.'):t('Rasm ochilmadi. JPG, PNG yoki WebP tanla.','Не удалось открыть фото. Выберите JPG, PNG или WebP.'));if(fileInput.current)fileInput.current.value='';if(cameraInput.current)cameraInput.current.value=''}}
  finally{if(seq===selection.current)J(false)}
 }
 async function save(){
  if(saving.current||pending)return;
  const code=barcode.trim()?normalizeProductCode(barcode):null;
  const invalidCode=multi?variants.some(v=>v.barcode.trim()&&!normalizeProductCode(v.barcode)):barcode.trim()&&!code;
  if(invalidCode){E(t('Kodda faqat harf, raqam, nuqta, chiziq yoki pastki chiziq ishlating.','В коде используйте только буквы, цифры, точку, дефис или подчёркивание.'));return}
  saving.current=true;B(true);E('');M('');
  try{
   const shared=photo&&(!multi||!separate)?{image:photo.split(',')[1]}:{};
   const group=multi?{variants:variants.map(v=>({label:v.label,price:Number(v.price),...(v.barcode.trim()?{barcode:normalizeProductCode(v.barcode)}:{}),...(separate&&v.photo?{image:v.photo.split(',')[1]}:{})}))}:{price:Number(price),...(code?{barcode:code}:{})};
   await api('staff/catalog/products',{name,category,...shared,...group});
   M(t('Mahsulot katalogga qo‘shildi. Buyurtmani do‘kon tasdiqlaydi.','Товар добавлен в каталог. Заказ подтверждает магазин.'));
   N('');P('');C('');I('');V(false);X(false);SK('');W([newVariant(),newVariant()]);if(fileInput.current)fileInput.current.value='';if(cameraInput.current)cameraInput.current.value='';
  }catch(e){E(e instanceof Error&&e.message==='invalid_photo'?t('Rasmni qabul qilmadi. Boshqa rasm tanla.','Фото не принято. Выберите другое.'):
    e instanceof Error&&e.message==='duplicate_barcode'?t('Bu kod faol mahsulotda yoki boshqa variantda band.','Этот код занят активным товаром или вариантом.'):
    e instanceof Error&&e.message==='duplicate_name'?t('Bu nomdagi mahsulot katalogda bor. Yangi hajm uchun yuqoridagi «Mavjud mahsulotga variant qo‘shish» bo‘limidan foydalaning.','Товар с таким названием уже есть. Для нового размера используйте раздел «Добавить вариант к товару» выше.'):
    e instanceof Error&&e.message==='duplicate_variant'?t('Variantlar nomi bir xil. Har biriga alohida hajm yoki tur yozing.','Названия вариантов совпадают. Укажите для каждого свой объём или вид.'):t('Saqlanmadi. Nom, narx va internetni tekshir.','Не удалось сохранить. Проверьте название, цену и интернет.'))}
  finally{saving.current=false;B(false)}
 }
 return <section className="product-studio" aria-labelledby="quick-product-title">
 <div className="workflow-intro"><small>{t('KATALOG','КАТАЛОГ')}</small><h2 id="quick-product-title">{t('Yangi mahsulot','Новый товар')}</h2><p>{t('Nom, toifa va narxini kiriting. Turli hajm yoki turlar bo‘lsa, variant qo‘shing.','Укажите название, категорию и цену. Для разных размеров или видов добавьте варианты.')}</p></div>
 <form className="workflow-form" aria-busy={busy||pending} onSubmit={e=>{e.preventDefault();void save()}}>
 <div className="studio-fields">
 <label>{t('Mahsulot nomi','Название товара')}<input required maxLength={160} value={name} onChange={e=>N(e.target.value)} disabled={busy}/></label>
 {categoryControl}
 </div>
 <label className="variant-check workflow-check"><input type="checkbox" checked={multi} disabled={busy||pending} onChange={e=>{V(e.target.checked);SK('')}}/>{t('Mahsulotning bir necha xili bormi?','У товара несколько вариантов?')}</label>
 {multi&&<label className="variant-check workflow-check studio-option"><input type="checkbox" checked={separate} disabled={busy||pending} onChange={e=>X(e.target.checked)}/>{t('Har bir variantga alohida rasm qo‘yaman','Добавлю отдельное фото каждого варианта')}</label>}
 {!multi&&<label>{t('Narxi (so‘m)','Цена (сум)')}<input required type="number" inputMode="numeric" min={1} max={100000000} step={1} value={price} onChange={e=>P(e.target.value)} disabled={busy}/></label>}
 {(!multi||!separate)&&<fieldset className="studio-photo"><legend>{t('Mahsulot rasmi','Фото товара')}</legend>
 <div className="studio-photo-controls"><button className="workflow-secondary" type="button" disabled={busy||processing} onClick={()=>cameraInput.current?.click()}>{t('Rasmga olish','Сделать фото')}</button>
 <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" aria-label={t('Kamera orqali mahsulot rasmi','Фото товара с камеры')} onChange={e=>void choose(e.currentTarget.files?.[0])}/>
 <label>{t('Rasm','Фото')}<input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void choose(e.currentTarget.files?.[0])} disabled={busy||processing}/></label></div>
 {processing&&<p role="status" className="workflow-hint">{t('Rasm tayyorlanmoqda…','Готовим фото…')}</p>}
 {photo&&<div className="studio-photo-preview"><img className="quick-product-preview" src={photo} decoding="async" alt={t('Tanlangan mahsulot rasmi','Выбранное фото товара')}/><button type="button" disabled={busy} onClick={()=>{if(fileInput.current)fileInput.current.value='';if(cameraInput.current)cameraInput.current.value='';void choose()}}>{t('Rasmni olib tashlash','Убрать фото')}</button></div>}
 </fieldset>}
 {multi?<section className="studio-variants" aria-label={t('Mahsulot variantlari','Варианты товара')}>
 <p className="workflow-hint">{t('Kamida ikki xil kiriting. Har birining narxi alohida.','Укажите минимум два варианта. У каждого своя цена.')}</p>
 {variants.map((v,index)=><VariantEntry key={v.key} value={v} index={index} ru={ru}
   update={part=>W(prev=>prev.map(item=>item.key===v.key?{...item,...part}:item))}
   remove={variants.length>2?()=>{SK('');W(prev=>prev.filter(item=>item.key!==v.key))}:undefined}
   blocked={busy||pending} separate={separate} busy={state=>VP(n=>Math.max(0,n+(state?1:-1)))}
   showScanner={scanKey===v.key} scan={()=>SK(scanKey===v.key?'':v.key)}/>)}
 <button className="workflow-secondary" type="button" disabled={busy||pending||variants.length>=8} onClick={()=>W(prev=>[...prev,newVariant()])}>{t('Yana variant qo‘shish','Добавить ещё вариант')}</button>
 </section>:<div className="studio-scan">
 <label>{t('Shtrix-kod yoki QR kodi (ixtiyoriy)','Штрихкод или QR-код (необязательно)')}<input maxLength={160} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={barcode} onChange={e=>C(e.target.value)} disabled={busy}/></label>
 <ProductCodeScanner ru={ru} disabled={busy} onCode={C}/></div>}
 <button className="studio-submit" type="submit" disabled={busy||pending}>{busy?t('Saqlanmoqda…','Сохраняем…'):pending?t('Rasm tayyorlanmoqda…','Готовим фото…'):t('Mahsulotni saqlash','Сохранить товар')}</button>
 {note&&<p className="workflow-feedback" role="status">{note}</p>}{error&&<p className="workflow-feedback" role="alert">{error}</p>}
 </form></section>
}
