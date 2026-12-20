import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCustomerWelcome} from '../telegram-entry.js';

test('customer start puts shopping first and APK/driver tools only in Help',async()=>{
 const replies=[],actions=new Map();
 const sample={chat:{type:'private',id:17},from:{id:17,language_code:'uz'},reply:async(...a)=>replies.push(a)};
 const url='https://example.test';
 const entry=makeCustomerWelcome({url,staff:{welcomeButtons:async()=>[]},staffBotUsername:()=>null,marketing:{settingsButton:()=>null},apkUrl:url+'/apk'});
 entry.mount({command(name,fn){actions.set(name,fn)},action(name,fn){actions.set(name,fn)}});
 await entry.open(sample);
 const root=replies[0][1].reply_markup.inline_keyboard.flat();
 assert.deepEqual(root.map(a=>a.text),['Buyurtma berish','Buyurtmalarim','Yordam','Bot ichida buyurtma']);
 assert.equal(new URL(root[1].web_app.url).searchParams.get('tab'),'orders');
 assert.equal(root.some(x=>x.url?.endsWith('/apk')),false);
 await actions.get('help')(sample);
 const help=replies[1][1].reply_markup.inline_keyboard.flat();
 assert.match(replies[1][0],/alohida/);
 assert.equal(help.some(x=>x.url?.endsWith('/apk')),true);
 assert.equal(help.some(x=>x.callback_data==='taxi:menu'),true);
 await entry.open({...sample,chat:{type:'group',id:-88}});
 assert.equal(replies.length,2);
});
