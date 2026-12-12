import {parse} from 'csv-parse/sync';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import sharp from 'sharp';
import {effectivePriceSql} from './catalog-offers.js';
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
const photoPayload=z.string().min(4).max(400000).regex(/^[A-Za-z0-9+/]+={0,2}$/);
const price=z.number().int().min(1).max(100000000);
const quickProduct=z.object({
 name:safe,price,category:productCategory.default('other'),
 available:z.boolean().default(true),barcode:barcode.optional(),
 image:photoPayload.optional(),
}).strict();
const optionLabel=safe.pipe(z.string().max(50)).refine(value=>/[\p{L}\p{N}]/u.test(value));
const optionSchema=z.object({
 label:optionLabel,price,barcode:barcode.optional(),image:photoPayload.optional()
}).strict();
const appendOptionSchema=optionSchema.extend({original_label:optionLabel.optional()});
const groupSchema=z.object({
 name:safe,category:productCategory.default('other'),image:photoPayload.optional(),
 variants:z.array(optionSchema).min(2).max(8)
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
 const p=(await db.query(`SELECT COALESCE(ph.jpeg_base64,g.shared_jpeg_base64) AS jpeg_base64
 FROM products p LEFT JOIN product_photos ph ON ph.product_id=p.id
 LEFT JOIN product_groups g ON g.id=p.group_id
 WHERE p.id=$1 AND p.archived_at IS NULL
 UNION ALL SELECT g.shared_jpeg_base64 FROM product_groups g
 WHERE g.id=$1 AND g.shared_jpeg_base64 IS NOT NULL
  AND EXISTS(SELECT 1 FROM products p WHERE p.group_id=g.id AND p.archived_at IS NULL)
 LIMIT 1`,[id])).rows[0];
 if(!p?.jpeg_base64)return res.sendStatus(404);
 res.set('Cache-Control','public, max-age=60, must-revalidate');
 res.type('image/jpeg').send(Buffer.from(p.jpeg_base64,'base64'));
 });
}
// A search or barcode match selects the card; it does not remove its other variants.
export async function listPublicProducts(db,{q='',offset=0,category=null,availableOnly=false}={}){
 const {rows}=await db.query(`WITH matching AS (
  SELECT COALESCE(p.group_id,p.id) AS card_id,p.group_id,bool_and(p.sample) AS sample,min(p.sku) AS sku
  FROM products p LEFT JOIN product_groups g ON g.id=p.group_id
  WHERE p.archived_at IS NULL AND (NOT $5::boolean OR (p.available AND NOT p.sample))
    AND ($4::text IS NULL OR p.category=$4 OR ($4='drinks' AND p.category IN ('water','soft-drinks','juices')))
    AND (p.name_uz ILIKE $1 OR p.name_ru ILIKE $1 OR p.sku=$2 OR p.barcode=$6 OR g.name_uz ILIKE $1 OR g.name_ru ILIKE $1
      OR ($2<>'' AND g.id IS NOT NULL AND (catalog_name_key(g.name_uz)=catalog_name_key($2) OR catalog_name_key(g.name_ru)=catalog_name_key($2))))
  GROUP BY 1,2 ORDER BY sample,sku,card_id LIMIT 24 OFFSET $3
 ), details AS (
  SELECT m.card_id,p.id,p.name_uz,p.name_ru,p.sku,${effectivePriceSql('p')} AS price,p.price AS regular_price,p.category,p.sample,p.available,p.group_id,p.variant_label,p.variant_position,
   CASE WHEN ph.product_id IS NOT NULL THEN p.id WHEN g.shared_jpeg_base64 IS NOT NULL THEN g.id END AS photo_id
  FROM matching m JOIN products p ON (m.group_id IS NULL AND p.id=m.card_id) OR p.group_id=m.group_id
  LEFT JOIN product_groups g ON g.id=p.group_id LEFT JOIN product_photos ph ON ph.product_id=p.id
  WHERE p.archived_at IS NULL AND (NOT $5::boolean OR (p.available AND NOT p.sample))
 )
 SELECT m.card_id AS id,r.sku,COALESCE(g.name_uz,r.name_uz) AS name_uz,COALESCE(g.name_ru,r.name_ru) AS name_ru,
  r.price,r.regular_price,r.category,r.sample,r.available,
  CASE WHEN r.available AND NOT r.sample THEN 999 ELSE 0 END AS stock,
  ph.photo_id IS NOT NULL AS has_photo,ph.photo_id,
  CASE WHEN m.group_id IS NULL THEN '[]'::jsonb ELSE (
   SELECT jsonb_agg(jsonb_build_object('id',d.id,'label',d.variant_label,'price',d.price,'regular_price',d.regular_price,'available',d.available AND NOT d.sample,
      'has_photo',d.photo_id IS NOT NULL,'photo_id',d.photo_id) ORDER BY d.variant_position)
   FROM details d WHERE d.card_id=m.card_id
  ) END AS variants
 FROM matching m
 JOIN LATERAL (SELECT * FROM details d WHERE d.card_id=m.card_id
  ORDER BY (d.available AND NOT d.sample) DESC,d.price,d.variant_position LIMIT 1) r ON true
 LEFT JOIN LATERAL (SELECT d.photo_id FROM details d WHERE d.card_id=m.card_id AND d.photo_id IS NOT NULL
  ORDER BY (d.available AND NOT d.sample) DESC,d.variant_position LIMIT 1) ph ON true
 LEFT JOIN product_groups g ON g.id=m.group_id
 ORDER BY m.sample,m.sku,m.card_id`,
 ['%'+q+'%',q,offset,category,availableOnly,q.normalize('NFKC').trim().toUpperCase()]);
 return rows;
}

export async function createCatalogProduct(db,product){
 const options=product.variants;
 if(product.image&&options?.some(option=>option.image))return {code:400,error:'invalid_photo_mode'};
 let sharedPhoto, optionPhotos;
 try{
  sharedPhoto=product.image&&await compressProductPhoto(product.image);
  optionPhotos=[];
  for(const option of options??[])optionPhotos.push(option.image&&await compressProductPhoto(option.image));
 }catch{return {code:400,error:'invalid_photo'}}

 const id=randomUUID();
 try{
  return await db.transaction(async tx=>{
   // Serializes manual base-name and family checks without changing legacy CSV/QA rows.
   await tx.query('SELECT pg_advisory_xact_lock(610045)');
   const exists=(await tx.query(`SELECT 1 FROM products
    WHERE archived_at IS NULL AND group_id IS NULL AND
      (catalog_name_key(name_uz)=catalog_name_key($1) OR catalog_name_key(name_ru)=catalog_name_key($1))
    UNION ALL SELECT 1 FROM product_groups g
    WHERE (catalog_name_key(g.name_uz)=catalog_name_key($1) OR catalog_name_key(g.name_ru)=catalog_name_key($1))
      AND EXISTS(SELECT 1 FROM products p WHERE p.group_id=g.id AND p.archived_at IS NULL)
    LIMIT 1`,[product.name])).rows.length>0;
   if(exists)return {code:409,error:'duplicate_name'};
   if(options)await tx.query('INSERT INTO product_groups(id,name_uz,name_ru,shared_jpeg_base64) VALUES ($1,$2,$2,$3)',[id,product.name,sharedPhoto??null]);
   const items=[];
   for(const [i,option] of (options??[product]).entries()){
    const itemId=options?randomUUID():id;
    const name=options?product.name+' · '+option.label:product.name;
    const row=(await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,available,barcode,group_id,variant_label,variant_position)
     VALUES ($1,$2,$3,$3,$4,0,$5,$6,$7,$8,$9,$10) RETURNING id,sku,available,barcode`,
     [itemId,'MF-'+itemId,name,option.price,product.category,product.available??true,option.barcode??null,
      options?id:null,option.label??null,options?i:null])).rows[0];
    const photo=options?optionPhotos[i]:sharedPhoto;
    if(photo)await tx.query('INSERT INTO product_photos(product_id,jpeg_base64) VALUES ($1,$2)',[itemId,photo]);
    items.push(options?{...row,label:option.label,price:option.price,has_photo:!!(photo||sharedPhoto),photo_id:photo?itemId:sharedPhoto?id:null}:row);
   }
   return {code:201,product:options?{id,name_uz:product.name,name_ru:product.name,category:product.category,variants:items}:items[0]};
  });
 }catch(error){
  if(error.code==='23505'&&error.constraint==='products_active_barcode')return {code:409,error:'duplicate_barcode'};
  if(error.code==='23505'&&error.constraint==='products_group_option_name')return {code:409,error:'duplicate_variant'};
  throw error;
 }
}

async function appendCatalogVariant(db,id,option){
 let photo;
 try{if(option.image)photo=await compressProductPhoto(option.image)}
 catch{return {code:400,error:'invalid_photo'}}
 try{
  return await db.transaction(async tx=>{
   // Serialize with manual creation and family edits; the unique indexes are the final guard.
   await tx.query('SELECT pg_advisory_xact_lock(610045)');
   let group=(await tx.query(
    'SELECT name_uz,name_ru FROM product_groups WHERE id=$1',[id])).rows[0];
   let category,position;
   if(option.original_label){
    if(group)return {code:409,error:'catalog_changed'};
    const original=(await tx.query(`SELECT name_uz,name_ru,category,group_id
     FROM products WHERE id=$1 AND archived_at IS NULL AND NOT sample FOR UPDATE`,[id])).rows[0];
    if(!original)return {code:404,error:'unknown_group'};
    if(original.group_id)return {code:409,error:'catalog_changed'};
    const {rows:[{duplicate}]}=await tx.query('SELECT catalog_option_key($1)=catalog_option_key($2) AS duplicate',[option.original_label,option.label]);
    if(duplicate)return {code:409,error:'duplicate_variant'};
    group=original;
    category=original.category;
    position=1;
    // Keep both the public card ID and original purchasable ID. The original photo
    // stays on that SKU. Past order snapshots, prices, stock, and offers are untouched.
    await tx.query('INSERT INTO product_groups(id,name_uz,name_ru) VALUES ($1,$2,$3)',[id,original.name_uz,original.name_ru]);
    await tx.query(`UPDATE products SET group_id=id,variant_label=$2,variant_position=0,
     name_uz=name_uz||' · '||$2,name_ru=name_ru||' · '||$2 WHERE id=$1`,[id,option.original_label]);
   }else{
    if(!group)return {code:404,error:'unknown_group'};
    const rows=(await tx.query(`SELECT category,sample,variant_position,
     catalog_option_key(variant_label)=catalog_option_key($2) AS duplicate
     FROM products WHERE group_id=$1 AND archived_at IS NULL ORDER BY variant_position`,[id,option.label])).rows;
    const anchor=rows.find(row=>!row.sample);
    if(!anchor)return {code:404,error:'unknown_group'};
    if(rows.some(row=>row.duplicate))return {code:409,error:'duplicate_variant'};
    category=anchor.category;
    const positions=new Set(rows.map(row=>row.variant_position));
    const after=rows.at(-1).variant_position+1;
    position=after<8?after:[0,1,2,3,4,5,6,7].find(i=>!positions.has(i));
    if(position===undefined)return {code:409,error:'variant_limit'};
   }
   const itemId=randomUUID();
   const product=(await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock,category,available,barcode,group_id,variant_label,variant_position)
    VALUES ($1,$2,$3,$4,$5,0,$6,true,$7,$8,$9,$10) RETURNING id,sku,price,category,available,barcode,variant_label AS label`,
    [itemId,'MF-'+itemId,group.name_uz+' · '+option.label,group.name_ru+' · '+option.label,option.price,category,option.barcode??null,id,option.label,position])).rows[0];
   if(photo)await tx.query('INSERT INTO product_photos(product_id,jpeg_base64) VALUES ($1,$2)',[itemId,photo]);
   return {code:201,product};
  });
 }catch(error){
  if(error.code==='23505'&&error.constraint==='products_active_barcode')return {code:409,error:'duplicate_barcode'};
  if(error.code==='23505'&&error.constraint==='products_group_option_name')return {code:409,error:'duplicate_variant'};
  throw error;
 }
}

export function mountCatalog(api,db){
 api.get('/staff/catalog/groups',async(req,res)=>{
  const q=z.string().trim().min(2).max(100).parse(req.query.q);
  const offset=z.coerce.number().int().min(0).max(1000000).parse(req.query.offset||0);
  const pattern='%'+q.replace(/[\\%_]/g,m=>'\\'+m)+'%';
  const {rows}=await db.query(`WITH candidates AS (SELECT g.id,g.name_uz,g.name_ru,opts.labels,
   g.shared_jpeg_base64 IS NOT NULL AS has_shared_photo,
   NULL::text AS barcode,NULL::integer AS price,NULL::text AS sku,opts.code_match
   FROM product_groups g
   JOIN LATERAL (
    SELECT array_agg(p.variant_label ORDER BY p.variant_position) AS labels,
     bool_or(NOT p.sample) AS eligible,bool_or(p.barcode=$3 OR p.sku=$2 OR p.name_uz ILIKE $1 OR p.name_ru ILIKE $1) AS matched,
     bool_or(p.barcode=$3 OR p.sku=$2) AS code_match
    FROM products p WHERE p.group_id=g.id AND p.archived_at IS NULL
   ) opts ON opts.eligible
   WHERE g.name_uz ILIKE $1 OR g.name_ru ILIKE $1 OR opts.matched
   UNION ALL
   SELECT p.id,p.name_uz,p.name_ru,ARRAY[]::text[],false,p.barcode,p.price,p.sku,(p.barcode=$3 OR p.sku=$2)
   FROM products p WHERE p.group_id IS NULL AND p.archived_at IS NULL AND NOT p.sample
    AND (p.name_uz ILIKE $1 OR p.name_ru ILIKE $1 OR p.sku=$2 OR p.barcode=$3)
   )
   SELECT id,name_uz,name_ru,labels,has_shared_photo,barcode,price,sku FROM candidates
   ORDER BY code_match IS TRUE DESC,
    (catalog_name_key(name_uz)=catalog_name_key($2) OR catalog_name_key(name_ru)=catalog_name_key($2)) DESC,name_uz,id LIMIT 12 OFFSET $4`,
   [pattern,q,q.normalize('NFKC').toUpperCase(),offset]);
  res.json(rows);
 });
 api.post('/staff/catalog/groups/:id/variants',async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  const result=await appendCatalogVariant(db,id,appendOptionSchema.parse(req.body));
  res.status(result.code).json(result.product??{error:result.error});
 });
 api.get('/staff/catalog/products',async(req,res)=>{
 const q=z.string().max(100).parse(req.query.q||'');
 const offset=z.coerce.number().int().min(0).max(1000000).parse(req.query.offset||0);
 res.json((await db.query(`SELECT id,name_uz,name_ru,price,available,category,sample,sku,barcode FROM products
 WHERE archived_at IS NULL AND (name_uz ILIKE $1 OR name_ru ILIKE $1 OR sku ILIKE $1 OR barcode=$3) AND (NOT $4::boolean OR (available AND NOT sample)) ORDER BY sample,sku LIMIT 24 OFFSET $2`,['%'+q+'%',offset,q.normalize('NFKC').trim().toUpperCase(),req.query.sellable==='1'])).rows);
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
 // Lock in the same order for all staff updates so moving a family is atomic.
 await tx.query('SELECT pg_advisory_xact_lock(610045)');
 const before=(await tx.query('SELECT price,available,sample,category,group_id FROM products WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[id])).rows[0];
 if(!before)return {code:404,error:'unknown_product'};
 if(before.price!==v.expected_price||before.available!==v.expected_available)return {code:409,error:'catalog_changed'};
 if(before.sample&&v.available&&!v.activate)return {code:400,error:'confirm_offer'};
 const sample=before.sample&&!(v.activate&&v.available);
 await tx.query('UPDATE products SET price=$2,available=$3,category=$4,sample=$5 WHERE id=$1',[id,v.price,v.available,v.category,sample]);
 if(before.group_id&&before.category!==v.category)await tx.query('UPDATE products SET category=$2 WHERE group_id=$1 AND archived_at IS NULL',[before.group_id,v.category]);
 if(jpeg){
 const shared=before.group_id&&(await tx.query(`UPDATE product_groups SET shared_jpeg_base64=$2
  WHERE id=$1 AND shared_jpeg_base64 IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM product_photos WHERE product_id=$3) RETURNING id`,[before.group_id,jpeg,id])).rows.length;
 if(!shared)await tx.query('INSERT INTO product_photos(product_id,jpeg_base64) VALUES ($1,$2) ON CONFLICT(product_id) DO UPDATE SET jpeg_base64=EXCLUDED.jpeg_base64',[id,jpeg]);
 }
 return {code:200,product:{id,price:v.price,available:v.available,category:v.category,sample}};
 });
 res.status(result.code).json(result.product??{error:result.error});
 });
 api.post('/staff/catalog/products',async(req,res)=>{
 const product=(Object.hasOwn(req.body??{},'variants')?groupSchema:quickProduct).parse(req.body);
 const result=await createCatalogProduct(db,product);
 res.status(result.code).json(result.product??{error:result.error});
 });
 api.post('/staff/catalog/import',async(req,res)=>{
 const {csv,confirm}=z.object({csv:z.string().max(500000),confirm:z.boolean()}).strict().parse(req.body);
 let products;try{products=parseCatalog(csv)}catch(e){return res.status(400).json({error:/^invalid_row_\d+$/.test(e.message)?e.message:'invalid_csv'})}
 if(confirm){
 try{await db.transaction(async tx=>{
 await tx.query('SELECT pg_advisory_xact_lock(610045)');
 for(let i=0;i<products.length;i+=100)await tx.query(`INSERT INTO products(id,sku,name_uz,name_ru,price,stock)
 SELECT id,sku,name_uz,name_ru,price,0 FROM jsonb_to_recordset($1::jsonb) AS r(id uuid,sku text,name_uz text,name_ru text,price integer,stock integer)`,[JSON.stringify(products.slice(i,i+100))]);
 })}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate_sku'});throw e}
 }
 res.json({count:products.length,confirmed:confirm});
 });
}
