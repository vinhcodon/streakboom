//! The boundary between the pet and the operating system (ADR-0132; `docs/plans/repo-structure-proposal.md`).
//!
//! The page (TypeScript) never calls the system: it asks Rust through Tauri commands, and the commands reach the system only through the
//! functions below. **One file per platform with the same names**: `windows.rs` (the Win32 code), `macos.rs` (stubs that return "unknown"
//! until the spike replaces them). The rest of the Rust code (`lib.rs`, `ground.rs`, `picture.rs`, the brains, the layout) is shared.
//!
//! The contract, in the order of `windows.rs`:
//! - `busy_now() -> bool`: the person is in a full-screen program, presenting, or away (the session locked).
//! - `primary_button_raw() -> i16`: the state of the button the person clicks with (negative: down); 0 where it cannot be read.
//! - `last_input_idle_ms() -> Option<u32>`: milliseconds since the last keyboard or mouse input; None where unknown. One number, no key identity.
//! - `timer_period(begin)`: ask for a finer system timer while a flight runs, and give it back.
//! - `pointer_pos() -> Option<(i32, i32)>`, `window_rect_of(hwnd) -> Option<(i32, i32, i32, i32)>`: the pointer's position, and the rectangle of one of the program's own visible windows; read by the fine sampler near Peak (ADR-0135, a test build only for now).
//! - `precise_sleep(ms)`: sleep with a timer of the calling thread that keeps a short period (8 ms) without a finer system timer for the whole program.
//! - `own_handle(window) -> Option<isize>`: the system handle of one of the program's own windows, as the number `cover_at`, `raise_own`,
//!   `window_rect_of` and `set_capture_exclusion` take; None where there is none (the stubs).
//! - `show_taking_keyboard(window) -> Result<(), String>`, `take_keyboard(window) -> Result<(), String>`: show an interactive window and ask for the
//!   keyboard, or ask for it for a shown one; the answer is read back (`Ok` only when the window is shown and in front), never assumed (ADR-0173).
//! - `show_without_activating(window)`: show a window without taking the keyboard focus.
//! - `hide_window(window)`: hide it with the same kind of call (a window shown by the system call is hidden by the system call).
//! - `join_full_screen(window)`, `keep_on_space(window)`, `stand_aside() -> bool`, `set_seen(window, seen)`: the Mac shows Peak in a full-screen program's Space,
//!   and hides it by its opacity while a full-screen program keeps the display awake (a film, a presentation; ADR-0214); nothing on Windows.
//! - `note_front(window)`, `give_front_back(window)`: the Mac remembers which program is in front (an opaque number) and makes it active again when the
//!   chat box that had the keyboard is hidden; nothing on Windows, where `duo.rs` does it.
//! - `ground_of_point(x, y) -> Ground`: the **kind** of thing at a physical point (the desktop, the taskbar, a window, the window in front, Peak itself), never what it is.
//! - `window_id_at(x, y) -> u64`, `window_holds(id, x, y) -> bool`: an opaque number for the ordinary window at a point, and whether it is still there.
//! - `cover_at(own, x, y) -> bool`, `raise_own(own)`: a window that sits over Peak and cannot be raised over, and raising Peak to the top of its layer.
//! - `capture_gray_with(x, y, w, h, gw, gh, include_layered) -> Option<Vec<u8>>`: a grey picture of a rectangle of the screen reduced to `gw` by `gh`; None on any failure.
//! - `set_capture_exclusion(windows, exclude) -> Option<u32>`: leave Peak's own windows out of a capture, for the instant of it; `Some(error)` when the platform refuses.
//! - `picture_access(ask) -> "yes" | "no" | "asked" | "old"`: the permission for the picture, asked only when `ask` (the person turned the
//!   Settings switch on, ADR-0196); Windows needs none ("yes"), macOS 13 has no picture ("old").
//!
//! A change here that touches what the program reads from the system is a decision (the privacy contract, ADR-0031); the privacy tests read
//! these files as well as `picture.rs`.

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::*;

#[cfg(not(windows))]
mod macos;
#[cfg(not(windows))]
pub use macos::*;

// The stub file is compiled and tried on every platform (not only where it is used), and the two files must offer the same names, so that
// a function added for Windows cannot be forgotten for the others (ADR-0132).
#[cfg(all(test, windows))]
#[path = "macos.rs"]
#[allow(dead_code)]
mod macos_stubs;

#[cfg(test)]
mod tests {
    fn pub_fns(src: &str) -> Vec<String> {
        let mut v: Vec<String> = src
            .lines()
            .filter_map(|l| l.strip_prefix("pub fn "))
            .map(|l| l.split(|c: char| c == '(' || c == '<').next().unwrap_or("").to_string())
            .collect();
        v.sort();
        v
    }

    #[test]
    fn the_platform_files_offer_the_same_functions() {
        let win = pub_fns(include_str!("windows.rs"));
        let other = pub_fns(include_str!("macos.rs"));
        assert!(win.len() >= 15, "the contract has at least fifteen functions: {win:?}");
        assert_eq!(win, other, "windows.rs and macos.rs must have the same pub fn names");
    }

    /// The Mac answers the two senses of activity (M2): an idle time, and a button reading that is either up or down.
    #[cfg(target_os = "macos")]
    #[test]
    fn the_mac_reads_the_idle_time_and_the_button() {
        let idle = super::last_input_idle_ms();
        assert!(idle.is_some(), "the idle time of the hardware state is always readable on macOS");
        let b = super::primary_button_raw();
        assert!(b == 0 || b == i16::MIN, "the button is up (0) or down (negative): {b}");
    }

    #[cfg(windows)]
    #[test]
    fn the_stubs_say_unknown_and_nothing_more() {
        use super::macos_stubs as s;
        assert!(!s::busy_now());
        assert_eq!(s::primary_button_raw(), 0);
        assert_eq!(s::last_input_idle_ms(), None);
        s::timer_period(true);
        s::timer_period(false);
        assert_eq!(s::pointer_pos(), None);
        s::precise_sleep(1);
        assert_eq!(s::window_rect_of(5), None);
        assert_eq!(s::ground_of_point(1, 1), crate::ground::Ground::Unknown);
        assert_eq!(s::window_id_at(1, 1), 0);
        assert!(s::window_holds(5, 1, 1));
        assert!(!s::cover_at(0, 1, 1));
        s::raise_own(0);
        assert_eq!(s::capture_gray_with(0, 0, 100, 100, 10, 10, false), None);
        assert!(s::set_capture_exclusion(&[], true).is_some(), "no picture where the windows cannot be left out");
    }
}
