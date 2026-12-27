#!/bin/bash
# Turns the unsigned Streakboom.app that CI built (.github/workflows/macos-build.yml) into what people download (ADR-0217):
# signs it with the Developer ID in this Mac's Keychain and the hardened runtime, has Apple notarize it, staples the ticket, makes the dmg
# (signed, notarized and stapled too) and the archive of the updater from the stapled app, and checks everything again. It uploads nothing.
#
#   scripts/macos/sign-app.sh <Streakboom.app or .app.tar.gz> --version 0.13.0 [--profile streakboom-notary] [--rehearse]
#
# --rehearse   signs ad hoc and asks Apple nothing: it tries every other step on a Mac without a certificate. The files say REHEARSAL.
# --profile    the name under which the author stored the notarization login (once, typed by the author: xcrun notarytool store-credentials).
# No password or key is an argument here, and none is printed. The updater's signature is made afterwards on the maintainer's Windows computer.
# The work is done in a temporary folder that macOS clears by itself; the files reach dist/ only after every check has passed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
src=""; version=""; profile="streakboom-notary"; rehearse=0
while [ $# -gt 0 ]; do
  case "$1" in
    --version) version="${2:?}"; shift 2 ;;
    --profile) profile="${2:?}"; shift 2 ;;
    --rehearse) rehearse=1; shift ;;
    -*) echo "unknown option $1" >&2; exit 2 ;;
    *) src="$1"; shift ;;
  esac
done
[ -n "$src" ] && [ -e "$src" ] || { echo "give the .app or its .tar.gz" >&2; exit 2; }
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "give --version x.y.z" >&2; exit 2; }

work="$(mktemp -d)"
out="$root/dist/macos"; name="Streakboom_${version}_aarch64"
if [ "$rehearse" = 1 ]; then out="$root/dist/macos-rehearsal"; name="REHEARSAL_$name"; fi
dmg="$work/$name.dmg"; archive="$work/$name.app.tar.gz"
mkdir -p "$out" "$work/stage" "$work/mnt" "$work/tar"
step() { echo; echo "== $1"; }

step "The app CI built"
if [ -d "$src" ]; then ditto "$src" "$work/stage/Streakboom.app"; else tar -xzf "$src" -C "$work/stage"; fi
app="$work/stage/Streakboom.app"
"$here/check-app.sh" "$app" --version "$version"

if [ "$rehearse" = 1 ]; then
  identity="-"; stamp="--timestamp=none"
else
  # exactly one, so that the wrong certificate is never picked in silence
  ids="$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application: .*\)"$/\1/p' | sort -u)"
  [ "$(grep -c . <<<"$ids" || true)" = 1 ] || { echo "expected one Developer ID Application certificate in the Keychain, found: ${ids:-none}" >&2; exit 1; }
  identity="$ids"; stamp="--timestamp"
fi

notarize() { # a file; fails unless Apple says Accepted
  if [ "$rehearse" = 1 ]; then echo "rehearsal: $(basename "$1") is not sent to Apple"; return; fi
  local res id status
  res="$(xcrun notarytool submit "$1" --keychain-profile "$profile" --wait --output-format json)" || true
  id="$(plutil -extract id raw -o - - <<<"$res" 2>/dev/null || true)"
  status="$(plutil -extract status raw -o - - <<<"$res" 2>/dev/null || true)"
  echo "$(basename "$1"): ${status:-no answer}"
  if [ "$status" != "Accepted" ]; then
    if [ -n "$id" ]; then xcrun notarytool log "$id" --keychain-profile "$profile" || true; fi
    exit 1
  fi
}
staple() { if [ "$rehearse" = 1 ]; then echo "rehearsal: nothing to staple"; else xcrun stapler staple "$1"; fi; }
flags=(--version "$version"); if [ "$rehearse" = 0 ]; then flags+=(--release); fi

step "Sign and notarize the app"
codesign --force --options runtime "$stamp" --sign "$identity" "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$work/app.zip"
notarize "$work/app.zip"
staple "$app"
"$here/check-app.sh" "$app" "${flags[@]}"

step "The archive of the updater, from the stapled app"
tar -C "$work/stage" -czf "$archive" Streakboom.app

step "The dmg"
ln -s /Applications "$work/stage/Applications"
hdiutil create -quiet -volname "Streakboom $version" -srcfolder "$work/stage" -fs HFS+ -format UDZO "$dmg"
codesign --force "$stamp" --sign "$identity" "$dmg"
notarize "$dmg"
staple "$dmg"

step "What people will get"
bad=0
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$work/mnt" "$dmg"
"$here/check-app.sh" "$work/mnt/Streakboom.app" "${flags[@]}" || bad=1
codesign --verify --deep --strict "$work/mnt/Streakboom.app" || bad=1
hdiutil detach -quiet "$work/mnt" || bad=1
tar -xzf "$archive" -C "$work/tar"
"$here/check-app.sh" "$work/tar/Streakboom.app" "${flags[@]}" || bad=1
codesign --verify --deep --strict "$work/tar/Streakboom.app" || bad=1
if [ "$rehearse" = 0 ]; then
  xcrun stapler validate "$dmg" || bad=1
  spctl --assess --type open --context context:primary-signature "$dmg" || bad=1
fi
if [ "$bad" != 0 ]; then echo "WRONG: nothing was put in $out" >&2; exit 1; fi
mv -f "$dmg" "$archive" "$out/"
(cd "$out" && shasum -a 256 "$name.dmg" "$name.app.tar.gz")
echo; echo "Ready in $out"
if [ "$rehearse" = 1 ]; then echo "A REHEARSAL: signed ad hoc, not notarized. Not for handing out."; fi
