// T3a (ADR-0165 decision 2, ADR-0166 Q3, ADR-0167 rows 16 to 20, ADR-0184): the clock of the chat box's automatic fade, and what a tray click does to the box.
// Pure, so that the decision the pointer watcher of `duo.rs` takes every 100 ms is the one the tests run. The pet page owns the pending work and the visit: at a
// completed fade the clock asks it (`ask`), and only its answer for that same completion ends anything (`end`).

/// Whether the page's report of pending work holds the fade. Switched on (here and in `fade.ts`) only after the author has seen a test build (the motion rule).
pub const HOLD_ACTS_ON_FADE: bool = true;
/// ADR-0184 decision 3: a tray click during a visit hides the box, also while it lets the mouse through, and the visit ends. A change the person sees, so it is
/// switched on with the hold, after the author has looked.
pub const TRAY_HIDES_IN_VISIT: bool = true;

pub const FADE_AFTER_MS: u64 = 20_000; // the person has been elsewhere this long: the box begins to fade
pub const FADE_MS: u64 = 4_000; // and fades this slowly
pub const ASK_AGAIN_MS: u64 = 1_000; // a completed fade that the page has not answered is asked again

#[derive(Debug, Default, Clone, PartialEq)]
pub struct FadeClock {
    /// since when nothing has made the box matter (0: it matters now)
    pub idle_since: u64,
    /// the identity of the current completion: it moves whenever the box matters again or the box is shown, closed or reset, so an answer to an older
    /// completion ends nothing (rows 18, 19, 30b)
    pub round: u64,
    /// a completed fade waiting for the page's answer: (its round, when it was last asked)
    pub asked: Option<(u64, u64)>,
    /// the page's last report of pending work, and its number (an older report arriving late is ignored)
    pub held: bool,
    pub held_seq: u64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Tick {
    /// the opacity the box is told (1000 = whole)
    pub permille: u64,
    /// ask the page to end the visit for this completion
    pub ask: Option<u64>,
}

impl FadeClock {
    /// The box matters again (the pointer, the keyboard, a draft, the pin, a new line, a show, held work): the fade is called off and any question asked about
    /// a completion is void.
    pub fn reset(&mut self) {
        self.idle_since = 0;
        if self.asked.take().is_some() { self.round += 1; }
    }

    /// One look of the pointer watcher. `matters`: the pointer on the box, its keyboard, a draft or the pin.
    pub fn tick(&mut self, matters: bool, hold_acts: bool, now: u64) -> Tick {
        if matters || (hold_acts && self.held) {
            self.reset();
            return Tick { permille: 1000, ask: None };
        }
        if self.idle_since == 0 { self.idle_since = now; }
        let idle = now.saturating_sub(self.idle_since);
        if idle <= FADE_AFTER_MS { return Tick { permille: 1000, ask: None }; }
        let p = ((idle - FADE_AFTER_MS) as f64 / FADE_MS as f64).min(1.0);
        let permille = ((1.0 - p) * 1000.0).round() as u64;
        if p < 1.0 { return Tick { permille, ask: None }; }
        match self.asked {
            None => { self.asked = Some((self.round, now)); Tick { permille: 0, ask: Some(self.round) } }
            Some((g, at)) if now.saturating_sub(at) >= ASK_AGAIN_MS => { self.asked = Some((g, now)); Tick { permille: 0, ask: Some(g) } }
            Some(_) => Tick { permille: 0, ask: None },
        }
    }

    /// The page answers "end" for completion `round`: true (end the visit now) only if that completion is still the one waiting, nothing holds the fade at this
    /// moment and the box does not matter now (`matters`, read by the caller when the answer arrives); at most once. The guards are rechecked here, not left to
    /// the next look of the watcher (Codex's R1 on T3a): an answer that finds the box mattering or the work held voids the completion and ends nothing.
    pub fn end(&mut self, round: u64, matters: bool, hold_acts: bool) -> bool {
        if matters || (hold_acts && self.held) { self.reset(); return false; }
        match self.asked {
            Some((g, _)) if g == round => { self.asked = None; self.round += 1; self.idle_since = 0; true }
            _ => false,
        }
    }

    /// The page's report of pending work; an older report than the last one taken is ignored. With the hold acting, a report taken is activity at once (Codex's
    /// R1 on T3a): a hold voids a completion still waiting for its answer, and a hold or its release restarts the 20 s from the next look, also when both
    /// arrive between two looks of the watcher. True when the report was taken.
    pub fn report(&mut self, held: bool, seq: u64, hold_acts: bool) -> bool {
        if seq <= self.held_seq { return false; }
        self.held_seq = seq;
        self.held = held;
        if hold_acts { self.reset(); }
        true
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TrayAct { Hide, Show, Nothing }

/// What a single click on the tray does to the box (ADR-0159 point 5, ADR-0164 point 5, ADR-0184 decision 3). `in_visit`: Paws is a member of the chat now.
pub fn tray_act(exists: bool, visible: bool, engaged_with_keyboard: bool, just_blurred: bool, in_visit: bool, hides_in_visit: bool) -> TrayAct {
    if !exists { return TrayAct::Show; }
    if visible && hides_in_visit && in_visit { return TrayAct::Hide; } // during a visit the tray hides the box, whatever its mode (the visit ends)
    if visible && engaged_with_keyboard { return TrayAct::Hide; }
    if visible { return if just_blurred { TrayAct::Hide } else { TrayAct::Show }; }
    if just_blurred { TrayAct::Nothing } else { TrayAct::Show }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(c: &mut FadeClock, from: u64, to: u64, matters: bool, acts: bool) -> Vec<(u64, Tick)> {
        let mut out = vec![];
        let mut t = from;
        while t <= to { out.push((t, c.tick(matters, acts, t))); t += 100; }
        out
    }

    #[test]
    fn a_whole_fade_starts_after_20_s_takes_4_s_and_asks_once_then_again_each_second() {
        let mut c = FadeClock::default();
        let ticks = run(&mut c, 1_000, 1_000 + 26_000, false, true);
        let first_dim = ticks.iter().find(|(_, k)| k.permille < 1000).unwrap().0;
        assert_eq!(first_dim, 1_000 + 20_100);
        let asks: Vec<u64> = ticks.iter().filter(|(_, k)| k.ask.is_some()).map(|(t, _)| *t).collect();
        assert_eq!(asks[0], 1_000 + 24_000);
        assert_eq!(asks[1], 1_000 + 25_000, "asked again a second later while unanswered");
        assert!(ticks.iter().all(|(_, k)| k.ask.is_none() || k.permille == 0));
        assert!(c.end(0, false, true));
        assert!(!c.end(0, false, true), "at most one end per completion");
    }

    #[test]
    fn the_hold_keeps_the_box_whole_and_the_20_s_start_again_from_zero_after_it() {
        let mut c = FadeClock::default();
        run(&mut c, 0, 15_000, false, true);
        c.report(true, 1, true);
        let held = run(&mut c, 15_100, 60_000, false, true);
        assert!(held.iter().all(|(_, k)| k.permille == 1000 && k.ask.is_none()), "no fade while P");
        c.report(false, 2, true);
        let after = run(&mut c, 60_100, 90_000, false, true);
        let first_dim = after.iter().find(|(_, k)| k.permille < 1000).unwrap().0;
        assert_eq!(first_dim, 60_100 + 20_100, "20 s from the release, not from before the hold");
    }

    #[test]
    fn with_the_hold_not_acting_a_report_changes_nothing() {
        let (mut a, mut b) = (FadeClock::default(), FadeClock::default());
        assert!(b.report(true, 1, false));
        assert_eq!(run(&mut a, 0, 30_000, false, false), run(&mut b, 0, 30_000, false, false));
    }

    #[test]
    fn an_older_report_arriving_late_is_ignored() {
        let mut c = FadeClock::default();
        assert!(c.report(true, 2, true));
        assert!(!c.report(false, 1, true));
        assert!(c.held);
    }

    #[test]
    fn activity_or_a_hold_after_the_question_voids_it_and_its_answer_ends_nothing() {
        for cause in ["matters", "hold", "reset"] {
            let mut c = FadeClock::default();
            let asked = run(&mut c, 0, 24_100, false, true).into_iter().find_map(|(_, k)| k.ask).unwrap();
            match cause { "matters" => { c.tick(true, true, 24_200); } "hold" => { c.report(true, 1, true); c.tick(false, true, 24_200); } _ => c.reset() }
            assert!(!c.end(asked, false, true), "{cause}: the answer to the voided completion ends nothing (row 18)");
            assert_eq!(c.tick(false, true, 24_300).permille, 1000, "{cause}: the box is whole again, the same visit");
        }
    }

    /// Codex's R1, first sequence, in the actual code: a hold taken after the question and before the answer voids the completion at once, with no look of
    /// the watcher between them; the answer ends nothing and the box is whole at the next look.
    #[test]
    fn r1_a_hold_taken_before_the_answer_voids_the_completion_at_once() {
        let mut c = FadeClock::default();
        c.tick(false, true, 1_000);
        let r = c.tick(false, true, 25_000).ask.unwrap();
        assert!(c.report(true, 1, true));
        assert!(c.held);
        assert!(!c.end(r, false, true), "no end while held");
        assert_eq!(c.tick(false, true, 25_100), Tick { permille: 1000, ask: None });
        // and with the hold not acting a report changes nothing: the same answer ends the visit, as before T3a
        let mut d = FadeClock::default();
        d.tick(false, true, 1_000);
        let r = d.tick(false, true, 25_000).ask.unwrap();
        d.report(true, 1, false);
        assert!(d.end(r, false, false));
    }

    /// Codex's R1, second sequence: a hold and its release both taken between two looks restart the 20 s from the next look, not from before the hold.
    #[test]
    fn r1_a_hold_and_release_between_two_looks_restart_the_20_s() {
        let mut c = FadeClock::default();
        c.tick(false, true, 1_000);
        c.tick(false, true, 19_000);
        c.report(true, 1, true);
        c.report(false, 2, true);
        let t = c.tick(false, true, 22_100);
        assert_eq!(t.permille, 1000, "whole: the idle time starts again");
        assert_eq!(c.idle_since, 22_100);
        let ticks = run(&mut c, 22_200, 50_000, false, true);
        assert_eq!(ticks.iter().find(|(_, k)| k.permille < 1000).unwrap().0, 22_100 + 20_100);
    }

    /// The other activity at the completion boundary: an answer that arrives while the box matters (the pointer on it, its keyboard, a draft, the pin, read by
    /// the caller at that moment) ends nothing and voids the completion, with no look of the watcher between.
    #[test]
    fn r1_an_answer_while_the_box_matters_ends_nothing() {
        let mut c = FadeClock::default();
        c.tick(false, true, 1_000);
        let r = c.tick(false, true, 25_000).ask.unwrap();
        assert!(!c.end(r, true, true));
        assert!(c.asked.is_none(), "voided");
        assert!(!c.end(r, false, true), "and an answer repeated afterwards ends nothing either");
    }

    /// Generated orders: every sequence of up to 5 events from {idle 5 s, idle 25 s, activity, hold on, hold off, answer the latest question, answer an older
    /// question, answer the latest while the box matters, reset} keeps the invariants: an end only for the completion still waiting, never while held (with the
    /// hold acting), never while the box matters, and never after a reversal since that question (activity, a hold or release taken, a reset); at most one end
    /// per completion; an older or voided completion ends nothing; no question while held or while the box matters. Whether to answer "end" is the page's
    /// recheck (fade.test.ts runs the page's own answer).
    #[test]
    fn generated_orders_keep_one_end_per_completion_and_no_question_while_held() {
        const EV: usize = 9;
        let mut n = 0u64;
        for len in 1..=5u32 {
            for code in 0..(EV as u64).pow(len) {
                let mut c = FadeClock::default();
                let (mut now, mut seq) = (0u64, 0u64);
                let mut asks: Vec<u64> = vec![];
                let mut ended: Vec<u64> = vec![];
                let (mut held_model, mut reversed) = (false, false); // the last report taken; a reversal since the latest question
                let mut k = code;
                for _ in 0..len {
                    let e = (k % EV as u64) as usize; k /= EV as u64;
                    match e {
                        0 | 1 => {
                            let span = if e == 0 { 5_000 } else { 25_000 };
                            let end_at = now + span;
                            while now < end_at {
                                now += 100;
                                let t = c.tick(false, true, now);
                                if let Some(g) = t.ask { assert!(!held_model, "no question while held"); assert_eq!(t.permille, 0); if asks.last() != Some(&g) { reversed = false; } asks.push(g); }
                            }
                        }
                        2 => { now += 100; let t = c.tick(true, true, now); assert_eq!(t, Tick { permille: 1000, ask: None }); reversed = true; }
                        3 => { seq += 1; assert!(c.report(true, seq, true)); held_model = true; reversed = true; }
                        4 => { seq += 1; assert!(c.report(false, seq, true)); held_model = false; reversed = true; }
                        5 => if let Some(&g) = asks.last() {
                            let waiting = c.asked.map(|a| a.0);
                            let ok = c.end(g, false, true);
                            assert_eq!(ok, waiting == Some(g) && !held_model, "an end exactly for the completion still waiting, never while held");
                            if ok {
                                assert!(!held_model, "no end while held");
                                assert!(!reversed, "no end after a reversal since the question");
                                assert!(!ended.contains(&g), "one end per completion"); ended.push(g);
                            }
                            reversed = true; // answered (ended, or voided by the guard): the same question is never ended again
                        },
                        6 => if let Some(&g) = asks.first() { if c.asked.map(|a| a.0) != Some(g) { assert!(!c.end(g, false, true), "an older or voided completion ends nothing"); } },
                        7 => if let Some(&g) = asks.last() { assert!(!c.end(g, true, true), "no end while the box matters"); assert!(c.asked.is_none()); reversed = true; },
                        _ => { c.reset(); reversed = true; }
                    }
                }
                n += 1;
            }
        }
        assert_eq!(n, (1..=5u32).map(|l| (EV as u64).pow(l)).sum::<u64>());
    }

    #[test]
    fn the_tray_during_a_visit_hides_the_box_in_every_mode_and_elsewhere_is_as_before() {
        for vis in [false, true] { for kb in [false, true] { for blur in [false, true] {
            let before = tray_act(true, vis, kb, blur, true, false);
            let off_visit = tray_act(true, vis, kb, blur, false, true);
            assert_eq!(off_visit, before, "outside a visit the tray is as before (T3b's)");
            let now = tray_act(true, vis, kb, blur, true, true);
            if vis { assert_eq!(now, TrayAct::Hide, "a visible box during a visit is hidden"); } else { assert_eq!(now, before); }
        } } }
        assert_eq!(tray_act(true, true, false, false, true, false), TrayAct::Show, "before the switch: an ambient box is engaged, as today");
        assert_eq!(tray_act(false, false, false, false, true, true), TrayAct::Show);
    }
}
