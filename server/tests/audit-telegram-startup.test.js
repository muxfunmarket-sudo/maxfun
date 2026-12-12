import test from 'node:test';
import assert from 'node:assert/strict';
import {mountTelegram} from '../telegram.js';

function harness(){
 const routes=new Map(),calls=[];
 let sweeps=0,marketingSweeps=0,commerceSweeps=0;
 const api={get:(p,h)=>routes.set(p,h),post:(p,h)=>routes.set(p,h)};
 const url='https://maxfun.example.test';
 const endpoints=new Map();
 function makeBot(token){
  const customer=token==='test-customer';
  const botName=customer?'synthetic_customer_bot':'synthetic_staff_bot';
  const key=customer?'customer':'staff';
  let webhook=endpoints.get(key)||'';
  const bot={command(){},action(){},on(){},start(){},telegram:{
   async getMe(){calls.push([key,'getMe']);return {id:101+Number(!customer),is_bot:true,username:botName};},
   async getWebhookInfo(){calls.push([key,'getWebhookInfo']);return {url:webhook};},
   async setWebhook(value,options){calls.push([key,'setWebhook',value,options]);webhook=value;},
  }};
  return bot;
 }
 const db={
  async transaction(work){return work({async query(sql){if(sql.includes('FROM staff_order_alerts'))sweeps++;if(sql.includes('FROM commerce_action_notices'))commerceSweeps++;return {rows:[]}}});},
  async query(sql){
   if(sql.includes('FROM telegram_offer_deliveries'))marketingSweeps++;
   return {rows:[]};
  }
 };
 const status=()=>{let data;routes.get('/telegram/status')({}, {set(){},json(value){data=value}});return data;};
 const boot=(register,marketingEnabled=false)=>mountTelegram(api,db,()=>{},{
  token:'test-customer',staffToken:'test-staff',secret:'test-only-secret',url,register,marketingEnabled,makeBot,makeStaffBot:makeBot
 });
 return {calls,status,boot,endpoints,sweeps:()=>sweeps,marketingSweeps:()=>marketingSweeps,commerceSweeps:()=>commerceSweeps};
}
const flush=()=>new Promise(resolve=>setImmediate(()=>setImmediate(resolve)));

test('A3: bot identity and alert worker start with manual webhook management and never write webhook',async()=>{
 const h=harness();
 const telegram=h.boot(false,true);
 try{
  await flush();
  assert.equal(h.status().ready,true);
  assert.equal(h.status().bot,'synthetic_customer_bot');
  assert.equal(h.status().staff_bot,'synthetic_staff_bot');
  assert.equal(h.status().webhook_registered,false);
  assert.equal(h.status().staff_webhook_registered,false);
  assert.equal(h.sweeps(),1);
  assert.equal(h.marketingSweeps(),1);
  assert.equal(h.commerceSweeps(),1);
  assert.deepEqual(h.calls.filter(call=>call[1]==='setWebhook'),[]);
 }finally{await telegram.stopAlerts?.();}
});

test('A3: manually registered matching webhooks are reported without mutation',async()=>{
 const h=harness();
 h.endpoints.set('customer','https://maxfun.example.test/api/v1/telegram/webhook');
 h.endpoints.set('staff','https://maxfun.example.test/api/v1/telegram/staff/webhook');
 const telegram=h.boot(false);
 try{
  await flush();
  assert.equal(h.status().webhook_registered,true);
  assert.equal(h.status().staff_webhook_registered,true);
  assert.equal(h.marketingSweeps(),0);
  assert.deepEqual(h.calls.filter(call=>call[1]==='setWebhook'),[]);
 }finally{await telegram.stopAlerts?.();}
});

test('A3: automatic webhook registration is explicit and never overwrites another host',async()=>{
 const h=harness();
 h.endpoints.set('staff','https://separate.example.test/provider');
 const telegram=h.boot(true);
 try{
  await flush();
  assert.equal(h.status().ready,true);
  assert.equal(h.status().webhook_registered,true);
  assert.equal(h.status().staff_webhook_registered,false);
  assert.deepEqual(h.calls.filter(call=>call[1]==='setWebhook').map(([which,,url,options])=>[which,url,options.drop_pending_updates]),
   [['customer','https://maxfun.example.test/api/v1/telegram/webhook',false]]);
 }finally{await telegram.stopAlerts?.();}
});
