import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { sendStaffApk, verifyStaffApkOidc } from '../staff-apk.js';

test('staff APK upload checks signed GitHub repository, branch, workflow and deployment identity', async () => {
  const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
  const origin = 'https://test.invalid', now = 10_000, sha='a'.repeat(40), digest='b'.repeat(64);
  const claims = {
    iss:'https://token.actions.githubusercontent.com',aud:origin+'/api/v1/internal/staff-apk#sha256='+digest,
    repository:'muxfunmarket-sudo/maxfun',ref:'refs/heads/codex/maxfun',
    workflow_ref:'muxfunmarket-sudo/maxfun/.github/workflows/staff-android.yml@refs/heads/codex/maxfun',
    workflow_sha:sha,event_name:'push',runner_environment:'github-hosted',
    iat:now-5,nbf:now-5,exp:now+100,sha,run_id:'1234',run_attempt:'1'
  };
  const enc = val => Buffer.from(JSON.stringify(val)).toString('base64url');
  const issue = (patch={},header={}) => {
    const payload = enc({alg:'RS256',kid:'trusted',...header})+'.'+enc({...claims,...patch});
    return payload+'.'+sign('RSA-SHA256',Buffer.from(payload),privateKey).toString('base64url');
  };
  const check = token => verifyStaffApkOidc(token,origin,digest,key=>key==='trusted'?publicKey:null,now);
  assert.equal((await check(issue())).run_id,'1234');
  assert.equal((await check(issue({event_name:'workflow_dispatch'}))).run_id,'1234');
  for(const patch of [{event_name:'pull_request'},{ref:'refs/heads/other'},{repository:'other/maxfun'},{workflow_ref:'wrong'},
    {workflow_sha:'0'.repeat(40)},{aud:'https://elsewhere.invalid/api/v1/internal/staff-apk'},{exp:now},{iat:now-400}]) {
    assert.equal(await check(issue(patch)),null);
  }
  assert.equal(await check(issue({},{alg:'none'})),null);
  const token=issue();
  const dots=token.split('.');
  dots[2]=(dots[2][0]==='A'?'B':'A')+dots[2].slice(1);
  assert.equal(await check(dots.join('.')),null);
});

test('staff artifact only sends to currently authorized direct chat with protected content',async()=>{
  let active=true, calls=0;
  const bot={async sendDocument(chat,file,extra) {
    calls++; assert.equal(chat,123456); assert.equal(file.filename,'MAXFUN-Business.apk');
    assert.equal(extra.protect_content,true); assert.equal(file.source.toString(),'apk');
  }};
  const db={async query(sql){
    return {rows:sql.includes('employees')?(active?[{id:'staff',role:'employee'}]:[]):[{apk:Buffer.from('apk')}]};
  }};
  assert.equal(await sendStaffApk(bot,-123,123456,db),false);
  active=false;
  assert.equal(await sendStaffApk(bot,123456,123456,db),false);
  active=true;
  assert.equal(await sendStaffApk(bot,123456,123456,db),true);
  assert.equal(calls,1);
});
