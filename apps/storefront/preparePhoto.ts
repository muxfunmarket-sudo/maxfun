export async function preparePhoto(file:File){
 if(file.size>15*1024*1024)throw Error('photo_size');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const scale=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('photo_invalid');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.82,.68,.53]){
   const jpeg=canvas.toDataURL('image/jpeg',quality);
   if(jpeg.length<=400000)return jpeg;
  }
  throw Error('photo_size');
 }finally{URL.revokeObjectURL(url)}
}
