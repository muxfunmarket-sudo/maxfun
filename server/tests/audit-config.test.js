import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {getStorePhone} from '../store-location.js';
const root=new URL('../../',import.meta.url);
const read=file=>readFileSync(new URL(file,root),'utf8');

test('A14: store contact is configurable, never a hardcoded fallback',()=>{
 assert.equal(getStorePhone({}),null);
 assert.equal(getStorePhone({STORE_PHONE:' +998 (00) 000-00-99 '}),'+998000000099');
 for(const v of ['bad','javascript:alert(1)','+012345678','+998000000099\nplus'])assert.equal(getStorePhone({STORE_PHONE:v}),null);
});
test('A14: examples, Android file provider and CI retain narrow safe defaults',()=>{
 for(const key of ['TELEGRAM_REGISTER_WEBHOOK','TELEGRAM_MARKETING_ENABLED','CLICK_REQUIRE_TELEGRAM','RECEIPT_STORAGE','OWNER_TELEGRAM_ID','MAXFUN_APK_SIGNER_SHA256','STORE_PHONE'])assert.match(read('.env.example'),new RegExp('^'+key+'=','m'));
 assert.match(read('.gitignore'),/^!\.env\.example$/m);
 const paths=read('apps/android/app/src/main/res/xml/file_paths.xml');
 assert.match(paths,/<cache-path\s/);assert.doesNotMatch(paths,/<external-path\s/);
 for(const name of readdirSync(new URL('.github/workflows',root))){
  for(const match of read('.github/workflows/'+name).matchAll(/uses:\s*[^\s@]+@([^\s#]+)/g))assert.match(match[1],/^[a-f0-9]{40}$/,name);
 }
});
