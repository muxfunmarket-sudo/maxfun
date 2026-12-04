import React,{useEffect,useRef,useState} from 'react';

export function normalizeProductCode(raw:string){
 const code=raw.normalize('NFKC').trim().toUpperCase();
 return /^[A-Z0-9][A-Z0-9._-]{0,95}$/.test(code)?code:null;
}

type ScanControls={stop:()=>void};
type Props={ru:boolean;disabled:boolean;onCode:(code:string)=>void};
export function ProductCodeScanner({ru,disabled,onCode}:Props){
 const t=(u:string,r:string)=>ru?r:u;
 const [active,A]=useState(false),[reading,R]=useState(false),[error,E]=useState('');
 const video=useRef<HTMLVideoElement>(null),attempt=useRef(0),scan=useRef<ScanControls|null>(null),stream=useRef<MediaStream|null>(null);
 const onCodeRef=useRef(onCode);
 onCodeRef.current=onCode;
 const stop=()=>{
  attempt.current++;
  scan.current?.stop();scan.current=null;
  stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;
 };
 useEffect(()=>()=>stop(),[]);
 useEffect(()=>{if(disabled)A(false)},[disabled]);
 function accept(raw:string){
  const code=normalizeProductCode(raw);
  if(!code){E(t('QR mahsulot kodi emas. Raqam yoki harflardan iborat kodni qo‘lda kiriting.','Этот QR не содержит код товара. Введите код из букв или цифр вручную.'));return}
  E('');onCodeRef.current(code);
 }
 useEffect(()=>{
  if(!active)return;
  const id=++attempt.current;
  const fallBack=t('Kamera ochilmadi. Ruxsatni tekshiring, rasm tanlang yoki kodni qo‘lda yozing.','Камера не открылась. Проверьте разрешение, выберите фото или введите код вручную.');
  const timer=window.setTimeout(()=>{
   if(attempt.current!==id)return;
   A(false);E(t('Skaner to‘xtadi. Yana urinib ko‘ring yoki kodni qo‘lda yozing.','Сканирование остановлено. Повторите попытку или введите код вручную.'));
  },45_000);
  void (async()=>{
   if(!video.current||!navigator.mediaDevices?.getUserMedia)throw Error('camera_unavailable');
   const {BrowserMultiFormatReader}=await import('@zxing/browser');
   if(attempt.current!==id)return;
   const local=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
   if(attempt.current!==id||!video.current){local.getTracks().forEach(track=>track.stop());return}
   stream.current=local;
   const reader=new BrowserMultiFormatReader();
   const control=await reader.decodeFromStream(local,video.current,(result)=>{
    if(!result||attempt.current!==id)return;
    stop();A(false);accept(result.getText());
   });
   if(attempt.current!==id)control.stop();
   else scan.current=control;
  })().catch(()=>{if(attempt.current===id){A(false);E(fallBack)}});
  return ()=>{window.clearTimeout(timer);stop()};
 },[active,ru]);

 async function fromFile(f?:File){
  if(!f||reading)return;
  E('');A(false);
  if(f.size>15*1024*1024){E(t('Rasm 15 MB dan kichik bo‘lishi kerak.','Изображение должно быть меньше 15 МБ.'));return}
  const id=++attempt.current,u=URL.createObjectURL(f);
  R(true);
  try{
   const {BrowserMultiFormatReader}=await import('@zxing/browser');
   const result=await new BrowserMultiFormatReader().decodeFromImageUrl(u);
   if(attempt.current===id)accept(result.getText());
  }catch{if(attempt.current===id)E(t('Rasmda o‘qiladigan kod topilmadi.','На изображении не найден читаемый код.'))}
  finally{URL.revokeObjectURL(u);R(false)}
 }
 return <section aria-label={t('Mahsulot kodini o‘qish','Считывание кода товара')}>
  <button type="button" disabled={disabled||reading} onClick={()=>{E('');A(!active)}}>{active?t('Skanerni yopish','Закрыть сканер'):t('QR yoki shtrix-kodni skanerlash','Сканировать QR или штрихкод')}</button>
  {active&&<div><p>{t('Shtrix-kod yoki QR kodini kameraga qarating.','Наведите камеру на штрихкод или QR-код.')}</p><video ref={video} muted autoPlay playsInline width={280} height={210} aria-label={t('Skaner kamerasi','Камера сканера')}/></div>}
  <label>{t('Kodni rasmdan o‘qish','Считать код с изображения')}<input type="file" accept="image/*" disabled={disabled||active||reading} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void fromFile(file)}}/></label>
  {reading&&<p role="status">{t('Kod o‘qilmoqda…','Считывание кода…')}</p>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
