import React,{useEffect,useRef,useState} from 'react';
import {App} from '@capacitor/app';
import {device,native,request as api,saveNativeSession} from './native';
import './native-link.css';
import {openTelegramLocationSettings,requestLocationPermission,telegramLocationState} from './location';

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
const seenKey=(kind:PermissionKind)=>'maxfun.permission.'+(native?'android':'telegram')+'.'+kind+'.v1';
const handled=(kind:PermissionKind)=>{try{return localStorage.getItem(seenKey(kind))==='1'||(native&&localStorage.getItem('maxfun.permissions.prompt.v2')==='1')}catch{return false}};
const remember=(kind:PermissionKind)=>{try{localStorage.setItem(seenKey(kind),'1')}catch{/* Storage is optional. */}};
const isMissing=(state:string)=>!['granted','system_default','unavailable'].includes(state);
export function OptionalPermissions({ru,locale,deliveryEnabled}:{ru:boolean,locale?:'uz'|'ru'|'en',deliveryEnabled:boolean|null}){
 const t=(a:string,b:string,c:string)=>locale==='en'?c:ru?b:a;
 const modal=useRef<HTMLDialogElement>(null);
 const [kind,K]=useState<PermissionKind|null>(null);
 const [busy,B]=useState(false);
 const [status,S]=useState('');
 const [hidden,H]=useState(false);
 function close(){
  if(kind)remember(kind);
  // "Not now" closes onboarding once. Location can still be retried at checkout.
  remember('location');if(native)remember('notifications');
  H(true);modal.current?.close();
 }
 useEffect(()=>{
  if(hidden||kind||deliveryEnabled===null||!deliveryEnabled&&!native)return;
  let active=true;
  if(native)void device.getOptionalPermissionStates().then(states=>{
   if(!active)return;
   if(deliveryEnabled&&!handled('location')&&isMissing(states.location))K('location');
   else if(!handled('notifications')&&isMissing(states.notifications))K('notifications');
  }).catch(()=>{});
  else if(!handled('location'))void telegramLocationState().then(state=>{if(active&&isMissing(state))K('location')});
  return()=>{active=false};
 },[deliveryEnabled,hidden,kind]);
 useEffect(()=>{
  const dialog=modal.current;
  if(!kind||hidden||!dialog||dialog.open)return;
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 },[kind,hidden]);
 async function ask(){
  if(!kind||busy)return;B(true);S('');
  try{
   const state=kind==='location'?await requestLocationPermission():(await device.requestOptional({kind})).state;
   remember(kind);
   if(isMissing(state)){S('denied');return}
   if(kind==='location'&&native&&!handled('notifications')){
    const states=await device.getOptionalPermissionStates();
    if(isMissing(states.notifications)){K('notifications');return}
   }
   close();
  }catch(error){S(error instanceof Error&&error.message==='telegram_location_denied'?'telegram-denied':'denied');remember(kind)}
  finally{B(false)}
 }
 if(hidden||!kind)return null;
 const location=kind==='location';
 return <dialog ref={modal} className="native-permissions mf-permission-card" aria-labelledby="native-permissions-title"
  onCancel={e=>{e.preventDefault();close()}}>
  <div className="mf-permission-art" aria-hidden="true"><span><svg viewBox="0 0 32 32" fill="none">
   {location?<><path d="M25 13c0 7-9 14-9 14s-9-7-9-14a9 9 0 0 1 18 0Z" fill="currentColor"/><circle cx="16" cy="13" r="3" fill="#fff"/></>:<><path d="M8 14a8 8 0 0 1 16 0c0 6 4 7 4 9H4c0-2 4-3 4-9Z" fill="currentColor"/><path d="M13 26a3 3 0 0 0 6 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></>}
  </svg></span><i></i><img src="/maxfun-mark.svg" alt=""/></div>
  <div className="mf-permission-body">
   <p className="native-entry-eyebrow">MAXFUN · {location?t('YETKAZISH','ДОСТАВКА','DELIVERY'):t('XABARLAR','УВЕДОМЛЕНИЯ','NOTICES')}</p>
   <h2 id="native-permissions-title">{location?t('Yetkazish manzilini belgilang','Укажите адрес доставки','Set a delivery location'):t('Bildirishnomalar','Уведомления','Notifications')}</h2>
   <p>{location?t('Joylashuv taxi haydovchisiga buyurtmani qayerga olib borishni aniqlashda yordam beradi. Manzilni keyin qo‘lda ham yozishingiz mumkin.','Геолокация помогает водителю найти адрес доставки. Адрес также можно ввести вручную позже.','Location helps the driver find your delivery address. You can also enter it manually later.'):t('Android push hali ulanmagan. Buyurtma xabarlari Telegram orqali keladi.','Push-уведомления Android ещё не подключены. Статус заказа приходит через Telegram.','Android push is not connected yet. Order updates arrive in Telegram.')}</p>
   {status&&<p className="mf-permission-note" role="status">{t('Ruxsat berilmasa ham xaridni davom ettirishingiz mumkin.','Можно продолжить покупки без разрешения.','You can keep shopping without granting permission.')}</p>}
   <div className="mf-permission-actions">
    <button type="button" className="native-permissions-later" onClick={close}>{status?t('Davom etish','Продолжить','Continue'):t('Keyinroq','Позже','Not now')}</button>
    {status==='telegram-denied'?<button type="button" onClick={openTelegramLocationSettings}>{t('Sozlamalar','Настройки','Settings')}</button>:!status&&<button type="button" disabled={busy} onClick={()=>void ask()}>{busy?t('Kutilmoqda…','Подождите…','Waiting…'):location?t('Ruxsat berish','Разрешить','Allow'):t('Bildirishnomalarga ruxsat','Разрешить уведомления','Allow notifications')}</button>}
   </div>
  </div>
 </dialog>;
}
