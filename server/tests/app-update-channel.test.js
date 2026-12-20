import test from 'node:test';
import assert from 'node:assert/strict';
import {appUpdateManifest,mountAppUpdate,stableAppUpdateManifest} from '../app-update.js';

const root='https://github.com/muxfunmarket-sudo/maxfun/releases/download/';
const env={
 MAXFUN_APK_URL:root+'maxfun-android-preview-012345abc/MAXFUN-v1.0.9.apk',
 MAXFUN_APK_SIGNER_SHA256:'B'.repeat(64),
 MAXFUN_RELEASE_APK_URL:root+'maxfun-android-release-v1.1.0/MAXFUN-v1.1.0.apk',
 MAXFUN_RELEASE_VERSION:'1.1.0',
 MAXFUN_RELEASE_VERSION_CODE:'24',
 MAXFUN_RELEASE_SIGNER_SHA256:'A'.repeat(64)
};
test('legacy preview shape unchanged; stable uses explicit code and pinned signer',()=>{
 assert.deepEqual(appUpdateManifest(env),{available:true,url:env.MAXFUN_APK_URL,version:'1.0.9',versionCode:10,signerSha256:'b'.repeat(64)});
 assert.deepEqual(stableAppUpdateManifest(env),{available:true,channel:'release',packageId:'uz.maxfun.market',url:env.MAXFUN_RELEASE_APK_URL,version:'1.1.0',versionCode:24,signerSha256:'a'.repeat(64)});
});
test('stable rejects untrusted paths, wrong versions, invalid codes, and absent pins without preview fallback',()=>{
 for(const [key,value] of [
  ['MAXFUN_RELEASE_APK_URL',env.MAXFUN_APK_URL],
  ['MAXFUN_RELEASE_APK_URL',env.MAXFUN_RELEASE_APK_URL+'?content=overridden'],
  ['MAXFUN_RELEASE_APK_URL',env.MAXFUN_RELEASE_APK_URL.replace('MAXFUN-v1.1.0','MAXFUN-v1.1.1')],
  ['MAXFUN_RELEASE_APK_URL',env.MAXFUN_RELEASE_APK_URL.replace('github.com','github.com.example.test')],
  ['MAXFUN_RELEASE_APK_URL',env.MAXFUN_RELEASE_APK_URL.replace('https:','http:')],
  ['MAXFUN_RELEASE_VERSION','1.01.0'],
  ['MAXFUN_RELEASE_VERSION_CODE','24.0'],
  ['MAXFUN_RELEASE_VERSION_CODE','24\n'],
  ['MAXFUN_RELEASE_VERSION_CODE','2100000001'],
  ['MAXFUN_RELEASE_VERSION_CODE','0'],
  ['MAXFUN_RELEASE_SIGNER_SHA256',''],
 ]) assert.deepEqual(stableAppUpdateManifest({...env,[key]:value}),{available:false},key+':'+value);
 assert.deepEqual(stableAppUpdateManifest({MAXFUN_APK_URL:env.MAXFUN_APK_URL}),{available:false});
});
test('caller selects an exact channel and manifest is never cached',()=>{
 let handle;
 mountAppUpdate({get(path,fn){assert.equal(path,'/app/update');handle=fn}});
 for(const channel of [['release'],'unknown']){
  handle({query:{channel}},{set(k,v){assert.deepEqual([k,v],['Cache-Control','no-store'])},json(value){assert.deepEqual(value,{available:false})}});
 }
});
