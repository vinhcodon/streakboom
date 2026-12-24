//! ADR-0203: when the closed chat box's window may be destroyed, to give its memory back. Pure logic; `duo.rs` reads the conditions and does the work.

/// The window stays this long hidden, with nothing showing it since, before it may be destroyed (as the bubble's idle destroy).
pub const IDLE_MS: u64 = 45_000;

#[derive(Clone, Copy, Debug)]
pub struct BoxState {
    pub chat_member: bool,
    pub visible: bool,
    /// How long it has been hidden with no showing or close since (ms).
    pub hidden_ms: u64,
    pub session_open: bool,
    pub paws_in: bool,
    /// An entry (an invitation being made a visit) is in progress on the native side.
    pub entry: bool,
    /// A composition is active in the field, or a close waits for one.
    pub composing: bool,
    pub draft_empty: bool,
    /// `/pin`: the page's own flag, which a new page would clear.
    pub pinned: bool,
    /// The pet page has something for the box: an entry or a queued message, or a returned text it has not acknowledged.
    pub page_busy: bool,
}

/// `Ok` when the window may be destroyed, else the first reason to keep it.
pub fn may_destroy(s: BoxState) -> Result<(), &'static str> {
    if !s.chat_member { return Err("not the group chat"); }
    if s.visible { return Err("showing"); }
    if s.session_open { return Err("a box session is open"); }
    if s.paws_in { return Err("Paws is in"); }
    if s.entry { return Err("an entry is in progress"); }
    if s.composing { return Err("a word is being composed"); }
    if !s.draft_empty { return Err("a draft is in the field"); }
    if s.pinned { return Err("pinned"); }
    if s.page_busy { return Err("the pet page has something for the box"); }
    if s.hidden_ms < IDLE_MS { return Err("not hidden long enough"); }
    Ok(())
}

/// What a showing may do with the box's window: `Dying` is one whose destroy the program has sent and that is still recorded; it is never used.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Slot { None, Live, Dying }

/// `recorded`: the program still has a window under the box's name; `retired`: the number of the last window whose destroy was sent; `serial`: of the last built.
pub fn slot(recorded: bool, retired: u64, serial: u64) -> Slot {
    match (recorded, retired == serial && serial != 0) {
        (false, _) => Slot::None,
        (true, false) => Slot::Live,
        (true, true) => Slot::Dying,
    }
}

/// Whether a callback handed on for window number `window` may still act: it is the last built and the program has not sent its destroy.
pub fn still_that_window(window: u64, serial: u64, retired: u64) -> bool { window == serial && window != retired }

/// What the end of a box window means. `retired`: the program sent that window's destroy (not a loss). `clear`: no newer window has been built, so what the
/// program remembers of the page may be cleared. Window numbers only grow.
pub struct End { pub retired: bool, pub clear: bool }
pub fn end_of(window: u64, serial: u64, retired: u64) -> End { End { retired: window == retired, clear: window == serial } }

#[cfg(test)]
mod tests {
    #[test]
    fn a_late_end_of_an_older_window_clears_nothing() {
        let e = super::end_of(1, 1, 1);
        assert!(e.retired && e.clear, "the end arrives in time");
        let late = super::end_of(1, 2, 1);
        assert!(late.retired && !late.clear, "it arrives after the replacement was built, past the 5 s wait");
        let lost = super::end_of(1, 2, 0);
        assert!(!lost.retired && !lost.clear);
        assert!(super::end_of(2, 2, 1).clear && !super::end_of(2, 2, 1).retired, "a real loss of the new window");
    }

    #[test]
    fn a_callback_of_an_older_or_retiring_window_does_nothing() {
        assert!(super::still_that_window(2, 2, 1));
        assert!(!super::still_that_window(2, 2, 2), "its destroy was sent");
        assert!(!super::still_that_window(1, 2, 1), "an old blur after the reopen");
        assert!(!super::still_that_window(1, 2, 0), "replaced without a retire");
    }

    use super::*;

    #[test]
    fn a_window_whose_destroy_was_sent_is_never_used() {
        assert_eq!(slot(false, 0, 0), Slot::None);
        assert_eq!(slot(true, 0, 1), Slot::Live);
        assert_eq!(slot(true, 1, 1), Slot::Dying, "sent and still recorded");
        assert_eq!(slot(false, 1, 1), Slot::None, "gone");
        assert_eq!(slot(true, 1, 2), Slot::Live, "a newer window than the one destroyed");
    }

    #[test]
    fn destroyed_only_when_every_condition_allows_it() {
        let mut allowed = 0;
        for bits in 0u32..(1 << 10) {
            let b = |i: u32| bits & (1 << i) != 0;
            let s = BoxState {
                chat_member: b(0), visible: b(1), hidden_ms: if b(2) { IDLE_MS } else { IDLE_MS - 1 }, session_open: b(3), paws_in: b(4), entry: b(5),
                composing: b(6), draft_empty: b(7), page_busy: b(8), pinned: b(9),
            };
            let want = b(0) && !b(1) && b(2) && !b(3) && !b(4) && !b(5) && !b(6) && b(7) && !b(8) && !b(9);
            assert_eq!(may_destroy(s).is_ok(), want, "{s:?} -> {:?}", may_destroy(s));
            allowed += u32::from(want);
        }
        assert_eq!(allowed, 1);
    }
}
