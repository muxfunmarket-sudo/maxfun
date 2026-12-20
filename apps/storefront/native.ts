import {Capacitor,CapacitorHttp,registerPlugin} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Haptics,ImpactStyle} from '@capacitor/haptics';
export const native=Capacitor.getPlatform()==='android';
export const device=registerPlugin<{
 loadSession():Promise<{token?:string}>;
 saveSession(options:{token:string}):Promise<void>;
 clearSession():Promise<void>;
 openTelegram(options:{url:string}):Promise<void>;
 openApkUpdate(options:{url:string}):Promise<void>;
 getForegroundLocation():Promise<{lat:number;lng:number;accuracy_m?:number}>;
 getSignerFingerprint():Promise<{sha256?:string;debuggable?:boolean}>;
 getOptionalPermissionStates():Promise<{notifications:string;location:string}>;
 requestOptional(options:{kind:'notifications'|'location'}):Promise<{state:string}>;
}>('MaxfunDevice');
let nativeToken:string|undefined;
let loaded=false;
export async function restoreNativeSession(){
 if(!native||loaded)return;
 nativeToken=(await device.loadSession()).token;loaded=true;
}
export async function saveNativeSession(token:string){
 await device.saveSession({token});nativeToken=token;loaded=true;
}
export async function clearNativeSession(){nativeToken=undefined;loaded=true;await device.clearSession()}

export class ProductUnavailableError extends Error{
 constructor(readonly ids:string[]){super('product_unavailable')}
}
function apiFailure(result:unknown):Error{
 const {error,ids}=typeof result==='object'&&result!==null?result as {error?:unknown,ids?:unknown}:{};
 if(error==='product_unavailable'&&Array.isArray(ids)&&ids.length<=100&&ids.every(id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)))return new ProductUnavailableError(ids);
 if(typeof error==='string'&&/^[a-z0-9_]{1,96}$/.test(error))return Error(error);
 return Error('network');
}
function endpoint(path:string,base:string){
 // Keep credentials and requests within the configured API origin and API path.
 const origin=new URL(base);
 const url=new URL('/api/v1/'+path,origin);
 if(url.origin!==origin.origin||!url.pathname.startsWith('/api/v1/')||url.hash)throw Error('invalid_api_path');
 return url;
}
export async function request(path:string,data?:unknown){
 if(navigator.onLine===false)throw Error('offline');
 if(!native){
  const url=endpoint(path,location.origin);
  let res:Response;
  let result;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
   res=await fetch(url,{method:data===undefined?'GET':'POST',
    headers:data===undefined?{}:{'Content-Type':'application/json'},
    body:data===undefined?undefined:JSON.stringify(data),redirect:'error',signal:controller.signal});
   result=await res.json().catch(()=>null);
  }catch{throw Error(navigator.onLine?'network':'offline')}finally{clearTimeout(timer)}
  if(!res.ok||result===null)throw apiFailure(result);
  return result;
 }
 const base=import.meta.env.VITE_API_BASE_URL;
 if(!base||new URL(base).origin!==base||!base.startsWith('https://'))throw Error('https_api_required');
 const url=endpoint(path,base);
 const headers:Record<string,string>={Accept:'application/json'};
 if(data!==undefined)headers['Content-Type']='application/json';
 if(nativeToken)headers.Authorization='Bearer '+nativeToken;
 let response:Awaited<ReturnType<typeof CapacitorHttp.request>>;
 try{response=await CapacitorHttp.request({url:url.href,method:data===undefined?'GET':'POST',headers,data,disableRedirects:true,connectTimeout:12000,readTimeout:15000});}
 catch{throw Error(navigator.onLine?'network':'offline')}
 if(response.status<200||response.status>=300||response.data===null||typeof response.data!=='object')throw apiFailure(response.data);
 return response.data;
}
export function initNative(back:()=>void){
 if(!native)return;
 let active=true;
 const handle=App.addListener('backButton',()=>{
  if(!active)return;
  const modal=document.querySelector<HTMLDialogElement>('dialog.native-permissions[open]');
  if(modal){if(modal.dispatchEvent(new Event('cancel',{cancelable:true})))modal.close?.();return}
  back();
 });
 return ()=>{active=false;void handle.then(h=>h.remove()).catch(()=>{})};
}
export function tap(){if(native)void Haptics.impact({style:ImpactStyle.Light}).catch(()=>{});}

