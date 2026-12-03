import {S3Client,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import sharp from 'sharp';
export const maxBytes=1024*1024;
const bucket=process.env.RECEIPT_BUCKET,region=process.env.RECEIPT_REGION;
const mock=process.env.NODE_ENV==='test'&&process.env.RECEIPT_TEST_MEMORY==='1';
const memory=new Map();
const client=bucket&&region?new S3Client({region,endpoint:process.env.RECEIPT_ENDPOINT||undefined,forcePathStyle:!!process.env.RECEIPT_ENDPOINT}):null;
export const configured=Boolean(client||mock);
export async function normalizeReceipt(encoded){
 if(typeof encoded!=='string'||encoded.length>Math.ceil(maxBytes/3)*4||!encoded.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('invalid_receipt');
 const bytes=Buffer.from(encoded,'base64');if(bytes.length>maxBytes)throw Error('receipt_too_large');
 const image=sharp(bytes,{limitInputPixels:8000000,failOn:'warning'});
 const info=await image.metadata();if(!['jpeg','png','webp'].includes(info.format)||info.pages>1)throw Error('invalid_receipt');
 return image.rotate().resize({width:1400,height:1400,fit:'inside',withoutEnlargement:true}).jpeg({quality:80}).toBuffer();
}
export async function saveReceipt(id,bytes){
 if(mock){memory.set(id,bytes);return}
 await client.send(new PutObjectCommand({Bucket:bucket,Key:'receipts/'+id,Body:bytes,ContentType:'image/jpeg',CacheControl:'private, no-store'}));
}
export async function readReceipt(id){
 if(mock)return memory.get(id);
 const result=await client.send(new GetObjectCommand({Bucket:bucket,Key:'receipts/'+id}));
 return Buffer.from(await result.Body.transformToByteArray());
}
