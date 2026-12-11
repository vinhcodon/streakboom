# ADR-0197: The macOS spike targets Apple Silicon on macOS 13 or newer, calls the system through objc2, and the menu bar item opens its menu on a click

- **Status:** accepted on 2026-12-07. **The number is provisional:** the coordinator (C1) assigns ADR numbers (ADR-0189) and could not be reached from the Mac; it was first written as 0193, the next free number on every branch of `origin` on 2026-12-07, but `main` had meanwhile given 0193 to the story's chapter list, so it was **renumbered 0197 on 2026-12-10** when the branch met `main` (the commits of M0 and M1 still say ADR-0193). It authorises no push, release, signing or distribution.
- **Date:** 2026-12-07
- **Decided by:** Vinh (author), as multiple choices: "đồng ý cả 4 đề xuất" (the oldest macOS, the chip, the bindings, and starting M0), then "Trái mở menu" and, after trying it, "chuột phải cũng mở menu, giữ nguyên vậy". Recorded by Claude, the macOS session (`Streakboom · macOS (C8)`; the role code C8 is also to be confirmed by C1).

## Context
ADR-0132 planned a macOS spike on the author's Apple Silicon Mac after the platform layer, and left the oldest macOS supported and an Intel build open. M0 (docs/platform/macos.md) was reached on 2026-12-07: the program compiles and runs from source on the Mac and Peak shows as on Windows. On the Mac the menu bar item (the tray) showed Peak and hid it on a left click, as on Windows, but a right click did nothing, so Settings, Quiet mode and Quit could not be reached (the "Hide Streakboom" and "Quit Streakboom" the author found are the application menu macOS adds, not ours).

## Decision
1. **Oldest macOS: 13 (Ventura).** Nothing older is tried or promised.
2. **Apple Silicon only** (`aarch64-apple-darwin`). No Intel or universal build for now.
3. **The macOS senses call the system through the `objc2` family of crates** (`objc2`, `objc2-app-kit`, `objc2-core-graphics` and their siblings), not the older `cocoa` and `core-graphics` crates. Each sense is still its own decision under ADR-0031 and ADR-0132.
4. **On macOS a click on the menu bar item opens its menu** (Show / Hide, Settings..., Quiet mode, Quit), the habit of the platform; a left click no longer shows or hides Peak there, Show / Hide does. The right click opens the same menu (seen, not chosen in code). **Windows is unchanged**: the left click shows or hides Peak and the right click opens the menu.

5. **Added the same day (M1), as a multiple choice: "Không hiện".** On macOS Streakboom is a menu bar companion with **no Dock icon** (`ActivationPolicy::Accessory`; the macOS application menu goes with it), Peak and its bubble are on **every Space**, and Peak is **not shown in the Space of a full-screen application** (no `fullScreenAuxiliary`): there it is absent rather than still and quiet as on Windows (AP-08), so no busy sense is needed for full screen on the Mac. It comes back when the person returns to an ordinary Space. **Replaced for full screen by ADR-0200 on 2026-12-12:** Peak shows in a full-screen Space, still and quiet, and steps out of sight while a full-screen program keeps the display awake.

## Alternatives considered
- macOS 12, or only the author's own macOS: 12 costs testing for few users; "only mine" leaves no floor to state.
- A universal build: twice the build and a machine to try it on, for no user yet.
- `cocoa` and `core-graphics`: older, less maintained, untyped `id` calls.
- On macOS, keep the left click for show and hide and open the menu on a right click by hand (catch the click, pop the menu): more code against the platform's habit, and not tried.
- Peak over full-screen applications, still and quiet as on Windows: needs `fullScreenAuxiliary` and a macOS busy sense to know when to be quiet; a video or a presentation would have a cat in it.

## Consequences
- `tauri.conf.json` gets `"bundle.macOS.minimumSystemVersion": "13.0"` when a macOS bundle is first made (not in the spike).
- `lib.rs` `build_tray`: `show_menu_on_left_click(cfg!(target_os = "macos"))`, and the left-click show and hide only off macOS.
- The menu bar item's picture is the colour app icon; whether it should be a template image (black and white, following the menu bar) is open.
- Not verified: macOS 13 itself (the author's Mac runs 27.2.1), the Windows build after the change (by CI or a Windows machine).
