import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const run = promisify(execFile);

test('Android release job confines signing credentials to its release branch and keeps preview/debug', () => {
  const preview = read('.github/workflows/android-build.yml');
  const staff = read('.github/workflows/staff-android.yml');
  const release = read('.github/workflows/android-release.yml');
  const gradle = read('apps/android/app/build.gradle');
  assert.match(preview, /assembleDebug/);
  assert.match(staff, /assembleDebug/);
  assert.match(release, /branches: \[release\/android\]/);
  assert.match(release, /github\.ref == 'refs\/heads\/release\/android'/);
  assert.match(release, /MAXFUN_SIGNER_SHA256: \$\{\{ vars\.MAXFUN_SIGNER_SHA256 \}\}/);
  assert.match(release, /assembleRelease -PmaxfunRequireSigning=true/);
  assert.match(release, /if: matrix\.variant == 'customer'\n\s+uses: actions\/upload-artifact/);
  assert.doesNotMatch(release, /gh release|curl|id-token: write/);
  assert.match(gradle, /signingConfigs\s*\{[\s\S]*?release\s*\{/);
  assert.match(gradle, /signingConfig signingConfigs\.release/);
});

test('APK release verification rejects debuggable packages and a changed signing key', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maxfun-sign-test-'));
  try {
    const script = new URL('scripts/verify-android-release.sh', root).pathname;
    const apk = join(dir, 'fixture.apk');
    writeFileSync(apk, 'synthetic fixture');
    const signer = join(dir, 'apksigner');
    const aapt = join(dir, 'aapt2');
    writeFileSync(signer, '#!/bin/sh\nprintf "%s\\n" "Signer #1 certificate SHA-256 digest: $FIXTURE_DIGEST"\n');
    writeFileSync(aapt, '#!/bin/sh\nprintf "%s\\n" "package: name=\x27uz.maxfun.market\x27 versionCode=\x2710\x27 versionName=\x271.0.9\x27"\nif [ "$FIXTURE_DEBUGGABLE" = "yes" ]; then printf "%s\\n" application-debuggable; fi\n');
    chmodSync(signer, 0o700);
    chmodSync(aapt, 0o700);
    const expected = 'a'.repeat(64);
    const args = [script, dir, apk, 'uz.maxfun.market', expected];
    const call = (digest, debug = 'no', parameters = args) =>
      run('bash', parameters, { env: { ...process.env, FIXTURE_DIGEST: digest, FIXTURE_DEBUGGABLE: debug } });
    assert.equal((await call(expected)).stdout.trim(), expected);
    await assert.rejects(call('b'.repeat(64)), /certificate/i);
    await assert.rejects(call(expected, 'yes'), /debuggable/i);
    await assert.rejects(call(expected, 'no', [script, dir, apk, 'uz.maxfun.market.staff', expected]), /package/i);
    await assert.rejects(call(expected, 'no', [script, dir, apk, 'uz.maxfun.market', '']), /fingerprint/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
