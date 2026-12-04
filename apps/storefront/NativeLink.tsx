import React,{useEffect,useRef,useState} from 'react';
import {App} from '@capacitor/app';
import {device,request as api,saveNativeSession} from './native';
import './native-link.css';

type Pair={code:string,proof:string,confirmation:string,url:string};
export function NativeLink({ru,locale,onLinked,staff=false}:{ru:boolean,locale?:'uz'|'ru'|'en',onLinked:(phone:string,displayName?:string|null)=>void,staff?:boolean}){
 const t=(a:string,b:string,c?:string)=>locale==='en'?c||a:ru?b:a;
 const [pair,P]=useState<Pair|null>(null),[error,E]=useState(''),[busy,B]=useState(false);
 const checking=useRef(false),active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 async function open(url:string){try{await device.openTelegram({url})}catch{E(t('Telegram ochilmadi. Qayta urinib ko‘ring.','Не удалось открыть Telegram. Попробуйте ещё раз.',"Could not open Telegram. Try again."))}}
 async function start(){
  if(busy)return;B(true);E('');
  try{
   const status=await api('telegram/status');
   if(!status.ready||!(/^[A-Za-z0-9_]{5,32}$/.test(status.bot)))throw Error('bot');
   const link=await api('auth/android/link',{});
   if(!/^[A-Za-z0-9_-]{32}$/.test(link.code)||!link.proof||!link.confirmation)throw Error('pair');
   const url='https://t.me/'+status.bot+'?start=app_'+link.code;
   P({...link,url});
   await open(url);
  }catch{E(t('Hozir ulab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.','Не удалось подключиться. Проверьте интернет и попробуйте снова.',"Could not connect. Check your internet and try again."))}
  finally{B(false)}
 }
 useEffect(()=>{
  if(!pair)return;
  const chosen=pair;
  let disposed=false;
  async function check(){
   if(checking.current||disposed)return;
   checking.current=true;
   try{
    const result=await api('auth/android/poll',{code:chosen.code,proof:chosen.proof});
    if(disposed)return;
    if(result.status==='expired'){P(null);E(t('Kod eskirdi. Qayta ulang.','Код истёк. Подключитесь снова.',"The code expired. Connect again."))}
    if(result.status==='linked'){
     try{await saveNativeSession(result.token);if(active.current)onLinked(result.phone,result.display_name)}
     catch{P(null);E(t('Hisob telefonda saqlanmadi. Qayta ulang.','Не удалось сохранить сеанс. Подключитесь снова.',"Could not save your account. Connect again."))}
    }
   }catch{/* Retry without exposing the proof or token. */}
   finally{checking.current=false}
  }
  const timer=window.setInterval(()=>{if(!document.hidden)void check()},3200);
  const resume=App.addListener('resume',()=>{void check()});
  return()=>{disposed=true;clearInterval(timer);void resume.then(x=>x.remove()).catch(()=>{})};
 },[pair]);
 return <section className={staff?'intro':'native-entry'} aria-labelledby="native-entry-title">
 {!staff&&<><div className="native-entry-brand" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none">
 <path d="M15 20h18l-2 16H17l-2-16Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/><path d="M20 22v-6a4 4 0 0 1 8 0v6m-8 7 3 3 5-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
 <p className="native-entry-eyebrow">MAXFUN MARKET · 24/7</p></>}
 <h1 id="native-entry-title">{staff?t('Telegram orqali kirish','Вход через Telegram',"Sign in with Telegram"):t('MAXFUN’ga xush kelibsiz','Добро пожаловать в MAXFUN',"Welcome to MAXFUN")}</h1>
 <p>{staff?t('Botni oching, Start bosing va telefon raqamingizni tugma orqali yuboring.','Откройте бота, нажмите Start и отправьте свой номер кнопкой.',"Open the bot, tap Start and share your own phone number."):
 t('Buyurtma berish uchun Telegram orqali telefon raqamingizni tasdiqlang.','Подтвердите номер телефона через Telegram, чтобы сделать заказ.',"Verify your phone number through Telegram to place an order.")}</p>
 {pair?<><div className={staff?undefined:'native-entry-code'}><span>{t('Ilovadagi tasdiqlash kodi','Код подтверждения в приложении',"App confirmation code")}</span>
 <strong>{pair.confirmation}</strong><span>{t('Botdagi kod aynan shu bo‘lsa tasdiqlang, keyin ilovaga qayting.','Подтвердите код, только если он совпадает с кодом в боте, и вернитесь в приложение.',"Only approve a matching bot code, then return to this app.")}</span></div>
 <button disabled={busy} onClick={()=>void open(pair.url)}>{t('Telegram’ni yana ochish','Снова открыть Telegram',"Reopen Telegram")}</button></>:
 <button className={staff?undefined:'native-entry-cta'} disabled={busy} onClick={()=>void start()}>{busy?t('Telegram ochilmoqda…','Открываем Telegram…',"Opening Telegram…"):
 staff?t('Telegram’da ulash','Подключить в Telegram',"Connect in Telegram"):t('Telegram bot orqali kirish','Войти через Telegram-бота',"Sign in through our Telegram bot")}</button>}
 {!staff&&!pair&&<ol className="native-entry-steps"><li>{t('Botda Start bosing','Нажмите Start в боте',"Tap Start in the bot")}</li><li>{t('O‘z raqamingizni tugma orqali yuboring','Отправьте свой номер кнопкой',"Share your own phone number")}</li><li>{t('Kodni tasdiqlab MAXFUN’ga qayting','Подтвердите код и вернитесь в MAXFUN',"Confirm the code and return to MAXFUN")}</li></ol>}
 {error&&<p role="alert">{error}</p>}</section>
}

type PermissionKind='notifications'|'location';
type PermissionMap=Record<PermissionKind,string>;
const kinds:PermissionKind[]=['notifications','location'];
const handled='maxfun.permissions.prompt.v2';
const isMissing=(state:string)=>state!=='granted'&&state!=='system_default';
export function OptionalPermissions({ru,locale}:{ru:boolean,locale?:'uz'|'ru'|'en'}){
 const t=(a:string,b:string,c?:string)=>locale==='en'?c||a:ru?b:a;
 const modal=useRef<HTMLDialogElement>(null);
 const [missing,M]=useState<PermissionKind[]>([]);
 const [busy,B]=useState<PermissionKind|null>(null);
 const [status,S]=useState('');
 const [started,markStarted]=useState(false);
 const [hidden,H]=useState(()=>localStorage.getItem(handled)==='1');
 function close(){localStorage.setItem(handled,'1');H(true);modal.current?.close()}
 useEffect(()=>{
  if(hidden)return;
  let active=true;
  void device.getOptionalPermissionStates().then((states:PermissionMap)=>{if(active)M(kinds.filter(kind=>isMissing(states[kind])))}).catch(()=>{});
  return()=>{active=false};
 },[hidden]);
 const visible=!hidden&&missing.length>0;
 useEffect(()=>{
  const dialog=modal.current;
  if(!visible||!dialog||dialog.open)return;
  markStarted(true);
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 },[visible]);
 async function ask(kind:PermissionKind){
  if(busy)return;B(kind);S('');
  try{
   const {state}=await device.requestOptional({kind});
   M(list=>list.filter(item=>item!==kind));
   if(isMissing(state))S(t('Ruxsatsiz ham xarid qilishingiz mumkin.','Можно продолжить покупки без разрешения.',"You can shop without this permission."));
  }catch{
   M(list=>list.filter(item=>item!==kind));
   S(t('Ruxsat so‘ralmadi. Istasangiz, Android sozlamalaridan o‘zgartiring.','Не удалось запросить разрешение. При желании измените его в настройках Android.',"The permission could not be requested. You can change it in Android settings."));
  }finally{B(null)}
 }
 // Once both choices have been handled, keep feedback and a clear finish button visible.
 if(hidden||(!visible&&!started))return null;
 return <dialog ref={modal} className="native-permissions" aria-labelledby="native-permissions-title"
  onCancel={e=>{e.preventDefault();close()}}>
 <p className="native-entry-eyebrow">MAXFUN · ANDROID</p>
 <h2 id="native-permissions-title">{t('Ixtiyoriy ruxsatlar','Необязательные разрешения',"Optional permissions")}</h2>
 <p>{t('Ruxsat bermasangiz ham buyurtma bera olasiz.','Можно оформить заказ и без этих разрешений.',"You can order without granting these permissions.")}</p>
 {missing.includes('location')&&<button disabled={busy!==null} onClick={()=>void ask('location')}>{t('Joylashuvga ruxsat berish','Разрешить геолокацию',"Allow location")}</button>}
 {missing.includes('location')&&<small>{t('Faqat yetkazish manzilini belgilashda ishlatiladi.','Только для выбора адреса доставки.',"Used only to set the delivery address.")}</small>}
 {missing.includes('notifications')&&<button disabled={busy!==null} onClick={()=>void ask('notifications')}>{t('Bildirishnomalarga ruxsat berish','Разрешить уведомления',"Allow notifications")}</button>}
 {missing.includes('notifications')&&<small>{t('Android push xabarlari hali ulanmagan. Buyurtma xabarlari Telegram orqali keladi.','Push-уведомления Android ещё не подключены. Сообщения о заказах приходят в Telegram.',"Android push is not connected yet. Order messages arrive in Telegram.")}</small>}
 {status&&<p role="status">{status}</p>}
 <button className="native-permissions-later" autoFocus onClick={close}>{missing.length?t('Hozir emas','Не сейчас',"Not now"):t('Davom etish','Продолжить',"Continue")}</button>
 </dialog>;
}
