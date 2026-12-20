import React,{useEffect,useRef,useState} from 'react';
import {request as api} from './native';
import './driver-cash.css';

type Locale='uz'|'ru'|'en';
type LedgerDriver={driver_id:string;name:string;outstanding:string};
type LedgerOrder={order_id:string;driver_id:string;name:string;due:string;received:string;outstanding:string};
type Ledger={drivers:LedgerDriver[];orders:LedgerOrder[];more:boolean};
const pageSize=50;

export function DriverCashLedger({locale}:{locale:Locale}){
 const t=(uz:string,ru:string,en:string)=>locale==='ru'?ru:locale==='en'?en:uz;
 const money=(amount:string)=>new Intl.NumberFormat(locale==='ru'?'ru-RU':locale==='en'?'en-GB':'uz-Latn-UZ').format(BigInt(amount))+' '+t('so‘m','сум','UZS');
 const [open,O]=useState(false),[ledger,L]=useState<Ledger|null>(null),[driver,D]=useState(''),[offset,P]=useState(0);
 const [loading,W]=useState(false),[busy,B]=useState(false),[editing,G]=useState<string|null>(null),[amount,A]=useState('');
 const [message,M]=useState(''),[error,E]=useState('');
 const generation=useRef(0),retry=useRef(new Map<string,string>());
 async function load(){
  const current=++generation.current;
  W(true);
  try{
   const query=new URLSearchParams({offset:String(offset),...(driver?{driver}:{})});
   const data:Ledger=await api('staff/delivery/cash?'+query.toString());
   if(generation.current===current)L(data);
  }catch{
   if(generation.current===current){L(null);E(t('Naqd hisob ochilmadi. Qayta urinib ko‘ring.','Не удалось загрузить расчёты. Повторите попытку.','Could not load cash balances. Try again.'))}
  }finally{if(generation.current===current)W(false)}
 }
 useEffect(()=>{if(open)void load();return ()=>{generation.current++}},[open,driver,offset]);
 async function receive(order:LedgerOrder){
  if(busy||loading)return;
  const value=amount.trim();
  if(!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>BigInt(order.outstanding)){
   E(t('Qoldiqdan oshmaydigan naqd summani kiriting.','Введите сумму не больше остатка.','Enter a cash amount no greater than the balance.'));
   return;
  }
  if(!window.confirm(t('Haydovchidan '+money(value)+' naqd pulni haqiqatan oldingizmi?','Вы действительно получили '+money(value)+' наличными от водителя?','Did you physically receive '+money(value)+' in cash from the driver?')))return;
  const retryId=order.order_id+':'+value;
  const key=retry.current.get(retryId)??crypto.randomUUID();
  retry.current.set(retryId,key);
  B(true);M('');E('');
  try{
   await api('staff/delivery/cash/'+encodeURIComponent(order.order_id)+'/receive',{amount:value,key,confirmed:true});
   retry.current.delete(retryId);
   G(null);A('');
   M(t('Olingan naqd pul qayd etildi.','Полученные наличные записаны.','Cash received was recorded.'));
   await load();
  }catch(e){
   if(e instanceof Error&&['cash_exceeds_balance','cash_receipt_conflict'].includes(e.message)){
    E(t('Qoldiq o‘zgargan. Yangilab, summani tekshiring.','Остаток изменился. Обновите данные и проверьте сумму.','The balance changed. Refresh and check the amount.'));
    await load();
   }else E(t('Qayd tasdiqlanmadi. Shu summani o‘zgartirmay qayta urinishingiz mumkin.','Запись не подтверждена. Повторите попытку с той же суммой.','Recording was not confirmed. You can retry with the same amount.'));
  }finally{B(false)}
 }
 return <details className="staff-catalog driver-cash" onToggle={e=>O(e.currentTarget.open)}>
  <summary>{t('Haydovchilardan olinadigan naqd pul','Наличные от водителей','Driver cash ledger')}</summary>
  {open&&<div className="driver-cash-body">
   <p>{t('Faqat yetkazilgan mahsulotlar uchun naqd pul. Taxi haqi va CLICK bu hisobga kirmaydi.','Только наличные за доставленные товары. Проезд и CLICK здесь не учитываются.','Cash for delivered goods only. Taxi fares and CLICK are not included.')}</p>
   <label>{t('Haydovchi','Водитель','Driver')}
    <select value={driver} disabled={busy||loading} onChange={e=>{D(e.target.value);P(0);G(null);E('');M('')}}>
     <option value="">{t('Barcha haydovchilar','Все водители','All drivers')}</option>
     {ledger?.drivers.map(d=><option key={d.driver_id} value={d.driver_id}>{d.name} · {money(d.outstanding)}</option>)}
    </select>
   </label>
   <button className="staff-secondary" type="button" disabled={busy||loading} onClick={()=>{E('');void load()}}>{t('Yangilash','Обновить','Refresh')}</button>
   {loading&&<p role="status">{t('Yuklanmoqda…','Загрузка…','Loading…')}</p>}
   {message&&<p role="status">{message}</p>}
   {error&&<p role="alert">{error}</p>}
   {!loading&&ledger?.orders.length===0&&<p>{t('Hozircha yangi naqd yozuv yo‘q.','Новых записей пока нет.','No cash entries yet.')}</p>}
   {ledger?.orders.map(row=><article key={row.order_id}>
    <strong>{row.name} · #{row.order_id.slice(0,8)}</strong>
    <p>{t('Mahsulotlar','Товары','Goods')}: {money(row.due)} · {t('Olindi','Получено','Received')}: {money(row.received)}</p>
    <p><b>{t('Qoldiq','Остаток','Outstanding')}: {money(row.outstanding)}</b></p>
    {row.outstanding!=='0'&&(editing===row.order_id
     ?<form onSubmit={e=>{e.preventDefault();void receive(row)}}>
       <label>{t('Haqiqatan olingan naqd summa','Фактически полученная сумма','Cash amount actually received')}
        <input required inputMode="numeric" autoComplete="off" pattern="[1-9][0-9]{0,18}" maxLength={19} value={amount} onChange={e=>A(e.target.value)} disabled={busy}/>
       </label>
       <div className="driver-cash-actions">
        <button type="submit" disabled={busy||loading}>{t('Qabul qildim','Получил наличные','Confirm cash received')}</button>
        <button className="staff-secondary" type="button" disabled={busy} onClick={()=>{G(null);A('');E('')}}>{t('Qaytish','Назад','Back')}</button>
       </div>
      </form>
     :<button type="button" className="staff-secondary" disabled={busy||loading} onClick={()=>{G(row.order_id);A('');M('');E('')}}>{t('Olingan pulni yozish','Записать получение','Record cash received')}</button>)}
   </article>)}
   {(offset>0||ledger?.more)&&<div className="driver-cash-actions">
    <button className="staff-secondary" type="button" disabled={offset===0||busy||loading} onClick={()=>{P(v=>Math.max(0,v-pageSize));G(null)}}>{t('Oldingi','Назад','Previous')}</button>
    <button className="staff-secondary" type="button" disabled={!ledger?.more||busy||loading} onClick={()=>{P(v=>v+pageSize);G(null)}}>{t('Keyingi','Далее','Next')}</button>
   </div>}
  </div>}
 </details>;
}
