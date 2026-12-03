import {parse} from 'csv-parse/sync';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
const safe=z.string().trim().min(1).max(160).refine(v=>!/^[-+=@\t\r\n]/.test(v));
const number=z.string().regex(/^\d{1,9}$/).transform(Number);
const row=z.object({sku:safe,name_uz:safe,name_ru:safe,price:number.pipe(z.number().min(1).max(100000000)),stock:number}).strict();
export function parseCatalog(text){
 const table=parse(text,{bom:true,skip_empty_lines:true,columns:false,max_record_size:2048});
 const [header,...rows]=table;
 if(!header||header.join(',')!=='sku,name_uz,name_ru,price,stock'||!rows.length||rows.length>3000)throw Error('header_or_size');
 const seen=new Set();
 return rows.map((values,index)=>{
 const item=row.safeParse(Object.fromEntries(header.map((name,i)=>[name,values[i]])));
 if(values.length!==5||!item.success||seen.has(item.data.sku))throw Error('invalid_row_'+(index+2));
 seen.add(item.data.sku);return {id:randomUUID(),...item.data};
 });
}
export function mountCatalog(api,db){
 api.post('/staff/catalog/import',async(req,res)=>{
 const {csv,confirm}=z.object({csv:z.string().max(500000),confirm:z.boolean()}).strict().parse(req.body);
 let products;try{products=parseCatalog(csv)}catch(e){return res.status(400).json({error:/^invalid_row_\d+$/.test(e.message)?e.message:'invalid_csv'})}
 if(confirm){
 try{await db.transaction(async tx=>{
 for(let i=0;i<products.length;i+=100)await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock)
 SELECT id,sku,name_uz,name_ru,price,stock FROM jsonb_to_recordset($1::jsonb) AS r(id uuid,sku text,name_uz text,name_ru text,price integer,stock integer)`,[JSON.stringify(products.slice(i,i+100))]);
 })}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate_sku'});throw e}
 }
 res.json({count:products.length,confirmed:confirm});
 });
}
