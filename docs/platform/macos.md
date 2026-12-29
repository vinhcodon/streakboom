# Streakboom on macOS (a working document of the spike)

**Status:** started 2026-11-21 (ADR-0132; the author has a Mac with Apple Silicon and develops and tries it on his own machine first). **M0 was reached on 2026-12-07** (the last section); the "to verify" column below still comes from general knowledge, not from a run. The session on the Mac keeps this file true as it learns; the facts stay here, the choices go to ADRs and the checks to `docs/plans/verification-debt.md` (prefix **M-n** for the macOS checks).

## Scope of the spike (not distribution)
Run on the author's Mac, from source (`npm run tauri dev`). **Not in scope now:** signing, notarization, a `dmg`, the auto-update, the CI release, a download on the website (each comes with the first distribution; Apple Developer account and the oldest macOS supported are open).

## The boundary
Everything the program asks of the system goes through `app/src-tauri/src/platform/`: `windows.rs` (done) and `macos.rs` (stubs that say "unknown"; the contract is in `mod.rs`). The page (TypeScript) is shared and calls only Tauri commands. A macOS function is done when it replaces its stub, has a test where one can exist, and has a line in the table below.

## Milestones
| | Milestone | Done when |
|---|---|---|
| M0 | Compiles and opens | `cargo check` and `npm run tauri dev` work on the Mac; the Peak window is transparent and visible; the key store is the Keychain (not the mock) |
| M1 | The window behaves | always on top, clicks pass through the transparent part, no Dock icon (a menu bar item), shown on every Space and over full-screen apps, drag and the chat and settings windows work |
| M2 | The senses (one at a time) | idle time and the primary button; the list of windows for the ground; busy (full-screen, presenting); the picture of the screen (**the Screen Recording permission**; the Settings switch stays off by default; needs its own ADR and text) |
| M3 | The comparison | a table of what behaves the same, differently or not yet (**written on 2026-12-10**, the section below) |

## What is known to differ, and what to try (all to verify on the Mac)
| Contract function | Windows today | macOS idea (to verify) |
|---|---|---|
| `busy_now` | `SHQueryUserNotificationState` | a window that covers the screen, or `NSApplication` presentation options; the session locked: the lock state |
| `primary_button_raw` | `GetAsyncKeyState` | `NSEvent.pressedMouseButtons` or `CGEventSourceButtonState` |
| `last_input_idle_ms` | `GetLastInputInfo` | `CGEventSourceSecondsSinceLastEventType` (no permission needed) |
| `timer_period` | `timeBeginPeriod` | nothing to do |
| `show_without_activating` | `SW_SHOWNOACTIVATE` | `orderFrontRegardless`, no activation |
| `ground_of_point`, `window_id_at`, `window_holds` | the window at a point, its handle, its rectangle | `CGWindowListCopyWindowInfo`: the rectangles and layers need no permission; **titles and owner names are not read** (the privacy contract) |
| `cover_at`, `raise_own` | topmost windows that hide Peak | window levels (`NSWindow.level`), Spaces collection behaviour |
| `capture_gray_with` | GDI `StretchBlt` | Core Graphics or ScreenCaptureKit; **Screen Recording permission** |
| `set_capture_exclusion` | `SetWindowDisplayAffinity(0x11)` | `NSWindow.sharingType = .none` |
| key store | Credential Manager (`keyring`, `windows-native`) | Keychain (`keyring`, `apple-native`, set in `Cargo.toml`) |
| transparent window | works | needs `macOSPrivateApi` (set in `tauri.macos.conf.json`, with the `macos-private-api` feature of `tauri`) |

## M3: the comparison (2026-12-10)
What Peak does on the Mac against Windows, from source (`npm run tauri dev`) on the author's Mac (macOS 27.2.1, Apple Silicon, one 1470 by 956 pt display with a notch). **Same** means the same behaviour was seen on the Mac; **Different** is a difference on purpose (with its ADR); **Not yet** is missing on the Mac; **Not verified** was built but nobody saw it. Each open item is an M-row of `docs/plans/verification-debt.md`.

| Area | Mac | Status | Where |
|---|---|---|---|
| Builds and opens, transparent window, Peak drawn as on Windows | yes; a release binary builds and runs (no `.app`) | Same | M0, M-1 |
| The key in the system store | the Keychain | Same (a throwaway value; a real key not tried) | M-1 |
| Menu bar item (the tray) | a left or right click opens the menu; Show / Hide is a menu item, also since 0.12.0, where Windows has it on the click only | Different (ADR-0197 point 4) | M-2, M-9 |
| Paws and the chat box (0.12.0) | shared code, compiled on the Mac; the box is on every Space, full-screen ones too, and steps out of sight with Peak unless the person is typing in it (ADR-0214 point 5) | Same but for ADR-0214; the flow seen by commands only | M-9 |
| The global shortcut of the chat box | Carbon's `RegisterEventHotKey`, no permission; none until the person sets one; Ctrl, Alt, Win of the file are Control, Option, Command | Same in meaning; a real key press **Not verified** | M-10 |
| Dock icon and application menu | none (a menu bar companion) | Different (ADR-0197 point 5) | M-3 |
| Spaces | Peak and the bubble on every Space | Same in spirit (Windows has one desktop per monitor) | M-3 |
| Full-screen programs | Peak shows in a full-screen Space, still and quiet, and steps out of sight while a full-screen program keeps the display awake (a film, a presentation); on Windows it always stays, still and quiet | Different over films and presentations (ADR-0214) | M-8 |
| Clicks through the clear part, the keyboard kept by other programs, the drag inside the work area, the bubble, Settings | as on Windows | Same | M-3 |
| Idle time, the primary button | hardware state, no permission | Same | M2 |
| The map of windows (ground, ledges, walls, covered) | window shapes and layers, never titles or names; system veils left out | Same (drop on an edge and the climb seen) | M-4 |
| Busy (locked, full screen, presenting) | the session's lock state and a program filling the display; no reading of Do Not Disturb or Focus | Same for the lock; full screen seen on 2026-12-12 with a test program (under the notch too); a real program or a presentation **Not verified** | M-5 |
| The screen picture | ScreenCaptureKit, macOS 14 or newer, Screen Recording asked by the switch only; none on macOS 13 | Different on 13 (ADR-0196); the request **Not verified** | M-6 |
| Texts that name the system (start with the computer, the picture's note) | name macOS | Same in meaning | M-7 |
| Start at login (autostart) | Tauri's LaunchAgent on macOS | **Not verified** (it would point at the dev binary) | M-7 |
| Updates | off: there is no macOS release to update to | Not yet (out of the spike's scope) | |
| The fine pointer near Peak (a flick on Peak, test builds only) | the pointer from an empty event, Peak's rectangle from the window list (it may lag 120 ms) | **Not verified** | M-7 |
| Raise Peak over a window that covers it (`raise_own`) | nothing (ordering a window belongs to the main thread) | Not yet | M-7 |
| Show without taking the focus (`show_without_activating`) | a plain show; the accessory app does not take the focus in the trials so far | Not verified as a separate case | M-3 |
| A 1 ms system timer (`timer_period`) | not needed on macOS | Different (nothing to do) | |
| Signing, notarisation, a `dmg`, the website download, CI | none | Not yet (outside the spike) | |
| macOS 13 and 14, Intel, a second monitor | not tried | Not verified | M-1, M-3 |

## What the session found (append here, dated)

### 2026-12-07: M0 reached (session `Streakboom · macOS (C8)`, branch `macos-spike`)
**The machine:** macOS 27.2.1 on Apple Silicon (arm64), a 14-inch Retina screen of 1470 points with a notch, Node 24.14.1, Rust 1.100.1 installed with rustup. The choices of ADR-0197: Apple Silicon only, macOS 13 or newer, `objc2` for the senses.

**What did not build, and the fix:**
1. `tauri-build` stopped: *"the tauri dependency features on the Cargo.toml file does not match the allowlist"*. It reads only the main `tauri` entry, not the `cfg(target_os = "macos")` table. This is V-178 seen from the other side: `macos-private-api` is now on the main `tauri` dependency and `macOSPrivateApi: true` in `tauri.conf.json` (both do nothing on Windows); `tauri.macos.conf.json` keeps the same flag, harmless, and is where the macOS bundle settings will go.
2. Four calls to `WebviewWindow::hwnd()` in `lib.rs` (`cover_probe`, the cover check of the hit-test thread, `spawn_fast_pass`, the capture exclusion) exist only on Windows. A new contract function `own_handle(window) -> Option<isize>` (Windows: the HWND as before; the stub: `None`) replaces them, so no caller asks Tauri for a Windows handle directly.

**What runs:** `cargo check --all-targets` (6 warnings: Windows helpers unused on the Mac), `cargo test` 118 passed, 8 ignored; `npm test` 422 passed; `svelte-check` 0 errors; `npm run tauri dev` opens Peak, the author: "peak có hiện ra giống trong windows". Peak's window is 140 by 140 points at window level 5, bottom right. The data folder is `~/Library/Application Support/com.streakboom.app/` (created by this first run; there was none to back up). The Keychain is the store (`cargo test keystore -- --ignored`: a throwaway value set through one entry is read through a new one; the `keyring` mock would fail that).

**The menu bar item:** it exists (the app reported its place, right of the notch), and a left click showed and hid Peak as on Windows, but a right click did nothing, so Settings could not be reached; "Hide Streakboom" and "Quit Streakboom" were macOS's own application menu. ADR-0197: on macOS a click opens the menu (`show_menu_on_left_click(cfg!(target_os = "macos"))`, the left-click show and hide only off macOS). Seen by the author: the left and the right click open the menu, Settings opens, Show / Hide works.

### 2026-12-07: M1 reached (the same session)
**Changed:** `ActivationPolicy::Accessory` on macOS (no Dock icon, no application menu); `visibleOnAllWorkspaces` on the main window (`tauri.conf.json`) and on the bubble (`create_bubble`), both nothing on Windows; no `fullScreenAuxiliary`, so Peak stays out of full-screen Spaces (ADR-0197 point 5). Nothing else needed changing: the click-through (the hit-test thread's `set_ignore_cursor_events`), the drag clamped to the work area and the bubble placement are Tauri's own calls and behave on the Mac.

**Seen by the author (dev build), all eight:** no Dock icon; Peak on every Space; absent in a full-screen Space and back after it; a click on the clear part of Peak's window goes through; typing in another program keeps the keyboard while Peak is around; the drag stops under the menu bar and above the Dock; the chat bubble opens beside Peak and takes typing; Settings opens in front and takes typing.

**Not verified (M-3):** Peak speaking on its own while the person types (the idle sense is still a stub, so Peak assumes work and stays quiet; that is M2); a Dock on the left or right or hidden; several monitors; Stage Manager; Mission Control.

**Not verified:** M-1, M-2 and M-3 in `docs/plans/verification-debt.md` (a real key across a restart, a release build, macOS 13, monitors and Spaces, the menu in other languages and in a dark or full menu bar, Windows after these changes). **Next, M1:** no Dock icon (`ActivationPolicy::Accessory`), Peak on every Space and over full-screen apps, clicks through the transparent part, showing without taking the focus, the drag and the bubble, the work area under the menu bar and above the Dock.

### 2026-12-08: M2, the idle time, the button and the map of windows (the same session)
**Changed:** the idle time and the primary button read from the hardware state (`CGEventSource`, no permission; commit `0ae8933`). The ground reads `CGWindowListCopyWindowInfo` (on-screen windows, no desktop elements): the number, the layer, the owner's process id (only to drop Peak's own windows) and the bounds; **never the title or the owner's name** (a test fails on those keys). Layer 0 is an ordinary window (the first one is the window in front), the Dock (20) and the menu bar (24, 25) are the taskbar when thin, windows drawn clear are dropped, and so is a *system veil*: a window outside layer 0 lying exactly over the whole main display (the Dock keeps one in layer 20, and one sits in layer 23 on macOS 27). Without the veil rule Peak was "covered" everywhere. A new command, `ground_ids_at`, gives the window number under each point, and the page's edge and wall refining (`refinedEdgeY`, `refinedWallX`) now looks for the ledge's own window (`firstHit`, `idAtPoint` in `groundmap.ts`), not for the first window: before this, when another window sat above the edge, the edge fell back to the coarse cell (38 px inside the window here) and Peak dropped on the edge fell to the floor.

**Seen by the author (dev build):** the idle time, the button, Peak stepping aside. **Seen by the agent (a dev-only test, removed before the commit, reading `perch-trace.log`):** dropped 150 px above a window's edge, Peak falls 131 px and sits on the real edge (969 px, the cell said 1007); from the floor, Peak walks to the real wall (643 px, the cell said 735), climbs 308 px and sits (`climb_done ok=1`); no "covered" percept in either run.

**Seen by the author on 2026-12-08 (dev build):** the drop on an edge and the climb work.

**Not verified (M-4):** several windows stacked at different heights; a second monitor (the veil rule compares with the main display only); Windows after the shared page change (the edge and the wall now ask `ground_ids_at`; without window numbers the old behaviour is kept).

### 2026-12-09: M2, busy (the same session)
**Changed:** `busy_now` on macOS is yes when the session is locked or another user has the console (`CGSessionCopyCurrentDictionary`, two yes-or-no keys, `CGSSessionScreenIsLocked` and `kCGSSessionOnConsoleKey`; the dictionary also holds the user name, which is not read), or when a window of another program in layer 0 fills the whole main display (a full-screen program or a presentation; a zoomed window stops under the menu bar and is not one). No permission. Do Not Disturb and Focus have no public reading and are not sensed. A watch by hand: `cargo test watch_busy -- --ignored --nocapture`.

**Seen (the watch, the author locking the screen, 2026-12-09):** `away=true busy=true` from the lock on.

**Not verified (M-5):** a full-screen program (the watch saw none; on a display with a notch the full-screen window may stop under the notch and not fill the display, and then the rule misses it); a presentation; unlocking back to not busy; fast user switching; a second monitor; the lock key is undocumented and may change in a later macOS.

### 2026-12-10: M2, the screen picture (the same session, ADR-0196)
**Changed:** `capture_gray_with` on macOS takes one picture with `SCScreenshotManager` (macOS 14 or newer; the class is looked up first, so macOS 13 calls nothing): a filter over the display that holds the rectangle, **without any window of Streakboom** (the applications of our process id), reduced by the system to `gw` by `gh`, drawn into a BGRA bitmap and made grey with the formula of Windows (`gray_from_bgra`). It never asks: without the permission (`CGPreflightScreenCaptureAccess`) it gives nothing. `set_capture_exclusion` answers "left out" on the Mac. A new `picture_access(ask)` (Windows: always "yes") is called by Settings with `ask` only when the person turns the switch on (`CGRequestScreenCaptureAccess`); "asked" or "no" turns the switch back off with a note, and a permission withdrawn later turns it off when Settings opens; on macOS 13 ("old") the switch is hidden. On a Mac the note names macOS instead of Windows, and one more line says what macOS will ask and show (three languages).

**Seen by the agent:** `cargo test take_a_picture -- --ignored --nocapture` gives one 192 by 108 picture (20736 cells; only the size and the mean brightness were printed). The process that ran it already held the Screen Recording permission (`access=yes` without asking), so **the system request was not seen**. **Seen by the author on 2026-12-10 (dev build, the switch turned on): "chạy tốt".**

**Not verified (M-6):** the system request and the "asked" and "no" notes (they need a program without the permission, such as a `.app` bundle); that Peak and its bubble are really absent from the picture; Peak moving to a clear place with the picture on the Mac; a second monitor; macOS 14 itself.

### 2026-12-12: busy in full screen under the notch, and Settings from the menu bar (the same session)
**Seen by the agent:** a small test program (a plain window put into macOS full screen with `toggleFullScreen`, then a borderless window over the whole display) run beside `cargo test watch_busy -- --ignored --nocapture`. On this 1470 by 956 display with a notch a full-screen window is **1470 by 923 at y 33** (it begins under the notch), so the first rule (a window exactly the size of the display) said not busy for the whole full-screen time. The window list differs in a full-screen Space: the Dock's clear window over the whole display (layer 20) is absent there, and the other programs' windows are on their own Space.

**Changed:** `full_screen` also counts a window of another program in layer 0 that runs across the whole width from under the top (less than 60 points) to the bottom, **only while the Dock's clear window is absent** (`cg::dock_veil_shown`), so a zoomed window with the Dock hidden on an ordinary Space is not taken for full screen. After the change the same run gave busy for the whole full-screen time, not busy after leaving it, busy under the borderless cover. Unit test: `full_screen_under_a_notch_counts_only_in_a_full_screen_space`.

**Settings from the menu bar:** the author saw it open only every other time in the `.app` bundle. The window list showed the new window created behind the program in use (an accessory app is not brought to the front); the window now asks for the focus as soon as it is built (macOS only), and the author then saw it open six times out of six.

**Not verified (M-2, M-5):** a real program in full screen (Safari, a video, a Keynote presentation); the Dock's clear window with the Dock set to hide (the rule assumes it stays; if not, a zoomed window reaching the bottom would read as busy); a display without a notch; a second monitor; Peak keeping quiet in the app while busy.

### 2026-12-12: Peak over full-screen programs (the same session, ADR-0214)
**Changed:** the main window and the bubble also join full-screen Spaces (`NSWindowCollectionBehaviorFullScreenAuxiliary`, `join_full_screen`). Once a second, with the busy reading, `stand_aside` is yes when the busy rule sees full screen **and** the system-wide count of `PreventUserIdleDisplaySleep` assertions is above 0 (`IOPMCopyAssertionsStatus`, one number, no program named); then both windows go to opacity 0 (`set_seen`) and the hit-test keeps Peak click-through, and they come back when it ends.

**Seen by the agent:** the watch (`cargo test watch_busy -- --ignored --nocapture`, which now prints `awake` and `aside`) with `caffeinate -d -t 40` and the full-screen test program: in full screen while the display was held awake `aside=true`; in full screen after `caffeinate` ended `busy=true aside=false`; on an ordinary Space `aside=false` whether or not the display was held awake.

**Not verified (M-8):** Peak really showing in a full-screen Space and really going out of sight (needs the author's eyes), a real film, a Keynote presentation, a call, a game.

**Later the same day, real programs (agent):** QuickTime Player playing a video full screen holds the display awake and Peak went to opacity 0 for the whole playback, back after it. Keynote's slideshow is not a full-screen Space: it is a window of layer 9, 1468 by 922 under the notch, with the display held awake, so `full_screen` now also counts a window of another program in layers 1 to 19 that covers nearly the whole display (unit test `a_slideshow_window_above_the_ordinary_layer_is_a_presentation`); the watch then gave busy and aside for the whole slideshow. PowerPoint did not answer AppleScript and was not tried.

**Later still (agent):** Peak was sometimes left out of a full-screen Space after a relaunch although `join_full_screen` had run (cause not found); `keep_on_space` now puts a shown window that is not on the Space in view back, once a second, and three relaunches then had Peak in the full-screen Space each time. Chrome playing a video in a full-screen window holds only the "Playing audio" system-sleep assertion, not the display one, so Peak stays (still and quiet) over it; a film in the player's own full screen, PowerPoint, calls and games were not tried (see M-8).

### 2026-12-28: 0.12.0 merged into the branch (the same session)
**Changed for the Mac while merging `main` (0.12.0, Paws and the chat box):** the menu keeps Show / Hide on macOS (0.12.0 takes it out of the menu because a click on the Windows icon does it; here a click only opens the menu) and routes it as that click; the screen picture's switch follows `picture_available` (never in a Stable build, ADR-0207), and a build without the picture leaves the saved choice as it is, also when the Mac's permission is missing; `own_handle` keeps its real macOS version instead of `main`'s stub; the chat box's pointer watcher reads the pointer through `pointer_pos` (it got nothing off Windows, so by the code a box that had lost the keyboard would have let every click through).

**What 0.12.0 has no full Mac part for (read in the code, not tried):** `take_keyboard` asks for the keyboard and never reports it as taken.

**Not verified (M-9):** everything of Paws and the chat box on the Mac.

**After an independent review of the merge (the same day):**
- `show_without_activating` was the library's `show`, which is `makeKeyAndOrderFront`: with Streakboom active, Peak coming out took the keyboard from the chat box. It is `orderFrontRegardless` now.
- The chat box is on every Space, like Peak: its lines go to a box that is showing, so on another Space they were lost.
- Closing the box gives the keyboard back to the program before (`note_front`, `give_front_back`: a process number, no name).
- `backgroundThrottling` is `disabled` for Peak's page (macOS 14 or newer; nothing on Windows): WebKit may suspend a hidden page after about five minutes.
- A slideshow on a display to the left no longer counts as one on the main display; an unseen bubble takes no click; the privacy test now fails if Settings asks for Screen Recording by itself.

**Seen by the agent**, in the duo test build (its own data folder) through its command file, no mouse or key: Paws invited and seen out, the box built, shown and closed; with Finder in front, the front program after closing the box was Finder three times of three; a hidden Peak called out while the box had the keyboard, and the box kept it four times of four with the program in front watched. **One earlier time, without that watch, the box lost the keyboard** as Peak came out; the author was using the Mac then and may have clicked elsewhere, so the cause is not known.

**The global shortcut (the same day, a session of its own):** `duo_keys/mac.rs` registers it with Carbon's `RegisterEventHotKey`, without a permission. Combinations of macOS itself (`CopySymbolicHotKeys`) and those another program holds exclusively are refused with the reason. One that another program holds the ordinary way cannot be detected: both hear it. The registration is never exclusive, because by Apple's header that silences the other program. In WebKit a click does not focus a button, so Settings asks for the focus.
