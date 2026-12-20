import {randomUUID,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {z} from 'zod';
import {appointTelegramEmployee,revokeEmployeeById,setEmployeeClickVerification,staffTelegramId} from './staff-auth.js';
const derive=promisify(scrypt);
const username=z.string().regex(/^[a-z][a-z0-9_.-]{2,39}$/);
const password=z.string().min(12).max(160);
const grants={owner:['orders','catalog','catalog.create','payments','employees'],employee:['orders','catalog.create'],operator:['orders'],cashier:['payments'],catalog:['catalog','catalog.create']};
export function permit(req,action){
 if(action==='payments'&&req.session?.role==='employee'&&req.session.can_verify_payments===true)return;
 if(!grants[req.session?.role]?.includes(action))throw Object.assign(Error('forbidden'),{status:403,code:'forbidden'})}
async function encode(value){const salt=randomBytes(16).toString('hex');return salt+':'+(await derive(value,salt,64)).toString('hex')}
async function matches(value,encoded){const [salt,hex]=encoded.split(':');return timingSafeEqual(await derive(value,salt,64),Buffer.from(hex,'hex'))}
export async function bootstrap(db){
 const user=process.env.OWNER_USERNAME,key=process.env.OWNER_PASSWORD;
 const configuredId=staffTelegramId.safeParse(process.env.OWNER_TELEGRAM_ID);
 if(!user&&!key&&!configuredId.success)return;
 await db.transaction(async tx=>{
  await tx.query('SELECT pg_advisory_xact_lock(610043)');
  let owners=(await tx.query("SELECT id,active FROM employees WHERE role='owner' LIMIT 2 FOR UPDATE")).rows;
  if(!owners.length){
   if(!username.safeParse(user).success||!password.safeParse(key).success){
    console.warn(JSON.stringify({event:'owner_bootstrap_invalid_config'}));return;
   }
   owners=(await tx.query("INSERT INTO employees(id,username,password_hash,role,active) VALUES ($1,$2,$3,'owner',true) RETURNING id,active",[randomUUID(),user,await encode(key)])).rows;
  }
  if(!configuredId.success||owners.length!==1||!owners[0].active)return;
  await tx.query('INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',[owners[0].id,configuredId.data]);
 });
}
export function mountStaffLogin(api,db,session,limit){
 api.post('/staff/login',limit,async(req,res)=>{
 const data=z.object({username,password:z.string().max(160)}).parse(req.body);
 const employee=(await db.query("SELECT * FROM employees WHERE username=$1 AND role='owner'",[data.username])).rows[0];
 const valid=await matches(data.password,employee?.password_hash||'00:'+ '00'.repeat(64));
 if(!valid||!employee?.active)return res.status(403).json({error:'forbidden'});
 await session(res,true,null,employee.id);res.json({role:employee.role});
 });
}
export function mountEmployees(api,db){
 api.get('/staff/me',(req,res)=>{
  if(!req.session?.staff)throw Object.assign(Error('forbidden'),{status:403,code:'forbidden'});
  res.json({role:req.session.role,employee_id:req.session.employee_id,can_verify_payments:req.session.role==='employee'&&req.session.can_verify_payments===true});
 });
 api.use('/staff/employees',(req,res,next)=>{permit(req,'employees');next()});
 api.get('/staff/employees',async(req,res)=>{
  const {rows}=await db.query(`SELECT e.id,e.username,e.role,e.active,e.can_verify_payments,l.telegram_id::text AS telegram_id
   FROM employees e LEFT JOIN staff_telegram_links l ON l.employee_id=e.id ORDER BY e.username LIMIT 100`);
  res.json(rows);
 });
 api.post('/staff/employees',async(req,res)=>{
  const {telegram_id}=z.object({telegram_id:staffTelegramId,confirm:z.literal(true)}).strict().parse(req.body);
  res.status(201).json(await appointTelegramEmployee(db,req.session.employee_id,telegram_id));
 });
 api.post('/staff/employees/:id/click-verification',async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  const {enabled}=z.object({enabled:z.boolean(),confirm:z.literal(true)}).strict().parse(req.body);
  res.json(await setEmployeeClickVerification(db,req.session.employee_id,id,enabled));
 });
 api.post('/staff/employees/:id/revoke',async(req,res)=>{
  const id=z.uuid().parse(req.params.id);z.object({confirm:z.literal(true)}).strict().parse(req.body);
  res.json(await revokeEmployeeById(db,req.session.employee_id,id));
 });
}
