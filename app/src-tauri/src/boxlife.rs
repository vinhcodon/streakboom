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

/// Whether the pet page's stored answer is the one to question `ask` about window `window`: `Some(ok)`, or `None` for any other (keep).
pub fn answer_for(stored: (u64, u64, bool), ask: u64, window: u64) -> Option<bool> { (stored.0 == ask && stored.1 == window).then_some(stored.2) }

/// How long a kept box is left alone before it is looked at again.
pub const RETRY_MS: u64 = 5_000;

/// The pauses after a question the pet page did not answer: the box's lock is held while it is waited for, so it is asked ever more rarely.
const NO_ANSWER_MS: [u64; 3] = [2_000, 10_000, 45_000];

/// The watcher's memory of a hidden box: which hide generation, since when, and when to look next.
#[derive(Default)]
pub struct Idle { hidden: Option<(u64, u64)>, again: u64, unanswered: usize }
impl Idle {
    pub fn showing(&mut self) { self.hidden = None; }
    /// The box is hidden at generation `seen`. `(first, due)`: `first` when this hide was not seen before (the 45 s start again); `due`: the time it has been
    /// hidden, when it is time to try the destroy.
    pub fn hidden(&mut self, seen: u64, now: u64) -> (bool, Option<u64>) {
        let (first, since) = match self.hidden { Some((g, at)) if g == seen => (false, at), _ => { self.hidden = Some((seen, now)); self.again = 0; self.unanswered = 0; (true, now) } };
        let age = now.saturating_sub(since);
        let due = age >= IDLE_MS && now >= self.again;
        if due { self.again = now + RETRY_MS; }
        (first, due.then_some(age))
    }
    /// The try made at `now` ended with no answer from the pet page (`false`: it was answered).
    pub fn answered(&mut self, answered: bool, now: u64) {
        if answered { self.unanswered = 0; return; }
        self.again = now + NO_ANSWER_MS[self.unanswered.min(NO_ANSWER_MS.len() - 1)];
        self.unanswered += 1;
    }
}

/// Whether a word about the box that had to wait for the lock (a blur, the pointer's rest) still stands: the same window, still on the screen, and no showing or
/// close since it was said (`said` and `now`: the box's composition generation, which every showing and close moves).
pub fn still_stands(same_window: bool, visible: bool, closing: bool, said: u64, now: u64) -> bool { same_window && visible && !closing && said == now }

/// Whether a failed entry `g` may still drop the box: `shown` is the newest entry that showed it and the window it showed. Not when that entry's window has been
/// replaced since. An entry that showed none (the box was there already) drops what there is.
pub fn drop_stands(shown: (u64, u64), g: u64, serial: u64) -> bool { shown.0 != g || shown.1 == serial }

/// Whether a box page's report stamped `(window, seq)` is newer than the last one taken: the window's number first (a newer window's report always counts),
/// then the page's own growing number. A window has one page in its life (ADR-0203), so this is the whole identity.
pub fn newer(last: (u64, u64), now: (u64, u64)) -> bool { now > last }

/// Whether `path` is the address of the box's own page.
pub fn is_box_page(path: &str) -> bool { path.trim_end_matches('/') == "/chatbox" }

#[cfg(test)]
mod tests {
    #[test]
    fn a_report_heard_late_is_not_taken() {
        assert!(super::newer((0, 0), (1, 1)), "the first");
        assert!(super::newer((1, 1), (1, 2)));
        assert!(!super::newer((1, 3), (1, 2)), "swapped: the older empty field does not undo the newer text");
        assert!(super::newer((1, 9), (2, 1)), "a new window counts whatever the old one had reached");
        assert!(!super::newer((2, 1), (1, 9)));
    }

    #[test]
    fn a_failed_invitation_drops_only_the_window_it_showed() {
        assert!(super::drop_stands((3, 5), 3, 5), "its own window, still there");
        assert!(!super::drop_stands((3, 5), 3, 6), "reloaded since, and the person opened a box");
        assert!(super::drop_stands((2, 4), 3, 6), "this entry showed none");
    }

    #[test]
    fn only_the_box_s_own_address_counts_as_a_load() {
        assert!(super::is_box_page("/chatbox"));
        assert!(super::is_box_page("/chatbox/"));
        assert!(!super::is_box_page("blank"), "about:blank");
        assert!(!super::is_box_page("/"));
    }

    #[test]
    fn a_blur_that_waited_does_not_bring_a_closed_box_back() {
        assert!(super::still_stands(true, true, false, 4, 4));
        assert!(!super::still_stands(true, false, false, 4, 4), "closed and hidden meanwhile");
        assert!(!super::still_stands(true, true, true, 4, 4), "closing: still on the screen");
        assert!(!super::still_stands(true, true, false, 4, 5), "a close or a new showing came between");
        assert!(!super::still_stands(false, true, false, 4, 4), "another window");
    }

    #[test]
    fn a_refused_box_is_left_alone_and_a_new_hide_starts_the_time_again() {
        let mut idle = super::Idle::default();
        assert_eq!(idle.hidden(1, 1000), (true, None));
        assert_eq!(idle.hidden(1, 45_999), (false, None));
        assert_eq!(idle.hidden(1, 46_000), (false, Some(45_000)));
        assert_eq!(idle.hidden(1, 46_100), (false, None), "not every 100 ms");
        assert_eq!(idle.hidden(1, 51_000), (false, Some(50_000)));
        assert_eq!(idle.hidden(2, 51_100), (true, None), "a new hide generation");
        assert_eq!(idle.hidden(2, 96_099).1, None);
        assert_eq!(idle.hidden(2, 96_100).1, Some(45_000));
        idle.showing();
        assert_eq!(idle.hidden(2, 96_200), (true, None));
    }

    #[test]
    fn a_silent_pet_page_is_asked_ever_more_rarely() {
        let mut idle = super::Idle::default();
        idle.hidden(1, 0);
        let mut now = 45_000;
        for pause in [2_000, 10_000, 45_000, 45_000] {
            assert!(idle.hidden(1, now).1.is_some());
            idle.answered(false, now);
            assert_eq!(idle.hidden(1, now + pause - 1).1, None);
            now += pause;
        }
        idle.hidden(2, now);
        assert!(idle.hidden(2, now + 45_000).1.is_some(), "a new hide starts over");
    }

    #[test]
    fn only_the_answer_to_this_question_about_this_window_counts() {
        assert_eq!(super::answer_for((7, 2, true), 7, 2), Some(true));
        assert_eq!(super::answer_for((7, 2, false), 7, 2), Some(false));
        assert_eq!(super::answer_for((6, 2, true), 7, 2), None, "an earlier question, also from before a reload of the pet page");
        assert_eq!(super::answer_for((7, 1, true), 7, 2), None, "another window");
    }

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
