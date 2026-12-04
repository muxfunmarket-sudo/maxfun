import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openDatabase} from '../db.js';
import {cleanExpiredSessions} from '../request-limits.js';
import {placeOrder} from '../order-core.js';

test('audit A7: bound new orders and requests while allowing idempotent retry',async t=>{
 assert.ok(!process.env.DATABASE_URL,'Use an isolated test database');
 const directory=await mkdtemp(join(tmpdir(),'maxfun-audit-rate-'));
 process.env.MAXFUN_TEST_DB=directory;
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const db=await openDatabase();
 const actors=Array.from({length:4},()=>randomBytes(32).toString('hex'));
 const id=randomUUID();
 await db.query("INSERT INTO products(id,sku,name_uz,name_ru,price,stock) VALUES($1,'AUDIT-LIMIT','Test','Test',2500,10)",[id]);
 for(const actor of actors)await db.query("INSERT INTO sessions(digest,expires) VALUES($1,now()+interval '1 day')",[actor]);
 const sample=()=>({name:'QA',phone:'+998000000031',key:randomUUID(),items:[{id,quantity:1}],total:2500});
 const original=sample();
 await t.test('fourth new order limited even with a different session; retry allowed',async()=>{
  const first=await placeOrder(db,actors[0],original);
  await placeOrder(db,actors[1],sample());
  await placeOrder(db,actors[2],sample());
  await assert.rejects(()=>placeOrder(db,actors[3],sample()),e=>e.status===429&&e.code==='open_order_limit');
  assert.equal((await placeOrder(db,actors[0],original)).id,first.id);
 });
 await t.test('032 reapplication is additive; cleanup leaves linked and valid sessions',async()=>{
  const tables=['orders','order_items','payments','products'];
  await db.query("INSERT INTO payments(order_id,status,amount) VALUES((SELECT id FROM orders LIMIT 1),'awaiting_stock',2500)");
  const snapshot=()=>Promise.all(tables.map(table=>db.query('SELECT count(*)::int AS n FROM '+table).then(x=>x.rows[0].n)));
  const before=await snapshot();
  assert.ok(before.every(n=>n>0));
  const sql=await readFile(new URL('../../database/migrations/032_session_expiry.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);
  await db.query("UPDATE sessions SET expires=now()-interval '1 day' WHERE digest=ANY($1::text[])",[[actors[0],actors[3]]]);
  const cleaned=await cleanExpiredSessions(db);
  assert.deepEqual(cleaned.rows.map(x=>x.digest),[actors[3]]);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM sessions WHERE digest=$1",[actors[0]])).rows[0].n,1);
  assert.deepEqual(await snapshot(),before);
 });
 await db.close();
 await t.test('session and Android link creation rate limited by client IP',async st=>{
  const server=spawn(process.execPath,['server/index.js'],{env:{PATH:process.env.PATH,NODE_ENV:'test',MAXFUN_TEST_DB:directory,PORT:'0'},stdio:['ignore','pipe','inherit']});
  st.after(async()=>{if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}});
  const line=await Promise.race([once(server.stdout,'data').then(([data])=>JSON.parse(data)),once(server,'exit').then(()=>{throw Error('Test app stopped')})]);
  for(const [route,limit] of [['session',25],['auth/android/link',12]]){
   const request=ip=>fetch('http://localhost:'+line.port+'/api/v1/'+route,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip},body:'{}'});
   for(let i=0;i<limit;i++)assert.ok((await request('192.0.2.1')).ok);
   const blocked=await request('192.0.2.1');
   assert.equal(blocked.status,429);
   assert.ok(Number(blocked.headers.get('Retry-After'))>0);
   assert.ok((await request('192.0.2.2')).ok);
  }
 });
});
