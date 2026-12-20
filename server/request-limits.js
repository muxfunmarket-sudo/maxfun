export function requestLimit(max,identify,{windowMs=60_000}={}){
 const entries=new Map();
 setInterval(()=>{const now=Date.now();for(const [key,entry] of entries)if(entry.until<=now)entries.delete(key)},windowMs).unref();
 return (req,res,next)=>{
  const id=identify(req);
  if(!id)return next();
  const now=Date.now();
  let entry=entries.get(id);
  if(!entry||entry.until<=now){
   if(entries.size>=50_000&&!entry)return res.set('Retry-After','60').status(429).json({error:'retry_later'});
   entries.set(id,entry={count:0,until:now+windowMs});
  }
  if(++entry.count>max)return res.set('Retry-After',String(Math.max(1,Math.ceil((entry.until-now)/1000)))).status(429).json({error:'retry_later'});
  next();
 };
}
export async function cleanExpiredSessions(db){
 return db.query(`WITH expired AS (
  SELECT s.digest FROM sessions s WHERE s.expires<=now()
   AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer=s.digest)
   AND NOT EXISTS (SELECT 1 FROM order_events e WHERE e.actor=s.digest)
   AND NOT EXISTS (SELECT 1 FROM payment_events p WHERE p.actor=s.digest)
   AND NOT EXISTS (SELECT 1 FROM order_substitutions u WHERE u.proposed_by=s.digest OR u.decided_by=s.digest)
  ORDER BY s.expires LIMIT 200 FOR UPDATE SKIP LOCKED
 ) DELETE FROM sessions s USING expired WHERE s.digest=expired.digest RETURNING s.digest`);
}
