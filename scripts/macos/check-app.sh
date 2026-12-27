#!/bin/bash
# Checks a built Streakboom.app: the version is the project's, Apple Silicon, the oldest macOS it says, the icon, the third-party notices, and a
# signature that is whole. With --release it also wants a Developer ID, the hardened runtime and a stapled notarization ticket, and fails without them:
# Tauri only warns when it skips notarization, so the exit code of a build proves nothing (docs/plans/macos-release-proposal.md, section 2).
# Usage: scripts/macos/check-app.sh <path/Streakboom.app> [--release]
set -uo pipefail
app="${1:?the path of the .app}"; release="${2:-}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
bad=0
ok()  { echo "ok    $1"; }
no()  { echo "WRONG $1"; bad=1; }
is()  { if [ "$2" = "$3" ]; then ok "$1: $2"; else no "$1: $2, expected $3"; fi; }
key() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist" 2>/dev/null; }
json() { node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(process.argv[2].split(".").reduce((o,k)=>o?.[k],c)??"")' "$1" "$2"; }

[ -d "$app" ] || { echo "no app at $app"; exit 1; }
conf="$root/app/src-tauri/tauri.conf.json"; mac="$root/app/src-tauri/tauri.macos.conf.json"
exe="$app/Contents/MacOS/$(key CFBundleExecutable)"
is "version" "$(key CFBundleShortVersionString)" "$(json "$conf" version)"
is "identifier" "$(key CFBundleIdentifier)" "$(json "$conf" identifier)"
is "oldest macOS" "$(key LSMinimumSystemVersion)" "$(json "$mac" bundle.macOS.minimumSystemVersion)"
is "architecture" "$(lipo -archs "$exe" 2>/dev/null)" "arm64"
icon="$(key CFBundleIconFile)"; if [ -n "$icon" ] && ls "$app/Contents/Resources/${icon%.icns}.icns" >/dev/null 2>&1; then ok "icon"; else no "icon missing"; fi
if find "$app/Contents/Resources" -name 'THIRD-PARTY-NOTICES*' | grep -q .; then ok "third-party notices"; else no "third-party notices missing"; fi
if [ "$release" = "--release" ]; then
  sig="$(codesign -dvv "$app" 2>&1)"
  if codesign --verify --deep --strict "$app" 2>/dev/null; then ok "signature whole"; else no "signature not whole"; fi
  if grep -q "Authority=Developer ID Application" <<<"$sig"; then ok "Developer ID"; else no "no Developer ID"; fi
  if grep -q "flags=.*runtime" <<<"$sig"; then ok "hardened runtime"; else no "no hardened runtime"; fi
  if xcrun stapler validate "$app" >/dev/null 2>&1; then ok "notarization ticket stapled"; else no "no stapled ticket"; fi
  if spctl --assess --type execute "$app" >/dev/null 2>&1; then ok "Gatekeeper accepts it"; else no "Gatekeeper refuses it"; fi
fi
exit $bad
