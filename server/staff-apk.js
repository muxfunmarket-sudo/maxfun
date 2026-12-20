import { createHash, createPublicKey, verify } from 'node:crypto';
import express from 'express';
import { activeTelegramStaff } from './staff-auth.js';

const issuer = 'https://token.actions.githubusercontent.com';
const workflow = 'muxfunmarket-sudo/maxfun/.github/workflows/staff-android.yml@refs/heads/codex/maxfun';
const maxBytes = 25_000_000;
let jwkCache;

async function githubKey(kid) {
  if (!jwkCache || jwkCache.expires < Date.now()) {
    const response = await fetch(issuer + '/.well-known/jwks', {redirect:'error', signal:AbortSignal.timeout(5000)});
    if (!response.ok) throw Error('oidc_keys_unavailable');
    const {keys} = await response.json();
    jwkCache = {keys,expires:Date.now()+600_000};
  }
  const jwk = jwkCache.keys.find(key => key.kid === kid && key.kty === 'RSA' && (!key.alg || key.alg === 'RS256'));
  return jwk && createPublicKey({key:jwk,format:'jwk'});
}

export async function verifyStaffApkOidc(token, origin, digest, keyFor = githubKey, now = Math.floor(Date.now()/1000)) {
  try {
    if (!origin || !/^[a-f0-9]{64}$/.test(digest) || token.length > 12000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
    const [head, body, signature] = token.split('.');
    const {alg,kid} = JSON.parse(Buffer.from(head,'base64url'));
    const claims = JSON.parse(Buffer.from(body,'base64url'));
    if (alg !== 'RS256' || typeof kid !== 'string' || !/^[\w-]{1,160}$/.test(kid)) return null;
    if (claims.iss !== issuer || claims.aud !== origin + '/api/v1/internal/staff-apk#sha256=' + digest ||
        claims.repository !== 'muxfunmarket-sudo/maxfun' || claims.ref !== 'refs/heads/codex/maxfun' ||
        claims.workflow_ref !== workflow || claims.workflow_sha !== claims.sha || (claims.job_workflow_ref && claims.job_workflow_ref !== workflow) ||
        !['workflow_dispatch','push'].includes(claims.event_name) || claims.runner_environment !== 'github-hosted' ||
        !Number.isInteger(claims.exp) || claims.exp <= now || !Number.isInteger(claims.nbf) || claims.nbf > now + 15 ||
        !Number.isInteger(claims.iat) || claims.iat < now - 360 || claims.iat > now + 15 ||
        !/^[a-f0-9]{40}$/.test(claims.sha) || !/^[1-9][0-9]{0,17}$/.test(claims.run_id) ||
        !/^[1-9][0-9]{0,8}$/.test(claims.run_attempt)) return null;
    const key = await keyFor(kid);
    return key && verify('RSA-SHA256',Buffer.from(head+'.'+body),key,Buffer.from(signature,'base64url')) ? claims : null;
  } catch { return null; }
}

export function mountStaffApkUpload(api,db) {
  api.put('/internal/staff-apk', async (req,res,next) => {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    const origin = process.env.PUBLIC_BASE_URL?.replace(/\/$/,'');
    if (!token || !origin?.startsWith('https://')) return res.sendStatus(403);
    const claims = await verifyStaffApkOidc(token,origin,req.get('x-apk-sha256'));
    if (!claims) return res.sendStatus(403);
    if (!req.is('application/vnd.android.package-archive') || req.get('content-encoding')) return res.sendStatus(415);
    req.staffApkClaims = claims;
    next();
  }, express.raw({type:'application/vnd.android.package-archive',limit:maxBytes,inflate:false}),async (req,res) => {
    const {body} = req;
    if (!Buffer.isBuffer(body) || body.length < 1024 || body.subarray(0,4).toString('hex') !== '504b0304') return res.sendStatus(400);
    const hash = createHash('sha256').update(body).digest('hex');
    if (hash !== req.get('x-apk-sha256')) return res.sendStatus(400);
    const {run_id,run_attempt,sha} = req.staffApkClaims;
    await db.query(`INSERT INTO staff_apk(singleton,workflow_run,workflow_attempt,commit_sha,digest,apk)
      VALUES (true,$1,$2,$3,$4,$5) ON CONFLICT(singleton) DO UPDATE SET
      workflow_run=excluded.workflow_run, workflow_attempt=excluded.workflow_attempt,commit_sha=excluded.commit_sha,
      digest=excluded.digest,apk=excluded.apk,uploaded_at=now()
      WHERE (staff_apk.workflow_run, staff_apk.workflow_attempt) < (excluded.workflow_run,excluded.workflow_attempt)`,
        [run_id,run_attempt,sha,hash,body]);
    const {rows:[stored]} = await db.query('SELECT digest FROM staff_apk WHERE singleton');
    return res.sendStatus(stored?.digest === hash ? 204 : 409);
  });
}

export async function sendStaffApk(telegram, chatId, telegramId, db) {
  if (!/^[1-9][0-9]*$/.test(String(telegramId)) || String(chatId) !== String(telegramId)) return false;
  if (!await activeTelegramStaff(db,telegramId)) return false;
  const {rows:[stored]} = await db.query('SELECT apk FROM staff_apk WHERE singleton');
  if (!stored) return false;
  if (!await activeTelegramStaff(db,telegramId)) return false;
  await telegram.sendDocument(chatId,{source:Buffer.from(stored.apk),filename:'MAXFUN-Business.apk'},{protect_content:true});
  return true;
}
