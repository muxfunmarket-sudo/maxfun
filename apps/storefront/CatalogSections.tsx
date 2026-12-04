import React,{useEffect,useState} from 'react';
import {request as api} from './native';
import {preparePhoto} from './QuickProduct';

export const categories=[
 ['water','Suv','Вода'],['soft-drinks','Gazli ichimliklar','Газированные напитки'],['juices','Sharbat va choy ichimligi','Соки и холодный чай'],
 ['dairy','Sut mahsulotlari','Молочные продукты'],['bakery','Non va pishiriqlar','Хлеб и выпечка'],['meat','Kolbasa va sosiska','Колбасы и сосиски'],
 ['oils','Yog‘lar','Масла'],['pantry','Yorma va makaron','Крупы и макароны'],['chocolate','Shokolad','Шоколад'],['snacks','Yengil gazaklar','Снеки'],
 ['tea','Choy va qahva','Чай и кофе'],['fresh','Meva va sabzavot','Овощи и фрукты'],['household','Uy-ro‘zg‘or','Для дома'],['other','Boshqa','Другое'],
] as const;
type Product={id:string,name_uz:string,name_ru:string,price:number,available:boolean,category:string,sample:boolean,sku:string};
export function CategorySelect({ru,value,onChange,label}:{ru:boolean,value:string,onChange:(v:string)=>void,label?:string}){
 return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{categories.map(([key,uz,rus])=><option key={key} value={key}>{ru?rus:uz}</option>)}</select>;
}
export function CatalogArt({category,sku}:{category:string,sku:string}){
 const color=sku.includes('-PE')?'#3058bc':sku.includes('-COC')?'#be292c':sku.includes('-FAN')?'#f27921':sku.includes('-SPR')?'#1d9558':
 ({water:'#1596c4',oils:'#d6a01c',chocolate:'#7e4488',juices:'#f59035',dairy:'#6b92c9',bakery:'#b7793e',pantry:'#ce8c32',snacks:'#e26a37',tea:'#359868',household:'#7a68c0',fresh:'#45a45b',meat:'#ab4a4a'} as Record<string,string>)[category]||'#ab4a4a';
 return <svg className="catalog-photo catalog-art" viewBox="0 0 120 90" aria-hidden="true">
 <ellipse cx="60" cy="77" rx="34" ry="5" fill="#ead5c1"/>
 {category==='water'||category==='soft-drinks'||category==='oils'?<>
 <path d="M52 13h16v13c0 5 12 8 12 19v22c0 6-4 9-9 9H49c-5 0-9-3-9-9V45c0-11 12-14 12-19z" fill={color}/>
 <rect x="50" y="10" width="20" height="9" rx="3" fill="#38302d"/><path d="M43 43h34v17H43z" fill="#fff" opacity=".82"/>
 <path d="M49 51q7-7 13 0t9 0" stroke={color} strokeWidth="3" fill="none"/>
 </>:category==='fresh'?<>
 <path d="M60 41c-13-13-34-3-33 12s13 24 25 17c5-3 11-3 16 0 13 7 27-4 26-18-1-15-20-24-34-11z" fill={color}/>
 <path d="M60 40c-2-12 5-18 15-22-1 13-8 20-15 22z" fill="#2f6335"/>
 </>:['chocolate','snacks','tea','juices','pantry','household','dairy','bakery'].includes(category)?<>
 <rect x="30" y="23" width="60" height="46" rx="7" fill={color}/><path d="M34 28h52v18H34z" fill="#f5e6c9"/>
 <g fill="#572d24"><rect x="48" y="48" width="10" height="10" rx="2"/><rect x="60" y="48" width="10" height="10" rx="2"/><rect x="72" y="48" width="10" height="10" rx="2"/></g>
 </>:<>
 <rect x="27" y="35" width="68" height="25" rx="13" transform="rotate(-12 61 47)" fill={color}/><circle cx="77" cy="44" r="15" fill="#f5aaa0"/>
 <g fill="#fff0df"><circle cx="75" cy="40" r="2"/><circle cx="82" cy="45" r="2"/><circle cx="73" cy="49" r="2"/></g>
 </>}
 </svg>;
}
function CatalogEdit({ru,item,onSaved}:{ru:boolean,item:Product,onSaved:()=>void}){
 const t=(u:string,r:string)=>ru?r:u;
 const [available,S]=useState(item.available),[price,P]=useState(String(item.price)),[category,K]=useState(item.category),[approve,A]=useState(false);
 const [image,I]=useState(''),[busy,B]=useState(false),[reading,R]=useState(false),[message,M]=useState(''),[error,E]=useState('');
 async function save(){
  B(true);E('');M('');
  try{
   await api('staff/catalog/products/'+item.id+'/update',{price:Number(price),available,expected_price:item.price,expected_available:item.available,category,activate:approve,...(image?{image:image.split(',')[1]}:{})});
   M(t('Mahsulot saqlandi.','Товар сохранён.'));onSaved();
  }catch(e){E(e instanceof Error&&e.message==='catalog_changed'?t('Mahsulot yangilangandi. Ro‘yxatni yangilang.','Товар изменился. Обновите список.'):t('Saqlanmadi. Narx va rasmni tekshiring.','Не удалось сохранить. Проверьте цену и фото.'))}
  finally{B(false)}
 }
 return <details><summary>{ru?item.name_ru:item.name_uz} · {item.sample?t('Namuna','Образец'):item.available?t('Buyurtmaga ochiq','Можно заказать'):t('Vaqtincha yopiq','Временно недоступен')}</summary>
 <form onSubmit={e=>{e.preventDefault();if(!busy&&!reading)void save()}}>
 <label>{t('Narxi (so‘m)','Цена (сум)')}<input required type="number" inputMode="numeric" min="1" max="100000000" value={price} onChange={e=>P(e.target.value)}/></label>
 <label className="check-line"><input type="checkbox" checked={available} onChange={e=>S(e.target.checked)}/>{t('Buyurtmaga ochiq','Можно заказать')}</label>
 <label>{t('Toifa','Категория')}<CategorySelect ru={ru} value={category} onChange={K}/></label>
 <label>{t('Haqiqiy rasm (ixtiyoriy)','Фото товара (необязательно)')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||reading} onChange={async e=>{const f=e.currentTarget.files?.[0];I('');E('');if(!f)return;R(true);try{I(await preparePhoto(f))}catch{E(t('Rasm ochilmadi.','Не удалось открыть фото.'))}finally{R(false)}}}/></label>
 {image&&<img className="quick-product-preview" src={image} alt={t('Tanlangan rasm','Выбранное фото')}/>}
 {item.sample&&available&&<label className="check-line"><input required type="checkbox" checked={approve} onChange={e=>A(e.target.checked)}/>{t('Haqiqiy narxni tekshirdim. Buyurtmaga chiqarish.','Проверил цену. Открыть заказы.')}</label>}
 <button disabled={busy||reading}>{t('O‘zgarishlarni saqlash','Сохранить изменения')}</button>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</form></details>
}
export function ManageCatalog({ru}:{ru:boolean}){
 const t=(a:string,b:string)=>ru?b:a;
 const [open,O]=useState(false),[q,Q]=useState(''),[offset,F]=useState(0),[rows,R]=useState<Product[]>([]),[revision,J]=useState(0),[error,E]=useState('');
 useEffect(()=>{
 if(!open)return;
 let active=true;
 const timer=setTimeout(()=>{void api('staff/catalog/products?q='+encodeURIComponent(q)+'&offset='+offset).then(r=>{if(active){R(r);E('')}}).catch(()=>{if(active)E(t('Ro‘yxat ochilmadi.','Не удалось загрузить список.'))})},200);
 return()=>{active=false;clearTimeout(timer)};
 },[open,q,offset,revision]);
 return <details className="staff-catalog" onToggle={e=>O(e.currentTarget.open)}>
 <summary>{t('Mahsulotlarni boshqarish','Управление товарами')}</summary>
 <p>{t('Tovar narxi, surati va buyurtmaga ochiqligini shu yerda sozlang. Donasini kiritish shart emas.','Управляйте ценой, фото и доступностью. Количество в наличии указывать не нужно.')}</p>
 <label>{t('Tovarni qidirish','Поиск товара')}<input value={q} onChange={e=>{Q(e.target.value);F(0)}}/></label>
 <button onClick={()=>J(n=>n+1)}>{t('Ro‘yxatni yangilash','Обновить список')}</button>
 {error&&<p role="alert">{error}</p>}
 {rows.map(x=><CatalogEdit key={x.id+':'+x.available+':'+x.sample+':'+x.price+':'+x.category} item={x} ru={ru} onSaved={()=>J(n=>n+1)}/>)}
 {offset>0&&<button onClick={()=>F(offset-24)}>←</button>}{rows.length===24&&<button onClick={()=>F(offset+24)}>{t('Keyingi','Далее')} →</button>}
 </details>
}
