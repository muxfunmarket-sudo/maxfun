import {useEffect,useState} from 'react';
import {request} from './native';

type Point={lat:number;lng:number;updatedAt:string};
const valid=(p?:Point|null):p is Point=>!!p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&
 Number.isFinite(p.lng)&&Math.abs(p.lng)<=180&&typeof p.updatedAt==='string'&&Number.isFinite(Date.parse(p.updatedAt));

export function DeliveryLive({ru,orderId}:{ru:boolean;orderId:string}){
 const [result,setResult]=useState<{id:string;point:Point}|null>(null);
 useEffect(()=>{
  let live=true,revision=0,timer:number|undefined,hideTimer:number|undefined;
  const stop=()=>{revision++;window.clearTimeout(timer);window.clearTimeout(hideTimer);setResult(null);};
  const refresh=async()=>{
   if(!live||document.visibilityState!=='visible')return;
   const seq=++revision;
   try{
    const {location}=await request('orders/'+encodeURIComponent(orderId)+'/driver-location');
    if(!live||seq!==revision)return;
    window.clearTimeout(hideTimer);
    setResult(valid(location)?{id:orderId,point:location}:null);
    if(valid(location))hideTimer=window.setTimeout(()=>setResult(null),24000);
   }catch{if(live&&seq===revision)setResult(null);}
   finally{if(live&&seq===revision&&document.visibilityState==='visible')timer=window.setTimeout(refresh,12000);}
  };
  const visibility=()=>{stop();if(document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',visibility);
  void refresh();
  return ()=>{live=false;window.clearTimeout(timer);window.clearTimeout(hideTimer);document.removeEventListener('visibilitychange',visibility);};
 },[orderId]);
 const point=result?.id===orderId?result.point:null;
 if(!point)return null;
 const time=new Intl.DateTimeFormat(ru?'ru-RU':'uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'short',timeStyle:'short'}).format(new Date(point.updatedAt));
 return <section aria-label={ru?'Геопозиция водителя':'Haydovchi joylashuvi'}>
  <p>{ru?'Последняя геопозиция водителя: ':'Haydovchining oxirgi joylashuvi: '}<time dateTime={point.updatedAt}>{time}</time></p>
  <a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.lat+','+point.lng)}
   target="_blank" rel="noopener noreferrer">{ru?'Открыть в Google Maps':'Google Maps’da ko‘rish'}</a>
 </section>;
}
