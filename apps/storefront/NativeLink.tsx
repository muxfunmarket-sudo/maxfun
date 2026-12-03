import React,{useEffect,useRef,useState} from 'react';
import {App} from '@capacitor/app';
import {device,request as api,saveNativeSession} from './native';

type Pair={code:string,proof:string,confirmation:string,url:string};
export function NativeLink({ru,onLinked}:{ru:boolean,onLinked:(phone:string)=>void}){
 const t=(a:string,b:string)=>ru?b:a;
 const [pair,P]=useState<Pair|null>(null),[error,E]=useState(''),[busy,B]=useState(false);
 const checking=useRef(false),active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 async function open(url:string){try{await device.openTelegram({url})}catch{E(t('Telegram ochilmadi. Qayta urinib ko‘ring.','Не удалось открыть Telegram. Попробуйте ещё раз.'))}}
 async function start(){
  if(busy)return;B(true);E('');
  try{
   const status=await api('telegram/status');
   if(!status.ready||!(/^[A-Za-z0-9_]{5,32}$/.test(status.bot)))throw Error('bot');
   const link=await api('auth/android/link',{});
   const url='https://t.me/'+status.bot+'?start=app_'+link.code;
   P({...link,url});
   await open(url);
  }catch{E(t('Hozir ulab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.','Не удалось подключиться. Проверьте интернет и попробуйте снова.'))}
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
    if(result.status==='expired'){P(null);E(t('Kod eskirdi. Qayta ulang.','Код истёк. Подключитесь снова.'))}
    if(result.status==='linked'){
     try{await saveNativeSession(result.token);if(active.current)onLinked(result.phone)}
     catch{P(null);E(t('Hisob telefonda saqlanmadi. Qayta ulang.','Не удалось сохранить сеанс. Подключитесь снова.'))}
    }
   }catch{/* Retry without exposing the proof or token. */}
   finally{checking.current=false}
  }
  const timer=window.setInterval(()=>{void check()},3200);
  const resume=App.addListener('resume',()=>{void check()});
  return()=>{disposed=true;clearInterval(timer);void resume.then(x=>x.remove())};
 },[pair]);
 return <section className="intro"><h1>{t('Telegram orqali kirish','Вход через Telegram')}</h1>
 <p>{t('Botni oching, Start bosing va telefon raqamingizni tugma orqali yuboring.','Откройте бота, нажмите Start и отправьте свой номер кнопкой.')}</p>
 {pair?<><p>{t('Ilovadagi kod','Код приложения')}: <strong>{pair.confirmation}</strong>. {t('Botda faqat shu kodni tasdiqlang. Keyin ilovaga qayting.','Подтвердите в боте только этот код. Затем вернитесь сюда.')}</p><button onClick={()=>void open(pair.url)}>{t('Telegram’ni yana ochish','Снова открыть Telegram')}</button></>:<button disabled={busy} onClick={()=>void start()}>{t('Telegram’da ulash','Подключить в Telegram')}</button>}
 {error&&<p role="alert">{error}</p>}</section>
}
export function OptionalPermissions({ru}:{ru:boolean}){
 const t=(a:string,b:string)=>ru?b:a;
 const [hidden,H]=useState(localStorage.getItem('maxfun.permissions.dismissed')==='1');
 const [busy,B]=useState(false),[message,M]=useState('');
 async function ask(kind:'notifications'|'location'){
  B(true);
  try{const {state}=await device.requestOptional({kind});
   M(state==='granted'||state==='system_default'?t('Ruxsat tekshirildi.','Разрешение проверено.'):t('Ruxsat berilmasa ham davom etishingiz mumkin.','Можно продолжить без разрешения.'))}
  catch{M(t('Ruxsat so‘ralmadi. Android sozlamalaridan tekshiring.','Не удалось запросить разрешение. Проверьте настройки Android.'))}
  finally{B(false)}
 }
 if(hidden)return null;
 return <section><h2>{t('Ixtiyoriy ruxsatlar','Необязательные разрешения')}</h2>
 <p>{t('Bildirishnomalar va yetkazish manzili uchun ruxsat berishingiz mumkin. Hozir joylashuv olinmaydi, reklama yuborilmaydi.','Можно разрешить уведомления и местоположение для адреса доставки. Сейчас геоданные не считываются и реклама не отправляется.')}</p>
 <button disabled={busy} onClick={()=>void ask('notifications')}>{t('Bildirishnomalar','Уведомления')}</button>
 <button disabled={busy} onClick={()=>void ask('location')}>{t('Joylashuv','Местоположение')}</button>
 <button onClick={()=>{localStorage.setItem('maxfun.permissions.dismissed','1');H(true)}}>{t('Keyinroq','Позже')}</button>
 {message&&<p role="status">{message}</p>}</section>;
}
