import {Capacitor,CapacitorHttp,registerPlugin} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Haptics,ImpactStyle} from '@capacitor/haptics';
import {StatusBar,Style} from '@capacitor/status-bar';
export const native=Capacitor.getPlatform()==='android';
export const device=registerPlugin<{
 loadSession():Promise<{token?:string}>;
 saveSession(options:{token:string}):Promise<void>;
 clearSession():Promise<void>;
 openTelegram(options:{url:string}):Promise<void>;
 openApkUpdate(options:{url:string}):Promise<void>;
 getForegroundLocation():Promise<{lat:number;lng:number}>;
 getSignerFingerprint():Promise<{sha256?:string}>;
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

export async function request(path:string,data?:unknown){
 if(!native){
 const res=await fetch('/api/v1/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'network');
 return result;
 }
 const base=import.meta.env.VITE_API_BASE_URL;
 if(!base||new URL(base).protocol!=='https:')throw Error('https_api_required');
 const headers:Record<string,string>={};
 if(data!==undefined)headers['Content-Type']='application/json';
 if(nativeToken)headers.Authorization='Bearer '+nativeToken;
 const response=await CapacitorHttp.request({url:new URL('/api/v1/'+path,base).href,method:data===undefined?'GET':'POST',headers,data,disableRedirects:true,connectTimeout:12000,readTimeout:15000});
 if(response.status<200||response.status>=300)throw Error(response.data?.error||'network');
 return response.data;
}
export function initNative(back:()=>void){
 if(!native)return;
 void StatusBar.setStyle({style:Style.Light}).catch(()=>{});
 const handle=App.addListener('backButton',back);
 return ()=>{void handle.then(h=>h.remove())};
}
export function tap(){if(native)void Haptics.impact({style:ImpactStyle.Light}).catch(()=>{});}

