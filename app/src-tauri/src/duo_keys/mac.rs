//! The global shortcut on macOS: Carbon's `RegisterEventHotKey`, which needs no permission (no Accessibility, no Input Monitoring). macOS
//! tells the program only that this one combination was pressed; there is no event tap and no key monitor, so no other key is ever seen.
//!
//! **Reported, never taken over.** What this API does was tried with two programs on macOS 27.2 (2026-12-28):
//! - An *exclusive* registration is refused only when another program holds the combination exclusively. When the other one holds it the
//!   ordinary way (most programs do) the exclusive one is accepted and, by Apple's header, silences the other. That is taking over, so the
//!   shortcut is never kept that way: an exclusive registration is made only for a moment, as the question "does another program hold this
//!   alone?", and given back at once.
//! - An ordinary registration is accepted whoever holds the combination. macOS gives no way to know that another program holds it the
//!   ordinary way; then both hear it.
//! - The shortcuts of macOS itself (Spotlight, screenshots) are mostly not refused either, so they are read from the list of System
//!   Settings (`CopySymbolicHotKeys`: key codes and modifiers only).
//!
//! All of it is "not thread safe" by Apple's header: it runs on the main thread, where Tauri runs the setup and the commands that are not
//! async. A call from another thread goes through `from_elsewhere`.

use super::{parse, MOD_ALT, MOD_CONTROL, MOD_SHIFT, MOD_WIN};
use objc2::MainThreadMarker;
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFNumber, CFNumberType, CFRetained, CFString};
use std::{
    ffi::c_void,
    ptr::{null_mut, NonNull},
    sync::{
        atomic::{AtomicPtr, Ordering},
        mpsc, OnceLock,
    },
    time::Duration,
};
use tauri::AppHandle;

// Carbon's modifiers (Events.h) and the bit that says the key is one of the function or arrow keys (or that fn is held)
const CMD: u32 = 0x0100;
const SHIFT: u32 = 0x0200;
const OPTION: u32 = 0x0800;
const CONTROL: u32 = 0x1000;
const FN: u32 = 0x2_0000;

/// The key codes (`kVK_ANSI_*`, HIToolbox/Events.h) of A to Z, 0 to 9 and F1 to F12. They are places on the keyboard, as the `code` of the
/// key event Settings records, so the keys that were pressed there are the keys that work, whatever the layout writes on them.
const LETTERS: [u32; 26] = [
    0x00, 0x0B, 0x08, 0x02, 0x0E, 0x03, 0x05, 0x04, 0x22, 0x26, 0x28, 0x25, 0x2E, 0x2D, 0x1F, 0x23, 0x0C, 0x0F, 0x01, 0x11, 0x20, 0x09, 0x0D, 0x07, 0x10, 0x06,
];
const DIGITS: [u32; 10] = [0x1D, 0x12, 0x13, 0x14, 0x15, 0x17, 0x16, 0x1A, 0x1C, 0x19];
const FUNCTION: [u32; 12] = [0x7A, 0x78, 0x63, 0x76, 0x60, 0x61, 0x62, 0x64, 0x65, 0x6D, 0x67, 0x6F];
const SPACE: u32 = 0x31;

/// What `parse` gives (the numbers of Windows) as macOS wants it: (key code, modifiers). Ctrl is Control, Alt is Option, Win is Command:
/// the same key of the keyboard event on both systems, so a file written on one is read on the other.
fn to_mac(mods: u32, vk: u32) -> Option<(u32, u32)> {
    let code = match vk {
        0x41..=0x5A => LETTERS[(vk - 0x41) as usize],
        0x30..=0x39 => DIGITS[(vk - 0x30) as usize],
        0x70..=0x7B => FUNCTION[(vk - 0x70) as usize],
        0x20 => SPACE,
        _ => return None,
    };
    let m = [(MOD_CONTROL, CONTROL), (MOD_ALT, OPTION), (MOD_SHIFT, SHIFT), (MOD_WIN, CMD)];
    Some((code, m.iter().filter(|(w, _)| mods & w != 0).map(|(_, c)| c).sum()))
}

/// One of macOS's own shortcuts, as System Settings lists it.
#[derive(Clone, Copy, Debug, PartialEq)]
struct SystemKey { code: u32, mods: u32, on: bool }

/// macOS itself uses this combination now. A function key carries the fn bit in macOS's list whether or not fn is held (Control+F5 is
/// written with it), so there the bit is left out; with a letter it means that fn (Globe) is held, which is another combination.
fn system_uses(list: &[SystemKey], code: u32, mods: u32) -> bool {
    let bare = |m: u32| if FUNCTION.contains(&code) { m & !FN } else { m };
    list.iter().any(|k| k.on && k.code == code && bare(k.mods) == mods)
}

type Status = i32;
const NO_ERR: Status = 0;
const NOT_HANDLED: Status = -9874; // eventNotHandledErr
const EXISTS: Status = -9878; // eventHotKeyExistsErr
const KEYBOARD: u32 = u32::from_be_bytes(*b"keyb"); // kEventClassKeyboard
const HOT_KEY_PRESSED: u32 = 5; // kEventHotKeyPressed
const DIRECT_OBJECT: u32 = u32::from_be_bytes(*b"----"); // kEventParamDirectObject
const TYPE_HOT_KEY_ID: u32 = u32::from_be_bytes(*b"hkid"); // typeEventHotKeyID
const SHARED: u32 = 0; // kEventHotKeyNoOptions
const EXCLUSIVE: u32 = 1; // kEventHotKeyExclusive

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
struct HotKeyId { signature: u32, id: u32 }
#[repr(C)]
struct EventType { class: u32, kind: u32 }
const OURS: HotKeyId = HotKeyId { signature: u32::from_be_bytes(*b"strk"), id: super::ID_BOX as u32 };

type Handler = extern "C" fn(*mut c_void, *mut c_void, *mut c_void) -> Status;

#[link(name = "Carbon", kind = "framework")]
unsafe extern "C" {
    fn GetApplicationEventTarget() -> *mut c_void;
    fn InstallEventHandler(target: *mut c_void, handler: Handler, count: usize, types: *const EventType, data: *mut c_void, out: *mut *mut c_void) -> Status;
    fn GetEventParameter(event: *mut c_void, name: u32, kind: u32, actual_kind: *mut u32, size: usize, actual_size: *mut usize, out: *mut c_void) -> Status;
    fn RegisterEventHotKey(code: u32, mods: u32, id: HotKeyId, target: *mut c_void, options: u32, out: *mut *mut c_void) -> Status;
    fn UnregisterEventHotKey(hot_key: *mut c_void) -> Status;
    fn CopySymbolicHotKeys(out: *mut *const CFArray) -> Status;
}

/// What a press does, set once before the handler is installed.
static ACTION: OnceLock<Box<dyn Fn() + Send + Sync>> = OnceLock::new();
/// The registered shortcut, or null. Touched on the main thread only.
static HELD: AtomicPtr<c_void> = AtomicPtr::new(null_mut());

extern "C" fn pressed(_next: *mut c_void, event: *mut c_void, _data: *mut c_void) -> Status {
    let mut id = HotKeyId { signature: 0, id: 0 };
    // SAFETY: `event` is the live event macOS hands to the handler; `id` has the size and the type asked for.
    let got = unsafe { GetEventParameter(event, DIRECT_OBJECT, TYPE_HOT_KEY_ID, null_mut(), size_of::<HotKeyId>(), null_mut(), (&raw mut id).cast()) };
    if got != NO_ERR || id != OURS { return NOT_HANDLED; }
    if let Some(act) = ACTION.get() { act(); }
    NO_ERR
}

/// Before the first `set`: listen for the shortcut. Nothing is registered by it.
pub fn start(action: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
    let Some(_main) = MainThreadMarker::new() else { return Err("not on the main thread".into()) };
    if ACTION.set(Box::new(action)).is_err() { return Ok(()); } // already listening
    let kind = EventType { class: KEYBOARD, kind: HOT_KEY_PRESSED };
    // SAFETY: on the main thread; `kind` lives through the call (macOS copies it), and the handler is a plain function that lives as long as the program.
    let s = unsafe { InstallEventHandler(GetApplicationEventTarget(), pressed, 1, &kind, null_mut(), null_mut()) };
    if s == NO_ERR { Ok(()) } else { Err(format!("macOS refused to listen for the shortcut ({s})")) }
}

fn register(code: u32, mods: u32, options: u32, _main: MainThreadMarker) -> Result<*mut c_void, Status> {
    let mut key = null_mut();
    // SAFETY: on the main thread; `key` receives the reference that `release` gives back.
    let s = unsafe { RegisterEventHotKey(code, mods, OURS, GetApplicationEventTarget(), options, &mut key) };
    if s == NO_ERR && !key.is_null() { Ok(key) } else { Err(s) }
}

fn release(key: *mut c_void, _main: MainThreadMarker) {
    // SAFETY: on the main thread; `key` came from `register` and is given back once.
    if !key.is_null() { unsafe { UnregisterEventHotKey(key); } }
}

/// Hold this combination instead of the one held before; empty: hold none. An error leaves nothing registered.
pub fn set(combo: &str) -> Result<(), String> {
    let Some(main) = MainThreadMarker::new() else { return Err("not on the main thread".into()) };
    release(HELD.swap(null_mut(), Ordering::SeqCst), main);
    if combo.is_empty() { return Ok(()); }
    let (mods, vk) = parse(combo)?;
    let (code, mods) = to_mac(mods, vk).ok_or("unknown key")?;
    if system_uses(&system_keys(main), code, mods) { return Err("macOS already uses this combination".into()); }
    let refused = |s: Status| if s == EXISTS { "another program already uses this combination".to_string() } else { format!("macOS refused this combination ({s})") };
    release(register(code, mods, EXCLUSIVE, main).map_err(refused)?, main); // only the question; see the head of this file
    HELD.store(register(code, mods, SHARED, main).map_err(refused)?, Ordering::SeqCst);
    Ok(())
}

/// The shortcuts macOS lists in System Settings, Keyboard. An entry that does not read is left out.
fn system_keys(_main: MainThreadMarker) -> Vec<SystemKey> {
    let mut raw: *const CFArray = std::ptr::null();
    // SAFETY: on the main thread; the call fills `raw` with an array we own (a Copy function) or leaves it null.
    if unsafe { CopySymbolicHotKeys(&mut raw) } != NO_ERR { return vec![]; }
    let Some(ptr) = NonNull::new(raw.cast_mut()) else { return vec![] };
    // SAFETY: we own the array (+1) and hand that reference to `CFRetained`, which releases it.
    let list = unsafe { CFRetained::from_raw(ptr) };
    let (code, mods, on) = (CFString::from_static_str("kHISymbolicHotKeyCode"), CFString::from_static_str("kHISymbolicHotKeyModifiers"), CFString::from_static_str("kHISymbolicHotKeyEnabled"));
    let number = |d: &CFDictionary, key: &CFString| -> Option<u32> {
        // SAFETY: the key is a CFString and the value a CFNumber (HIToolbox/CarbonEvents.h); a missing key gives null.
        let n = unsafe { (d.value((key as *const CFString).cast()) as *const CFNumber).as_ref() }?;
        let mut v = 0i64;
        // SAFETY: `v` is an i64, the type asked for.
        unsafe { n.value(CFNumberType::SInt64Type, (&raw mut v).cast()) }.then(|| u32::try_from(v).ok()).flatten()
    };
    (0..list.count())
        .filter_map(|i| {
            // SAFETY: `i` is inside the array, whose entries are dictionaries that live as long as it does.
            let d = unsafe { (list.value_at_index(i) as *const CFDictionary).as_ref() }?;
            // SAFETY: as above; this value is a CFBoolean.
            let on = unsafe { (d.value((&*on as *const CFString).cast()) as *const CFBoolean).as_ref() }?.value();
            Some(SystemKey { code: number(d, &code)?, mods: number(d, &mods)?, on })
        })
        .collect()
}

/// On the main thread: None, and the caller goes on. From another thread (the developer channel): run `f` on the main thread and wait for
/// its answer. The caller holds no lock while it waits, since the main thread may want it.
pub fn from_elsewhere<T: Send + 'static>(app: Option<&AppHandle>, f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Option<Result<T, String>> {
    if MainThreadMarker::new().is_some() { return None; }
    let Some(app) = app else { return Some(Err("the shortcuts are not on".into())) };
    let (tx, rx) = mpsc::channel();
    if app.run_on_main_thread(move || { let _ = tx.send(f()); }).is_err() { return Some(Err("not running".into())); }
    Some(rx.recv_timeout(Duration::from_secs(5)).unwrap_or_else(|_| Err("no answer".into())))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mac(combo: &str) -> (u32, u32) { let (m, k) = parse(combo).unwrap(); to_mac(m, k).unwrap() }

    #[test]
    fn a_combination_of_the_file_is_the_same_keys_on_a_mac() {
        assert_eq!(mac("Ctrl+Alt+P"), (0x23, CONTROL | OPTION));
        assert_eq!(mac("Shift+Win+A"), (0x00, SHIFT | CMD)); // A is key code 0: a key, not "none"
        assert_eq!(mac("Win+Space"), (0x31, CMD));
        assert_eq!(mac("Ctrl+0"), (0x1D, CONTROL));
        assert_eq!(mac("Ctrl+5"), (0x17, CONTROL)); // 5 and 6 are not in order on the keyboard's list
        assert_eq!(mac("Ctrl+6"), (0x16, CONTROL));
        assert_eq!(mac("Alt+F1"), (0x7A, OPTION));
        assert_eq!(mac("Alt+F12"), (0x6F, OPTION));
        assert_eq!(to_mac(MOD_CONTROL, 0x0D), None);
    }

    #[test]
    fn every_key_settings_can_record_has_a_code_of_its_own() {
        let mut keys: Vec<String> = ('A'..='Z').chain('0'..='9').map(String::from).collect();
        keys.extend((1..=12).map(|n| format!("F{n}")));
        keys.push("Space".into());
        let mut codes: Vec<u32> = keys.iter().map(|k| mac(&format!("Ctrl+{k}")).0).collect();
        codes.sort_unstable();
        codes.dedup();
        assert_eq!(codes.len(), 26 + 10 + 12 + 1);
    }

    #[test]
    fn a_shortcut_of_macos_is_seen_only_while_it_is_on_and_with_the_same_keys() {
        let k = |code, mods, on| SystemKey { code, mods, on };
        let list = [k(0x31, CMD, true), k(0x14, CMD | SHIFT, false), k(0x60, CONTROL | FN, true), k(0x03, CONTROL | FN, true), k(0xFFFF, 0, true)];
        let uses = |combo: &str| { let (c, m) = mac(combo); system_uses(&list, c, m) };
        assert!(uses("Win+Space")); // Spotlight
        assert!(!uses("Win+Alt+Space"));
        assert!(!uses("Win+Shift+3")); // turned off in System Settings
        assert!(uses("Ctrl+F5")); // written with the fn bit because it is a function key
        assert!(!uses("Ctrl+F")); // the one listed is fn+Control+F
    }

    #[test]
    fn off_the_main_thread_nothing_is_registered() {
        std::thread::spawn(|| assert!(set("Ctrl+Alt+Shift+Win+F9").is_err())).join().unwrap();
    }
}
