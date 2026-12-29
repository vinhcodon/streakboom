# The first macOS release: a proposal

**Status:** proposal written 2026-12-28 for the author. **It decides nothing**: no ADR, no workflow, code or configuration changed, nothing built, signed or sent to Apple. Read at commit `e4edadd` (branch `macos-spike` with 0.12.0 merged in). Companions: [`../platform/macos.md`](../platform/macos.md) (the spike), [`../releasing.md`](../releasing.md), [`../../CODE_SIGNING.md`](../../CODE_SIGNING.md), [ADR-0132](../decisions/0132-one-repository-with-a-platform-layer-and-named-zones.md), [ADR-0197](../decisions/0197-the-macos-spike-targets-apple-silicon-on-macos-13-uses-objc2-and-the-menu-bar-item-opens-its-menu-on-a-click.md).

**How to read the claims.** `[S1]` is a source in section 12, read on 2026-12-28. A claim about our program carries `file:line`. **[Inference]** is reasoned and was not tried; **[Unverified]** has no good source. Nothing here about signing, notarization or a signed update has been run on this project.

## 1. The recommendation

1. **Sign with a Developer ID and notarize before anyone but the author gets a build.** It needs the paid Apple Developer Program, 99 USD a year [S5].
2. **The first Mac build is a Preview for a few adults, not a Stable** (next free Preview line, for example 0.13.x).
3. **One `dmg`, Apple Silicon only**, plus the `.app.tar.gz` the updater needs.
4. **CI builds the app without any key; the author's Mac signs and notarizes it.** This is the pattern the updater key already follows. No Apple secret goes to GitHub at first.
5. **The Mac has its own workflow file and its own update manifests**, so a Mac failure cannot stop or damage a Windows release. A separate manifest differs from the wording of ADR-0132 point 2, so it is a decision (D5).

## 2. Signing and notarization

### What exists
- The bundle targets are `nsis` only (`app/src-tauri/tauri.conf.json:37`). The macOS file holds the private API flag and the minimum system, 13.0 (`app/src-tauri/tauri.macos.conf.json:3`, `:7`). No signing identity, entitlements file or `Info.plist` is in the repository.
- `Streakboom.app` was built on the author's Mac with an ad-hoc linker signature and no team, and opened there without a refusal because it was never downloaded (`docs/plans/verification-debt.md:267`).
- `CODE_SIGNING.md:19` covers the Windows installer only. It says nothing built on a developer's computer is signed or published as signed.

### What an unsigned or ad-hoc signed app does to a downloader
- macOS warns that it cannot verify the app is free of malware. The way through is System Settings, Privacy & Security, **Open Anyway** [S6]. That button is there for about an hour after the attempt, and the login password is asked [S7].
- Since macOS Sequoia (15), Control-click no longer overrides Gatekeeper for software that is not signed correctly or notarized [S8].
- An ad-hoc signature does not avoid this [S1]. Its identity is also tied to that one version of the code, so macOS cannot carry a permission from one version to the next [S9].
- [Unverified] A downloaded ad-hoc bundle may instead be called "damaged", with no Open Anyway. Apple ties that message to modified or broken apps [S6]; what ours would show was not tried.

So an unsigned Mac build is harder to open than our unsigned Windows installer, and it asks for its permissions again at each update.

### The steps with Tauri 2
1. The author joins the Apple Developer Program. A free account cannot notarize [S1].
2. The Account Holder creates a **Developer ID Application** certificate; no other role can, except through Apple's cloud-managed certificates [S1][S10].
3. Sign with the hardened runtime and a secure timestamp, without the `get-task-allow` entitlement: these are Apple's conditions for notarization [S11]. Tauri turns the hardened runtime on by default [S4].
4. Notarize. Most submissions finish within 5 minutes and 98 percent within 15 [S12].
5. Staple the ticket, so Gatekeeper can find it without a network [S12].

What Tauri does by itself, read in its source on the `dev` branch (our pinned CLI is 2.12.4, `app/package-lock.json:493`, so this is to be confirmed):
- With credentials present it signs, notarizes and staples the `.app` [S13][S14].
- **With credentials missing it only warns and carries on** ("skipping app notarization") [S13]. A release step must therefore check the result with `codesign --verify`, `spctl --assess` and `stapler validate`, never the exit code alone.
- It signs the `dmg`; no notarization or stapling of the `dmg` was found in that file [S15]. Submitting and stapling the `dmg` is a separate step of ours. Apple accepts disk images for both [S11][S12].

### The secrets CI would need (names only)

| Purpose | Names | Source |
|---|---|---|
| The certificate | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `KEYCHAIN_PASSWORD` (for the temporary keychain of the example) | [S1] |
| The identity | `APPLE_SIGNING_IDENTITY` | [S1] |
| Notarization with an App Store Connect API key | `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_PATH` (a file written from a secret during the job) | [S1] |
| or with an Apple ID | `APPLE_ID`, `APPLE_PASSWORD` (app-specific), `APPLE_TEAM_ID` | [S1] |

`TAURI_SIGNING_PRIVATE_KEY`, the updater key, is **not** in this list: it stays on the maintainer's Windows computer (`docs/releasing.md:34`).

### Where to sign

| | On the author's Mac (recommended first) | In CI |
|---|---|---|
| How | CI builds the `.app` with no key and uploads it. A script on the Mac signs, notarizes, staples, makes the `dmg` and the archive, and adds them to the draft | The secrets sit in a GitHub environment |
| The private key | in the Mac's Keychain only | also on GitHub. With required reviewers a job gets environment secrets only after approval [S16], and workflows from forks get no secrets [S17] |
| Cost per release | a step on the Mac, then one on Windows | one approval, then the step on Windows |
| Agrees with `CODE_SIGNING.md:19` | yes: the build is still CI's | yes |

Either way `CODE_SIGNING.md` needs a macOS section first. If the app travels as a workflow artifact it must be put in a `tar`: artifact upload does not keep file permissions [S18].

**The name people see.** [Inference] An individual's certificate carries the legal name of the account holder and anyone with the app can read it. Apple's pages confirm the legal name for App Store sellers only [S19]. The author, who publishes under a display name, should check this before joining (D1).

## 3. The package

- **`dmg` or `zip`.** A ZIP cannot be stapled itself, only the app inside; a disk image can [S12]. A `dmg` also shows the "drag to Applications" step, which matters here:
  - Gatekeeper may open a downloaded app from a randomized, read-only location [S20].
  - [Inference] From there the updater could not replace the app, and the login item would hold a path that disappears (`tauri-plugin-autostart` 2.7.0 writes the path of the running program).
  - [Unverified] That moving the app into Applications ends this: Apple's engineer says the exact circumstances are undocumented and have changed [S21].
- So the app should notice when it runs outside an Applications folder, and then turn off the update and login-item switches with a sentence that says why. **Missing today.**
- In CI, Tauri does not apply icon sizes and positions to a `dmg` [S2]; making it on the author's Mac avoids that.
- **Apple Silicon only** is decided for now (ADR-0197 point 2), and nothing found argues against it. macOS 26 is the last version for Intel Macs, according to the press [S22]. A universal build would add a second architecture that nobody here can try. The download must say "Apple Silicon, macOS 13 or newer".
- [Unverified] The expected name, `Streakboom_<version>_aarch64.dmg`; no `dmg` was built.

## 4. The updater and one version for two platforms

### What exists

| Piece | Today |
|---|---|
| The app | Updates are off on macOS in two places (`app/src-tauri/src/updater.rs:145`, `:240`); a test expects that (`:341`). The test override `STREAKBOOM_UPDATE_URL` has no effect there either, as the return at `:240` comes first |
| Manifest | One entry, `windows-x86_64` (`scripts/windows/release-lib.ps1:113`, `scripts/windows/release.ps1:75`) |
| CI | One Windows build and a draft release that waits for it (`.github/workflows/release.yml:36`, `:144`). CI makes no updater files (`.github/ci/tauri.ci.conf.json`) |
| Finish | `release-finish.ps1` takes only `*_x64-setup.exe` (`:53`), needs a **draft** (`:75`), signs, verifies, writes the manifest and publishes |
| Pull requests | `ci.yml:70` has a macOS job that compiles only |

### What the plugin does (read in the source of the pinned 2.14.1)
- On an Apple Silicon Mac it looks for `darwin-aarch64-<bundle type>`, then `darwin-aarch64` (`updater.rs`, `get_urls`).
- **A newer version with no entry for the Mac is an error, not "no update"** (`TargetsNotFound`). In our app that becomes a retry, a `check_failed` line (`app/src-tauri/src/updater.rs:163-171`) and "update failed" on a check by hand (`app/src/routes/settings/+page.svelte:187`).
- The whole manifest is parsed before the version is compared; Tauri's documentation says every entry must be valid and complete [S3]. **One malformed Mac entry would break updates for every Windows copy.**
- It installs by swapping the bundle in place. If it lacks the right to write there, it asks for an administrator password.

### One manifest or two

| | A. One `latest.json` with both entries (the wording of ADR-0132) | B. A separate `latest-macos.json` (recommended) |
|---|---|---|
| Mac build fails or is late | Mac copies get an error until the entry is added, unless the app treats "no entry" as "no update" | Mac copies still see the last Mac version |
| A mistake in the Mac entry | can stop Windows updates | cannot reach Windows |
| Script change | the shared path of the Windows release | mostly new code beside it |
| Cost | none extra | two more files in `updates/`, and an amendment to ADR-0132 |

ADR-0132's main point holds in both: **one product version, one tag, one GitHub release with both installers.** The separate files would be `updates/latest-macos.json` and `updates/preview-macos.json`, with the same rules as today's.

### The flow proposed
1. The tag `vX.Y.Z` starts `release.yml`, **unchanged**. It makes the draft with the Windows installer.
2. A new `release-macos.yml` builds the Mac app from the same tag. It is a separate workflow, so no Windows job waits for it. At first it is started by hand.
3. On the Mac, a new `scripts/macos/` script signs, notarizes, staples and checks. It then makes the `dmg` and, **from the stapled app**, `Streakboom.app.tar.gz`, and uploads both to the draft.
4. On Windows, `release-finish.ps1` looks for the Mac archive:
   - **present:** it signs it with the same updater key, verifies it with `updater-verify` (which takes any file) and writes the Mac manifest;
   - **absent or failing a check:** it says so, publishes Windows and leaves the Mac manifest alone. The notes then say "Windows only", as ADR-0132 point 2 asks.
5. A late Mac build of the same version needs a way to add its files to a **published** release. Today's script refuses anything but a draft, so this is a new, separate mode.

### Two traps in today's scripts
- **Pruning can delete the Mac's only download.** The scripts keep the newest two releases of a channel (`scripts/windows/release-lib.ps1:19-24`). If the Mac misses two versions in a row, the release its manifest points to is deleted. Pruning must also keep any release a Mac manifest names.
- **`release.ps1`, the all-local fallback, knows only Windows.** With one shared manifest it would drop the Mac entry; with separate files it is harmless.

## 5. What a signed update keeps

| Thing | Today | Across an update signed by the same team | To do or to check |
|---|---|---|---|
| **Code identity** | ad hoc, tied to one build | Developer ID code is recognised by the bundle identifier and the Team ID [S9] | Never change `com.streakboom.app` or the team. [Inference] Going from the ad-hoc build to the signed one counts as a new program, so the author's Mac may ask once more |
| **Hardened runtime** | off in the spike's build [Inference] | stays as signed | It blocks JIT and unsigned code unless excepted [S23]. [Inference] WKWebView runs page scripts outside our process, so no exception should be needed. **Start with no entitlements** and add one only for a failure that was seen |
| **Keychain item** | the login keychain through `keyring` 3.6.3 (`app/src-tauri/src/brain.rs:786`) | [Inference] readable without a question, as the identity is stable. Apple names unexpected keychain alerts as an effect of a changed identity [S9] | A real key, one signed version, then the next. The newer data protection keychain needs entitlements and a profile [S24]: not proposed |
| **Screen Recording** | asked by the switch only (ADR-0196), and the switch exists in no Stable build (ADR-0207) | [Inference] kept, by the same identity rule. Separately, macOS 15 and later asks people to confirm it again, about monthly, according to the press [S25] | Update a copy that has the permission. ADR-0196 expects a usage description in `Info.plist`; **no such key was found in Apple's list** [S26], so our own sentence before the request stays the explanation |
| **Login item** | a LaunchAgent (`app/src-tauri/src/lib.rs:2211`) that holds the program's full path | [Inference] keeps working while the app stays in the same place; breaks if it is moved or renamed | Log out and in, before and after an update. Apple's `SMAppService` (macOS 13 and later [S27]) follows the app itself, but the plugin's 2.7.0 does not offer it: later |
| **The data folder** | `~/Library/Application Support/com.streakboom.app/` | outside the bundle, so not touched [Inference] | Check `pet.json` before and after |

**The certificate.** If it expires, apps already signed keep running and a new one is needed to sign updates. If it is **revoked**, installed copies stop launching [S10]. Losing or leaking it is therefore serious, as with the updater key.

## 6. Preview and Stable on the Mac

- **The rule needs no change.** The channel is read from the version (`app/src-tauri/src/updater.rs:36`), so odd is Preview and even is Stable on the Mac too.
- Previews are built from `main` ([`../../spec/16-versioning.md`](../../spec/16-versioning.md)), so **`macos-spike` must be merged before the first Mac Preview**.
- Both channels share one identifier, so they share the data, the Keychain items and the permissions, and replace each other in Applications. That is the Windows behaviour (ADR-0090 point 7). A separate Preview identifier would split all three: not proposed.
- The Screen Recording request can appear only in Previews (ADR-0207).
- The first Mac Stable is then the ordinary promotion: the first even version whose Mac build passed section 7.

## 7. What must be verified first

"Must" means before the build it names reaches anyone but the author. The rows are those of `docs/plans/verification-debt.md:267-275`.

| Row | Must, before the first Preview | Must, before a Stable | Can wait |
|---|---|---|---|
| **M-1** build | the signed, notarized `dmg` downloaded with a browser and opened **on another Mac**; a real key kept across a restart and an update | macOS 13, or raise the floor (D7) | Intel (not supported) |
| **M-2** menu bar | Settings and Quit always reachable, also with a crowded menu bar and a notch: there is no Dock icon as a second way in | the menu in Vietnamese and Japanese; dark menu bar | the default application menu |
| **M-3** window | Peak speaking while the person types takes no focus | a second monitor; the Dock at the side or hidden | Stage Manager, Mission Control |
| **M-4** window map | Windows after the shared change: closed or accepted in PR 37 | a second monitor | stacked windows at several heights |
| **M-5** busy | Peak quiet during a real full-screen program | a display without a notch; hidden Dock | fast user switching |
| **M-6** picture | the request, a refusal and a withdrawal; Peak absent from its own picture (Previews have the switch) | nothing (not in Stable, ADR-0207) | macOS 14, a second monitor |
| **M-7** login item, texts | autostart on, log out, log in; then off, and really gone | the same after an update; the texts in three languages | the flick, `raise_own` |
| **M-8** full screen | a click where the unseen Peak stands reaches the film | a film in a browser, a video call | PowerPoint, games |
| **M-9** Paws and the chat box | inviting Paws, typing (Vietnamese input too), seeing Paws out, the box after it loses the keyboard | the box over full screen; Japanese input | the global shortcut, if the notes say it is missing |

**New checks no M-row holds yet** (proposed for the list; this document does not edit it): the update from one signed build to the next; an update from a non-administrator account; the app started from the `dmg` or from Downloads; uninstalling (dragging the app to the Trash leaves the login item, the data and the keys, so a short text is needed); a Windows release while the Mac manifest is missing or wrong.

**Texts to change with the first public Mac build:** `README.md`, `docs/privacy.md`, `CODE_SIGNING.md`, `docs/features.md`, `docs/PROJECT.md` (`:24` lists a macOS port as not done). The website gets a handoff note.

## 8. Costs

| Item | Cost | Source, read 2026-12-28 |
|---|---|---|
| Apple Developer Program | **99 USD a year**, local currency where available | [S5] |
| Fee waiver | named for nonprofits, schools and government bodies; individuals are not named | [S5] |
| Certificate and notarization | [Inference] inside the membership; no separate price found | [S1][S5] |
| GitHub's macOS runners | free for a public repository (0.062 USD a minute if private) | [S28] |
| A second Mac for the download test | not priced; a borrowed one is enough | |

If the membership lapses, installed copies keep running and can still be downloaded; a new certificate needs a membership again [S10]. [Inference] Notarizing an update also needs one, so 99 USD a year is the price of being able to fix a Mac bug.

## 9. Decisions for the author

**D1. The Apple Developer Program (99 USD a year)?**
(a) **Join as an individual, after checking which name the certificate shows (recommended).** (b) Do not join: the Mac stays "build it from source". (c) Hand out ad-hoc builds with the Open Anyway steps: not advised, for section 2's reasons.
**Answered 2026-12-28: "Chưa tham gia" (not joined yet).** Neither (b) nor (c) was chosen. Until the author joins, MR-1 and every stage that needs a signed build (MR-3 to MR-5) wait, and no Mac build is handed out. D2, D6 and D7 are still open.

**D2. Which build comes first?**
(a) **A Preview for a few adults with a Mac, then a Stable (recommended).** (b) Straight into the next Stable. (c) A signed build for the author alone first, handed to nobody.

**D3. The package?**
(a) **`dmg`, Apple Silicon (recommended; ADR-0197 stays).** (b) `zip`, Apple Silicon. (c) `dmg`, universal.
**Answered 2026-12-28:** `dmg`, Apple Silicon (a), ADR-0217.

**D4. Where is it signed?**
(a) **On the author's Mac, from the app CI built (recommended until a few releases have gone well).** (b) In CI, with secrets in an environment the author approves each time. (c) Built and signed on the Mac: simplest, but it breaks the rule at `CODE_SIGNING.md:19`.
**Answered 2026-12-28:** on the author's Mac (a), ADR-0217.

**D5. The update manifest?**
(a) **Separate files for the Mac (recommended; amends ADR-0132 point 2).** (b) One file with both entries, plus a strict check of the file before publishing and an app that reads "no entry" as "no update".
**Answered 2026-12-28:** separate files for the Mac (a), ADR-0217.

**D6. When the Mac build fails on release day?**
(a) **Windows is published on time, the notes say "Windows only", and the Mac joins the same version later or waits for the next (recommended; ADR-0132 already leans this way).** (b) Both wait.

**D7. The oldest macOS?**
(a) **Keep 13 for the Preview and say it is untried; before a Stable, try it or raise the floor (recommended).** (b) Raise it to 14 now, which also gives the picture one behaviour (ADR-0196). (c) Only the version the author runs.

## 10. The staged plan

Each stage starts on the author's order. No stage depends on a later one.

| Stage | Work | Done when |
|---|---|---|
| **MR-0** Decide | D1 to D7; ADRs with numbers from the coordinator; `macos-spike` reviewed and merged | the ADRs are accepted and `main` builds on both systems |
| **MR-1** One signed app (**waits for D1**) | the author joins and makes the certificate **personally; no session sees it**; bundle settings; the `scripts/macos/` script | the `dmg`, downloaded on another Mac, opens without Open Anyway, and Peak, the Keychain and the chat work under the hardened runtime |
| **MR-2** CI build | `release-macos.yml` by hand, no secrets | the CI app, signed on the Mac, passes the checks of MR-1 |
| **MR-3** Updates | updates on for macOS; the Mac manifests; `release-finish.ps1`, pruning and their tests; the notice for an app outside Applications | a rehearsal updates one signed build to the next with the key, the permission, the login item and `pet.json` intact, **and** a Windows rehearsal with no Mac files behaves as today |
| **MR-4** First Preview | the "must" column of section 7; notes in `CHANGELOG-preview.md` | a few adults run it, and one real update has reached them |
| **MR-5** First Stable | the "before a Stable" column; README, privacy, signing policy, website | the author orders the release by name |

MR-1 comes before CI because it answers the largest unknown: whether the program runs as today once hardened and notarized.

## 11. Not verified

- Nothing in this plan has been run. Every [Inference] above waits for MR-1 or MR-3.
- The Tauri bundler was read on its `dev` branch, not at our version.
- Apple's forum refused automated reading; [S21] was seen as a search excerpt only. The press stands in for Apple on the end of Intel support and the monthly confirmation, also as search excerpts.
- How macOS 27 names our login item, and whether it shows the developer's name: Apple's pages read here do not say.
- Whether an individual's Developer ID shows the legal name.

## 12. Sources (all read 2026-12-28)

| | Page |
|---|---|
| S1 | Tauri, macOS code signing: <https://v2.tauri.app/distribute/sign/macos/> |
| S2 | Tauri, DMG: <https://v2.tauri.app/distribute/dmg/> |
| S3 | Tauri, updater: <https://v2.tauri.app/plugin/updater/> |
| S4 | Tauri, configuration: <https://v2.tauri.app/reference/config/#macosconfig> |
| S5 | Apple, what the program includes: <https://developer.apple.com/programs/whats-included/>, and enrollment: <https://developer.apple.com/support/enrollment/> |
| S6 | Apple Support, safely open apps (published 2026-05-27): <https://support.apple.com/en-us/102445> |
| S7 | Apple, Mac User Guide: <https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac> |
| S8 | Apple Developer News, 2024-08-06: <https://developer.apple.com/news/?id=saqachfa> |
| S9 | Apple TN3127, code signing requirements: <https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements> |
| S10 | Apple, Developer ID: <https://developer.apple.com/support/developer-id/> |
| S11 | Apple, notarizing: <https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution> |
| S12 | Apple, customizing notarization: <https://developer.apple.com/documentation/security/customizing-the-notarization-workflow> |
| S13 | Tauri source, `app.rs`: <https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-bundler/src/bundle/macos/app.rs> |
| S14 | Tauri source, `tauri-macos-sign`: <https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-macos-sign/src/lib.rs> |
| S15 | Tauri source, `dmg/mod.rs`: <https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-bundler/src/bundle/macos/dmg/mod.rs> |
| S16 | GitHub, environments: <https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments> |
| S17 | GitHub, using secrets: <https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets> |
| S18 | GitHub, `upload-artifact`: <https://github.com/actions/upload-artifact> |
| S19 | Apple, enrollment: <https://developer.apple.com/support/enrollment/> |
| S20 | Apple Platform Security, Gatekeeper: <https://support.apple.com/guide/security/gatekeeper-and-runtime-protection-sec5599b66df/web> |
| S21 | Apple Developer Forums, App Translocation Notes (search excerpt): <https://developer.apple.com/forums/thread/724969> |
| S22 | MacRumors, 2025-06-09 (search excerpt): <https://www.macrumors.com/2025/06/09/intel-macs-no-more-updates/> |
| S23 | Apple, hardened runtime: <https://developer.apple.com/documentation/security/hardened-runtime> |
| S24 | Apple TN3137, Mac keychains: <https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains> |
| S25 | MacRumors, 2024-08-15 (search excerpt): <https://www.macrumors.com/2024/08/15/macos-sequoia-screen-recording-app-permissions/> |
| S26 | Apple, protected resources: <https://developer.apple.com/documentation/bundleresources/protected-resources> |
| S27 | Apple, `SMAppService`: <https://developer.apple.com/documentation/servicemanagement/smappservice> |
| S28 | GitHub, Actions billing: <https://docs.github.com/en/billing/concepts/product-billing/github-actions> |
