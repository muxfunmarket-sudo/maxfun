import {randomBytes,randomInt,createHash} from 'node:crypto';
import {z} from 'zod';
import {getTelegramCustomerProfile,telegramDisplayName} from './telegram-profile.js';

const digest=s=>createHash('sha256').update(s).digest('hex');
const codeSchema=z.string().regex(/^[A-Za-z0-9_-]{32}$/);
const proofSchema=z.string().regex(/^[a-f0-9]{64}$/);

export function ownPhone(sender,contact){
 if(sender==null||contact?.user_id!==sender)return null;
 const digits=String(contact.phone_number||'').replace(/[+ ()-]/g,'');
 return /^[1-9][0-9]{7,14}$/.test(digits)?'+'+digits:null;
}
export async function startAndroidLink(db){
 const code=randomBytes(24).toString('base64url'),proof=randomBytes(32).toString('hex');
 const confirmation=String(randomInt(100000,1000000));
 await db.transaction(async tx=>{
  await tx.query('DELETE FROM android_links WHERE expires<=now()');
  await tx.query('INSERT INTO android_links(code,proof_hash,confirmation) VALUES ($1,$2,$3)',[code,digest(proof),confirmation]);
 });
 return {code,proof,confirmation};
}
export async function bindAndroidLink(db,code,id){
 if(!codeSchema.safeParse(code).success)return null;
 return (await db.query(`UPDATE android_links SET telegram_id=$2
 WHERE code=$1 AND expires>now() AND NOT approved AND (telegram_id IS NULL OR telegram_id=$2)
 RETURNING code,confirmation`,[code,id])).rows[0]??null;
}
export async function approveAndroidLink(db,code,id){
 return (await db.query(`UPDATE android_links l SET approved=true FROM telegram_customers c
 WHERE l.code=$1 AND l.telegram_id=$2 AND l.expires>now() AND c.id=l.telegram_id AND c.phone IS NOT NULL RETURNING l.code`,[code,id])).rows.length>0;
}
export async function consumeAndroidLink(db,code,proof){
 return db.transaction(async tx=>{
  const link=(await tx.query(`SELECT l.approved,l.telegram_id,c.phone,c.telegram_first_name,c.telegram_last_name FROM android_links l LEFT JOIN telegram_customers c ON c.id=l.telegram_id
   WHERE l.code=$1 AND l.proof_hash=$2 AND l.expires>now() FOR UPDATE OF l`,[code,digest(proof)])).rows[0];
  if(!link)return {status:'expired'};
  if(!link.approved||!link.phone)return {status:'waiting'};
  const token=randomBytes(32).toString('hex');
  await tx.query("INSERT INTO sessions(digest,staff,expires,telegram_id,android_client) VALUES ($1,false,now()+ interval '7 days',$2,true)",[digest(token),link.telegram_id]);
  await tx.query('DELETE FROM android_links WHERE code=$1',[code]);
  return {status:'linked',token,phone:link.phone,display_name:telegramDisplayName(link)};
 });
}
export function mountAndroidLink(api,db){
 let starts=0;
 setInterval(()=>{starts=0},60000).unref();
 api.post('/auth/android/link',async(req,res)=>{
  if(++starts>90)return res.status(429).json({error:'retry_later'});
  res.status(201).json(await startAndroidLink(db));
 });
 api.post('/auth/android/poll',async(req,res)=>{
  const {code,proof}=z.object({code:codeSchema,proof:proofSchema}).strict().parse(req.body);
  res.json(await consumeAndroidLink(db,code,proof));
 });
 api.get('/auth/android/status',async(req,res)=>{
  if(!req.session?.android_client||!req.session.telegram_id)return res.json({linked:false});
  const customer=await getTelegramCustomerProfile(db,req.session.telegram_id);
  res.json(customer?.phone?{linked:true,phone:customer.phone,display_name:telegramDisplayName(customer)}:{linked:false});
 });
 api.get('/auth/profile',async(req,res)=>{
  const customer=await getTelegramCustomerProfile(db,req.session?.telegram_id);
  res.json({connected:!!customer,display_name:telegramDisplayName(customer),phone_verified:!!customer?.phone});
 });
}
