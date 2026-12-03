import {randomUUID,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {z} from 'zod';
const derive=promisify(scrypt);
const username=z.string().regex(/^[a-z][a-z0-9_.-]{2,39}$/);
const password=z.string().min(12).max(160);
const roles=z.enum(['operator','cashier','catalog']);
const grants={owner:['orders','catalog','payments','employees'],operator:['orders'],cashier:['payments'],catalog:['catalog']};
export function permit(req,action){if(!grants[req.session?.role]?.includes(action))throw Object.assign(Error('forbidden'),{status:403,code:'forbidden'})}
async function encode(value){const salt=randomBytes(16).toString('hex');return salt+':'+(await derive(value,salt,64)).toString('hex')}
async function matches(value,encoded){const [salt,hex]=encoded.split(':');return timingSafeEqual(await derive(value,salt,64),Buffer.from(hex,'hex'))}
export async function bootstrap(db){
 const user=process.env.OWNER_USERNAME,key=process.env.OWNER_PASSWORD;
 if(!user&&!key)return;
 if((await db.query("SELECT 1 FROM employees WHERE role='owner' LIMIT 1")).rows.length)return;
 if(!username.safeParse(user).success||!password.safeParse(key).success){
 console.warn(JSON.stringify({event:'owner_bootstrap_invalid_config'}));return;
 }
 await db.transaction(async tx=>{
 await tx.query('SELECT pg_advisory_xact_lock(610043)');
 if(!(await tx.query("SELECT 1 FROM employees WHERE role='owner' LIMIT 1")).rows.length)
 await tx.query("INSERT INTO employees VALUES ($1,$2,$3,'owner',true)",[randomUUID(),user,await encode(key)]);
 });
}
export function mountStaffLogin(api,db,session,limit){
 api.post('/staff/login',limit,async(req,res)=>{
 const data=z.object({username,password:z.string().max(160)}).parse(req.body);
 const employee=(await db.query('SELECT * FROM employees WHERE username=$1',[data.username])).rows[0];
 const valid=await matches(data.password,employee?.password_hash||'00:'+ '00'.repeat(64));
 if(!valid||!employee?.active)return res.status(403).json({error:'forbidden'});
 await session(res,true,null,employee.id);res.json({role:employee.role});
 });
}
export function mountEmployees(api,db){
 api.use('/staff/employees',(req,res,next)=>{permit(req,'employees');next()});
 api.get('/staff/employees',async(req,res)=>res.json((await db.query('SELECT id,username,role,active FROM employees ORDER BY username LIMIT 100')).rows));
 api.post('/staff/employees',async(req,res)=>{
 const data=z.object({username,password,role:roles,confirm:z.literal(true)}).parse(req.body);
 const id=randomUUID(),hash=await encode(data.password);
 try{await db.transaction(async tx=>{
 await tx.query('INSERT INTO employees VALUES ($1,$2,$3,$4,true)',[id,data.username,hash,data.role]);
 await tx.query("INSERT INTO employee_events(actor,employee_id,action) VALUES ($1,$2,'create')",[req.session.employee_id,id]);
 })}catch(e){if(e.code==='23505')return res.status(409).json({error:'username_taken'});throw e}
 res.status(201).json({id});
 });
 api.post('/staff/employees/:id/revoke',async(req,res)=>{
 const id=z.uuid().parse(req.params.id);z.object({confirm:z.literal(true)}).parse(req.body);
 await db.transaction(async tx=>{
 const changed=await tx.query("UPDATE employees SET active=false WHERE id=$1 AND role<>'owner' AND active RETURNING id",[id]);
 if(!changed.rows.length)throw Object.assign(Error('inactive_or_owner'),{status:409,code:'inactive_or_owner'});
 await tx.query('UPDATE sessions SET expires=now() WHERE employee_id=$1',[id]);
 await tx.query("INSERT INTO employee_events(actor,employee_id,action) VALUES ($1,$2,'revoke')",[req.session.employee_id,id]);
 });res.json({ok:true});
 });
}
