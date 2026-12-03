import React,{useState} from 'react';
export function CatalogImport({ru}:{ru:boolean}){
 const [csv,C]=useState(''),[count,N]=useState(0),[message,M]=useState(''),[busy,B]=useState(false);
 async function submit(confirm:boolean){
 B(true);M('');
 try{const r=await fetch('/api/v1/staff/catalog/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({csv,confirm})});const result=await r.json();
 if(!r.ok)throw Error(result.error);
 if(confirm){C('');N(0);M((ru?'Добавлено: ':'Qo‘shildi: ')+result.count)}else N(result.count);
 }catch(e){M(String(e))}finally{B(false)}
 }
 return <details><summary>{ru?'Импорт новых товаров':'Yangi mahsulotlarni import qilish'}</summary>
 <p>CSV · sku,name_uz,name_ru,price,stock</p>
 <input aria-label="CSV" type="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{N(0);C('');M('');const f=e.target.files?.[0];if(!f)return;if(f.size>500000){M(ru?'До 500 КБ':'500 KB gacha');return}C(await f.text())}}/>
 <button disabled={busy||!csv} onClick={()=>submit(count>0)}>{count?(ru?'Подтвердить · ':'Tasdiqlash · ')+count:ru?'Проверить CSV':'CSV tekshirish'}</button><p role="status">{message}</p></details>
}
