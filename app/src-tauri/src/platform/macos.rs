//! The boundary with the operating system for every platform that is not Windows (ADR-0132). It begins as **stubs with the same names as
//! `windows.rs`**: they return "unknown" and nothing else, so that the program builds and the pet runs without senses (it stands where it is,
//! the page treats the unknown as the page always has). The macOS spike replaces them one by one, each with its permission text and an ADR
//! (docs/plans/repo-structure-proposal.md, stage 5). Linux, which is not a target, builds with the same stubs.

use crate::ground::Ground;
use tauri::WebviewWindow;

/// macOS: the person is away (the session is locked or not on the console: `CGSessionCopyCurrentDictionary`) or a program fills the
/// main display (a full-screen window or a presentation: see `full_screen`, read from
/// the same list of window shapes as the ground). No permission, no title, no program name. Do Not Disturb and Focus have no public
/// reading and are not seen.
pub fn busy_now() -> bool {
    #[cfg(target_os = "macos")]
    {
        if cg::away() {
            return true;
        }
        let (wins, _) = cg::windows();
        return full_screen(&wins, cg::screen(), cg::dock_veil_shown());
    }
    #[allow(unreachable_code)]
    false
}

/// How far below the top of the display a full-screen window may begin: on a display with a notch it begins under the menu bar's
/// strip (33 points on a 14-inch MacBook Pro, seen on 2026-12-12).
const NOTCH_MAX: f64 = 60.0;

/// A window of another program in the ordinary layer that covers the main display: a full-screen program or a presentation. Either it
/// covers the whole display (a presentation, or full screen on a display without a notch), or it is in a full-screen Space (`dock_shown`
/// false: the Dock's clear window is absent there) and runs from just under the top, under the notch, to the bottom across the whole
/// width (seen on 2026-12-12: 1470 by 923 at y 33 on a 1470 by 956 display). A zoomed window on an ordinary Space is not one, even when
/// the Dock is hidden and it reaches the bottom.
pub(crate) fn full_screen(wins: &[Win], screen: (f64, f64, f64, f64), dock_shown: bool) -> bool {
    let (sx, sy, sw, sh) = screen;
    let near = |a: f64, b: f64| (a - b).abs() < 1.0;
    let under_notch = |w: &Win| sw > 0.0 && near(w.x, sx) && near(w.w, sw) && w.y >= sy && w.y - sy < NOTCH_MAX && near(w.y + w.h, sy + sh);
    // a presentation in a window of its own above the ordinary layer (Keynote's slideshow, seen on 2026-12-12: layer 9, 1468 by 922
    // under the notch of a 1470 by 956 display): nearly the whole display, below the system bars' layers
    let presenting = |w: &Win| {
        sw > 0.0 && (1..=19).contains(&w.layer) && w.x - sx <= 4.0 && w.x + w.w >= sx + sw - 4.0 && w.y >= sy && w.y - sy < NOTCH_MAX && w.y + w.h >= sy + sh - 4.0
    };
    wins.iter().any(|w| !w.own && ((w.layer == 0 && (fills(w, screen) || (!dock_shown && under_notch(w)))) || presenting(w)))
}

/// macOS: whether the left button is down now (`CGEventSourceButtonState` of the hardware state), in the form of `GetAsyncKeyState`
/// (negative while down). macOS has no "pressed since the last reading" bit, so a click shorter than the polling interval can be missed.
/// The left button is taken as the primary one (macOS has no system-wide swap of the mouse buttons). No permission is needed.
pub fn primary_button_raw() -> i16 {
    #[cfg(target_os = "macos")]
    {
        use objc2_core_graphics::{CGEventSource, CGEventSourceStateID, CGMouseButton};
        if CGEventSource::button_state(CGEventSourceStateID::HIDSystemState, CGMouseButton::Left) {
            return i16::MIN;
        }
    }
    0
}

/// macOS: milliseconds since the person last used the keyboard, the mouse or the trackpad (`CGEventSourceSecondsSinceLastEventType` of the
/// hardware state, for any input). One number, no key identity, no permission. None where it cannot be read (not macOS, or an odd answer).
pub fn last_input_idle_ms() -> Option<u32> {
    #[cfg(target_os = "macos")]
    {
        use objc2_core_graphics::{CGEventSource, CGEventSourceStateID, CGEventType};
        // kCGAnyInputEventType is (CGEventType)~0
        let secs = CGEventSource::seconds_since_last_event_type(CGEventSourceStateID::HIDSystemState, CGEventType(u32::MAX));
        if secs.is_finite() && secs >= 0.0 {
            return Some((secs * 1000.0).min(u32::MAX as f64) as u32);
        }
    }
    None
}

pub fn timer_period(_begin: bool) {}

pub fn precise_sleep(ms: u64) {
    std::thread::sleep(std::time::Duration::from_millis(ms));
}

/// macOS: where the pointer is, in physical px of the global space (the location of an empty event, `CGEventCreate` + `CGEventGetLocation`,
/// in points, times the scale). One position, nothing else; no permission.
pub fn pointer_pos() -> Option<(i32, i32)> {
    #[cfg(target_os = "macos")]
    {
        use objc2_core_graphics::CGEvent;
        let e = CGEvent::new(None)?;
        let p = CGEvent::location(Some(&e));
        let s = cg::scale();
        return Some(((p.x * s).round() as i32, (p.y * s).round() as i32));
    }
    #[allow(unreachable_code)]
    None
}

/// macOS: the rectangle (left, top, right, bottom, physical px) of one of the program's own windows, by its window number (`own_handle`),
/// from the list of windows on screen (kept for a moment, so it may lag a moving window by up to 120 ms); `None` when it is not on screen.
pub fn window_rect_of(hwnd: isize) -> Option<(i32, i32, i32, i32)> {
    #[cfg(target_os = "macos")]
    {
        let (wins, s) = cg::windows();
        let w = wins.iter().find(|w| w.own && w.id == hwnd as u64)?;
        let px = |v: f64| (v * s).round() as i32;
        return Some((px(w.x), px(w.y), px(w.x + w.w), px(w.y + w.h)));
    }
    #[allow(unreachable_code)]
    {
        let _ = hwnd;
        None
    }
}

/// macOS: the window number the window server gives one of the program's own windows (`-[NSWindow windowNumber]`), the id that the
/// window list below uses. None elsewhere.
pub fn own_handle(win: &WebviewWindow) -> Option<isize> {
    #[cfg(target_os = "macos")]
    {
        return objc2::rc::autoreleasepool(|_| { // called from threads of ours, which have no pool
        let ptr = win.ns_window().ok()?;
        if ptr.is_null() {
            return None;
        }
        // SAFETY: `ptr` is the live NSWindow of a window of this program, given by Tauri; `windowNumber` is a plain getter with no
        // arguments that returns an NSInteger.
        let n: isize = unsafe { objc2::msg_send![ptr as *const objc2::runtime::AnyObject, windowNumber] };
        (n > 0).then_some(n)
        });
    }
    #[allow(unreachable_code)]
    {
        let _ = win;
        None
    }
}

/// macOS keeps the library's calls (ADR-0173); whether the keyboard was taken is not read back here, so it is never reported as taken.
pub fn show_taking_keyboard(win: &WebviewWindow) -> Result<(), String> {
    let _ = win.show();
    take_keyboard(win)
}

pub fn take_keyboard(win: &WebviewWindow) -> Result<(), String> {
    let _ = win.set_focus();
    Err("not checked on this platform".into())
}

/// macOS: `orderFrontRegardless`, which shows the window and leaves the keyboard where it is. The library's `show` is
/// `makeKeyAndOrderFront` (tao 0.37), so with Streakboom active Peak coming out took the keyboard from the chat box or Settings.
pub fn show_without_activating(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let w = win.clone();
        let _ = win.run_on_main_thread(move || {
            use objc2::{msg_send, runtime::AnyObject};
            let Ok(ns) = w.ns_window() else { return };
            // SAFETY: on the main thread, `ns` is the NSWindow of a live Tauri window; the message is NSWindow's own.
            unsafe {
                let _: () = msg_send![&*(ns as *mut AnyObject), orderFrontRegardless];
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = win.show();
}

/// The program that was in front before one of our windows took the keyboard, as its process number (0: none).
#[cfg(target_os = "macos")]
static FRONT_BEFORE: std::sync::atomic::AtomicI32 = std::sync::atomic::AtomicI32::new(0);

/// macOS: remember which program is in front, if it is not this one: a process number and nothing else (no name, no title), as Windows
/// keeps a window handle, only to give the keyboard back to it (`give_front_back`).
pub fn note_front(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    let _ = win.run_on_main_thread(|| {
        use objc2::{class, msg_send, runtime::AnyObject};
        // SAFETY: on the main thread; plain getters of NSWorkspace and NSRunningApplication, null is checked.
        let pid: i32 = unsafe {
            let ws: *mut AnyObject = msg_send![class!(NSWorkspace), sharedWorkspace];
            let front: *mut AnyObject = msg_send![ws, frontmostApplication];
            if front.is_null() { return; }
            msg_send![front, processIdentifier]
        };
        if pid > 0 && pid != std::process::id() as i32 {
            FRONT_BEFORE.store(pid, std::sync::atomic::Ordering::SeqCst);
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = win;
}

/// macOS: a hidden window leaves this program active with nothing to type in, so the keys typed next go nowhere; the program noted by
/// `note_front` is made active again, once. Nothing happens when this program is not the active one any more.
pub fn give_front_back(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    let _ = win.run_on_main_thread(|| {
        use objc2::{class, msg_send, runtime::{AnyObject, Bool}, sel};
        let pid = FRONT_BEFORE.swap(0, std::sync::atomic::Ordering::SeqCst);
        if pid == 0 { return; }
        // SAFETY: on the main thread; NSApplication and NSRunningApplication messages with the types of their headers, null is checked, and
        // `yieldActivationToApplication:` (macOS 14) is sent only where it exists.
        unsafe {
            let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let active: Bool = msg_send![app, isActive];
            let before: *mut AnyObject = msg_send![class!(NSRunningApplication), runningApplicationWithProcessIdentifier: pid];
            if !active.as_bool() || before.is_null() { return; }
            let can_yield: Bool = msg_send![app, respondsToSelector: sel!(yieldActivationToApplication:)];
            if can_yield.as_bool() {
                let _: () = msg_send![app, yieldActivationToApplication: before];
            }
            let _: Bool = msg_send![before, activateWithOptions: 0usize];
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = win;
}

/// macOS (ADR-0214): the window also shows in the Space of a full-screen program (`NSWindowCollectionBehaviorFullScreenAuxiliary`, beside
/// the "every Space" that `visible_on_all_workspaces` sets), as Peak stays over full-screen programs on Windows.
pub fn join_full_screen(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let w = win.clone();
        let _ = win.run_on_main_thread(move || {
            use objc2::{msg_send, runtime::AnyObject};
            const FULL_SCREEN_AUXILIARY: usize = 1 << 8;
            let Ok(ns) = w.ns_window() else { return };
            // SAFETY: on the main thread, `ns` is the NSWindow of a live Tauri window; both messages are NSWindow's own.
            unsafe {
                let obj = &*(ns as *mut AnyObject);
                let b: usize = msg_send![obj, collectionBehavior];
                let _: () = msg_send![obj, setCollectionBehavior: b | FULL_SCREEN_AUXILIARY];
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = win;
}

/// macOS keeps the library's hide, the same kind of call as its show.
pub fn hide_window(win: &WebviewWindow) {
    let _ = win.hide();
}

/// macOS (ADR-0214): a shown window that is not on the Space in view (a full-screen program's Space it did not join, seen on 2026-12-12
/// on some starts although `join_full_screen` had run) is given the behaviour again and ordered in front of its layer without taking
/// the focus (`orderFrontRegardless`). Called once a second; nothing happens when the window is hidden or already there.
pub fn keep_on_space(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let w = win.clone();
        let _ = win.run_on_main_thread(move || {
            use objc2::{msg_send, runtime::AnyObject, runtime::Bool};
            const ALL_SPACES_AND_FULL_SCREEN: usize = (1 << 0) | (1 << 8);
            let Ok(ns) = w.ns_window() else { return };
            // SAFETY: on the main thread, `ns` is the NSWindow of a live Tauri window; all messages are NSWindow's own.
            unsafe {
                let obj = &*(ns as *mut AnyObject);
                let visible: Bool = msg_send![obj, isVisible];
                let here: Bool = msg_send![obj, isOnActiveSpace];
                if !visible.as_bool() || here.as_bool() {
                    return;
                }
                let b: usize = msg_send![obj, collectionBehavior];
                let _: () = msg_send![obj, setCollectionBehavior: b | ALL_SPACES_AND_FULL_SCREEN];
                let _: () = msg_send![obj, orderFrontRegardless];
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = win;
}

/// macOS (ADR-0214): Peak steps out of sight: a full-screen program or a presentation covers the main display (`full_screen`) **and**
/// some program keeps the display awake (a film, a presentation, a call, a game: the system-wide count of
/// `PreventUserIdleDisplaySleep` assertions, `IOPMCopyAssertionsStatus`, one number with no program named). Over an ordinary full-screen
/// program Peak stays, still and quiet (busy).
pub fn stand_aside() -> bool {
    #[cfg(target_os = "macos")]
    {
        if !display_kept_awake() {
            return false;
        }
        let (wins, _) = cg::windows();
        return full_screen(&wins, cg::screen(), cg::dock_veil_shown());
    }
    #[allow(unreachable_code)]
    false
}

/// macOS: some program holds the display awake (the count of `PreventUserIdleDisplaySleep` in `IOPMCopyAssertionsStatus`, above 0). Only
/// that count is read: not which program, not why.
#[cfg(target_os = "macos")]
fn display_kept_awake() -> bool {
    use objc2_core_foundation::{CFDictionary, CFNumber, CFNumberType, CFRetained, CFString};
    #[link(name = "IOKit", kind = "framework")]
    unsafe extern "C" {
        fn IOPMCopyAssertionsStatus(status: *mut *const CFDictionary) -> i32;
    }
    let mut raw: *const CFDictionary = std::ptr::null();
    // SAFETY: the call fills `raw` with a dictionary we own (a Copy function) or leaves it null on failure.
    if unsafe { IOPMCopyAssertionsStatus(&mut raw) } != 0 {
        return false;
    }
    let Some(ptr) = std::ptr::NonNull::new(raw as *mut CFDictionary) else { return false };
    // SAFETY: we own the dictionary (+1) and hand that reference to `CFRetained`, which releases it.
    let d = unsafe { CFRetained::from_raw(ptr) };
    let key = CFString::from_static_str("PreventUserIdleDisplaySleep");
    // SAFETY: the key is a CFString; the value of an assertion type in this dictionary is a CFNumber of the count; a missing key gives null.
    let v = unsafe { d.value(&*key as *const CFString as *const _) } as *const CFNumber;
    let Some(n) = (unsafe { v.as_ref() }) else { return false };
    let mut count: i64 = 0;
    // SAFETY: `count` is a valid i64 for the 64-bit integer type asked for.
    let ok = unsafe { n.value(CFNumberType::SInt64Type, &mut count as *mut i64 as *mut _) };
    ok && count > 0
}

/// macOS (ADR-0214): show or hide the window by its opacity only, so that nothing else about it changes (its place, whether it is
/// "visible" for the rest of the program, the Show / Hide of the menu); while hidden the hit-test keeps it click-through.
pub fn set_seen(win: &WebviewWindow, seen: bool) {
    #[cfg(target_os = "macos")]
    {
        let w = win.clone();
        let _ = win.run_on_main_thread(move || {
            use objc2::{msg_send, runtime::AnyObject};
            let Ok(ns) = w.ns_window() else { return };
            // SAFETY: on the main thread, `ns` is the NSWindow of a live Tauri window; `setAlphaValue:` is NSWindow's own.
            unsafe {
                let obj = &*(ns as *mut AnyObject);
                let _: () = msg_send![obj, setAlphaValue: if seen { 1.0f64 } else { 0.0f64 }];
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (win, seen);
}

// ---------------------------------------------------------------- the ground: the windows of the screen (M2, ADR-0197)
//
// macOS has no "window at a point": the window server gives a list of the windows on screen, front to back
// (`CGWindowListCopyWindowInfo`). Only four things of each are read: its number, its layer, its rectangle and whether it is one of
// Peak's own (by the process id, compared with ours and dropped). **No title, no owner name** (macOS gives no title without the Screen
// Recording permission anyway, and we do not ask for it). The list is kept for a moment, because one map of the ground asks about 150
// points (ADR-0031: shapes and activity, never meaning).

/// One window of the list, in points of the global display space (top left of the main display).
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Win {
    pub id: u64,
    pub own: bool,
    pub layer: i64,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Win {
    fn holds(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
    }
}

/// The layers of the system bars: the Dock (20) and the menu bar (24, 25). They play the part of the taskbar.
fn bar_layer(layer: i64) -> bool {
    matches!(layer, 20 | 24 | 25)
}

/// A bar is thin. The Dock also keeps a clear window over the whole screen in its layer (seen on macOS 27, 2026-12-07); it is not a
/// bar and is passed through, or every point would be "the taskbar".
const BAR_MAX_H: f64 = 200.0;

/// A system veil: a window outside the ordinary layer that lies exactly over the whole main display (the Dock's clear window in
/// layer 20, another in layer 23, both seen on macOS 27, 2026-12-08). It is neither a surface nor a cover, and is left out of the
/// list; without this Peak was "covered" everywhere and could not sit on a window's edge.
pub(crate) fn is_veil(w: &Win, screen: (f64, f64, f64, f64)) -> bool {
    w.layer != 0 && fills(w, screen)
}

/// The window lies exactly over the whole main display (within a point).
fn fills(w: &Win, screen: (f64, f64, f64, f64)) -> bool {
    let (sx, sy, sw, sh) = screen;
    let near = |a: f64, b: f64| (a - b).abs() < 1.0;
    sw > 0.0 && near(w.x, sx) && near(w.y, sy) && near(w.w, sw) && near(w.h, sh)
}

/// The kind of thing at a point and, for an ordinary window, its number (0 otherwise). Peak's own windows are passed through (they are
/// click-through where Peak is not); the windows above the menu bar (the screen saver, the cursor, overlays) are passed through too.
/// The window in front is the first ordinary window of the list (layer 0), which belongs to the program the person is using.
pub(crate) fn kind_at(wins: &[Win], x: f64, y: f64) -> (Ground, u64) {
    let front = wins.iter().find(|w| !w.own && w.layer == 0).map(|w| w.id);
    for w in wins.iter().filter(|w| !w.own && w.holds(x, y)) {
        match w.layer {
            0 => return (if Some(w.id) == front { Ground::Foreground } else { Ground::App }, w.id),
            l if bar_layer(l) && w.h < BAR_MAX_H => return (Ground::Taskbar, 0),
            1..=19 => return (Ground::App, w.id),
            _ => continue,
        }
    }
    (Ground::Desktop, 0)
}

/// A window of another program in a layer above Peak's own (and not a system bar) at that point: it hides the cat.
pub(crate) fn covered_at(wins: &[Win], own: u64, x: f64, y: f64) -> bool {
    let Some(mine) = wins.iter().find(|w| w.id == own).map(|w| w.layer) else { return false };
    wins.iter().any(|w| !w.own && w.layer > mine && w.layer < 1000 && !bar_layer(w.layer) && w.holds(x, y))
}

#[cfg(target_os = "macos")]
mod cg {
    use super::Win;
    use objc2_core_foundation::{CFDictionary, CFNumber, CFNumberType, CFString, CGRect};
    use objc2_core_graphics::{
        CGDisplayBounds, CGDisplayCopyDisplayMode, CGDisplayMode, CGMainDisplayID, CGRectMakeWithDictionaryRepresentation,
        CGWindowListCopyWindowInfo, CGWindowListOption, kCGNullWindowID, kCGWindowAlpha, kCGWindowBounds, kCGWindowLayer, kCGWindowNumber,
        kCGWindowOwnerPID,
    };
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    /// How long one reading of the list is used for: a map of the ground is one burst of calls.
    const KEEP: Duration = Duration::from_millis(120);
    static LAST: Mutex<Option<(Instant, Arc<Vec<Win>>, f64)>> = Mutex::new(None);

    fn real(d: &CFDictionary, key: &CFString) -> Option<f64> {
        // SAFETY: as `number`; the alpha of a window is a CFNumber of a float.
        let v = unsafe { d.value(key as *const CFString as *const _) } as *const CFNumber;
        let n = unsafe { v.as_ref() }?;
        let mut out: f64 = 0.0;
        // SAFETY: `out` is a valid f64 for the double type asked for.
        unsafe { n.value(CFNumberType::DoubleType, &mut out as *mut f64 as *mut _) }.then_some(out)
    }

    fn number(d: &CFDictionary, key: &CFString) -> Option<i64> {
        // SAFETY: the key is a CFString and the value of these keys is a CFNumber (CGWindow.h); a missing key gives null.
        let v = unsafe { d.value(key as *const CFString as *const _) } as *const CFNumber;
        let n = unsafe { v.as_ref() }?;
        let mut out: i64 = 0;
        // SAFETY: `out` is a valid i64 for the 64-bit integer type asked for.
        unsafe { n.value(CFNumberType::SInt64Type, &mut out as *mut i64 as *mut _) }.then_some(out)
    }

    /// Physical pixels (Tauri's) per point of the main display: 2 on a Retina screen.
    pub fn scale() -> f64 {
        let mode = CGDisplayCopyDisplayMode(CGMainDisplayID());
        let (pw, w) = (CGDisplayMode::pixel_width(mode.as_deref()), CGDisplayMode::width(mode.as_deref()));
        if pw > 0 && w > 0 { pw as f64 / w as f64 } else { 1.0 }
    }

    /// The main display's bounds in points (x, y, width, height).
    pub fn screen() -> (f64, f64, f64, f64) {
        let b = CGDisplayBounds(CGMainDisplayID());
        (b.origin.x, b.origin.y, b.size.width, b.size.height)
    }

    /// The session is locked, or another user has the console (fast user switching). Two keys of the session dictionary, read as
    /// yes or no; nothing else of the dictionary (it also holds the user's name) is read.
    pub fn away() -> bool {
        use objc2_core_foundation::CFBoolean;
        use objc2_core_graphics::CGSessionCopyCurrentDictionary;
        let Some(d) = CGSessionCopyCurrentDictionary() else { return false };
        let flag = |key: &'static str| -> Option<bool> {
            let k = CFString::from_static_str(key);
            // SAFETY: the key is a CFString; the value of these keys is a CFBoolean, and a missing key gives null.
            let v = unsafe { d.value(&*k as *const CFString as *const _) } as *const CFBoolean;
            unsafe { v.as_ref() }.map(|b| b.value())
        };
        flag("CGSSessionScreenIsLocked") == Some(true) || flag("kCGSSessionOnConsoleKey") == Some(false)
    }

    fn read() -> Vec<Win> {
        let me = std::process::id() as i64;
        let opts = CGWindowListOption::OptionOnScreenOnly | CGWindowListOption::ExcludeDesktopElements;
        let Some(list) = CGWindowListCopyWindowInfo(opts, kCGNullWindowID) else { return Vec::new() };
        let screen = screen();
        let mut out = Vec::new();
        for i in 0..list.count() {
            // SAFETY: each element of the array this call returns is a CFDictionary (CGWindow.h); it lives as long as `list`.
            let d = unsafe { (list.value_at_index(i) as *const CFDictionary).as_ref() };
            let Some(d) = d else { continue };
            // SAFETY: reading the system's constant key strings (extern statics).
            let read = unsafe { (number(d, kCGWindowNumber), number(d, kCGWindowLayer), number(d, kCGWindowOwnerPID)) };
            let (Some(id), Some(layer), Some(pid)) = read else { continue };
            // a window drawn fully clear (alpha 0) is on screen for the window server but shows nothing: not a surface
            // SAFETY: reading the system's constant key string.
            if unsafe { real(d, kCGWindowAlpha) }.is_some_and(|a| a <= 0.01) {
                continue;
            }
            // SAFETY: the bounds value is a CFDictionary of a rectangle; `r` is a valid CGRect to fill.
            let mut r = CGRect::default();
            let b = unsafe { (d.value(kCGWindowBounds as *const CFString as *const _) as *const CFDictionary).as_ref() };
            if b.is_none() || !unsafe { CGRectMakeWithDictionaryRepresentation(b, &mut r) } {
                continue;
            }
            let w = Win { id: id as u64, own: pid == me, layer, x: r.origin.x, y: r.origin.y, w: r.size.width, h: r.size.height };
            if !super::is_veil(&w, screen) {
                out.push(w);
            }
        }
        out
    }

    /// The Dock's clear window over the whole main display (layer 20) is on screen. Seen on 2026-12-12 (macOS 27.2.1): it is there on
    /// an ordinary Space and absent in a full-screen Space, where the Dock does not show. Only the layer and the rectangle are read.
    pub fn dock_veil_shown() -> bool {
        let opts = CGWindowListOption::OptionOnScreenOnly | CGWindowListOption::ExcludeDesktopElements;
        let Some(list) = CGWindowListCopyWindowInfo(opts, kCGNullWindowID) else { return true };
        let screen = screen();
        (0..list.count()).any(|i| {
            // SAFETY: as in `read`.
            let Some(d) = (unsafe { (list.value_at_index(i) as *const CFDictionary).as_ref() }) else { return false };
            // SAFETY: reading the system's constant key string.
            if unsafe { number(d, kCGWindowLayer) } != Some(20) {
                return false;
            }
            let mut r = CGRect::default();
            // SAFETY: as in `read`.
            let b = unsafe { (d.value(kCGWindowBounds as *const CFString as *const _) as *const CFDictionary).as_ref() };
            b.is_some()
                && unsafe { CGRectMakeWithDictionaryRepresentation(b, &mut r) }
                && super::fills(&Win { id: 0, own: false, layer: 20, x: r.origin.x, y: r.origin.y, w: r.size.width, h: r.size.height }, screen)
        })
    }

    /// The windows on screen, front to back, and the scale; read again after `KEEP`.
    pub fn windows() -> (Arc<Vec<Win>>, f64) {
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((at, wins, s)) = last.as_ref() {
            if at.elapsed() < KEEP {
                return (wins.clone(), *s);
            }
        }
        let wins = Arc::new(read());
        let s = scale();
        *last = Some((Instant::now(), wins.clone(), s));
        (wins, s)
    }
}

pub fn ground_of_point(x: i32, y: i32) -> Ground {
    #[cfg(target_os = "macos")]
    {
        let (wins, s) = cg::windows();
        return kind_at(&wins, x as f64 / s, y as f64 / s).0;
    }
    #[allow(unreachable_code)]
    {
        let _ = (x, y);
        Ground::Unknown
    }
}

pub fn window_id_at(x: i32, y: i32) -> u64 {
    #[cfg(target_os = "macos")]
    {
        let (wins, s) = cg::windows();
        return kind_at(&wins, x as f64 / s, y as f64 / s).1;
    }
    #[allow(unreachable_code)]
    {
        let _ = (x, y);
        0
    }
}

/// macOS: the window is still on screen (not closed, not minimized, not on another Space) and its rectangle holds the point.
pub fn window_holds(id: u64, x: i32, y: i32) -> bool {
    #[cfg(target_os = "macos")]
    {
        let (wins, s) = cg::windows();
        return wins.iter().any(|w| w.id == id && w.holds(x as f64 / s, y as f64 / s));
    }
    #[allow(unreachable_code)]
    {
        let _ = (id, x, y);
        true
    }
}

pub fn cover_at(own: isize, x: i32, y: i32) -> bool {
    #[cfg(target_os = "macos")]
    {
        let (wins, s) = cg::windows();
        return covered_at(&wins, own as u64, x as f64 / s, y as f64 / s);
    }
    #[allow(unreachable_code)]
    {
        let _ = (own, x, y);
        false
    }
}

/// Not done on macOS yet: ordering a window to the front belongs to the main thread, and the callers are on others.
pub fn raise_own(_own: isize) {}

// ---------------------------------------------------------------- the picture of the screen (ADR-0196)

/// macOS 14 or newer: the screen rectangle (`x`, `y`, `w`, `h`, physical px of the global space) reduced by the system to a `gw` by `gh`
/// picture and read as grey (`SCScreenshotManager`), with **every window of Streakboom left out by the capture's own filter**. Nothing is
/// asked here: without the Screen Recording permission (`CGPreflightScreenCaptureAccess`), on macOS 13, or on any failure, `None`.
/// `include_layered` has no meaning on the Mac (Peak's windows are never in the picture).
pub fn capture_gray_with(x: i32, y: i32, w: i32, h: i32, gw: u32, gh: u32, _include_layered: bool) -> Option<Vec<u8>> {
    #[cfg(target_os = "macos")]
    {
        if w < 16 || h < 16 || gw == 0 || gh == 0 {
            return None;
        }
        return shot::take(x, y, w, h, gw, gh);
    }
    #[allow(unreachable_code)]
    {
        let _ = (x, y, w, h, gw, gh);
        None
    }
}

/// On the Mac Peak's windows are left out by the filter of every capture, so there is nothing to switch: `None` ("left out").
pub fn set_capture_exclusion(_hwnds: &[isize], _exclude: bool) -> Option<u32> {
    if cfg!(target_os = "macos") { None } else { Some(0) }
}

/// The Screen Recording permission for the picture: "yes" (granted), "no" (not granted, nothing asked), "asked" (`ask` was set and the
/// system's request was shown: the person allows it in System Settings and turns the switch on again), "old" (macOS 13: no picture).
/// Asked only when the person turns the switch on (ADR-0196).
pub fn picture_access(ask: bool) -> &'static str {
    #[cfg(target_os = "macos")]
    {
        use objc2_core_graphics::{CGPreflightScreenCaptureAccess, CGRequestScreenCaptureAccess};
        if !shot::supported() {
            return "old";
        }
        if CGPreflightScreenCaptureAccess() {
            return "yes";
        }
        if ask {
            return if CGRequestScreenCaptureAccess() { "yes" } else { "asked" };
        }
        return "no";
    }
    #[allow(unreachable_code)]
    {
        let _ = ask;
        "old"
    }
}

#[cfg(target_os = "macos")]
mod shot {
    use block2::RcBlock;
    use objc2::AllocAnyThread;
    use objc2_core_foundation::{CGPoint, CGRect, CGSize};
    use objc2_core_graphics::{CGBitmapContextCreate, CGColorSpace, CGContext, CGImage, CGPreflightScreenCaptureAccess};
    use objc2_foundation::{NSArray, NSError};
    use objc2_screen_capture_kit::{SCContentFilter, SCScreenshotManager, SCShareableContent, SCStreamConfiguration, SCWindow};
    use std::sync::mpsc;
    use std::time::Duration;

    /// `SCScreenshotManager` exists from macOS 14 on; on 13 the class is missing and nothing is called.
    pub fn supported() -> bool {
        objc2::runtime::AnyClass::get(c"SCScreenshotManager").is_some()
    }

    /// BGRA pixels of `img` drawn into a `gw` by `gh` bitmap, then grey (the formula of Windows, `picture::gray_from_bgra`).
    fn gray_of(img: &CGImage, gw: usize, gh: usize) -> Option<Vec<u8>> {
        let mut buf = vec![0u8; gw * gh * 4];
        let space = CGColorSpace::new_device_rgb()?;
        // premultiplied alpha first, 32-bit little endian: the bytes are blue, green, red, alpha
        let info = 2u32 | (2u32 << 12);
        // SAFETY: `buf` holds gw * gh * 4 bytes and outlives the context; 8 bits a component, 4 bytes a pixel.
        let ctx = unsafe { CGBitmapContextCreate(buf.as_mut_ptr().cast(), gw, gh, 8, gw * 4, Some(&space), info) }?;
        CGContext::draw_image(Some(&ctx), CGRect::new(CGPoint::new(0.0, 0.0), CGSize::new(gw as f64, gh as f64)), Some(img));
        drop(ctx);
        Some(crate::picture::gray_from_bgra(&buf))
    }

    pub fn take(x: i32, y: i32, w: i32, h: i32, gw: u32, gh: u32) -> Option<Vec<u8>> {
        if !supported() || !CGPreflightScreenCaptureAccess() {
            return None; // never asks: the permission is asked only by the Settings switch
        }
        let s = super::cg::scale();
        let rect = CGRect::new(CGPoint::new(x as f64 / s, y as f64 / s), CGSize::new(w as f64 / s, h as f64 / s));
        let (gw, gh) = (gw as usize, gh as usize);
        let me = std::process::id() as i32;
        let (tx, rx) = mpsc::channel::<Option<Vec<u8>>>();
        let done = RcBlock::new(move |content: *mut SCShareableContent, _err: *mut NSError| {
            // SAFETY: the system gives a valid object or null, alive for the call of this block.
            let Some(content) = (unsafe { content.as_ref() }) else {
                let _ = tx.send(None);
                return;
            };
            let centre = (rect.origin.x + rect.size.width / 2.0, rect.origin.y + rect.size.height / 2.0);
            // SAFETY: plain reads of the lists the system gave.
            let displays = unsafe { content.displays() };
            let display = displays.iter().find(|d| {
                let f = unsafe { d.frame() };
                centre.0 >= f.origin.x && centre.0 < f.origin.x + f.size.width && centre.1 >= f.origin.y && centre.1 < f.origin.y + f.size.height
            });
            let Some(display) = display else {
                let _ = tx.send(None);
                return;
            };
            let mine: Vec<_> = unsafe { content.applications() }.iter().filter(|a| unsafe { a.processID() } == me).collect();
            let mine = NSArray::from_retained_slice(&mine);
            let none = NSArray::<SCWindow>::new();
            // SAFETY: a new filter over that display without Streakboom's windows; a configuration of the size and region asked.
            let filter = unsafe { SCContentFilter::initWithDisplay_excludingApplications_exceptingWindows(SCContentFilter::alloc(), &display, &mine, &none) };
            let f = unsafe { display.frame() };
            let config = unsafe { SCStreamConfiguration::new() };
            unsafe {
                config.setWidth(gw);
                config.setHeight(gh);
                config.setShowsCursor(false);
                config.setSourceRect(CGRect::new(CGPoint::new(rect.origin.x - f.origin.x, rect.origin.y - f.origin.y), rect.size));
            }
            let tx2 = tx.clone();
            let got = RcBlock::new(move |img: *mut CGImage, _err: *mut NSError| {
                // SAFETY: as above; the picture is read into memory here and dropped by the system after the block.
                let grey = unsafe { img.as_ref() }.and_then(|i| gray_of(i, gw, gh));
                let _ = tx2.send(grey);
            });
            // SAFETY: the filter and configuration are kept by the call until it completes.
            unsafe { SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(&filter, &config, Some(&got)) };
        });
        // SAFETY: the block is kept by the system until it is called.
        unsafe { SCShareableContent::getShareableContentExcludingDesktopWindows_onScreenWindowsOnly_completionHandler(true, true, &done) };
        rx.recv_timeout(Duration::from_secs(3)).ok().flatten()
    }
}

#[cfg(test)]
mod tests {
    use super::{Win, covered_at, full_screen, is_veil, kind_at};
    use crate::ground::Ground;

    fn w(id: u64, own: bool, layer: i64, x: f64, y: f64, wd: f64, h: f64) -> Win {
        Win { id, own, layer, x, y, w: wd, h }
    }

    #[test]
    fn the_kind_at_a_point_follows_the_list_front_to_back() {
        // front to back: Peak (own, layer 5), the menu bar, a front window, a window behind it, the Dock
        let wins = [
            w(9, true, 5, 100.0, 100.0, 70.0, 70.0),
            w(1, false, 24, 0.0, 0.0, 1470.0, 33.0),
            w(2, false, 0, 50.0, 50.0, 400.0, 300.0),
            w(3, false, 0, 300.0, 200.0, 400.0, 300.0),
            w(4, false, 20, 300.0, 880.0, 800.0, 76.0),
        ];
        // the Dock's clear window over the whole screen, in front of everything of its layer, must not make every point a bar
        let mut with_veil = vec![w(5, false, 20, 0.0, 0.0, 1470.0, 956.0)];
        with_veil.extend_from_slice(&wins);
        assert_eq!(kind_at(&with_veil, 600.0, 400.0), (Ground::App, 3), "the Dock's full-screen veil is passed through");
        assert_eq!(kind_at(&with_veil, 1300.0, 600.0), (Ground::Desktop, 0));
        assert_eq!(kind_at(&wins, 120.0, 120.0), (Ground::Foreground, 2), "Peak's own window is passed through");
        assert_eq!(kind_at(&wins, 600.0, 400.0), (Ground::App, 3));
        assert_eq!(kind_at(&wins, 10.0, 10.0), (Ground::Taskbar, 0), "the menu bar");
        assert_eq!(kind_at(&wins, 500.0, 900.0), (Ground::Taskbar, 0), "the Dock");
        assert_eq!(kind_at(&wins, 1300.0, 600.0), (Ground::Desktop, 0));
    }

    #[test]
    fn a_window_above_peaks_layer_covers_it_and_the_bars_do_not() {
        let wins = [w(7, false, 101, 0.0, 0.0, 500.0, 500.0), w(9, true, 5, 100.0, 100.0, 70.0, 70.0), w(1, false, 24, 0.0, 0.0, 1470.0, 33.0)];
        assert!(covered_at(&wins, 9, 120.0, 120.0));
        assert!(!covered_at(&wins, 9, 600.0, 600.0));
        assert!(!covered_at(&wins, 9, 1000.0, 10.0), "the menu bar is not a cover");
        assert!(!covered_at(&wins, 8, 120.0, 120.0), "an unknown own window: no answer");
    }

    #[test]
    fn a_system_veil_over_the_whole_screen_is_left_out() {
        let screen = (0.0, 0.0, 1470.0, 956.0);
        assert!(is_veil(&w(4, false, 23, 0.0, 0.0, 1470.0, 956.0), screen), "layer 23 over the whole screen");
        assert!(is_veil(&w(5, false, 20, 0.0, 0.0, 1470.0, 956.0), screen), "the Dock's clear window");
        assert!(!is_veil(&w(3, false, 0, 0.0, 0.0, 1470.0, 956.0), screen), "an ordinary window filling the screen is a window");
        assert!(!is_veil(&w(7, false, 101, 0.0, 0.0, 500.0, 500.0), screen), "a smaller window above Peak still covers it");
        assert!(!is_veil(&w(1, false, 24, 0.0, 0.0, 1470.0, 33.0), screen), "the menu bar");
    }

    #[test]
    fn a_program_filling_the_whole_display_is_full_screen_and_a_zoomed_window_is_not() {
        let screen = (0.0, 0.0, 1470.0, 956.0);
        let bar = w(1, false, 24, 0.0, 0.0, 1470.0, 33.0);
        assert!(full_screen(&[w(3, false, 0, 0.0, 0.0, 1470.0, 956.0)], screen, true), "a presentation over the whole display");
        assert!(!full_screen(&[bar, w(3, false, 0, 0.0, 33.0, 1470.0, 847.0)], screen, true), "a zoomed window under the menu bar");
        assert!(!full_screen(&[w(4, false, 23, 0.0, 0.0, 1470.0, 956.0)], screen, true), "a system veil is not a program");
        assert!(!full_screen(&[w(9, true, 0, 0.0, 0.0, 1470.0, 956.0)], screen, true), "Peak's own window");
        assert!(!full_screen(&[], screen, false));
    }

    #[test]
    fn full_screen_under_a_notch_counts_only_in_a_full_screen_space() {
        let screen = (0.0, 0.0, 1470.0, 956.0);
        let fs = w(3, false, 0, 0.0, 33.0, 1470.0, 923.0); // seen on 2026-12-12
        assert!(full_screen(&[fs], screen, false), "a full-screen Space: the Dock's clear window is absent");
        assert!(!full_screen(&[fs], screen, true), "the same shape on an ordinary Space: a zoomed window with the Dock hidden");
        assert!(!full_screen(&[w(3, false, 0, 0.0, 33.0, 1470.0, 847.0)], screen, false), "it must reach the bottom");
        assert!(!full_screen(&[w(3, false, 0, 0.0, 33.0, 1200.0, 923.0)], screen, false), "and the whole width");
        assert!(!full_screen(&[w(3, false, 0, 0.0, 120.0, 1470.0, 836.0)], screen, false), "and begin just under the top");
        assert!(!full_screen(&[w(9, true, 0, 0.0, 33.0, 1470.0, 923.0)], screen, false), "Peak's own window");
    }

    #[test]
    fn a_slideshow_window_above_the_ordinary_layer_is_a_presentation() {
        let screen = (0.0, 0.0, 1470.0, 956.0);
        assert!(full_screen(&[w(3, false, 9, 1.0, 33.0, 1468.0, 922.0)], screen, true), "Keynote's slideshow, seen on 2026-12-12");
        assert!(!full_screen(&[w(3, false, 9, 200.0, 200.0, 600.0, 400.0)], screen, true), "a small floating window");
        assert!(!full_screen(&[w(3, false, 20, 0.0, 0.0, 1470.0, 956.0)], screen, true), "the Dock's layer");
        assert!(!full_screen(&[w(3, false, 9, -1920.0, 33.0, 1920.0, 1047.0)], screen, true), "a slideshow on the display to the left");
        assert!(!full_screen(&[w(3, true, 9, 1.0, 33.0, 1468.0, 922.0)], screen, true), "Peak's own window");
    }

    #[test]
    fn the_window_list_reads_no_title_and_no_owner_name() {
        let src = include_str!("macos.rs");
        let src = src.split("#[cfg(test)]").next().unwrap_or(src);
        for bad in ["kCGWindowName", "kCGWindowOwnerName", "localizedName", "bundleIdentifier", "applicationName", ".title()", "bundleURL", "executableURL"] {
            assert!(!src.contains(bad), "macos.rs must not read {bad}: shapes, never meaning (ADR-0031)");
        }
    }

    /// By hand, to look at what Peak believes: `cargo test print_the_ground -- --ignored --nocapture` prints a 32 by 18 map of the
    /// main display (D desktop, T a bar, F the window in front, A another window). Only kinds are printed.
    /// By hand: `cargo test take_a_picture -- --ignored --nocapture`. Reads the permission **without asking** and, if granted, takes one
    /// 192 by 108 grey picture of the main display and prints only its size and mean brightness (never the picture).
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn take_a_picture() {
        println!("supported={} access={}", super::shot::supported(), super::picture_access(false));
        let (_, _, w, h) = super::cg::screen();
        let s = super::cg::scale();
        let pic = super::capture_gray_with(0, 0, (w * s) as i32, (h * s) as i32, 192, 108, false);
        match pic {
            Some(p) => println!("picture {} cells, mean {}", p.len(), p.iter().map(|&v| v as u64).sum::<u64>() / p.len().max(1) as u64),
            None => println!("no picture"),
        }
    }

    /// By hand: `cargo test watch_busy -- --ignored --nocapture`, then go full screen, present, lock the screen; one line a second
    /// for 90 seconds (only yes or no is printed).
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn watch_busy() {
        let start = std::time::Instant::now();
        while start.elapsed().as_secs() < 90 {
            let (wins, _) = super::cg::windows();
            let fs = full_screen(&wins, super::cg::screen(), super::cg::dock_veil_shown());
            let big = wins.iter().filter(|w| !w.own && w.layer == 0).max_by(|a, b| (a.w * a.h).total_cmp(&(b.w * b.h)));
            let big = big.map(|w| format!("{},{} {}x{}", w.x, w.y, w.w, w.h)).unwrap_or_else(|| "none".into());
            println!("t={:>2}s busy={} away={} full_screen={} awake={} aside={} biggest={}", start.elapsed().as_secs(), super::busy_now(), super::cg::away(), fs, super::display_kept_awake(), super::stand_aside(), big);
            std::thread::sleep(std::time::Duration::from_secs(1));
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn print_the_ground() {
        let (wins, s) = super::cg::windows();
        let w = wins.iter().filter(|w| w.layer == 24).map(|w| w.w).fold(0.0, f64::max) * s;
        let h = w * 0.65;
        for r in 0..18 {
            let line: String = (0..32)
                .map(|c| {
                    let (x, y) = (((c as f64 + 0.5) / 32.0 * w) as i32, ((r as f64 + 0.5) / 18.0 * h) as i32);
                    match super::ground_of_point(x, y) {
                        Ground::Desktop => 'D',
                        Ground::Taskbar => 'T',
                        Ground::Foreground => 'F',
                        Ground::App => 'A',
                        _ => '?',
                    }
                })
                .collect();
            eprintln!("{line}");
        }
        eprintln!("scale {s}, width {w} px, {} windows on screen", wins.len());
        for w in wins.iter() {
            eprintln!("layer {:>4} own {} at {:.0},{:.0} size {:.0}x{:.0}", w.layer, w.own, w.x, w.y, w.w, w.h);
        }
    }

    /// By hand: the 16 by 9 ground map of the main display below the menu bar, as the `ground_map` command builds it (kinds and window
    /// numbers only), printed as one JSON line for the page's own `surfaces()` to read (`cargo test print_the_ground_map -- --ignored --nocapture`).
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn print_the_ground_map() {
        let (wins, s) = super::cg::windows();
        let menu = wins.iter().filter(|w| w.layer == 24).map(|w| w.h).fold(0.0, f64::max);
        let (_, _, sw, sh) = super::cg::screen(); // not the Dock's window: it is not always in the list (2026-12-28, an empty map)
        let full = (sw, sh);
        let (x, y, w, h) = (0i32, (menu * s) as i32, (full.0 * s) as i32, ((full.1 - menu) * s) as i32);
        let (cols, rows) = (16usize, 9usize);
        let (mut cells, mut ids) = (Vec::new(), Vec::new());
        for r in 0..rows {
            for c in 0..cols {
                let px = x + ((c as f64 + 0.5) * w as f64 / cols as f64) as i32;
                let py = y + ((r as f64 + 0.5) * h as f64 / rows as f64) as i32;
                let (g, id) = crate::ground::cell_at(px, py);
                cells.push(format!("\"{}\"", serde_json::to_value(g).unwrap().as_str().unwrap()));
                ids.push(id.to_string());
            }
        }
        eprintln!("MAP {{\"x\":{x},\"y\":{y},\"w\":{w},\"h\":{h},\"cols\":{cols},\"rows\":{rows},\"cells\":[{}],\"ids\":[{}]}}", cells.join(","), ids.join(","));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_mac_reads_the_pointer_inside_the_screens() {
        let (x, y) = super::pointer_pos().expect("the pointer");
        let (_, _, w, h) = super::cg::screen();
        let s = super::cg::scale();
        // a second monitor may lie left of or above the main one, so only a loose bound: within ten main displays
        assert!((x as f64).abs() < w * s * 10.0 && (y as f64).abs() < h * s * 10.0, "({x}, {y})");
        assert_eq!(super::window_rect_of(-1), None, "no window of ours has that number");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_mac_lists_the_windows_on_screen() {
        let (wins, s) = super::cg::windows();
        assert!(s >= 1.0, "a scale of at least one pixel per point: {s}");
        assert!(wins.iter().any(|w| w.layer == 24 || w.layer == 25), "the menu bar is on screen: {} windows", wins.len());
    }
}
