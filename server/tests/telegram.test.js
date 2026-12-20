import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {verifyInitData} from '../telegram.js';
test('validates a signed synthetic Telegram launch and its age',()=>{
 const key=randomBytes(32).toString('hex');
 const user=JSON.stringify({id:1001});
 const secret=createHmac('sha256','WebAppData').update(key).digest();
 const hash=createHmac('sha256',secret).update('auth_date=1000\nuser='+user).digest('hex');
 const input=new URLSearchParams({auth_date:'1000',user,hash}).toString();
 assert.equal(verifyInitData(input,key,1001),'1001');
 assert.equal(verifyInitData(input,key,2000),null);
 assert.equal(verifyInitData(input,'different',1001),null);
});
