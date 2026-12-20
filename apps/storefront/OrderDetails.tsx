import {translate,type CustomerLocale} from './CustomerUI';

export type ReceiptLine={id:string;name:string;quantity:number;price:number};

export function OrderDetails({locale,items,created,method,delivery,disabled,add,money}:{
 locale:CustomerLocale;items:ReceiptLine[];created?:string;method?:string;delivery:boolean;
 disabled:boolean;add:(items:ReceiptLine[])=>void;money:(n:number)=>string
}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const date=created?new Date(created):null;
 const parts=date&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tashkent',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(date):[];
 const value=(kind:string)=>parts.find(part=>part.type===kind)?.value;
 const stamp=parts.length?`${value('day')}.${value('month')}.${value('year')} · ${value('hour')}:${value('minute')}`:null;
 const count=items.reduce((sum,line)=>sum+line.quantity,0);
 return <div className="mf-receipt">
  <div className="mf-receipt-meta">
   {stamp&&<time dateTime={created}>{stamp}</time>}
   <span>{delivery?t('Taxi','Такси','Taxi'):t('Do‘kondan olish','Самовывоз','Pickup')} · {method==='click'?'CLICK':t('Naqd','Наличные','Cash')}</span>
  </div>
  <details>
   <summary>{t('Mahsulotlar','Товары','Items')} · {count}</summary>
   <ul>{items.map(line=><li key={line.id}>
    <div><b>{line.name}</b><small>{line.quantity} × {money(line.price)}</small></div>
    <strong>{money(line.quantity*line.price)}</strong>
   </li>)}</ul>
   <button type="button" className="mf-quiet" disabled={disabled} onClick={()=>add(items)}>
    {t('Yana savatga qo‘shish','Снова в корзину','Add to cart again')}
   </button>
   <small>{t('Savatda hozirgi narxlarni tekshiring.','Проверьте текущие цены в корзине.','Check current prices in your cart.')}</small>
  </details>
 </div>;
}
