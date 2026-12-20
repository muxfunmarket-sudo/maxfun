const pair=/^(-?[0-9]{1,3}(?:\.[0-9]{1,8})?),(-?[0-9]{1,3}(?:\.[0-9]{1,8})?)$/;

export function getStoreLocation(env=process.env){
 const address=String(env.STORE_PUBLIC_ADDRESS||'').trim().slice(0,200);
 const match=pair.exec(String(env.STORE_PUBLIC_COORDINATES||'').trim());
 if(!match||Math.abs(Number(match[1]))>90||Math.abs(Number(match[2]))>180)
  return {address,lat:null,lng:null,mapUrl:null};
 const [lat,lng]=match.slice(1);
 return {address,lat:Number(lat),lng:Number(lng),
  mapUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(lat+','+lng)};
}

export function getStorePhone(env=process.env){
 const phone=String(env.STORE_PHONE||'').trim().replace(/[ ()-]/g,'');
 return /^\+[1-9]\d{7,14}$/.test(phone)?phone:null;
}
