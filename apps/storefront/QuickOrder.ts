import type {Shipping} from './DeliveryFields';

export type OrderLine={id:string;quantity:number};
export type QuickOrderPayload={items:OrderLine[];total:number;name:string;phone:string;payment_method:'cash'|'click';shipping:Shipping};
export type PendingQuickOrder=QuickOrderPayload&{key:string};
export type CheckoutQuote={total:number;lines:{id:string;quantity:number;price:number}[]};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const pendingKey='maxfun.pendingCheckout.v1';

export function normalizeCheckoutPhone(value:string){
 const compact=value.trim().replace(/[ ()-]/g,'');
 if(/^\d{9}$/.test(compact))return '+998'+compact;
 if(/^998\d{9}$/.test(compact))return '+'+compact;
 return /^\+998\d{9}$/.test(compact)?compact:null;
}

export function readCheckoutQuote(result:unknown,items:OrderLine[]):CheckoutQuote{
 const q=result as CheckoutQuote|null;
 if(!q||!Number.isSafeInteger(q.total)||q.total<0||!Array.isArray(q.lines)||q.lines.length!==items.length)throw Error('quote_unavailable');
 const list=new Map(items.map(item=>[item.id,item.quantity]));
 let sum=0;
 for(const line of q.lines){
  if(!line||list.get(line.id)!==line.quantity||!Number.isSafeInteger(line.price)||line.price<0)throw Error('quote_unavailable');
  list.delete(line.id);
  sum+=line.price*line.quantity;
 }
 if(list.size||q.total!==sum)throw Error('quote_unavailable');
 return q;
}

export function confirmedOrder(result:unknown,expectedTotal:number):{id:string;total:number;status:string}{
 const order=result as {id?:unknown;total?:unknown;status?:unknown}|null;
 if(!order||typeof order.id!=='string'||!uuid.test(order.id)||order.total!==expectedTotal||
  typeof order.status!=='string'||!['new','accepted','ready','collected','cancelled'].includes(order.status))throw Error('order_unconfirmed');
 return {id:order.id,total:expectedTotal,status:order.status};
}

export function restorePendingQuickOrder():PendingQuickOrder|null{
 try{
  const legacyRaw=localStorage.getItem('checkoutKey');
  const current=sessionStorage.getItem(pendingKey);
  let data=JSON.parse(current||'null') as PendingQuickOrder|null;
  if(!current&&legacyRaw){
   const legacy=JSON.parse(legacyRaw);
   if(typeof legacy?.payload==='string')data={...JSON.parse(legacy.payload),key:legacy.key};
  }
  // The server revalidates any restored request. These checks only keep the form renderable.
  if(!data||typeof data.key!=='string'||!uuid.test(data.key)||typeof data.name!=='string'||
     typeof data.phone!=='string'||normalizeCheckoutPhone(data.phone)!==data.phone||
     !Number.isSafeInteger(data.total)||data.total<0||!Array.isArray(data.items)||!data.items.length||data.items.length>100||
     !data.items.every(item=>item&&typeof item.id==='string'&&uuid.test(item.id)&&Number.isInteger(item.quantity)&&item.quantity>0&&item.quantity<=999)||
     !['cash','click'].includes(data.payment_method)||!data.shipping||
     !(data.shipping.mode==='pickup'||data.shipping.mode==='delivery'&&typeof data.shipping.address==='string'))return null;
  if(!current)rememberPendingQuickOrder(data);
  return data;
 }catch{return null}finally{try{localStorage.removeItem('checkoutKey')}catch{}}
}

export function rememberPendingQuickOrder(pending:PendingQuickOrder|null){
 // Save an in-flight request for page reloads inside this tab; never persist PII in localStorage.
 try{if(pending)sessionStorage.setItem(pendingKey,JSON.stringify(pending));else sessionStorage.removeItem(pendingKey)}catch{}
}

// Only server decisions that follow idempotency replay can prove this request made no order.
export const definitelyRejectedOrder=(code:string)=>['price_changed','product_unavailable','delivery_unavailable','address_required','click_unavailable','click_total_limit','open_order_limit','invalid'].includes(code);
