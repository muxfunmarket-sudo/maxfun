import React,{useEffect,useRef,useState} from 'react';
import {request as api} from './native';
import {normalizeProductCode,ProductCodeScanner} from './ProductCodeScanner';

export async function preparePhoto(file:File){
 if(file.size>15*1024*1024)throw Error('photo_size');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const scale=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('photo_invalid');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.82,.68,.53]){
   const jpeg=canvas.toDataURL('image/jpeg',quality);
   if(jpeg.length<=400000)return jpeg;
  }
  throw Error('photo_size');
 }finally{URL.revokeObjectURL(url)}
}

export function QuickProduct({ru,category='other',categoryControl}:{ru:boolean,category?:string,categoryControl?:React.ReactNode}){
 const t=(uz:string,rus:string)=>ru?rus:uz;
 const [name,N]=useState(''),[price,P]=useState(''),[barcode,C]=useState(''),[photo,I]=useState(''),[note,M]=useState(''),[error,E]=useState(''),[busy,B]=useState(false),[processing,J]=useState(false);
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
  if(saving.current||processing)return;
  const code=barcode.trim()?normalizeProductCode(barcode):null;
  if(barcode.trim()&&!code){E(t('Kodda faqat harf, raqam, nuqta, chiziq yoki pastki chiziq ishlating.','В коде используйте только буквы, цифры, точку, дефис или подчёркивание.'));return}
  saving.current=true;B(true);E('');M('');
  try{
   await api('staff/catalog/products',{name,price:Number(price),category,...(code?{barcode:code}:{}),...(photo?{image:photo.split(',')[1]}:{})});
   M(t('Mahsulot katalogga qo‘shildi. Buyurtmani do‘kon tasdiqlaydi.','Товар добавлен в каталог. Заказ подтверждает магазин.'));
   N('');P('');C('');I('');if(fileInput.current)fileInput.current.value='';if(cameraInput.current)cameraInput.current.value='';
  }catch(e){E(e instanceof Error&&e.message==='invalid_photo'?t('Rasmni qabul qilmadi. Boshqa rasm tanla.','Фото не принято. Выберите другое.'):
    e instanceof Error&&e.message==='duplicate_barcode'?t('Bu kod boshqa faol mahsulotga biriktirilgan.','Этот код уже привязан к другому активному товару.'):t('Saqlanmadi. Nom, narx va internetni tekshir.','Не удалось сохранить. Проверьте название, цену и интернет.'))}
  finally{saving.current=false;B(false)}
 }
 return <section aria-labelledby="quick-product-title"><h2 id="quick-product-title">{t('Yangi mahsulot','Новый товар')}</h2>
 <form onSubmit={e=>{e.preventDefault();void save()}}>
 <label>{t('Mahsulot nomi','Название товара')}<input required maxLength={160} value={name} onChange={e=>N(e.target.value)} disabled={busy}/></label>
 <label>{t('Narxi (so‘m)','Цена (сум)')}<input required type="number" inputMode="numeric" min={1} max={100000000} step={1} value={price} onChange={e=>P(e.target.value)} disabled={busy}/></label>
 <fieldset><legend>{t('Mahsulot rasmi','Фото товара')}</legend>
 <button type="button" disabled={busy||processing} onClick={()=>cameraInput.current?.click()}>{t('Rasmga olish','Сделать фото')}</button>
 <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" aria-label={t('Kamera orqali mahsulot rasmi','Фото товара с камеры')} onChange={e=>void choose(e.currentTarget.files?.[0])}/>
 <label>{t('Rasm','Фото')}<input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void choose(e.currentTarget.files?.[0])} disabled={busy}/></label>
 {photo&&<div><img className="quick-product-preview" src={photo} alt={t('Tanlangan mahsulot rasmi','Выбранное фото товара')}/><button type="button" disabled={busy} onClick={()=>{if(fileInput.current)fileInput.current.value='';if(cameraInput.current)cameraInput.current.value='';void choose()}}>{t('Rasmni olib tashlash','Убрать фото')}</button></div>}
 </fieldset>
 <label>{t('Shtrix-kod yoki QR kodi (ixtiyoriy)','Штрихкод или QR-код (необязательно)')}<input maxLength={160} autoCapitalize="characters" spellCheck={false} value={barcode} onChange={e=>C(e.target.value)} disabled={busy}/></label>
 <ProductCodeScanner ru={ru} disabled={busy} onCode={C}/>
 {categoryControl}
 <button type="submit" disabled={busy||processing}>{busy?t('Saqlanmoqda…','Сохраняем…'):processing?t('Rasm tayyorlanmoqda…','Готовим фото…'):t('Mahsulotni saqlash','Сохранить товар')}</button>
 {note&&<p role="status">{note}</p>}{error&&<p role="alert">{error}</p>}
 </form></section>
}
