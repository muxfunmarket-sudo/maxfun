import {useEffect,useState} from 'react';
import {telegramLocationReady,telegramMiniApp} from './location';
import type {CustomerLocale} from './CustomerUI';

export function ShopShortcut({locale}:{locale:CustomerLocale}){
 const [state,change]=useState<'unavailable'|'offer'|'added'>('unavailable');
 const t=(uz:string,ru:string,en:string)=>locale==='ru'?ru:locale==='en'?en:uz;
 useEffect(()=>{
  let alive=true;
  let stop=()=>{};
  void telegramLocationReady.then(()=>{
   if(!alive)return;
   const app=telegramMiniApp();
   if(!app?.isVersionAtLeast?.('8.0')||!app.addToHomeScreen||!app.checkHomeScreenStatus)return;
   const refresh=()=>{try{app.checkHomeScreenStatus!(status=>{
    if(alive)change(status==='added'?'added':status==='missed'||status==='unknown'?'offer':'unavailable');
   })}catch{/* No shortcut on incompatible clients. */}};
   const added=()=>{if(alive)change('added')};
   app.onEvent?.('homeScreenAdded',added);
   window.addEventListener('focus',refresh);
   stop=()=>{app.offEvent?.('homeScreenAdded',added);window.removeEventListener('focus',refresh)};
   refresh();
  });
  return()=>{alive=false;stop()};
 },[]);
 if(state==='unavailable')return null;
 return <fieldset className="mf-profile-card">
  <legend>{t('Tez ochish','Быстрый доступ','Quick access')}</legend>
  {state==='added'?<p role="status">{t('MAXFUN bosh ekranga qo‘shildi.','MAXFUN добавлен на главный экран.','MAXFUN is on your home screen.')}</p>:<>
   <p>{t('MAXFUN’ni Android ilovasi o‘rnatmasdan bosh ekrandan oching.','Открывайте MAXFUN с главного экрана без установки APK.','Open MAXFUN from your home screen without installing an APK.')}</p>
   <div className="mf-profile-options"><button type="button" onClick={()=>{try{telegramMiniApp()?.addToHomeScreen?.()}catch{/* Optional enhancement only. */}}}>{t('Bosh ekranga qo‘shish','Добавить на главный экран','Add to home screen')}</button></div>
  </>}
 </fieldset>;
}
