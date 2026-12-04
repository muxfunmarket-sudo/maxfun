import {useEffect,useState} from 'react';
import {ProductUnavailableError,request} from './native';

type CartLine={id:string,quantity:number};
const empty:ReadonlySet<string>=new Set<string>();

export function useCartAvailability(active:boolean,items:CartLine[]){
 const key=JSON.stringify(items);
 const [result,setResult]=useState<{key:string,ids:ReadonlySet<string>}|null>(null);
 function takeError(error:unknown){
  if(error instanceof ProductUnavailableError)setResult({key,ids:new Set(error.ids)});
 }
 useEffect(()=>{
  if(!active||key==='[]')return;
  let current=true;
  const timer=setTimeout(()=>{
   // This is a read-only quote. Pickup mode isolates product availability from
   // delivery settings and never places or alters an order.
   void request('checkout/quote',{items:JSON.parse(key)}).then(()=>{
    if(current)setResult({key,ids:empty});
   },error=>{
    if(current)takeError(error);
   });
  },150);
  return()=>{current=false;clearTimeout(timer)};
 },[active,key]);
 return {unavailable:result?.key===key?result.ids:empty,takeError};
}
