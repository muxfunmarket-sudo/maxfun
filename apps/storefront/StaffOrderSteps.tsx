import {nextStaffAction,type QueueOrder,type StepAction} from './staff-order-flow.mjs';
type Locale='uz'|'ru'|'en';
export function StaffOrderSteps({order,locale,busy,canCancel,onAction}:{
 order:QueueOrder;locale:Locale;busy:boolean;canCancel:boolean;onAction:(action:StepAction)=>void;
}){
 const t=(u:string,r:string,e:string)=>locale==='en'?e:locale==='ru'?r:u;
 const next=nextStaffAction(order);
 const waiting=order.address_hidden&&order.claimed_name;
 const label={
  accepted:t('Qabul qilish','Принять заказ','Accept order'),
  ready:t('Tayyor deb belgilash','Отметить готовым','Mark ready'),
  collected:t('Mijozga topshirildi','Выдан клиенту','Handed to customer'),
  claim:t('Buyurtmani olish','Взять заказ','Claim order'),
  cancelled:t('Buyurtmani bekor qilish','Отменить заказ','Cancel order'),
 };
 const cancellable=canCancel&&!waiting&&['new','accepted','ready'].includes(order.status)
  &&(!order.payment_status||['awaiting_stock','awaiting_receipt','rejected'].includes(order.payment_status))
  &&(!order.delivery||['requested','offered'].includes(order.delivery.status));
 if(!next&&!cancellable)return null;
 return <div className="staff-order-actions staff-order-steps">
  {next&&<button type="button" className="staff-order-primary" aria-busy={busy} disabled={busy} onClick={()=>onAction(next)}>{label[next]}</button>}
  {cancellable&&<details className="staff-order-more">
   <summary>{t('Boshqa amallar','Другие действия','Other actions')}</summary>
   <button type="button" className="staff-order-secondary" disabled={busy} onClick={()=>{
    if(window.confirm(t('Buyurtma bekor qilinsinmi?','Отменить заказ?','Cancel this order?')))onAction('cancelled');
   }}>{label.cancelled}</button>
  </details>}
 </div>;
}
