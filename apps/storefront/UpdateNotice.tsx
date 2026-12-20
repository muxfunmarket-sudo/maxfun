import React,{useEffect,useState} from 'react';
import {App} from '@capacitor/app';
import {native,request,device as bridge} from './native';
import {translate,type CustomerLocale} from './CustomerUI';

type Update = {available:true;version:string;versionCode:number;url:string;signerSha256:string|null;channel?:'release';packageId?:string};
const apkPattern=/^https:\/\/github\.com\/muxfunmarket-sudo\/maxfun\/releases\/download\/maxfun-android-preview-[a-f0-9]{9}\/MAXFUN-v(1\.0\.(0|[1-9]\d{0,5}))\.apk$/;
const stablePattern=/^https:\/\/github\.com\/muxfunmarket-sudo\/maxfun\/releases\/download\/maxfun-android-release-v((?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5}))\/MAXFUN-v\1\.apk(?![\s\S])/;
let dismissedCode=0;

function validateManifest(value:unknown,stable:boolean):Update|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<Update>;
 if(v.available!==true||typeof v.url!=='string')return null;
 if(stable){
  const match=stablePattern.exec(v.url);
  if(!match||v.channel!=='release'||v.packageId!=='uz.maxfun.market'||v.version!==match[1]||
   typeof v.versionCode!=='number'||!Number.isSafeInteger(v.versionCode)||v.versionCode<=0||v.versionCode>2100000000||
   typeof v.signerSha256!=='string'||!/^[a-f0-9]{64}$/i.test(v.signerSha256))return null;
  return {available:true,channel:'release',packageId:v.packageId,version:v.version,versionCode:v.versionCode,url:v.url,signerSha256:v.signerSha256.toLowerCase()};
 }
 const match=apkPattern.exec(v.url);
 if(!match||v.version!==match[1]||v.versionCode!==Number(match[2])+1)return null;
 return {
  available:true,version:match[1],versionCode:Number(match[2])+1,url:v.url,
  signerSha256:typeof v.signerSha256==='string'&&/^[a-f0-9]{64}$/i.test(v.signerSha256)?v.signerSha256.toLowerCase():null,
 };
}

export function UpdateNotice({locale}:{locale:CustomerLocale}){
 const [update,U]=useState<Update|null>(null);
 const [compatible,C]=useState<boolean|null>(null);
 const [waiting,W]=useState(false);
 const [failed,F]=useState(false);
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 useEffect(()=>{
  if(!native)return;
  let alive=true;
  let checking=false;
  async function check(){
   if(checking)return;
   checking=true;
   try{
    const [info,local]=await Promise.all([App.getInfo(),bridge.getSignerFingerprint().catch(()=>null)]);
    const stable=local?.debuggable===false;
    if(stable&&info.id!=='uz.maxfun.market')return;
    const raw=await request(stable?'app/update?channel=release':'app/update');
    const release=validateManifest(raw,stable);
    const build=/^\d+$/.test(info.build)?Number(info.build):null;
    if(!alive||build===null||!Number.isSafeInteger(build))return;
    if(!release||release.versionCode<=build||release.versionCode<=dismissedCode){U(null);return;}
    let same:boolean|null=null;
    if(release.signerSha256&&local?.sha256&&/^[a-f0-9]{64}$/i.test(local.sha256))same=local.sha256.toLowerCase()===release.signerSha256;
    // Stable builds never send a customer to an incompatible package.
    if(stable&&same!==true){U(null);return;}
    if(alive){C(same);F(false);U(release);}
   }catch{/* Offline or an older server must not block the storefront. */}
   finally{checking=false;}
  }
  void check();
  const resumed=App.addListener('resume',()=>{void check();});
  return()=>{alive=false;void resumed.then(sub=>sub.remove()).catch(()=>{});};
 },[]);
 if(!native||!update)return null;
 const next=update;
 function later(){dismissedCode=Math.max(dismissedCode,next.versionCode);U(null);}
 async function open(){
  W(true);F(false);
  try{
   await bridge.openApkUpdate({url:next.url});
   later();
  }catch{
   F(true);
  }finally{W(false);}
 }
 return <div className="update-backdrop"><section className="update-dialog" role="dialog" aria-modal="false" aria-labelledby="maxfun-update-title">
  <p className="update-eyebrow">MAXFUN · ANDROID</p>
  <h2 id="maxfun-update-title">{t('Yangilanish tayyor','Доступно обновление','Update available')}</h2>
  <p>{t('Yangi versiya','Новая версия','New version')} <strong>{next.version}</strong>. {t('APK ochilgach, Android’da o‘rnatishni tasdiqlang. So‘ng «Ochish»ni bosing.','Откройте APK и подтвердите установку в Android. Затем нажмите «Открыть».','Open the APK and confirm installation in Android. Then tap “Open”.')}</p>
  {compatible!==true&&<p>{compatible===false
   ?t('Bu sinov versiyasining imzosi o‘rnatilgan ilovadan farq qiladi. Yangilash o‘rniga eski sinov ilovasini o‘chirib, yangisini o‘rnatish kerak. Telefonda saqlangan seans va savat o‘chadi.','Подпись этой тестовой версии отличается. Удаление старой версии необходимо для установки новой; локальная сессия и корзина будут удалены.','This preview has a different signature. To install it, uninstall the old preview first. This clears the session and cart stored on this phone.')
   :t('Bu sinov APK’i. Agar Android imzolar mos emas desa, eski sinov ilovasini o‘chirib qayta o‘rnatish kerak bo‘lishi mumkin. Telefonda saqlangan seans va savat o‘chadi.','Это тестовый APK. Если Android сообщит о несовпадении подписей, понадобится переустановка. Локальная сессия и корзина будут удалены.','This is a preview APK. If Android reports a signature mismatch, reinstalling may be necessary. This clears the session and cart stored on this phone.')}</p>}
  <div className="update-actions">
   <button type="button" disabled={waiting} onClick={()=>void open()}>{t('Yangilash','Обновить','Update')}</button>
   <button type="button" onClick={later}>{t('Keyinroq','Позже','Later')}</button>
  </div>
  {failed&&<p role="status">{t('Yuklashni ochib bo‘lmadi:','Не удалось открыть загрузку:','Could not open the download:')} <a href={next.url} target="_blank" rel="noopener noreferrer">{t('APK’ni brauzerda ochish','Открыть APK в браузере','Open APK in browser')}</a></p>}
 </section></div>;
}
