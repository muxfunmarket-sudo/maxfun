import {useEffect,useRef,useState} from 'react';
import {device,native} from './native';

export type Shipping={mode:'pickup'}|{mode:'delivery';address:string;lat?:number;lng?:number};
export type DeliveryOptions={enabled:boolean;fee:number;customer_pays_taxi?:boolean};

function readLocation():Promise<{lat:number;lng:number}> {
 if(native)return device.getForegroundLocation();
 return new Promise((resolve,reject)=>{
  if(!window.isSecureContext||!navigator.geolocation){reject(new Error('location_unavailable'));return;}
  navigator.geolocation.getCurrentPosition(
   ({coords})=>resolve({lat:coords.latitude,lng:coords.longitude}),reject,
   {enableHighAccuracy:false,maximumAge:0,timeout:10000},
  );
 });
}

export function DeliveryFields({ru,locale,value,options,onChange}:{ru:boolean;locale?:'uz'|'ru'|'en';value:Shipping;options:DeliveryOptions;onChange:(value:Shipping)=>void}){
 const t=(u:string,r:string,e:string)=>locale==='en'?e:ru?r:u;
 const requestId=useRef(0);
 const latest=useRef(value);
 const enabled=useRef(options.enabled);
 latest.current=value;
 enabled.current=options.enabled;
 const [gps,setGps]=useState<'idle'|'busy'|'error'>('idle');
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
   onChange({...latest.current,...point});
   setGps('idle');
  }catch{
   if(id===requestId.current)setGps('error');
  }
 };
 return <fieldset className="delivery-fieldset">
  <legend>{t("Buyurtmani olish","Получение заказа","How to receive your order")}</legend>
  <label className="check-line"><input type="radio" name="shippingMode" value="pickup" checked={!options.enabled||value.mode==='pickup'} onChange={()=>choose('pickup')}/> {t("Do‘kondan olib ketish (bepul)","Самовывоз (бесплатно)","Store pickup (free)")}</label>
  {options.enabled&&<label className="check-line"><input type="radio" name="shippingMode" value="delivery" checked={value.mode==='delivery'} onChange={()=>choose('delivery')}/> {t("Taxi orqali yetkazish","Доставка на такси","Taxi delivery")}</label>}
  {options.enabled&&value.mode==='delivery'&&<>
   <small>{t("Taxi haqini haydovchiga alohida to‘laysiz. Narxi buyurtma jami summasiga kirmaydi va oldindan aniq emas.","Оплата такси водителю отдельно. Цена поездки не входит в сумму заказа и заранее не известна.","Pay the driver separately. The fare is not included and is not known in advance.")}</small>
   <label>{t("Manzil va mo‘ljal","Адрес и ориентир","Address and landmark")}
    <input value={value.address} maxLength={300} required={value.lat==null||value.lng==null}
     placeholder={t("Mahalla, ko‘cha, uy, mo‘ljal","Махалля, улица, дом, ориентир","Neighborhood, street, number, landmark")}
     onChange={e=>onChange({...value,address:e.target.value})}/>
   </label>
   <small>{t("Manzil yozing yoki taxminiy joylashuvni belgilang. Mo‘ljal haydovchiga yordam beradi.","Введите адрес или укажите примерное местоположение. Ориентир поможет водителю.","Enter an address or share approximate location. A landmark can help the driver.")}</small>
   <div>
    <button type="button" disabled={gps==='busy'} onClick={()=>void locate()}>{gps==='busy'?(t("Aniqlanmoqda…","Определяем…","Locating…")):(t("Joylashuvimni belgilash","Указать моё местоположение","Use my location"))}</button>
    {value.lat!=null&&value.lng!=null&&<>
     <span role="status">{t("Joylashuv belgilandi","Местоположение добавлено","Location added")}</span>
     <button type="button" onClick={()=>{requestId.current++;setGps('idle');onChange({mode:'delivery',address:value.address})}}>{t("Joylashuvni olib tashlash","Убрать местоположение","Remove location")}</button>
    </>}
   </div>
   {gps==='error'&&<p role="status">{t("Joylashuv aniqlanmadi. Manzil va mo‘ljalni yozing.","Не удалось определить местоположение. Введите адрес и ориентир.","Could not get your location. Enter an address and a landmark.")}</p>}
  </>}
 </fieldset>;
}
