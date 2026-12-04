// Legacy installers keep the preview contract; signed customer builds opt into a separate channel.
const releasePath = /^https:\/\/github\.com\/muxfunmarket-sudo\/maxfun\/releases\/download\/maxfun-android-preview-[a-f0-9]{9}\/MAXFUN-v(1\.0\.(0|[1-9]\d{0,5}))\.apk$/;
const signerHash = /^[a-f0-9]{64}$/i;

export function appUpdateManifest(env = process.env) {
 const url=env.MAXFUN_APK_URL||'';
 const match=releasePath.exec(url);
 if(!match)return {available:false};
 const sha=env.MAXFUN_APK_SIGNER_SHA256||'';
 return {
  available:true,
  url,
  version:match[1],
  // 1.0.1 = Android versionCode 2, 1.0.2 = 3, etc.
  versionCode:Number(match[2])+1,
  signerSha256:signerHash.test(sha)?sha.toLowerCase():null,
 };
}

const stableVersion=/^(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})\.(?:0|[1-9][0-9]{0,5})(?![\s\S])/;
export function stableAppUpdateManifest(env = process.env) {
 const version=env.MAXFUN_RELEASE_VERSION??'';
 const code=env.MAXFUN_RELEASE_VERSION_CODE??'';
 const versionCode=Number(code);
 const signer=env.MAXFUN_RELEASE_SIGNER_SHA256??'';
 const url=env.MAXFUN_RELEASE_APK_URL??'';
 if(!stableVersion.test(version)||!/^([1-9][0-9]{0,9})(?![\s\S])/.test(code)||versionCode>2100000000||!signerHash.test(signer)
   ||url!=='https://github.com/muxfunmarket-sudo/maxfun/releases/download/maxfun-android-release-v'+version+'/MAXFUN-v'+version+'.apk')return {available:false};
 return {available:true,channel:'release',packageId:'uz.maxfun.market',version,versionCode,url,signerSha256:signer.toLowerCase()};
}

export function mountAppUpdate(api){
 api.get('/app/update',(req,res)=>{
  res.set('Cache-Control','no-store');
  const channel=req.query.channel;
  res.json(channel===undefined?appUpdateManifest():channel==='release'?stableAppUpdateManifest():{available:false});
 });
}
