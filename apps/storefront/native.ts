import {Capacitor,CapacitorHttp} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Haptics,ImpactStyle} from '@capacitor/haptics';
import {StatusBar,Style} from '@capacitor/status-bar';
export const native=Capacitor.isNativePlatform();
export async function request(path:string,data?:unknown){
 if(!native){
 const res=await fetch('/api/v1/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'network');
 return result;
 }
 const base=import.meta.env.VITE_API_BASE_URL;
 if(!base||new URL(base).protocol!=='https:')throw Error('https_api_required');
 const response=await CapacitorHttp.request({url:new URL('/api/v1/'+path,base).href,method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},data,disableRedirects:true,connectTimeout:12000,readTimeout:15000});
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

