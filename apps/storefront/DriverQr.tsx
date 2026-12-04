import React,{useEffect,useRef,useState} from 'react';
import {request as api} from './native';

const qrStages=new Set(['offered','assigned','picked_up','onroad']);
const pngData=/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
type Ticket={image:string;expires_at:string};

export function DriverQr({ru,staff,orderId,status,ready}:{ru:boolean;staff:boolean;orderId:string;status:string;ready:boolean}){
 const [ticket,T]=useState<Ticket|null>(null),[busy,B]=useState(false),[error,E]=useState(''),[expired,X]=useState(false);
 const generation=useRef(0);
 const valid=staff&&ready&&qrStages.has(status);
 const tr=(uz:string,rus:string)=>ru?rus:uz;
 useEffect(()=>{
  generation.current++;
  T(null);B(false);E('');X(false);
  return ()=>{generation.current++};
 },[orderId,status,valid]);
 useEffect(()=>{
  if(!ticket)return;
  const timer=window.setTimeout(()=>{T(null);X(true)},Math.max(0,Date.parse(ticket.expires_at)-Date.now()));
  return ()=>window.clearTimeout(timer);
 },[ticket]);
 if(!valid)return null;
 async function generate(){
  const g=++generation.current;
  B(true);T(null);E('');X(false);
  try{
   const r=await api('staff/orders/'+encodeURIComponent(orderId)+'/delivery/qr',{});
   if(typeof r?.image!=='string'||r.image.length>100000||!pngData.test(r.image)||typeof r.expires_at!=='string'||!Number.isFinite(Date.parse(r.expires_at)))throw Error('invalid_qr');
   if(g===generation.current)T({image:r.image,expires_at:r.expires_at});
  }catch(e){
   const code=e instanceof Error?e.message:'';
   if(g===generation.current)E(code==='driver_qr_bot_unavailable'
    ?tr('Telegram bot tayyor emas. Keyinroq urinib ko‘ring.','Бот Telegram ещё не готов. Попробуйте позже.')
    :tr('QR yaratilmadi. Buyurtma holatini yangilab qayta urinib ko‘ring.','Не удалось создать QR. Обновите статус заказа и попробуйте снова.'));
  }finally{if(g===generation.current)B(false)}
 }
 return <div className="driver-qr">
  <button type="button" disabled={busy} onClick={()=>void generate()}>{ticket
   ?tr('Yangi QR yaratish','Создать новый QR')
   :tr('Haydovchiga QR ko‘rsatish','Показать водителю QR')}</button>
  {busy&&<p role="status">{tr('QR tayyorlanmoqda…','Готовим QR…')}</p>}
  {ticket&&<figure className="driver-qr-figure">
   <img src={ticket.image} width={232} height={232} alt={tr('Haydovchi Telegram’da ochishi uchun QR','QR для открытия водителем в Telegram')}/>
   <figcaption>{tr('Faqat tasdiqlangan haydovchi uchun. Kod 3 daqiqa amal qiladi. Bu kod buyurtmani avtomatik biriktirmaydi.','Только для одобренного водителя. Код действует 3 минуты и не назначает заказ автоматически.')}</figcaption>
  </figure>}
  {expired&&<p role="status">{tr('QR eskirdi. Zarur bo‘lsa yangisini yarating.','Срок действия QR истёк. При необходимости создайте новый.')}</p>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
