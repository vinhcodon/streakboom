# ADR-0196: On macOS the screen picture uses ScreenCaptureKit on macOS 14 or newer, and asks for Screen Recording only when the person turns it on

- **Status:** accepted on 2026-12-09. **The number is provisional:** the coordinator (C1) assigns ADR numbers (ADR-0189) and could not be reached from the Mac; 0196 was the next free number on `origin/main` on 2026-12-09 (0194 and 0195 are there). It authorises no push, release, signing or distribution.
- **Date:** 2026-12-09
- **Decided by:** Vinh (author), as two multiple choices: "Làm, xin khi bật" and "SCK, chỉ từ macOS 14". Recorded by Claude, the macOS session (`Streakboom · macOS (C8)`).

## Context
The screen picture (ADR-0045, under the sensory contract of ADR-0031) is a small grey copy of the screen around Peak, taken now and then to find edges a window list does not show; on Windows it is `capture_gray_with` (GDI), with Peak's own windows left out of the copy for the moment of the capture (`set_capture_exclusion`), and it runs only when the person turns on its switch in Settings (off by default). On macOS both are still stubs (M2 of `docs/platform/macos.md`), and the map of windows already works there (M-4). On macOS any copy of the screen needs the **Screen Recording** permission (System Settings, Privacy & Security), which the person grants once to the program; the system shows that a program records the screen.

## Decision
1. **The picture is built on macOS**, behind the same Settings switch, **off by default**, as on Windows. Nothing of the screen is read while the switch is off.
2. **The permission is asked only when the person turns the switch on**: Peak first says in its own words what the picture is (a small grey copy around the cat, kept in memory, never saved or sent, no text read), then the system's request appears. **If the permission is refused or later withdrawn, the switch turns itself off** and says why; it is never asked for at start-up or again on its own.
3. **The copy is taken with ScreenCaptureKit's single-picture call (`SCScreenshotManager`), on macOS 14 or newer only.** Streakboom's own windows are left out by the content filter of the call itself (the counterpart of `WDA_EXCLUDEFROMCAPTURE`). **On macOS 13 there is no picture**: the switch is not offered there, and Peak uses the map of windows alone. ADR-0193's floor (macOS 13) is unchanged for the rest of the program.
4. The picture keeps the Windows contract: grey, small (`gw` by `gh`), in memory, the same callers in `picture.rs`; no title, no program name, no text recognition.

## Alternatives considered
- Asking for the permission at the first start: simpler, but it reads more than the person turned on, against ADR-0031 (a sense is off until chosen).
- Not building the picture on the Mac for now (the window map only): kept as the fallback on macOS 13 and if the permission is refused.
- ScreenCaptureKit on macOS 13 too, by starting a stream and keeping one frame: more code, and no macOS 13 machine to try it on.
- `CGWindowListCreateImage`: [Unverified] deprecated by Apple and possibly unavailable on recent macOS; not tried.

## Consequences
- `objc2-screen-capture-kit` (or the matching objc2 crate) is added for macOS only; `capture_gray_with` and `set_capture_exclusion` in `platform/macos.rs` get real bodies (the exclusion becomes part of the capture filter, so `set_capture_exclusion` answers that the windows are left out).
- The Settings switch on macOS checks the system version and the permission; the explanation text is written in the three languages and goes through the line tests (no health claims, no character that needs the person).
- A release build needs the usage description for screen capture in its `Info.plist` when a bundle is made (not in the spike); a dev build is granted through the terminal or the program that runs it, which is noted for testing.
- Not verified: the exact behaviour of the permission prompt on macOS 27 (whether the system asks again over time), the picture on a display with a notch, a second monitor, and macOS 14 itself (the author's Mac runs 27).
