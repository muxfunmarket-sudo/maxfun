import {useRef,useState} from 'react';
import {translate,type CustomerLocale} from './CustomerUI';
import {request as api} from './native';

type Recipient={id:string,label:string};

export function OrderHandoff({id,revision,locale,disabled,onDone,onStale}:{
 id:string,revision:string,locale:CustomerLocale,disabled:boolean,onDone:(recipient:Recipient)=>void,onStale:()=>void;
}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const [people,P]=useState<Recipient[]|null>(null),[selected,S]=useState(''),[loading,L]=useState(false),[saving,B]=useState(false),[error,E]=useState('');
 const savingRef=useRef(false);
 const label=(person:Recipient)=>person.label.startsWith('#')?t('Xodim','Сотрудник','Employee')+' '+person.label:person.label;
 async function open(){
  L(true);E('');
  try{P(await api('staff/orders/'+id+'/handoff'))}
  catch(e){E(e instanceof Error?e.message:'error')}
  finally{L(false)}
 }
 async function save(){
  const target=people?.find(p=>p.id===selected);
  if(!target||disabled||savingRef.current)return;
  savingRef.current=true;B(true);E('');
  try{await api('staff/orders/'+id+'/handoff',{to:target.id,revision});onDone({...target,label:label(target)})}
  catch(e){const code=e instanceof Error?e.message:'error';E(code);if(['assignment_changed','forbidden','handoff_unavailable'].includes(code))onStale()}
  finally{savingRef.current=false;B(false)}
 }
 return <div className="staff-handoff">
  {!people?<button type="button" className="workflow-secondary" disabled={disabled||loading} onClick={()=>void open()}>
   {loading?t('Xodimlar yuklanmoqda…','Загрузка сотрудников…','Loading employees…'):t('Xodimga topshirish','Передать сотруднику','Hand off to employee')}
  </button>:<form aria-busy={saving} onSubmit={e=>{e.preventDefault();void save()}}>
   {people.length>0?<><label>{t('Keyingi xodim','Следующий сотрудник','Next employee')}
    <select required disabled={disabled||saving} value={selected} onChange={e=>S(e.target.value)}>
     <option value="">{t('Xodimni tanlang','Выберите сотрудника','Choose an employee')}</option>
     {people.map(p=><option key={p.id} value={p.id}>{label(p)}</option>)}
    </select></label>
    <p>{t('Buyurtma holati, to‘lov va taxi o‘zgarmaydi.','Статус заказа, оплата и такси не изменятся.','The order status, payment and taxi stay the same.')}</p>
    <button type="submit" disabled={!selected||disabled||saving}>{t('Topshirishni tasdiqlash','Подтвердить передачу','Confirm handoff')}</button>
   </>:<p>{t('Topshirish uchun boshqa faol xodim yo‘q.','Нет другого активного сотрудника.','No other active employee is available.')}</p>}
   <button className="workflow-secondary" type="button" disabled={saving} onClick={()=>{P(null);S('');E('')}}>{t('Yopish','Закрыть','Close')}</button>
  </form>}
  {error&&<p role="alert">{['assignment_changed','forbidden','handoff_unavailable'].includes(error)
   ?t('Buyurtma egasi yoki holati o‘zgargan. Ro‘yxatni yangilang.','Ответственный или статус изменился. Обновите список.','The assignee or status changed. Refresh orders.')
   :error==='handoff_target'?t('Bu xodimga topshirib bo‘lmadi. Boshqa xodimni tanlang.','Передача этому сотруднику недоступна. Выберите другого.','This employee is no longer eligible. Choose another one.')
   :t('Topshirish tasdiqlanmadi. Ro‘yxatni yangilab, holatini tekshiring.','Передача не подтверждена. Обновите список и проверьте.','Handoff was not confirmed. Refresh to check the assignment.')}</p>}
 </div>;
}
