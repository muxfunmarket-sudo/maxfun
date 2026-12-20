import {randomUUID} from 'node:crypto';
import {z} from 'zod';

export function effectivePriceSql(alias){
 if(!/^[a-z_]+$/.test(alias))throw Error('invalid_product_alias');
 return `COALESCE((SELECT cp.sale_price FROM catalog_promotions cp
  WHERE cp.product_id=${alias}.id AND cp.disabled_at IS NULL AND cp.sale_price<${alias}.price
    AND cp.starts_at<=statement_timestamp() AND cp.ends_at>statement_timestamp()),${alias}.price)`;
}

function offerItem(alias){
 return `jsonb_build_object('id',${alias}.id,'name_uz',${alias}.name_uz,'name_ru',${alias}.name_ru,
  'price',${effectivePriceSql(alias)},'regular_price',${alias}.price,'photo_id',
  CASE WHEN ph.product_id IS NOT NULL THEN ${alias}.id WHEN pg.shared_jpeg_base64 IS NOT NULL THEN pg.id END,
  'has_photo',(ph.product_id IS NOT NULL OR pg.shared_jpeg_base64 IS NOT NULL))`;
}

export async function listPublicOffers(db){
 const {rows:[result]}=await db.query(`WITH promo_rows AS (
  SELECT cp.id,cp.product_id,cp.title,cp.starts_at,cp.ends_at,${offerItem('p')} AS product
  FROM catalog_promotions cp JOIN products p ON p.id=cp.product_id
  LEFT JOIN product_photos ph ON ph.product_id=p.id LEFT JOIN product_groups pg ON pg.id=p.group_id
  WHERE cp.disabled_at IS NULL AND cp.starts_at<=statement_timestamp() AND cp.ends_at>statement_timestamp()
   AND p.available AND NOT p.sample AND p.archived_at IS NULL AND cp.sale_price<p.price
  ORDER BY cp.ends_at,cp.id LIMIT 24
 ), bundle_rows AS (
  SELECT b.id,b.title,b.description,jsonb_agg(${offerItem('p')} ORDER BY bi.position) AS products
  FROM catalog_bundles b JOIN catalog_bundle_items bi ON bi.bundle_id=b.id JOIN products p ON p.id=bi.product_id
  LEFT JOIN product_photos ph ON ph.product_id=p.id LEFT JOIN product_groups pg ON pg.id=p.group_id
  WHERE b.disabled_at IS NULL GROUP BY b.id
  HAVING count(*)>=2 AND bool_and(p.available AND NOT p.sample AND p.archived_at IS NULL)
  ORDER BY b.title,b.id LIMIT 24
 )
 SELECT COALESCE((SELECT jsonb_agg(p ORDER BY p.ends_at,p.id) FROM promo_rows p),'[]') AS promotions,
  COALESCE((SELECT jsonb_agg(b ORDER BY b.title,b.id) FROM bundle_rows b),'[]') AS bundles`);
 return result;
}

const title=z.string().trim().min(1).max(120);
const isoTime=z.iso.datetime({offset:true});
const promotion=z.object({
 kind:z.literal('promotion'),title,product_id:z.uuid(),sale_price:z.number().int().min(1).max(100000000),starts_at:isoTime,ends_at:isoTime,
}).strict();
const bundle=z.object({
 kind:z.literal('bundle'),title,description:z.string().trim().max(300).default(''),
 product_ids:z.array(z.uuid().transform(id=>id.toLowerCase())).min(2).max(8).refine(ids=>new Set(ids).size===ids.length),
}).strict();
const definition=z.discriminatedUnion('kind',[promotion,bundle]);

export function mountPublicCatalogOffers(api,db){
 api.get('/offers',async(req,res)=>{
  res.set('Cache-Control','no-store');
  res.json(await listPublicOffers(db));
 });
}
export function mountStaffCatalogOffers(api,db){
 api.get('/staff/catalog/offers',async(req,res)=>{
  const {rows:[result]}=await db.query(`SELECT
   COALESCE((SELECT jsonb_agg(x ORDER BY x.ends_at DESC,x.id) FROM (
    SELECT cp.id,cp.title,cp.product_id,p.name_uz AS product_name,cp.sale_price,cp.starts_at,cp.ends_at
    FROM catalog_promotions cp JOIN products p ON p.id=cp.product_id
    WHERE cp.disabled_at IS NULL AND cp.ends_at>statement_timestamp() ORDER BY cp.ends_at DESC,cp.id LIMIT 100
   ) x),'[]') AS promotions,
   COALESCE((SELECT jsonb_agg(x ORDER BY x.title,x.id) FROM (
    SELECT id,title,description FROM catalog_bundles WHERE disabled_at IS NULL ORDER BY title,id LIMIT 100
   ) x),'[]') AS bundles`);
  res.json(result);
 });
 api.post('/staff/catalog/offers',async(req,res)=>{
  const v=definition.parse(req.body),id=randomUUID();
  const ids=v.kind==='promotion'?[v.product_id]:v.product_ids;
  const result=await db.transaction(async tx=>{
   const {rows}=await tx.query(`SELECT id,price FROM products
     WHERE id=ANY($1::uuid[]) AND available AND NOT sample AND archived_at IS NULL ORDER BY id FOR UPDATE`,[ids]);
   if(rows.length!==ids.length)return {code:409,error:'product_unavailable'};
   if(v.kind==='promotion'){
    if(Date.parse(v.starts_at)>=Date.parse(v.ends_at)||Date.parse(v.ends_at)<=Date.now())return {code:400,error:'invalid_offer_dates'};
    if(v.sale_price>=rows[0].price)return {code:400,error:'invalid_sale_price'};
    await tx.query('UPDATE catalog_promotions SET disabled_at=now() WHERE product_id=$1 AND disabled_at IS NULL AND ends_at<=statement_timestamp()',[v.product_id]);
    const row=(await tx.query(`INSERT INTO catalog_promotions(id,product_id,title,sale_price,starts_at,ends_at)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(product_id) WHERE disabled_at IS NULL DO NOTHING RETURNING id`,
     [id,v.product_id,v.title,v.sale_price,v.starts_at,v.ends_at])).rows[0];
    if(!row)return {code:409,error:'existing_offer'};
   }else{
    await tx.query('INSERT INTO catalog_bundles(id,title,description) VALUES ($1,$2,$3)',[id,v.title,v.description]);
    await tx.query(`INSERT INTO catalog_bundle_items(bundle_id,product_id,position)
     SELECT $1,v.id,(v.position-1)::smallint FROM unnest($2::uuid[]) WITH ORDINALITY AS v(id,position)`,[id,v.product_ids]);
   }
   return {code:201,id};
  });
  res.status(result.code).json(result.id?{id:result.id}:{error:result.error});
 });
 api.post('/staff/catalog/offers/:kind/:id/disable',async(req,res)=>{
  const kind=z.enum(['promotion','bundle']).parse(req.params.kind);
  const id=z.uuid().parse(req.params.id);
  const row=await db.transaction(async tx=>{
   if(kind==='promotion')await tx.query(`SELECT p.id FROM products p JOIN catalog_promotions cp ON cp.product_id=p.id
     WHERE cp.id=$1 FOR UPDATE OF p`,[id]);
   const table=kind==='promotion'?'catalog_promotions':'catalog_bundles';
   return (await tx.query(`UPDATE ${table} SET disabled_at=now() WHERE id=$1 AND disabled_at IS NULL RETURNING id`,[id])).rows[0];
  });
  res.status(row?200:404).json(row??{error:'unknown_offer'});
 });
}
