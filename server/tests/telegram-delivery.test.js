import test from 'node:test';
import assert from 'node:assert/strict';
import {mountTelegramDelivery,taxiAssigned,taxiOffer} from '../telegram-delivery.js';

const orderId='a539b944-355f-49a3-b1f3-8f801b47f902';
const order={order_id:orderId,fee:7000,status:'assigned',name:'Synthetic Customer',phone:'+998701111111',address:'Synthetic destination',lat:40.441238,lng:71.498726,store_address:'Synthetic store',store_lat:40.389754,store_lng:71.477547,total:57000};
function harness(overrides={}){
 const commands=new Map(),actions=new Map(),sent=[],replies=[];
 const bot={command:(p,h)=>commands.set(p,h),action:(p,h)=>actions.set(p,h),telegram:{sendMessage:async(...args)=>{sent.push(args);if(args[0]==='99')throw Error('synthetic failure');}}};
 const backend={driverRegister:async()=>({approved:false}),driverFeed:async()=>({driver:null}),driverAccept:async()=>order,driverAdvance:async()=>({...order,status:'delivered'}),getApprovedDriverIds:async()=>['22','99','-99'],...overrides};
 const api=mountTelegramDelivery(bot,{},backend);
 const context=(type='private',id=22)=>({chat:{id,type},from:{id,first_name:'Synthetic Driver'},reply:async(...args)=>{replies.push(args)},answerCbQuery:async()=>{}});
 const callback=async(ctx,data)=>{
  for(const [p,h] of actions){
   if(typeof p==='string'&&data===p)return h(ctx);
   if(p instanceof RegExp){const match=p.exec(data);if(match)return h({...ctx,match});}
  }
 };
 return {commands,sent,replies,context,callback,...api};
}

test('staff offers send only teaser details to private ids still approved, once per id',async()=>{
 const h=harness();
 assert.deepEqual(await h.notifyOffer(orderId,['22','99','22','33','-99'],order),{sent:1,failed:1});
 assert.deepEqual(h.sent.map(m=>m[0]),['22','99']);
 const [text,opts]=[h.sent[0][1],h.sent[0][2]];
 for(const value of [order.name,order.phone,order.address,order.store_address,order.lat,order.lng,order.total])assert.ok(!JSON.stringify([text,opts]).includes(String(value)));
 assert.equal(opts.reply_markup.inline_keyboard[0][0].callback_data,'taxi:accept:'+orderId);
 assert.ok(taxiOffer(order,true).text.includes('Новая доставка'));
});

test('untaken orders and assigned navigation differ; address fallback retains no false pin',()=>{
 const card=taxiAssigned(order);
 const mapUrls=card.options.reply_markup.inline_keyboard.flat().flatMap(v=>v.url||[]);
 assert.equal(card.options.protect_content,true);
 assert.equal(mapUrls.length,1);
 assert.ok(mapUrls[0].includes('destination=40.389754%2C71.477547'));
 assert.doesNotMatch(mapUrls[0],/71\.498726/);
 assert.equal(card.options.reply_markup.inline_keyboard[0][0].callback_data,'taxi:pickup:'+orderId);
 const next=taxiAssigned({...order,status:'picked_up'});
 const nextUrls=next.options.reply_markup.inline_keyboard.flat().flatMap(v=>v.url||[]);
 assert.equal(nextUrls.length,1);
 assert.ok(nextUrls[0].includes('destination=40.441238%2C71.498726'));
 assert.equal(next.options.reply_markup.inline_keyboard[0][0].callback_data,'taxi:onroad:'+orderId);
 assert.ok(card.text.includes(order.phone));
 const fallback=taxiAssigned({...order,lat:null,lng:null,store_lat:null,store_lng:null});
 assert.ok(fallback.text.includes(order.address));
 assert.ok(fallback.options.reply_markup.inline_keyboard.flat().every(v=>!v.url));
});

test('ignore group interactions, require explicit registration, and keep losing accept responses private',async()=>{
 let reads=0,applications=0,claims=0;
 const h=harness({
  driverFeed:async()=>{reads++;return {driver:null};},
  driverRegister:async(_db,id,name,username)=>{assert.equal(id,'22');assert.equal(name,'Synthetic Driver');assert.equal(username,'synthetic_driver');applications++;return {approved:false};},
  driverAccept:async()=>{claims++;throw Object.assign(Error(order.address),{status:409});},
 });
 await h.commands.get('driver')(h.context('group'));
 await h.callback(h.context('group'),'taxi:register');
 await h.callback(h.context('group'),'taxi:accept:'+orderId);
 assert.deepEqual([reads,applications,claims,h.replies.length],[0,0,0,0]);
 await h.commands.get('driver')(h.context());
 assert.equal(reads,1);
 assert.equal(applications,0);
 const applicant=h.context();applicant.from.username='synthetic_driver';
 await h.callback(applicant,'taxi:register');
 await h.callback(h.context(),'taxi:accept:'+orderId);
 assert.equal(applications,1);
 assert.equal(claims,1);
 assert.ok(h.replies.at(-1)[0].includes('eskirgan'));
 assert.ok(!h.replies.at(-1)[0].includes(order.address));
});

test('accepted card exposes private assigned details, completion reply omits them',async()=>{
 const h=harness();
 await h.callback(h.context(),'taxi:accept:'+orderId);
 assert.ok(h.replies.at(-1)[0].includes(order.address));
 assert.equal(h.replies.at(-1)[1].protect_content,true);
 await h.callback(h.context(),'taxi:delivered:'+orderId);
 assert.ok(h.replies.at(-1)[0].includes('Yetkazildi'));
 assert.ok(!h.replies.at(-1)[0].includes(order.address));
});

test('direct taxi records clearly separate a driver fare from cash goods or verified CLICK',()=>{
 const direct={...order,fee:0,customer_pays_taxi:true};
 const offer=taxiOffer(direct);
 assert.match(offer.text,/mijoz sizga alohida/);
 assert.doesNotMatch(offer.text,/0 so‘m|Synthetic destination/);
 const cash=taxiAssigned({...direct,payment_method:'cash',collect_amount:57000});
 assert.match(cash.text,/Do‘kon uchun olinadigan mahsulot puli: 57\s000/);
 const prepaid=taxiAssigned({...direct,payment_method:'click',collect_amount:0});
 assert.match(prepaid.text,/Mahsulot uchun pul olmang/);
 assert.doesNotMatch(prepaid.text,/57\s000|0 so‘m/);
});

test('private callback edits the current action card and removes private data on delivery',async()=>{
 const h=harness();
 const edits=[];
 const ctx=h.context();ctx.callbackQuery={message:{chat:{id:22},has_protected_content:true}};
 ctx.editMessageText=async(...args)=>edits.push(args);
 await h.callback(ctx,'taxi:accept:'+orderId);
 await h.callback(ctx,'taxi:delivered:'+orderId);
 assert.equal(edits.length,2);
 assert.match(edits[0][0],/Synthetic destination/);
 assert.doesNotMatch(edits[1][0],/Synthetic destination|Synthetic Customer/);
 assert.deepEqual(edits[1][1].reply_markup.inline_keyboard,[]);
 assert.equal(h.replies.length,0);
});

test('old unprotected offer is never edited into a customer address card',async()=>{
 const h=harness();
 const ctx=h.context();ctx.callbackQuery={message:{chat:{id:22}}};
 let edits=0;ctx.editMessageText=async()=>edits++;
 await h.callback(ctx,'taxi:accept:'+orderId);
 assert.equal(edits,0);
 assert.match(h.replies[0][0],/Synthetic destination/);
 assert.equal(h.replies[0][1].protect_content,true);
});
