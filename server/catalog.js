import {parse} from 'csv-parse/sync';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import sharp from 'sharp';
const safe=z.string().trim().min(1).max(160).refine(v=>!/^[-+=@\t\r\n]/.test(v));
const number=z.string().regex(/^\d{1,9}$/).transform(Number);
const row=z.object({sku:safe,name_uz:safe,name_ru:safe,price:number.pipe(z.number().min(1).max(100000000)),stock:number}).strict();
export function parseCatalog(text){
 const table=parse(text,{bom:true,skip_empty_lines:true,columns:false,max_record_size:2048});
 const [header,...rows]=table;
 if(!header||!['sku,name_uz,name_ru,price','sku,name_uz,name_ru,price,stock'].includes(header.join(','))||!rows.length||rows.length>3000)throw Error('header_or_size');
 const seen=new Set();
 return rows.map((values,index)=>{
 const item=row.safeParse(Object.fromEntries(header.map((name,i)=>[name,values[i]]).concat(header.length===4?[['stock','0']]:[])));
 if(values.length!==header.length||!item.success||seen.has(item.data.sku))throw Error('invalid_row_'+(index+2));
 seen.add(item.data.sku);return {id:randomUUID(),...item.data};
 });
}
export const productCategory=z.enum(['water','soft-drinks','meat','oils','chocolate','other','juices','dairy','bakery','pantry','snacks','tea','household','fresh']);
const barcode=z.string().max(160)
 .transform(value=>value.normalize('NFKC').trim().toUpperCase())
 .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9._-]{0,95}$/));
const quickProduct=z.object({
 name:safe,price:z.number().int().min(1).max(100000000),category:productCategory.default('other'),
 available:z.boolean().default(true),barcode:barcode.optional(),
 image:z.string().min(4).max(400000).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
}).strict();
async function compressProductPhoto(encoded){
 const image=sharp(Buffer.from(encoded,'base64'),{limitInputPixels:8000000,failOn:'warning'});
 const meta=await image.metadata();
 if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error('invalid_photo');
 for(const [size,quality] of [[900,76],[640,67],[480,58]]){
 const jpeg=await image.clone().rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true})
  .flatten({background:'#ffffff'}).jpeg({quality}).toBuffer();
 const result=jpeg.toString('base64');
 if(result.length<=120000)return result;
 }
 throw Error('invalid_photo');
}
export function mountPublicProductPhotos(api,db){
 api.get('/products/:id/photo',async(req,res)=>{
 const {success,data:id}=z.uuid().safeParse(req.params.id);
 if(!success)return res.sendStatus(404);
 const p=(await db.query('SELECT ph.jpeg_base64 FROM product_photos ph JOIN products p ON p.id=ph.product_id WHERE ph.product_id=$1 AND p.archived_at IS NULL',[id])).rows[0];
 if(!p)return res.sendStatus(404);
 res.set('Cache-Control','public, max-age=60, must-revalidate');
 res.type('image/jpeg').send(Buffer.from(p.jpeg_base64,'base64'));
 });
}
export function mountCatalog(api,db){
 api.get('/staff/catalog/products',async(req,res)=>{
 const q=z.string().max(100).parse(req.query.q||'');
 const offset=z.coerce.number().int().min(0).max(1000000).parse(req.query.offset||0);
 res.json((await db.query(`SELECT id,name_uz,name_ru,price,available,category,sample,sku,barcode FROM products
 WHERE archived_at IS NULL AND (name_uz ILIKE $1 OR name_ru ILIKE $1 OR sku ILIKE $1 OR barcode=$3) ORDER BY sample,sku LIMIT 24 OFFSET $2`,['%'+q+'%',offset,q.normalize('NFKC').trim().toUpperCase()])).rows);
 });
 api.post('/staff/catalog/products/:id/update',async(req,res)=>{
 const id=z.uuid().parse(req.params.id);
 const v=z.object({
 price:z.number().int().min(1).max(100000000),available:z.boolean(),
 expected_price:z.number().int().min(1),expected_available:z.boolean(),category:productCategory,activate:z.boolean().optional(),
 image:z.string().min(4).max(400000).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional()
 }).strict().parse(req.body);
 let jpeg;
 if(v.image){
 try{jpeg=await compressProductPhoto(v.image)}catch{return res.status(400).json({error:'invalid_photo'})}
 }
 const result=await db.transaction(async tx=>{
 const before=(await tx.query('SELECT price,available,sample FROM products WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[id])).rows[0];
 if(!before)return {code:404,error:'unknown_product'};
 if(before.price!==v.expected_price||before.available!==v.expected_available)return {code:409,error:'catalog_changed'};
 if(before.sample&&v.available&&!v.activate)return {code:400,error:'confirm_offer'};
 const sample=before.sample&&!(v.activate&&v.available);
 await tx.query('UPDATE products SET price=$2,available=$3,category=$4,sample=$5 WHERE id=$1',[id,v.price,v.available,v.category,sample]);
 if(jpeg)await tx.query('INSERT INTO product_photos(product_id,jpeg_base64) VALUES ($1,$2) ON CONFLICT(product_id) DO UPDATE SET jpeg_base64=EXCLUDED.jpeg_base64',[id,jpeg]);
 return {code:200,product:{id,price:v.price,available:v.available,category:v.category,sample}};
 });
 res.status(result.code).json(result.product??{error:result.error});
 });
 api.post('/staff/catalog/products',async(req,res)=>{
 const product=quickProduct.parse(req.body);
 let photo;
 if(product.image){
 try{photo=await compressProductPhoto(product.image)}catch{return res.status(400).json({error:'invalid_photo'})}
 }
 const id=randomUUID(),sku='MF-'+id;
 const created=await db.transaction(async tx=>{
 const row=(await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,available,barcode)
 VALUES ($1,$2,$3,$3,$4,0,$5,$6,$7)
 ON CONFLICT(barcode) WHERE archived_at IS NULL AND barcode IS NOT NULL DO NOTHING
 RETURNING id,sku,available,barcode`,[id,sku,product.name,product.price,product.category,product.available,product.barcode??null])).rows[0];
 if(row&&photo)await tx.query('INSERT INTO product_photos(product_id,jpeg_base64) VALUES ($1,$2)',[row.id,photo]);
 return row;
 });
 if(!created)return res.status(409).json({error:'duplicate_barcode'});
 res.status(201).json(created);
 });
 api.post('/staff/catalog/import',async(req,res)=>{
 const {csv,confirm}=z.object({csv:z.string().max(500000),confirm:z.boolean()}).strict().parse(req.body);
 let products;try{products=parseCatalog(csv)}catch(e){return res.status(400).json({error:/^invalid_row_\d+$/.test(e.message)?e.message:'invalid_csv'})}
 if(confirm){
 try{await db.transaction(async tx=>{
 for(let i=0;i<products.length;i+=100)await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock)
 SELECT id,sku,name_uz,name_ru,price,0 FROM jsonb_to_recordset($1::jsonb) AS r(id uuid,sku text,name_uz text,name_ru text,price integer,stock integer)`,[JSON.stringify(products.slice(i,i+100))]);
 })}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate_sku'});throw e}
 }
 res.json({count:products.length,confirmed:confirm});
 });
}
