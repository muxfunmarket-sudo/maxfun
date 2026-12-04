import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';

const digest=value=>createHash('sha256').update(value).digest();
const terminalCodes=new Set([400,403,404]); // E.g. expired callback or a recipient blocking the bot.
const warn=(source,outcome,code)=>console.warn(JSON.stringify({
 event:'telegram_update_'+outcome,source,...(Number.isInteger(code)?{code}:{})
}));

export function sweepTelegramUpdates(db){
 return db.query(`DELETE FROM telegram_updates WHERE (bot_scope,update_id) IN
  (SELECT bot_scope,update_id FROM telegram_updates WHERE expires_at<=now() ORDER BY expires_at LIMIT 2000)`);
}

export function startTelegramUpdateSweep(db){
 const sweep=()=>void sweepTelegramUpdates(db).catch(()=>warn('webhook','cleanup_failed'));
 const timer=setInterval(sweep,60_000);timer.unref();
 return ()=>clearInterval(timer);
}

export function telegramWebhook(bot,db,{secret,token,source}){
 const expected=digest(secret);
 // Real bot tokens keep their numeric account prefix when regenerated. Never persist the token.
 const stableAccount=/^([0-9]+):/.exec(token)?.[1]??token;
 const scope=digest('maxfun-webhook\n'+source+'\n'+stableAccount).toString('hex');
 // Telegraf's default catch logs the whole inbound update (phone, location, callback data).
 // Keep errors visible to the HTTP boundary, where only safe metadata is logged.
 bot.catch?.(error=>{throw error;});
 return async(req,res)=>{
  if(!timingSafeEqual(digest(req.get('X-Telegram-Bot-Api-Secret-Token')||''),expected))return res.sendStatus(403);
  const updateId=req.body?.update_id;
  if(!Number.isSafeInteger(updateId)||updateId<0)return res.sendStatus(400);
  const key=[scope,String(updateId)],claim=[...key,randomUUID()];
  const retry=()=>{res.set('Retry-After','5');return res.sendStatus(503);};
  try{
   const lease=await db.query(`INSERT INTO telegram_updates(bot_scope,update_id,lease_token,lease_until,expires_at)
    VALUES ($1,$2,$3,now()+interval '4 minutes',now()+interval '48 hours')
    ON CONFLICT(bot_scope,update_id) DO UPDATE SET lease_token=EXCLUDED.lease_token,
     lease_until=EXCLUDED.lease_until,expires_at=EXCLUDED.expires_at
    WHERE telegram_updates.complete_at IS NULL AND telegram_updates.lease_until<=now()
    RETURNING update_id`,claim);
   if(!lease.rows.length){
    const current=(await db.query('SELECT complete_at FROM telegram_updates WHERE bot_scope=$1 AND update_id=$2',key)).rows[0];
    return current?.complete_at?res.sendStatus(200):retry();
   }
   try{await bot.handleUpdate(req.body);}
   catch(error){
    const code=Number(error?.response?.error_code);
    if(!terminalCodes.has(code)){
     // A Telegraf timeout does not cancel the underlying middleware; keep its lease.
     if(error?.name!=='TimeoutError')await db.query(`UPDATE telegram_updates SET lease_token=NULL,lease_until=now()
      WHERE bot_scope=$1 AND update_id=$2 AND lease_token=$3`,claim);
     warn(source,'retry',code);return retry();
    }
    warn(source,'terminal',code);
   }
   const done=await db.query(`UPDATE telegram_updates SET complete_at=now(),lease_token=NULL,
    lease_until=NULL,expires_at=now()+interval '48 hours'
    WHERE bot_scope=$1 AND update_id=$2 AND lease_token=$3 RETURNING update_id`,claim);
   return done.rows.length?res.sendStatus(200):retry();
  }catch{
   // The ledger may be unavailable. Do not acknowledge an update we could not record.
   warn(source,'ledger_failed');return retry();
  }
 };
}
