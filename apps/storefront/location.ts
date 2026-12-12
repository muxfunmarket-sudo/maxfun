import {device,native} from './native';

type TelegramPoint={latitude:number;longitude:number;horizontal_accuracy:number|null};
type LocationManager={
 isInited:boolean;
 isLocationAvailable:boolean;
 isAccessRequested:boolean;
 isAccessGranted:boolean;
 init(callback:()=>void):unknown;
 getLocation(callback:(point:TelegramPoint|null)=>void):unknown;
 openSettings():unknown;
};
type TelegramWindow=Window & {Telegram?:{WebApp?:{
 LocationManager?:LocationManager;
 isVersionAtLeast?:(v:string)=>boolean;
 checkHomeScreenStatus?:(callback:(status:string)=>void)=>unknown;
 addToHomeScreen?:()=>unknown;
 onEvent?:(event:'homeScreenAdded',callback:()=>void)=>unknown;
 offEvent?:(event:'homeScreenAdded',callback:()=>void)=>unknown;
}}};
export type GeoPoint={lat:number;lng:number;accuracy_m?:number};

const origin='https://telegram.org/js/telegram-web-app.js?65';
const webApp=()=>(window as TelegramWindow).Telegram?.WebApp;
// Capture the launch marker before auth removes the fragment. This never substitutes for server verification.
const telegramLaunch=!native&&!location.pathname.startsWith('/business')&&Boolean(new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'));
export const telegramMiniApp=()=>telegramLaunch?webApp():undefined;
export const telegramLocationReady:Promise<LocationManager|null>=!telegramLaunch?Promise.resolve(null):new Promise(resolve=>{
 const timer=window.setTimeout(()=>resolve(null),2500);
 const done=(manager:LocationManager|null)=>{clearTimeout(timer);resolve(manager)};
 const start=()=>{
  const app=webApp(),manager=app?.LocationManager;
  if(!manager||!app?.isVersionAtLeast?.('8.0'))return done(null);
  try{if(manager.isInited)done(manager);else manager.init(()=>done(manager));}catch{done(null)}
 };
 if(webApp()){start();return}
 const sdk=document.createElement('script');
 sdk.src=origin;
 sdk.referrerPolicy='no-referrer';
 sdk.onload=start;
 sdk.onerror=()=>done(null);
 document.head.appendChild(sdk);
});

export async function telegramLocationState(){
 const manager=await telegramLocationReady;
 if(!manager?.isLocationAvailable)return 'unavailable';
 return manager.isAccessGranted?'granted':'prompt';
}
export function openTelegramLocationSettings(){
 const manager=webApp()?.LocationManager;
 if(!telegramLaunch||!manager?.isLocationAvailable)return;
 // Call directly from a button activation, never from a timer or automatic prompt.
 try{manager.openSettings()}catch{/* Manual address remains available. */}
}
async function telegramPoint(manager:LocationManager):Promise<GeoPoint>{
 if(!manager.isLocationAvailable)throw Error('location_unavailable');
 return new Promise((resolve,reject)=>{
  const timer=window.setTimeout(()=>reject(Error('location_timeout')),25000);
  try{manager.getLocation(point=>{
   clearTimeout(timer);
   if(!point){reject(Error(manager.isAccessRequested&&!manager.isAccessGranted?'telegram_location_denied':'location_unavailable'));return}
   resolve({lat:point.latitude,lng:point.longitude,accuracy_m:point.horizontal_accuracy??undefined});
  });}catch{clearTimeout(timer);reject(Error('location_unavailable'))}
 });
}
export async function readLocation():Promise<GeoPoint>{
 if(native)return device.getForegroundLocation();
 const manager=await telegramLocationReady;
 // Do not fall back to a second OS permission dialog after Telegram itself declined.
 if(manager)return telegramPoint(manager);
 return new Promise((resolve,reject)=>{
  if(!window.isSecureContext||!navigator.geolocation){reject(Error('location_unavailable'));return;}
  navigator.geolocation.getCurrentPosition(
   ({coords})=>resolve({lat:coords.latitude,lng:coords.longitude,accuracy_m:coords.accuracy}),reject,
   {enableHighAccuracy:true,maximumAge:0,timeout:10000},
  );
 });
}
export async function requestLocationPermission(){
 if(native)return (await device.requestOptional({kind:'location'})).state;
 const manager=await telegramLocationReady;
 if(!manager?.isLocationAvailable)return 'unavailable';
 // Telegram only exposes getLocation for consent. Discard this initial reading; the user
 // chooses again at checkout before any coordinate is included in an order.
 await telegramPoint(manager);
 return manager.isAccessGranted?'granted':'prompt';
}
