// Release assets come only from the MAXFUN preview workflow, never a supplied URL or a redirect.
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

export function mountAppUpdate(api){
 api.get('/app/update',(_req,res)=>{
  res.set('Cache-Control','no-store');
  res.json(appUpdateManifest());
 });
}
