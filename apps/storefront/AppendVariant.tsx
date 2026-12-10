import React,{useEffect,useRef,useState} from 'react';
import {translate,type CustomerLocale} from './CustomerUI';
import {request as api} from './native';
import {VariantEntry,newVariant} from './VariantEntry';
import {normalizeProductCode} from './ProductCodeScanner';

type Family={id:string,name_uz:string,name_ru:string,labels:string[],has_shared_photo:boolean,barcode:string|null,price:number|null,sku:string|null};
const PAGE=12;

export function AppendVariant({locale}:{locale:CustomerLocale}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const [open,O]=useState(false),[query,Q]=useState(''),[page,P]=useState(0),[rows,R]=useState<Family[]>([]),[group,G]=useState<Family|null>(null);
 const [original,A]=useState(''),[value,V]=useState(newVariant),[scan,S]=useState(false),[photo,H]=useState(false),[reading,D]=useState(false),[busy,B]=useState(false);
 const [revision,U]=useState(0),[loading,L]=useState(false),[searchError,F]=useState(false),[error,E]=useState(''),[saved,M]=useState('');
 const saving=useRef(false), search=useRef<HTMLInputElement>(null);
 const term=query.trim();
 useEffect(()=>{
  if(!open||group||term.length<2)return;
  let current=true;
  L(true);F(false);
  const timer=setTimeout(()=>{
   void api('staff/catalog/groups?q='+encodeURIComponent(term)+'&offset='+page*PAGE)
    .then(res=>{if(current)R(res)}).catch(()=>{if(current)F(true)})
    .finally(()=>{if(current)L(false)});
  },220);
  return()=>{current=false;clearTimeout(timer)};
 },[open,group,term,page,revision]);

 const familyName=(family:Family)=>locale==='ru'?family.name_ru:family.name_uz;
 function select(next:Family|null){
  G(next);A('');V(newVariant());S(false);H(false);D(false);E('');M('');
  if(!next)requestAnimationFrame(()=>search.current?.focus());
 }
 async function save(){
  if(!group||saving.current||reading||group.labels.length>=8)return;
  const barcode=value.barcode.trim()?normalizeProductCode(value.barcode):null;
  if(value.barcode.trim()&&!barcode){E('code_format');return}
  if(!value.label.trim()||(!group.labels.length&&!original.trim())){E('invalid_request');return}
  saving.current=true;B(true);E('');M('');
  try{
   const added=await api('staff/catalog/groups/'+group.id+'/variants',{
    label:value.label,price:Number(value.price),...(!group.labels.length?{original_label:original.trim()}:{}),...(barcode?{barcode}:{}),...(photo&&value.photo?{image:value.photo.split(',')[1]}:{})
   });
   G({...group,labels:[...(group.labels.length?group.labels:[original.trim()]),added.label]});V(newVariant());H(false);S(false);M(added.label);
  }catch(err){E(err instanceof Error?err.message:'save_failed')}
  finally{saving.current=false;B(false)}
 }
 const errors:Record<string,string>={
  duplicate_variant:t('Bu hajm yoki tur allaqachon bor.','Такой объём или вид уже есть.','This size or option already exists.'),
  duplicate_barcode:t('Bu kod boshqa faol mahsulotda band.','Этот код уже занят другим активным товаром.','An active product already uses this code.'),
  variant_limit:t('Bu mahsulotda 8 ta variant bor.','У товара уже 8 вариантов.','This product already has 8 options.'),
  catalog_changed:t('Mahsulot boshqa smenada yangilangan. Qayta tanlang.','Товар уже изменён. Выберите его снова.','The product has changed. Select it again.'),
  unknown_group:t('Mahsulot topilmadi. Qayta qidiring.','Товар не найден. Повторите поиск.','Product not found. Search again.'),
  invalid_photo:t('Rasm qabul qilinmadi. Boshqa rasm tanlang.','Фото не принято. Выберите другое.','Choose a different photo.'),
  code_format:t('Kodda lotin harflari, raqam, nuqta, chiziq yoki pastki chiziq ishlating.','Используйте латиницу, цифры, точку, дефис или подчёркивание.','Use Latin letters, numbers, a dot, hyphen or underscore.')
 };
 return <details className="staff-catalog append-variant" onToggle={e=>O(e.currentTarget.open)}>
  <summary>{t('Mavjud mahsulotga variant qo‘shish','Добавить вариант к товару','Add a variant to an existing product')}</summary>
  {!group?<div className="append-variant-search">
   <label>{t('Mahsulotni nomi yoki kodi bilan topish','Найти товар по названию или коду','Find a product by name or code')}
    <input ref={search} type="search" maxLength={100} value={query} onChange={e=>{Q(e.target.value);P(0);R([]);F(false);L(e.target.value.trim().length>=2)}}/>
   </label>
   {term.length<2?<p>{t('Kamida 2 ta belgi kiriting.','Введите не менее 2 символов.','Enter at least 2 characters.')}</p>:
    loading?<p role="status">{t('Qidirilmoqda…','Ищем…','Searching…')}</p>:
    searchError?<p role="alert">{t('Ro‘yxat ochilmadi.','Не удалось загрузить список.','Could not load the list.')} <button type="button" onClick={()=>U(v=>v+1)}>{t('Qayta urinish','Повторить','Try again')}</button></p>:
    !rows.length?<p role="status">{t('Shu nom yoki kod bilan mahsulot topilmadi.','Товар не найден.','No product matches that name or code.')}</p>:
    <ul className="append-variant-results">{rows.map(f=><li key={f.id}><button type="button" className="workflow-secondary" onClick={()=>select(f)}><strong>{familyName(f)}</strong><small>{f.labels.length?f.labels.join(' · '):[t('Bitta variant','Один вариант','One option'),f.price,f.barcode??f.sku].filter(Boolean).join(' · ')}</small></button></li>)}</ul>}
   {!loading&&!searchError&&term.length>=2&&<div className="append-variant-pages">
    {page>0&&<button type="button" onClick={()=>{L(true);P(v=>v-1)}}>{t('Oldingi','Назад','Previous')}</button>}
    {rows.length===PAGE&&<button type="button" onClick={()=>{L(true);P(v=>v+1)}}>{t('Keyingi','Далее','Next')}</button>}
   </div>}
  </div>:<form className="workflow-form" aria-busy={busy||reading} onSubmit={e=>{e.preventDefault();void save()}}>
   <h3>{familyName(group)}</h3>
   {group.labels.length>0&&<p>{t('Mavjud variantlar:','Текущие варианты:','Existing options:')} {group.labels.join(' · ')}</p>}
   <button className="workflow-secondary" type="button" disabled={busy||reading} onClick={()=>select(null)}>{t('Boshqa mahsulot tanlash','Выбрать другой товар','Choose a different product')}</button>
   {group.labels.length>=8?<p>{errors.variant_limit}</p>:<>
    {!group.labels.length&&<label>{t('Hozirgi mahsulotning hajmi yoki turi','Объём или вид текущего товара','Current product size or option')}
     <input required maxLength={45} disabled={busy||reading} placeholder={t('Masalan, 0.5 L','Например, 0.5 л','For example, 0.5 L')} value={original} onChange={e=>A(e.target.value)}/>
     <small>{t('Hozirgi narx, kod va rasm saqlanadi.','Текущие цена, код и фото сохранятся.','The current price, code and photo will be kept.')}</small>
    </label>}
    <label className="variant-check workflow-check"><input type="checkbox" checked={photo} disabled={busy||reading} onChange={e=>H(e.target.checked)}/>{t('Yangi variantga alohida rasm qo‘yish','Добавить отдельное фото варианта','Add a separate photo for this option')}</label>
    {group.has_shared_photo&&!photo&&<p>{t('Umumiy rasm ishlatiladi.','Будет использовано общее фото.','The shared product photo will be used.')}</p>}
    <VariantEntry key={value.key} value={value} index={group.labels.length||1} ru={locale==='ru'} locale={locale}
     update={part=>V(v=>({...v,...part}))} blocked={busy||reading} separate={photo} busy={D} showScanner={scan} scan={()=>S(x=>!x)}/>
    <button className="studio-submit" type="submit" disabled={busy||reading}>{busy?t('Saqlanmoqda…','Сохраняем…','Saving…'):t('Variantni saqlash','Сохранить вариант','Save variant')}</button>
   </>}
   {saved&&<p role="status">{t('Variant qo‘shildi:','Вариант добавлен:','Option added:')} {saved}</p>}
   {error&&<p role="alert">{errors[error]||t('Saqlanmadi. Hajm, narx va internetni tekshiring.','Не удалось сохранить. Проверьте объём, цену и интернет.','Could not save. Check the size, price and connection.')}</p>}
  </form>}
 </details>;
}
