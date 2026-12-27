# ADR-0217: The Mac build is signed on the author's Mac, is an Apple Silicon dmg, and has its own update manifests

- **Status:** accepted on 2026-12-28; the script and the app's side are built on `macos-spike`, nothing has been signed. The number is provisional until the coordinator confirms it. Amends ADR-0132 point 2.
- **Date:** 2026-12-28
- **Decided by:** Vinh (author), three multiple choices (D3, D4 and D5 of `docs/plans/macos-release-proposal.md`, which has the reasons and the sources).

## Decision
1. **Where it is signed (D4).** CI builds the app without any key (`.github/workflows/macos-build.yml`). `scripts/macos/sign-app.sh` on the author's Mac signs it with the Developer ID in the Keychain, has Apple notarize it, staples and checks it. No Apple secret is on GitHub, and no session sees a password.
2. **The package (D3).** One `dmg` for Apple Silicon, with the archive the updater needs. No Intel build: nobody here can try one.
3. **The updates (D5).** The Mac reads `updates/latest-macos.json` and `updates/preview-macos.json`, never the Windows files, and Windows never reads the Mac's. One version, one tag and one GitHub release stay, as in ADR-0132.

## Rejected
- Signing on GitHub: fewer steps by hand, but the key would be in one more place.
- A `zip` (no step that puts the app in Applications, and it cannot carry Apple's ticket), and a `dmg` that also runs on Intel.
- One manifest for both systems: one wrong Mac entry could stop the updates of every Windows copy.

## Consequences
- Updates stay off on the Mac until its first release (`MAC_RELEASED` in `updater.rs`), and work only from an Applications folder.
- Still to be written, on Windows, where the updater's key is: the Mac step of `release-finish.ps1` (sign the archive, verify it, write the Mac manifest), and pruning that keeps every release a Mac manifest names.
- Joining the Apple Developer Program (D1) is not decided by this.

## Charter check
Nothing new is sensed or sent. A failure on one system does not reach the people on the other.
