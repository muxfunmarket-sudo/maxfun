#!/usr/bin/env bash
set -euo pipefail
sdk_tools="$1"
apk="$2"
package_name="$3"
expected_digest="${4,,}"

if [[ ! "$expected_digest" =~ ^[a-f0-9]{64}$ ]]; then
  echo "Configure the expected 64-character signing certificate fingerprint." >&2
  exit 1
fi

certificates="$("$sdk_tools/apksigner" verify --print-certs "$apk")"
mapfile -t digests < <(printf '%s\n' "$certificates" | sed -n 's/^Signer #[0-9][0-9]* certificate SHA-256 digest: //p')
if [[ "${#digests[@]}" != 1 || "${digests[0],,}" != "$expected_digest" ]]; then
  echo "APK does not match the expected signing certificate." >&2
  exit 1
fi
badging="$("$sdk_tools/aapt2" dump badging "$apk")"
if ! grep -Fq "package: name='$package_name' " <<< "$badging"; then
  echo "APK package does not match the release variant." >&2
  exit 1
fi
if grep -q '^application-debuggable' <<< "$badging"; then
  echo "Release APK is debuggable." >&2
  exit 1
fi
printf '%s\n' "$expected_digest"
