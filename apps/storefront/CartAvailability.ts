import {useEffect,useState} from 'react';
import {ProductUnavailableError,request} from './native';
import {readCheckoutQuote,type CheckoutQuote,type OrderLine} from './QuickOrder';

const empty:ReadonlySet<string>=new Set<string>();
type Result={key:string;ids:ReadonlySet<string>;quote?:CheckoutQuote;error?:string};

export function useCartAvailability(active:boolean,items:OrderLine[]){
 const itemsKey=JSON.stringify(items);
 const [version,reload]=useState(0);
 const key=version+':'+itemsKey;
 const [result,setResult]=useState<Result|null>(null);
 function takeError(error:unknown){
  if(error instanceof ProductUnavailableError)setResult({key,ids:new Set(error.ids),error:error.message});
 }
 useEffect(()=>{
  if(!active||itemsKey==='[]')return;
  let current=true;
  const timer=setTimeout(()=>{
   // Only quote goods: private address/GPS and contact are sent with the order, not during typing.
   const lines=JSON.parse(itemsKey);
   void request('checkout/quote',{items:lines}).then(value=>readCheckoutQuote(value,lines))
    .then(quote=>{if(current)setResult({key,ids:empty,quote});},
     error=>{if(current){
      if(error instanceof ProductUnavailableError)takeError(error);
      else setResult({key,ids:empty,error:error instanceof Error?error.message:'quote_unavailable'});
     }});
  },150);
  return()=>{current=false;clearTimeout(timer)};
 },[active,key]);
 const resolved=result?.key===key?result:null;
 return {unavailable:resolved?.ids??empty,quote:resolved?.quote,quoteError:resolved?.error,refreshQuote:()=>reload(n=>n+1),takeError};
}
