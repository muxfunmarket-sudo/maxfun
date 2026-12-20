import React,{useEffect,useRef,useState} from 'react';
import {request} from './native';
import {useRetryKey,useStaffAction} from './StaffActions';
const t=(a:string,b:string,c=a)=>localStorage.lang==='en'?c:localStorage.lang==='ru'?b:a;
const sum=(n:number)=>new Intl.NumberFormat(localStorage.lang==='en'?'en-US':'ru-RU').format(n)+' '+t('so‘m','сум','UZS');
const paymentLabels=():Record<string,string>=>({awaiting_stock:t('Tovarlar tekshirilmoqda','Проверяется наличие',"Checking availability"),awaiting_receipt:t('Chek kutilmoqda','Ожидается чек',"Awaiting payment receipt"),review:t('To‘lov tekshirilmoqda','Проверяется платёж',"Checking payment"),rejected:t('Chek rad etildi','Чек отклонён',"Receipt rejected"),verified:t('To‘lov tasdiqlandi','Оплата подтверждена','Payment verified')});
type Runner=(fn:()=>Promise<void>)=>void;
type PayOrder={id:string,total:number,payment_status?:string,instructions?:string,rejection?:string,status:string,proposal?:{status:string}|null};
const receiptLimit=1048576;
export function OrderPayment({order:o,staff,run,refresh}:{order:PayOrder,staff:boolean,run:Runner,refresh:()=>Promise<void>}){
 const [file,F]=useState<File>(),[fileError,E]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const {pending,perform}=useStaffAction(run),retry=useRetryKey();
 if(!o.payment_status)return null;
 const send=async(action:string,data:object)=>{await request('orders/'+o.id+'/payment/'+action,{...data,key:retry.key(action,data)});await refresh();retry.complete()};
 return <section className="payment-workflow" aria-busy={!!pending}>
 <p className="payment-state" role="status" data-state={o.payment_status}>{'CLICK · '+paymentLabels()[o.payment_status]}</p>{o.status!=='cancelled'&&<>
 {staff&&o.payment_status==='awaiting_stock'&&o.proposal?.status!=='pending'&&<button type="button" disabled={!!pending} onClick={()=>perform('confirm',async()=>{if(confirm(t('Mahsulotlar va yakuniy summani tekshirdingizmi?','Наличие и итоговая сумма проверены?','Did you check availability and the final total?')))await send('confirm-stock',{amount:Number(o.total),confirmed:true})})}>{pending?t('Tasdiqlanmoqda…','Подтверждаем…','Confirming…'):t('Tovarlar va summani tasdiqlash','Подтвердить наличие и сумму','Confirm availability and total')}</button>}
 {!staff&&o.instructions&&<div className="payment-workspace"><p>{t('To‘lanadigan summa','Сумма к оплате','Amount to pay')}: <strong>{sum(Number(o.total))}</strong></p><p>{o.instructions}</p>{o.rejection&&<p className="payment-warning">{o.rejection}</p>}
 <label>{t('To‘lov cheki','Чек оплаты',"Payment receipt")}<input ref={input} type="file" disabled={!!pending} accept="image/png,image/jpeg,image/webp" onChange={e=>{
 const chosen=e.target.files?.[0];
 if(chosen&&chosen.size>receiptLimit){F(undefined);E(t('Chek hajmi 1 MB dan oshmasin.','Чек должен быть меньше 1 МБ.',"The receipt must be under 1 MB."));e.target.value='';return;}
 E('');F(chosen);
 }}/></label><small className="workflow-hint">JPG, PNG, WebP · {t('1 MB gacha','до 1 МБ',"Up to 1 MB")}</small>
 {fileError&&<p role="alert" className="workflow-feedback">{fileError}</p>}
 <button type="button" disabled={!file||!!pending} onClick={()=>perform('upload',async()=>{
 if(!file||file.size>receiptLimit)return;
 const image=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error(t('Rasm o‘qilmadi.','Изображение не читается.',"Could not read the image.")));r.readAsDataURL(file)});
 await send('receipt',{image});F(undefined);if(input.current)input.current.value='';
 })}>{pending?t('Chek yuborilmoqda…','Отправляем чек…',"Uploading receipt…"):t('Chekni yuborish','Отправить чек',"Upload receipt")}</button>
 </div>}
 </>}</section>
}
type Review={order_id:string,amount:number};
export function ReviewQueue({rows,run,refresh}:{rows:Review[],run:Runner,refresh:()=>Promise<void>}){
 return <section className="payment-review"><h2>{t('To‘lovlarni tekshirish','Проверка платежей')}</h2>{!rows.length&&<p className="workflow-empty">{t('Tekshiruvda chek yo‘q','Чеков на проверке нет')}</p>}{rows.map(r=><ReviewItem key={r.order_id} row={r} run={run} refresh={refresh}/>)}</section>
}
function ReviewItem({row:r,run,refresh}:{row:Review,run:Runner,refresh:()=>Promise<void>}){
 const [ref,R]=useState(''),[amount,A]=useState(''),[checked,C]=useState(false),[reason,N]=useState(''),[image,I]=useState('');
 const {pending,perform}=useStaffAction(run),retry=useRetryKey();
 const valid=checked&&ref.trim().length>=3&&Number(amount)===Number(r.amount);
 const submit=async(action:string,data:object)=>{await request('orders/'+r.order_id+'/payment/'+action,{...data,key:retry.key(action,data)});await refresh();retry.complete()};
 return <article className="payment-review-card" aria-busy={!!pending}>
 <div className="payment-review-heading"><div><small>{t('BUYURTMA','ЗАКАЗ')}</small><strong>#{r.order_id.slice(0,8)}</strong></div><div><small>{t('KUTILGAN SUMMA','ОЖИДАЕМАЯ СУММА')}</small><strong>{sum(r.amount)}</strong></div></div>
 <div className="payment-receipt">
  <button className="workflow-secondary" type="button" disabled={!!pending} aria-expanded={!!image} onClick={()=>perform('receipt',async()=>{
   if(image){I('');return}
   const {image:jpeg}=await request('staff/payments/'+r.order_id+'/receipt?view=inline');
   if(typeof jpeg!=='string'||!jpeg)throw Error('missing_receipt');
   I('data:image/jpeg;base64,'+jpeg);
  })}>{pending==='receipt'?t('Chek ochilmoqda…','Открываем чек…','Opening receipt…'):image?t('Chekni yopish','Закрыть чек','Close receipt'):t('Chekni ochish','Открыть чек','Open receipt')}</button>
  {image&&<img className="payment-receipt-preview" src={image} alt={t('To‘lov cheki','Чек оплаты',"Payment receipt")}/>}
 </div>
 <div className="payment-verify-fields">
 <label>{t('Bankdagi tranzaksiya raqami','Номер операции в банке')}<input disabled={!!pending} maxLength={100} autoComplete="off" autoCapitalize="off" value={ref} onChange={e=>R(e.target.value)}/></label>
 <label>{t('Kelib tushgan summa','Поступившая сумма')}<input disabled={!!pending} min={1} step={1} type="number" inputMode="numeric" value={amount} onChange={e=>A(e.target.value)}/></label>
 </div>
 <label className="workflow-check"><input type="checkbox" disabled={!!pending} checked={checked} onChange={e=>C(e.target.checked)}/><span>{t('Hisobga tushgan pulni mustaqil tekshirdim','Я проверил зачисление денег на счёт')}</span></label>
 <button type="button" disabled={!!pending||!valid} onClick={()=>perform('verify',()=>submit('verify',{reference:ref.trim(),amount:Number(amount),funds_received:checked}))}>{pending==='verify'?t('To‘lov tasdiqlanmoqda…','Подтверждаем оплату…'):t('To‘lovni tasdiqlash','Подтвердить оплату')}</button>
 <div className="payment-reject">
 <label>{t('Rad etish sababi','Причина отказа')}<input disabled={!!pending} maxLength={240} value={reason} onChange={e=>N(e.target.value)}/></label>
 <button type="button" className="workflow-danger" disabled={!!pending||reason.trim().length<3} onClick={()=>perform('reject',()=>submit('reject',{reason:reason.trim()}))}>{pending==='reject'?t('Chek rad etilmoqda…','Отклоняем чек…'):t('Chekni rad etish','Отклонить чек')}</button>
 </div></article>
}
export function Employees({run}:{run:Runner}){
 const [rows,S]=useState<{id:string,username:string,role:string,active:boolean,telegram_id?:string|null,can_verify_payments?:boolean}[]>([]);
 const [id,I]=useState(''),[notice,N]=useState(''),[opened,O]=useState(false);
 const {pending,perform}=useStaffAction(run);
 const reload=async()=>S(await request('staff/employees'));
 useEffect(()=>{if(opened)perform('load',reload)},[opened]);
 return <details className="staff-catalog staff-employees" onToggle={e=>O(e.currentTarget.open)}><summary>{t('Xodimlar','Сотрудники')}</summary>
 <p>{t('Xodim botga /id yuborib raqamini oladi va sizga aytadi. Barcha xodimlar buyurtma ko‘rishi va mahsulot qo‘shishi mumkin.','Сотрудник отправляет боту /id и передаёт вам номер. Все сотрудники могут просматривать заказы и добавлять товары.')}</p>
 <p>{t('CLICK tushumini tekshirish huquqi odatda o‘chiq. Faqat haqiqiy tushumni tekshira oladigan xodimga bering.','Проверка оплат CLICK по умолчанию отключена. Предоставляйте доступ только сотрудникам, которые могут проверить зачисление денег.','CLICK verification is off by default. Grant it only to staff who can check that funds actually arrived.')}</p>
 <form aria-busy={!!pending} onSubmit={e=>{e.preventDefault();perform('add',async()=>{if(!confirm(t('Shu Telegram hisobiga xodim ruxsati berilsinmi?','Разрешить этому аккаунту Telegram доступ сотрудника?')))return;await request('staff/employees',{telegram_id:id.trim(),confirm:true});I('');N(t('Xodim qo‘shildi. Endi botda /start bossin.','Сотрудник добавлен. Теперь пусть нажмёт /start в боте.'));await reload()})}}>
 <label>Telegram ID<input required autoComplete="off" disabled={!!pending} inputMode="numeric" pattern="[1-9][0-9]{0,15}" value={id} onChange={e=>I(e.target.value)}/></label>
 <button disabled={!!pending}>{pending==='add'?t('Qo‘shilmoqda…','Добавляем…'):t('Xodim qo‘shish','Добавить сотрудника')}</button></form>
 {notice&&<p role="status" className="workflow-feedback">{notice}</p>}
 {pending==='load'&&!rows.length&&<p role="status">{t('Xodimlar yuklanmoqda…','Загружаем сотрудников…')}</p>}
 {rows.map(e=><div className="staff-person" key={e.id}><div><strong>{e.role==='owner'?t('Do‘kon egasi','Владелец'):(e.telegram_id||e.username)}</strong><small className="staff-person-status">{e.active?t('Faol','Активен'):t('Kirish yopiq','Доступ закрыт')}</small></div>
 {e.role==='employee'&&e.active&&<button type="button" disabled={!!pending} className="staff-secondary" aria-pressed={e.can_verify_payments===true} onClick={()=>perform('click:'+e.id,async()=>{
  const enabled=!e.can_verify_payments;
  const ask=enabled?t('Xodimga CLICK tushumlarini tekshirish va tasdiqlash huquqi berilsinmi?','Предоставить сотруднику право проверять и подтверждать оплаты CLICK?','Allow this employee to check and approve CLICK payments?'):t('Xodimning CLICK tekshirish huquqi olinsinmi?','Отозвать у сотрудника право проверки оплат CLICK?','Revoke this employee’s CLICK verification access?');
  if(!confirm(ask))return;
  await request('staff/employees/'+e.id+'/click-verification',{enabled,confirm:true});
  await reload();
 })}>{e.can_verify_payments?t('CLICK huquqini olish','Отозвать доступ к CLICK','Revoke CLICK access'):t('CLICK huquqini berish','Дать доступ к CLICK','Grant CLICK access')}</button>}
 {e.role!=='owner'&&e.active&&<button type="button" disabled={!!pending} className="staff-secondary" onClick={()=>perform('revoke:'+e.id,async()=>{if(confirm(t('Xodimning kirishi yopilsinmi?','Закрыть доступ сотруднику?'))){await request('staff/employees/'+e.id+'/revoke',{confirm:true});await reload()}})}>{pending==='revoke:'+e.id?t('Yopilmoqda…','Закрываем…'):t('Kirishni yopish','Закрыть доступ')}</button>}</div>)}</details>
}
