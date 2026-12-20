import {useEffect,useRef,useState} from 'react';
import {openTelegramLocationSettings,readLocation,type GeoPoint} from './location';
import {CheckoutChoice} from './CheckoutChoices';
import {ShopIcon} from './CustomerUI';

export type Shipping={mode:'pickup'}|({mode:'delivery';address:string}&Partial<GeoPoint>);
const meetsAccuracy=(point:Partial<GeoPoint>)=>point.lat!=null&&point.lng!=null&&point.accuracy_m!=null&&Number.isFinite(point.accuracy_m)&&point.accuracy_m>=0&&point.accuracy_m<=100;
export type DeliveryOptions={enabled:boolean;fee:number;customer_pays_taxi?:boolean};

export function DeliveryFields({ru,locale,value,options,onChange}:{ru:boolean;locale?:'uz'|'ru'|'en';value:Shipping;options:DeliveryOptions|null;onChange:(value:Shipping)=>void}){
 const t=(u:string,r:string,e:string)=>locale==='en'?e:ru?r:u;
 const requestId=useRef(0);
 const latest=useRef(value);
 const enabled=useRef(!!options?.enabled);
 latest.current=value;
 enabled.current=!!options?.enabled;
 const [gps,setGps]=useState<'idle'|'busy'|'error'|'telegram-denied'>('idle');
 useEffect(()=>()=>{requestId.current++;},[]);
 const choose=(mode:Shipping['mode'])=>{
  if(mode===value.mode)return;
  requestId.current++;
  setGps('idle');
  onChange(mode==='pickup'?{mode}:{mode,address:''});
 };
 const locate=async()=>{
  const id=++requestId.current;
  setGps('busy');
  try{
   const point=await readLocation();
   if(id!==requestId.current||!enabled.current||latest.current.mode!=='delivery')return;
   if(!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180)throw new Error('location_unavailable');
   const accuracy=point.accuracy_m;
   onChange({...latest.current,...point,accuracy_m:accuracy!=null&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=1_000_000?accuracy:undefined});
   setGps('idle');
  }catch(error){
   if(id===requestId.current)setGps(error instanceof Error&&error.message==='telegram_location_denied'?'telegram-denied':'error');
  }
 };
 return <fieldset className="mf-checkout-step delivery-fieldset">
  <legend><span className="mf-step-index">1</span>{t("Buyurtmani olish","Получение заказа","How to receive your order")}</legend>
  <CheckoutChoice group="shippingMode" id="delivery" icon="taxi" title={t("Taxi orqali yetkazish","Доставка на такси","Taxi delivery")}
   detail={!options?t("Mavjudligi tekshirilmoqda.","Проверяем доступность.","Checking availability."):options.enabled?t("Manzilni yozing. Taxi haqini haydovchiga to‘laysiz.","Укажите адрес. Такси оплачивается водителю.","Enter your address. Pay the driver separately."):t("Hozircha mavjud emas.","Пока недоступно.","Not available right now.")}
   checked={value.mode==='delivery'} disabled={!options?.enabled} onSelect={()=>choose('delivery')}/>
  <CheckoutChoice group="shippingMode" id="pickup" icon="shop" title={t("Do‘kondan olib ketish","Самовывоз","Store pickup")}
   detail={t("Oken Market · Yetkazish haqi yo‘q","Oken Market · Без платы за доставку","Oken Market · No delivery fee")}
   checked={value.mode==='pickup'} onSelect={()=>choose('pickup')}/>
  {options?.enabled&&value.mode==='delivery'&&<div className="mf-delivery-address">
   <p className="mf-checkout-info"><ShopIcon name="taxi"/>{t("Do‘kon buyurtmani tasdiqlaydi. Taxi haqini haydovchiga alohida to‘laysiz.","Магазин подтвердит заказ. Такси оплачивается водителю отдельно.","The store confirms your order. Pay the driver separately.")}</p>
   <label>{t("Manzil va mo‘ljal","Адрес и ориентир","Address and landmark")}
    <input value={value.address} maxLength={300} minLength={meetsAccuracy(value)?undefined:5} required={!meetsAccuracy(value)}
     placeholder={t("Mahalla, ko‘cha, uy, mo‘ljal","Махалля, улица, дом, ориентир","Neighborhood, street, number, landmark")}
     onChange={e=>onChange({...value,address:e.target.value})}/>
   </label>
   <small>{t("Manzilni yozing yoki 100 m gacha aniqlikdagi joylashuvni yuboring. Mo‘ljal haydovchiga yordam beradi.","Введите адрес или отправьте местоположение с точностью до 100 м. Ориентир поможет водителю.","Enter an address or share a location accurate to 100 m. A landmark can help the driver.")}</small>
   <div className="mf-gps-actions">
    <button type="button" disabled={gps==='busy'} onClick={()=>void locate()}><ShopIcon name="pin"/>{gps==='busy'?(t("Aniqlanmoqda…","Определяем…","Locating…")):(t("Joylashuvimni belgilash","Указать моё местоположение","Use my location"))}</button>
    {value.lat!=null&&value.lng!=null&&<>
     <span role="status">{meetsAccuracy(value)?t("Joylashuv belgilandi","Местоположение добавлено","Location added"):t("Joylashuv taxminiy. Manzilni ham yozing.","Геолокация приблизительная. Введите также адрес.","Location is approximate. Enter your address too.")}{value.accuracy_m!=null&&' (±'+Math.ceil(value.accuracy_m)+' m)'}</span>
     <button type="button" onClick={()=>{requestId.current++;setGps('idle');onChange({mode:'delivery',address:value.address})}}>{t("Joylashuvni olib tashlash","Убрать местоположение","Remove location")}</button>
    </>}
   </div>
   {gps==='telegram-denied'&&<div className="mf-gps-actions"><p role="status">{t("Telegram joylashuviga ruxsat yo‘q. Manzilni yozishingiz mumkin.","Нет разрешения на геолокацию Telegram. Можно ввести адрес вручную.","Telegram location is not allowed. You can enter your address manually.")}</p><button type="button" onClick={openTelegramLocationSettings}>{t("Telegram sozlamalari","Настройки Telegram","Telegram settings")}</button></div>}
   {gps==='error'&&<p role="status">{t("Joylashuv aniqlanmadi. Manzil va mo‘ljalni yozing.","Не удалось определить местоположение. Введите адрес и ориентир.","Could not get your location. Enter an address and a landmark.")}</p>}
  </div>}
 </fieldset>;
}
