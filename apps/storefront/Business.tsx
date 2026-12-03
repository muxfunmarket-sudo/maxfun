import React,{useEffect,useState} from 'react';
import {native,request} from './native';
const t=(a:string,b:string)=>localStorage.lang==='ru'?b:a;
const labels:Record<string,string>={awaiting_stock:t('Tovarlar tekshirilmoqda','Проверяется наличие'),awaiting_receipt:t('Chek kutilmoqda','Ожидается чек'),review:t('To‘lov tekshirilmoqda','Проверяется платёж'),rejected:t('Chek rad etildi','Чек отклонён'),verified:t('To‘lov tasdiqlandi','Оплата подтверждена')};
type Runner=(fn:()=>Promise<void>)=>void;
type PayOrder={id:string,total:number,payment_status?:string,instructions?:string,rejection?:string,status:string};
export function OrderPayment({order:o,staff,run,refresh}:{order:PayOrder,staff:boolean,run:Runner,refresh:()=>Promise<void>}){
 const [file,F]=useState<File>();
 if(!o.payment_status)return null;
 const send=async(action:string,data:object)=>{await request('orders/'+o.id+'/payment/'+action,{...data,key:crypto.randomUUID()});await refresh()};
 return <section><p>CLICK · {labels[o.payment_status]}</p>{o.status!=='cancelled'&&<>
 {staff&&o.payment_status==='awaiting_stock'&&<button onClick={()=>run(async()=>{if(confirm(t('Mahsulotlar va yakuniy summani tekshirdingizmi?','Наличие и итоговая сумма проверены?')))await send('confirm-stock',{amount:Number(o.total),confirmed:true})})}>{t('Tovarlar va summani tasdiqlash','Подтвердить наличие и сумму')}</button>}
 {!staff&&o.instructions&&<><p>{o.instructions}</p>{o.rejection&&<p>{o.rejection}</p>}<label>{t('To‘lov cheki','Чек оплаты')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>F(e.target.files?.[0])}/></label><button disabled={!file} onClick={()=>run(async()=>{
 if(!file||file.size>1048576)throw Error('1 MB');
 const image=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)});
 await send('receipt',{image});F(undefined);
 })}>{t('Chekni yuborish','Отправить чек')}</button></>}
 </>}</section>
}
type Review={order_id:string,amount:number};
export function ReviewQueue({rows,run,refresh}:{rows:Review[],run:Runner,refresh:()=>Promise<void>}){
 return <section><h2>{t('To‘lovlarni tekshirish','Проверка платежей')}</h2>{!rows.length&&<p>{t('Tekshiruvda chek yo‘q','Чеков на проверке нет')}</p>}{rows.map(r=><ReviewItem key={r.order_id} row={r} run={run} refresh={refresh}/>)}</section>
}
function ReviewItem({row:r,run,refresh}:{row:Review,run:Runner,refresh:()=>Promise<void>}){
 const [ref,R]=useState(''),[amount,A]=useState(''),[checked,C]=useState(false),[reason,N]=useState(''),[image,I]=useState('');
 const submit=async(action:string,data:object)=>{await request('orders/'+r.order_id+'/payment/'+action,{...data,key:crypto.randomUUID()});await refresh()};
 return <article><strong>#{r.order_id.slice(0,8)} · {r.amount} UZS</strong>
 <p>{native?<button type="button" onClick={()=>run(async()=>{if(image){I('');return}const result=await request('staff/payments/'+r.order_id+'/receipt?view=inline');I('data:image/jpeg;base64,'+result.image)})}>{image?t('Chekni yopish','Закрыть чек'):t('Chekni ochish','Открыть чек')}</button>:<a href={'/api/v1/staff/payments/'+r.order_id+'/receipt'} target="_blank" rel="noreferrer">{t('Chekni ochish','Открыть чек')}</a>}</p>{image&&<img className="catalog-photo" src={image} alt={t('To‘lov cheki','Чек оплаты')}/>}
 <label>{t('Bankdagi tranzaksiya raqami','Номер операции в банке')}<input value={ref} onChange={e=>R(e.target.value)}/></label>
 <label>{t('Kelib tushgan summa','Поступившая сумма')}<input type="number" value={amount} onChange={e=>A(e.target.value)}/></label>
 <label><input type="checkbox" checked={checked} onChange={e=>C(e.target.checked)}/>{t('Hisobga tushgan pulni mustaqil tekshirdim','Я проверил зачисление денег на счёт')}</label>
 <button disabled={!checked||!ref.trim()||Number(amount)!==Number(r.amount)} onClick={()=>run(()=>submit('verify',{reference:ref,amount:Number(amount),funds_received:checked}))}>{t('To‘lovni tasdiqlash','Подтвердить оплату')}</button>
 <label>{t('Rad etish sababi','Причина отказа')}<input value={reason} onChange={e=>N(e.target.value)}/></label><button disabled={reason.trim().length<3} onClick={()=>run(()=>submit('reject',{reason}))}>{t('Chekni rad etish','Отклонить чек')}</button></article>
}
export function Employees({run}:{run:Runner}){
 const [rows,S]=useState<{id:string,username:string,role:string,active:boolean,telegram_id?:string|null}[]>([]);
 const [id,I]=useState(''),[notice,N]=useState(''),[opened,O]=useState(false);
 const reload=async()=>S(await request('staff/employees'));
 useEffect(()=>{if(opened)run(reload)},[opened]);
 return <details className="staff-catalog" onToggle={e=>O(e.currentTarget.open)}><summary>{t('Xodimlar','Сотрудники')}</summary>
 <p>{t('Xodim botga /id yuborib raqamini oladi va sizga aytadi. Barcha xodimlar buyurtma ko‘rishi va mahsulot qo‘shishi mumkin.','Сотрудник отправляет боту /id и передаёт вам номер. Все сотрудники могут просматривать заказы и добавлять товары.')}</p>
 <form onSubmit={e=>{e.preventDefault();run(async()=>{if(!confirm(t('Shu Telegram hisobiga xodim ruxsati berilsinmi?','Разрешить этому аккаунту Telegram доступ сотрудника?')))return;await request('staff/employees',{telegram_id:id.trim(),confirm:true});I('');N(t('Xodim qo‘shildi. Endi botda /start bossin.','Сотрудник добавлен. Теперь пусть нажмёт /start в боте.'));await reload()})}}>
 <label>Telegram ID<input required inputMode="numeric" pattern="[1-9][0-9]{0,15}" value={id} onChange={e=>I(e.target.value)}/></label>
 <button>{t('Xodim qo‘shish','Добавить сотрудника')}</button></form>
 {notice&&<p role="status">{notice}</p>}
 {rows.map(e=><div className="staff-person" key={e.id}><span>{e.role==='owner'?t('Do‘kon egasi','Владелец'):(e.telegram_id||e.username)}{!e.active&&<small> · {t('Kirish yopiq','Доступ закрыт')}</small>}</span>
 {e.role!=='owner'&&e.active&&<button className="staff-secondary" onClick={()=>run(async()=>{if(confirm(t('Xodimning kirishi yopilsinmi?','Закрыть доступ сотруднику?'))){await request('staff/employees/'+e.id+'/revoke',{confirm:true});await reload()}})}>{t('Kirishni yopish','Закрыть доступ')}</button>}</div>)}</details>
}
