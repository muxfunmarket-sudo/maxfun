import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {z} from 'zod';
export const staffTelegramId=z.string().regex(/^[1-9][0-9]{0,15}$/);
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code})};

export async function activeTelegramStaff(db,telegramId){
 const parsed=staffTelegramId.safeParse(String(telegramId));
 if(!parsed.success)return null;
 return (await db.query(`SELECT e.id,e.role,e.username FROM employees e JOIN staff_telegram_links l ON l.employee_id=e.id
   WHERE l.telegram_id=$1 AND e.active AND e.role IN ('owner','employee')`,[parsed.data])).rows[0]??null;
}
async function lockOwner(tx,id,telegramId){
 if(!id)fail(403,'forbidden');
 const owner=(await tx.query("SELECT id FROM employees WHERE id=$1 AND role='owner' AND active FOR UPDATE",[id])).rows[0];
 if(!owner)fail(403,'forbidden');
 if(telegramId!=null&&!(await tx.query('SELECT 1 FROM staff_telegram_links WHERE employee_id=$1 AND telegram_id=$2',[id,staffTelegramId.parse(String(telegramId))])).rows.length)fail(403,'forbidden');
}
async function revokeSessions(tx,id){
 await tx.query('UPDATE sessions SET expires=now() WHERE employee_id=$1',[id]);
 await tx.query('DELETE FROM staff_telegram_link_codes WHERE employee_id=$1',[id]);
}
export async function appointTelegramEmployee(db,ownerEmployeeId,telegramId,ownerTelegramId){
 const tg=staffTelegramId.parse(String(telegramId));
 try{return await db.transaction(async tx=>{
  await lockOwner(tx,ownerEmployeeId,ownerTelegramId);
  const linked=(await tx.query(`SELECT e.* FROM employees e JOIN staff_telegram_links l ON l.employee_id=e.id
    WHERE l.telegram_id=$1 FOR UPDATE OF e`,[tg])).rows[0];
  if(linked?.role==='owner')fail(409,'owner_protected');
  if(linked?.role==='employee'&&linked.active)return {id:linked.id,role:'employee',telegram_id:tg};
  const id=linked?.id??randomUUID();
  if(linked){
   await revokeSessions(tx,id);
   await tx.query("UPDATE employees SET role='employee',active=true,can_verify_payments=false WHERE id=$1",[id]);
  }else{
   // No employee password exists. Only the owner's legacy emergency login is read.
   await tx.query("INSERT INTO employees(id,username,password_hash,role,active) VALUES($1,$2,'telegram-only','employee',true)",[id,'telegram-'+tg]);
   await tx.query('INSERT INTO staff_telegram_links(employee_id,telegram_id) VALUES ($1,$2)',[id,tg]);
  }
  await tx.query('INSERT INTO employee_events(actor,employee_id,action) VALUES($1,$2,$3)',[ownerEmployeeId,id,linked?'telegram_reappoint':'telegram_appoint']);
  return {id,role:'employee',telegram_id:tg};
 });}catch(err){if(err.code==='23505')fail(409,'telegram_id_in_use');throw err}
}
async function revokeInTx(tx,ownerEmployeeId,id){
 const target=(await tx.query("SELECT can_verify_payments FROM employees WHERE id=$1 AND role<>'owner' AND active FOR UPDATE",[id])).rows[0];
 if(!target)fail(409,'inactive_or_owner');
 await tx.query('UPDATE employees SET active=false,can_verify_payments=false WHERE id=$1',[id]);
 if(target.can_verify_payments)await tx.query("INSERT INTO employee_events(actor,employee_id,action) VALUES($1,$2,'click_verification_revoke')",[ownerEmployeeId,id]);
 await revokeSessions(tx,id);
 await tx.query("INSERT INTO employee_events(actor,employee_id,action) VALUES($1,$2,'revoke')",[ownerEmployeeId,id]);
 return {ok:true};
}
export async function revokeTelegramEmployee(db,ownerEmployeeId,telegramId,ownerTelegramId){
 const tg=staffTelegramId.parse(String(telegramId));
 return db.transaction(async tx=>{
  await lockOwner(tx,ownerEmployeeId,ownerTelegramId);
  const row=(await tx.query('SELECT employee_id FROM staff_telegram_links WHERE telegram_id=$1',[tg])).rows[0];
  if(!row)fail(404,'unknown_employee');
  return revokeInTx(tx,ownerEmployeeId,row.employee_id);
 });
}
export async function setEmployeeClickVerification(db,ownerEmployeeId,id,enabled){
 return db.transaction(async tx=>{
  await lockOwner(tx,ownerEmployeeId);
  const target=(await tx.query("SELECT can_verify_payments FROM employees WHERE id=$1 AND role='employee' AND active FOR UPDATE",[id])).rows[0];
  if(!target)fail(409,'active_employee_required');
  if(target.can_verify_payments!==enabled){
   await tx.query('UPDATE employees SET can_verify_payments=$2 WHERE id=$1',[id,enabled]);
   await tx.query('INSERT INTO employee_events(actor,employee_id,action) VALUES($1,$2,$3)',[ownerEmployeeId,id,enabled?'click_verification_grant':'click_verification_revoke']);
  }
  return {id,can_verify_payments:enabled};
 });
}
export async function revokeEmployeeById(db,ownerEmployeeId,id){
 return db.transaction(async tx=>{
  await lockOwner(tx,ownerEmployeeId);
  return revokeInTx(tx,ownerEmployeeId,id);
 });
}
async function issueStaffSession(db,id,android,sourceActor){
 return db.transaction(async tx=>{
  const staff=(await tx.query(`SELECT e.id,e.role,e.can_verify_payments FROM employees e JOIN staff_telegram_links l ON l.employee_id=e.id
   WHERE l.telegram_id=$1 AND e.active AND e.role IN ('owner','employee') FOR UPDATE OF e`,[id])).rows[0];
  if(!staff)fail(403,'staff_not_appointed');
  if(android&&!(await tx.query(`SELECT 1 FROM sessions s JOIN telegram_customers c ON c.id=s.telegram_id
   WHERE s.digest=$1 AND s.telegram_id=$2 AND s.android_client AND s.expires>now() AND c.phone IS NOT NULL`,[sourceActor,id])).rows.length)
   fail(401,'android_link_required');
  await tx.query('INSERT INTO telegram_customers(id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  const token=randomBytes(32).toString('hex');
  await tx.query(`INSERT INTO sessions(digest,staff,expires,telegram_id,employee_id,android_client)
   VALUES($1,true,now()+interval '7 days',$2,$3,$4)`,[hash(token),id,staff.id,android]);
  return {role:staff.role,token,...(staff.role==='employee'&&staff.can_verify_payments?{can_verify_payments:true}:{})};
 });
}

export function mountStaffAuth(api,db,_session,verifyInitData){
 api.post('/auth/staff/telegram',async(req,res)=>{
  const {initData}=z.object({initData:z.string().min(1).max(10000)}).strict().parse(req.body);
  const id=verifyInitData(initData,process.env.BOT_TOKEN)
   || (process.env.STAFF_BOT_TOKEN&&verifyInitData(initData,process.env.STAFF_BOT_TOKEN));
  if(!id)fail(401,'telegram_auth_failed');
  const {token,...access}=await issueStaffSession(db,id,false);
  const prod=process.env.NODE_ENV==='production';
  res.cookie('maxfun_staff',token,{httpOnly:true,secure:prod,sameSite:'strict',maxAge:604800000,path:'/'});
  res.json(access);
 });
 api.post('/auth/staff/android',async(req,res)=>{
  if(!req.session?.android_client||!req.session.telegram_id||!req.actor)fail(401,'android_link_required');
  res.json(await issueStaffSession(db,String(req.session.telegram_id),true,req.actor));
 });
}
