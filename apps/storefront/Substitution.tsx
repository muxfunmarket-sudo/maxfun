import React,{useEffect,useState} from 'react';
import {request as api} from './native';
export type Proposal={id:string,order_id:string,original_product_id:string,original_name:string,replacement_product_id:string,replacement_name:string,quantity:number,old_total:number,new_total:number,status:string};
export type OrderedLine={id:string,name:string,quantity:number};
type Pick={id:string,name_uz:string,name_ru:string,price:number,sample:boolean,available:boolean};
export function Substitution({locale,staff,id,items,proposal,run,refresh,canPropose}:{locale:'uz'|'ru'|'en',staff:boolean,id:string,items?:OrderedLine[],proposal?:Proposal|null,run:(f:()=>Promise<void>)=>Promise<void>,refresh:()=>Promise<void>,canPropose:boolean}){
 const ru=locale==='ru';
 const t=(a:string,b:string,c:string)=>locale==='en'?c:ru?b:a;
 const money=(n:number)=>Number(n).toLocaleString('ru-RU')+t(' so‘m',' сум',' UZS');
 const [show,S]=useState(false),[line,L]=useState(''),[query,Q]=useState(''),[results,R]=useState<Pick[]>([]),[pick,P]=useState(''),[busy,B]=useState(false);
 useEffect(()=>{
  if(!show||!query.trim()){R([]);return;}
  let active=true;
  const timer=setTimeout(()=>void api('products?q='+encodeURIComponent(query.trim())).then((rows:Pick[])=>{
   if(active)R(rows.filter(x=>x.available&&!x.sample&&!items?.some(y=>y.id===x.id)).slice(0,8));
  }).catch(()=>{if(active)R([])}),240);
  return()=>{active=false;clearTimeout(timer)};
 },[show,query]);
 async function act(work:()=>Promise<unknown>){
  B(true);
  try{await run(async()=>{await work();await refresh();S(false);P('')})}
  finally{B(false)}
 }
 if(proposal?.status==='pending')return <aside className="order-proposal">
  <strong>{t('Almashtirish taklifi','Предложение замены','Replacement offer')}</strong>
  <p>{proposal.original_name} → {proposal.replacement_name} × {proposal.quantity}</p>
  <p>{t('Avvalgi jami','Прежняя сумма','Previous total')}: {money(proposal.old_total)} · {t('Yangi jami','Новая сумма','New total')}: {money(proposal.new_total)}</p>
  {staff?<p>{t('Xaridor roziligi kutilmoqda.','Ожидается согласие покупателя.','Waiting for the customer to approve.')}</p>:<div className="proposal-actions">
   <button disabled={busy} onClick={()=>void act(()=>api('orders/'+id+'/substitution/'+proposal.id,{decision:'accept'}))}>{t('Almashtirishga roziman','Согласен на замену','Accept replacement')}</button>
   <button disabled={busy} onClick={()=>void act(()=>api('orders/'+id+'/substitution/'+proposal.id,{decision:'reject'}))}>{t('Rad etish','Отказаться','Decline')}</button>
  </div>}
 </aside>;
 const status=proposal?.status;
 if(!staff||!canPropose)return status==='accepted'||status==='rejected'?<p>{status==='accepted'?t('Almashtirish tasdiqlandi.','Замена подтверждена.','Replacement approved.'):t('Almashtirish rad etildi.','Замена отклонена.','Replacement declined.')}</p>:null;
 return <aside className="order-proposal">
 {status==='rejected'&&<p>{t('Xaridor avvalgi taklifni rad etdi.','Покупатель отклонил предыдущее предложение.','The customer declined the previous offer.')}</p>}
 {status==='accepted'&&<p>{t('Almashtirish tasdiqlangan.','Замена подтверждена.','Replacement approved.')}</p>}
 <button onClick={()=>S(!show)}>{t('Boshqa mahsulot taklif qilish','Предложить замену','Offer a replacement')}</button>
 {show&&<form onSubmit={e=>{e.preventDefault();if(line&&pick&&!busy)void act(()=>api('staff/orders/'+id+'/substitution',{original_product_id:line,replacement_product_id:pick}))}}>
 <label>{t('Topilmagan mahsulot','Отсутствующий товар','Unavailable item')}<select required value={line} onChange={e=>L(e.target.value)}><option value="">{t('Tanlang','Выберите','Choose')}</option>{items?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
 <label>{t('O‘rniga mahsulot qidirish','Найти товар на замену','Search for a replacement')}<input value={query} onChange={e=>{Q(e.target.value);P('')}}/></label>
 <label>{t('Taklif qilinadigan mahsulot','Товар на замену','Replacement item')}<select required value={pick} onChange={e=>P(e.target.value)}><option value="">{t('Tanlang','Выберите','Choose')}</option>{results.map(item=><option key={item.id} value={item.id}>{ru?item.name_ru:item.name_uz} · {money(item.price)}</option>)}</select></label>
 <button disabled={busy||!line||!pick}>{t('Xaridorga taklif qilish','Отправить предложение','Send offer to customer')}</button>
 </form>}</aside>
}
