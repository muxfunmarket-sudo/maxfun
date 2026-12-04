import React,{useEffect,useState} from 'react';
import {request as api} from './native';

export function StaffLink({ru,owner}:{ru:boolean,owner:boolean}){
 const t=(uz:string,rus:string)=>ru?rus:uz;
 const [open,O]=useState(false),[id,I]=useState(''),[linked,L]=useState<string|null>(null),[link,U]=useState(''),[busy,B]=useState(false),[error,E]=useState('');
 async function load(){
  try{L((await api('staff/telegram-link')).telegram_id??null)}
  catch{E(t('Ulanish holatini tekshirib bo‘lmadi.','Не удалось проверить подключение.'))}
 }
 useEffect(()=>{if(open)void load()},[open]);
 async function create(){
  B(true);E('');U('');
  try{
   const status=await api('telegram/status');
   if(!status.ready||!(/^[A-Za-z0-9_]{5,32}$/.test(status.bot)))throw Error('bot');
   const result=await api('staff/telegram-link',{telegram_id:id.trim()});
   if(!/^staff_[A-Za-z0-9_-]{32}$/.test(result.start))throw Error('token');
   U('https://t.me/'+status.bot+'?start='+result.start);
  }catch{E(t('Ulash havolasi yaratilmadi. Telegram ID’ni tekshiring.','Не удалось создать ссылку. Проверьте ID Telegram.'))}
  finally{B(false)}
 }
 return <details className="staff-catalog" onToggle={e=>O(e.currentTarget.open)}><summary>{t('Telegram xodimlar guruhi','Рабочая группа Telegram')}</summary>
 <p>{linked?t('Telegram akkauntingiz ulangan.','Ваш аккаунт Telegram подключён.'):t('Avval botga /id yuborib o‘z raqamingizni oling. Shu ID’ni kiriting va havolani o‘z Telegram’ingizda oching.','Отправьте боту /id, введите полученный ID и откройте ссылку в своём Telegram.')}</p>
 {owner&&<p>{t('Yopiq guruhga MAXFUN botini administrator qilib qo‘shing va o‘sha guruhda /staff_here yozing. Xaridor manzili va telefoni guruhga yuborilmaydi.','Добавьте бота MAXFUN администратором в закрытую группу и отправьте в ней /staff_here. Адрес и телефон клиента в группу не попадут.')}</p>}
 <form onSubmit={e=>{e.preventDefault();void create()}}><label>Telegram ID<input inputMode="numeric" pattern="[1-9][0-9]*" maxLength={16} value={id} onChange={e=>I(e.target.value)} required/></label>
 <button disabled={busy}>{t('Shaxsiy ulash havolasini yaratish','Создать личную ссылку')}</button></form>
 {link&&<p><a href={link} target="_blank" rel="noopener noreferrer">{t('O‘z Telegram’imda tasdiqlash','Подтвердить в моём Telegram')}</a> · {t('5 daqiqa amal qiladi; ulashmang.','Действует 5 минут; не пересылайте.')}</p>}
 <button onClick={()=>void load()}>{t('Ulanishni tekshirish','Проверить подключение')}</button>{error&&<p role="alert">{error}</p>}</details>
}
