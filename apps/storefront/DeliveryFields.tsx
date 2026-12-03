import {useEffect,useRef,useState} from 'react';
import {device,native} from './native';

export type Shipping={mode:'pickup'}|{mode:'delivery';address:string;lat?:number;lng?:number};
export type DeliveryOptions={enabled:boolean;fee:number};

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

export function DeliveryFields({ru,value,options,onChange}:{ru:boolean;value:Shipping;options:DeliveryOptions;onChange:(value:Shipping)=>void}){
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
 const fee=new Intl.NumberFormat(ru?'ru-RU':'uz-UZ').format(options.fee)+(ru?' сум':' so‘m');
 return <fieldset className="delivery-fieldset">
  <legend>{ru?'Получение заказа':'Buyurtmani olish'}</legend>
  <label className="check-line"><input type="radio" name="shippingMode" value="pickup" checked={!options.enabled||value.mode==='pickup'} onChange={()=>choose('pickup')}/> {ru?'Самовывоз (бесплатно)':'Do‘kondan olib ketish (bepul)'}</label>
  {options.enabled&&<label className="check-line"><input type="radio" name="shippingMode" value="delivery" checked={value.mode==='delivery'} onChange={()=>choose('delivery')}/> {ru?'Доставка: ':'Yetkazib berish: '}{fee}</label>}
  {options.enabled&&value.mode==='delivery'&&<>
   <label>{ru?'Адрес и ориентир':'Manzil va mo‘ljal'}
    <input value={value.address} maxLength={300} required={value.lat==null||value.lng==null}
     placeholder={ru?'Махалля, улица, дом, ориентир':'Mahalla, ko‘cha, uy, mo‘ljal'}
     onChange={e=>onChange({...value,address:e.target.value})}/>
   </label>
   <small>{ru?'Введите адрес или укажите примерное местоположение. Ориентир поможет водителю.':'Manzil yozing yoki taxminiy joylashuvni belgilang. Mo‘ljal haydovchiga yordam beradi.'}</small>
   <div>
    <button type="button" disabled={gps==='busy'} onClick={()=>void locate()}>{gps==='busy'?(ru?'Определяем…':'Aniqlanmoqda…'):(ru?'Указать моё местоположение':'Joylashuvimni belgilash')}</button>
    {value.lat!=null&&value.lng!=null&&<>
     <span role="status">{ru?'Местоположение добавлено':'Joylashuv belgilandi'}</span>
     <button type="button" onClick={()=>{requestId.current++;setGps('idle');onChange({mode:'delivery',address:value.address})}}>{ru?'Убрать местоположение':'Joylashuvni olib tashlash'}</button>
    </>}
   </div>
   {gps==='error'&&<p role="status">{ru?'Не удалось определить местоположение. Введите адрес и ориентир.':'Joylashuv aniqlanmadi. Manzil va mo‘ljalni yozing.'}</p>}
  </>}
 </fieldset>;
}
