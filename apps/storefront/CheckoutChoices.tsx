import {ShopIcon,translate,type CustomerLocale} from './CustomerUI';

type ChoiceIcon='shop'|'taxi'|'cash'|'card';
export function CheckoutChoice({group,id,title,detail,icon,checked,disabled=false,onSelect}:{
 group:string;id:string;title:string;detail:string;icon:ChoiceIcon;checked:boolean;disabled?:boolean;onSelect:()=>void
}){
 return <label className="mf-choice" data-selected={checked} data-unavailable={disabled}>
  <span className="mf-choice-icon"><ShopIcon name={icon}/></span>
  <span className="mf-choice-copy"><strong>{title}</strong><small id={group+'-'+id+'-detail'}>{detail}</small></span>
  <input type="radio" name={group} value={id} aria-label={title} aria-describedby={group+'-'+id+'-detail'} checked={checked} disabled={disabled} onChange={onSelect}/>
 </label>;
}
export type PaymentChoices={click:boolean;click_reason?:'not_configured'|'telegram_required'|null};
export function CheckoutPayment({locale,delivery,choices,value,onChange}:{
 locale:CustomerLocale;delivery:boolean;choices:PaymentChoices|null;value:string;onChange:(value:string)=>void
}){
 const t=(uz:string,ru:string,en:string)=>translate(locale,uz,ru,en);
 const clickDetail=choices?.click
  ?t('Rekvizit va aniq summa do‘kon tasdiqlagach chiqadi.','Реквизиты и точная сумма после подтверждения магазина.','Get transfer instructions after the store confirms your total.')
  :choices?.click_reason==='telegram_required'
  ?t('Tanlash uchun Telegram bot orqali do‘konni oching.','Чтобы выбрать, откройте магазин через Telegram-бот.','Open the store through the Telegram bot to use this method.')
  :choices?t('Hozircha mavjud emas. Naqd to‘lovni tanlashingiz mumkin.','Пока недоступно. Можно оплатить наличными.','Not available yet. You can pay in cash.')
  :t('Mavjudligi tekshirilmoqda.','Проверяем доступность.','Checking availability.');
 if(!choices?.click)return <div className="mf-only-payment"><span className="mf-choice-icon"><ShopIcon name="cash"/></span>
  <div><strong>{t('Olganda naqd to‘lash','Наличными при получении','Cash on receipt')}</strong>
  {choices?.click_reason==='telegram_required'&&<small>{t('CLICK uchun do‘konni Telegram botidan oching.','Для CLICK откройте магазин через Telegram-бота.','Open the store through the Telegram bot to use CLICK.')}</small>}</div>
 </div>;
 return <fieldset className="mf-checkout-step">
  <legend><span className="mf-step-index">3</span>{t('To‘lov usuli','Способ оплаты','Payment method')}</legend>
  <CheckoutChoice group="paymentMethod" id="cash" icon="cash" title={t('Olganda naqd to‘lash','Наличными при получении','Cash on receipt')}
   detail={delivery?t('Mahsulot puli va taxi haqi alohida.','Товары и такси оплачиваются отдельно.','Goods and taxi fare are paid separately.'):t('Mahsulotni olganda do‘konda to‘laysiz.','Оплатите в магазине при получении.','Pay at the store when you collect.')}
   checked={value==='cash'} onSelect={()=>onChange('cash')}/>
  <CheckoutChoice group="paymentMethod" id="click" icon="card" title={t('CLICK orqali o‘tkazma','Перевод через CLICK','Transfer via CLICK')}
   detail={clickDetail} checked={value==='click'} disabled={!choices?.click} onSelect={()=>onChange('click')}/>
 </fieldset>;
}
