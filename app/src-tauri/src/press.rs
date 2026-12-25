//! T3b1 (issue 28; ADR-0166 rows 26 and 27, ADR-0167 decision 4 and rows 26, 28a, 28b, ADR-0186 decisions 6 and 7): where a press goes with the experiment's
//! group chat. A pure decision, as `fade::tray_act`, run by `duo::press`; the effects are there. In solo the box is never the target: solo chat is Peak's bubble,
//! as without the experiment (ADR-0164, ADR-0175). In a visit every press focuses the box. During an entry a press waits for its outcome (T2a, row 28a). Once a
//! visit has ended (Xe: Paws is no longer a member, the box may still be fading out for 0.3 s) the visit is over for a press: it goes to Peak's solo input and
//! leaves the box's hide alone (row 28b, ADR-0186 decision 7).

/// What the person did. The tray is here so that its solo path and its visit path are decided in one place.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Press { DoubleClick, Shortcut, SecondStart, Tray }

impl Press {
    pub fn parse(s: &str) -> Option<Press> {
        match s {
            "double click" => Some(Press::DoubleClick),
            "shortcut" => Some(Press::Shortcut),
            "second-start" => Some(Press::SecondStart),
            "tray" => Some(Press::Tray),
            _ => None,
        }
    }
    /// The name the page and the log use (the same words as the deferred presses of T2a).
    pub fn name(self) -> &'static str {
        match self { Press::DoubleClick => "double click", Press::Shortcut => "shortcut", Press::SecondStart => "second-start", Press::Tray => "tray" }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    /// An entry is in progress: the page keeps the press and does it after the outcome (row 28a).
    Defer,
    /// The visit's box is shown if it was not and takes the keyboard (row 27).
    FocusBox,
    /// The tray during an entry or a visit: T3a's path on the box, unchanged (`fade::tray_act`).
    BoxTray,
    /// Peak's solo input (the chat bubble) opens; `show_peak`: Peak is hidden and is shown first (decision 4). The page wakes a sleeping Peak.
    SoloInput { show_peak: bool },
    /// A hidden Peak is shown, with the system pair (a second start, ADR-0186 decision 6).
    ShowPeak,
    /// The tray in solo: Peak is hidden if shown, shown if hidden, as without the experiment (ADR-0164 point 5).
    TogglePeak,
    /// Nothing to do (a second start with Peak already showing; a double click cannot reach a hidden Peak).
    Nothing,
}

/// `entry_pending`: an entry into a visit is in progress (native generation set). `in_visit`: Paws is a member of the chat now. `peak_visible`: Peak's window
/// is shown.
pub fn route(press: Press, entry_pending: bool, in_visit: bool, peak_visible: bool) -> Route {
    if press == Press::Tray { return if entry_pending || in_visit { Route::BoxTray } else { Route::TogglePeak }; }
    if entry_pending { return Route::Defer; }
    if in_visit { return Route::FocusBox; }
    match press {
        Press::DoubleClick => if peak_visible { Route::SoloInput { show_peak: false } } else { Route::Nothing },
        Press::Shortcut => Route::SoloInput { show_peak: !peak_visible },
        Press::SecondStart => if peak_visible { Route::Nothing } else { Route::ShowPeak },
        Press::Tray => unreachable!(),
    }
}

/// Whether a route can show or focus the box (for the tests: the box is never a solo target).
#[cfg(test)]
pub fn touches_box(r: Route) -> bool { matches!(r, Route::FocusBox | Route::BoxTray) }

#[cfg(test)]
mod tests {
    use super::*;
    const PRESSES: [Press; 4] = [Press::DoubleClick, Press::Shortcut, Press::SecondStart, Press::Tray];

    #[test]
    fn rows_26_27_28a_28b() {
        // row 26, S, Peak visible
        assert_eq!(route(Press::DoubleClick, false, false, true), Route::SoloInput { show_peak: false });
        assert_eq!(route(Press::Shortcut, false, false, true), Route::SoloInput { show_peak: false });
        assert_eq!(route(Press::SecondStart, false, false, true), Route::Nothing);
        assert_eq!(route(Press::Tray, false, false, true), Route::TogglePeak);
        // row 26, S, Peak hidden: the shortcut shows it and opens the input (decision 4); a second start shows it (as today); the tray shows it
        assert_eq!(route(Press::Shortcut, false, false, false), Route::SoloInput { show_peak: true });
        assert_eq!(route(Press::SecondStart, false, false, false), Route::ShowPeak);
        assert_eq!(route(Press::Tray, false, false, false), Route::TogglePeak);
        assert_eq!(route(Press::DoubleClick, false, false, false), Route::Nothing);
        // row 27, A: every press focuses the box; the tray keeps T3a's path
        for v in [true, false] {
            for p in [Press::DoubleClick, Press::Shortcut, Press::SecondStart] { assert_eq!(route(p, false, true, v), Route::FocusBox); }
            assert_eq!(route(Press::Tray, false, true, v), Route::BoxTray);
        }
        // row 28a, E: the press waits for the entry; the tray keeps T3a's path
        for v in [true, false] {
            for p in [Press::DoubleClick, Press::Shortcut, Press::SecondStart] { assert_eq!(route(p, true, false, v), Route::Defer); }
            assert_eq!(route(Press::Tray, true, false, v), Route::BoxTray);
        }
        // row 28b, Xe: the membership has ended (the box may still be hiding): the route does not read the box at all, so a press is exactly solo
        for p in [Press::DoubleClick, Press::Shortcut, Press::SecondStart, Press::Tray] { for v in [true, false] { assert!(!touches_box(route(p, false, false, v))); } }
    }

    #[test]
    fn the_box_is_never_a_solo_target_and_one_effect_per_press() {
        for p in PRESSES { for e in [false, true] { for a in [false, true] { for v in [false, true] {
            let r = route(p, e, a, v);
            if !e && !a { assert!(!touches_box(r), "{p:?} visible={v}: {r:?} touches the box in solo"); }
            if r == Route::Defer { assert!(e && p != Press::Tray); }
        } } } }
    }

    #[test]
    fn names_round_trip() {
        for p in PRESSES { assert_eq!(Press::parse(p.name()), Some(p)); }
        assert_eq!(Press::parse("hotbox"), None);
    }

    /// Generated orders of presses, an entry, its commit, the end of a visit and an explicit close, against a model of the visit: no box in solo, at most one
    /// effect per press, and no press revives an ended visit (only an invitation enters).
    #[test]
    fn generated_orders() {
        #[derive(Clone, Copy, Debug)]
        enum Ev { P(Press), Invite, Commit, Fail, End, Close }
        let evs = [Ev::P(Press::DoubleClick), Ev::P(Press::Shortcut), Ev::P(Press::SecondStart), Ev::P(Press::Tray), Ev::Invite, Ev::Commit, Ev::Fail, Ev::End, Ev::Close];
        let n = evs.len();
        let mut count = 0;
        for len in 1..=5u32 {
            for code in 0..n.pow(len) {
                let (mut c, mut entry, mut visit, mut peak, mut deferred): (usize, bool, bool, bool, Option<Press>) = (code, false, false, true, None);
                for _ in 0..len {
                    let ev = evs[c % n]; c /= n;
                    match ev {
                        Ev::P(p) => {
                            let r = route(p, entry, visit, peak);
                            if !entry && !visit { assert!(!touches_box(r), "{ev:?}: {r:?} in solo"); }
                            match r {
                                Route::Defer => deferred = Some(p), // one kept at a time (the page keeps the last)
                                Route::SoloInput { show_peak } => { if show_peak { peak = true; } }
                                Route::ShowPeak => peak = true,
                                Route::TogglePeak => peak = !peak,
                                Route::FocusBox | Route::BoxTray | Route::Nothing => {}
                            }
                            assert!(!(r == Route::FocusBox && !visit), "a press focused the box with no visit");
                        }
                        Ev::Invite => { if !visit { entry = true; } }
                        Ev::Commit => { if entry { entry = false; visit = true; if let Some(p) = deferred.take() { assert_eq!(route(p, entry, visit, peak), Route::FocusBox); } } }
                        Ev::Fail => { if entry { entry = false; if let Some(p) = deferred.take() { assert!(!touches_box(route(p, entry, visit, peak))); } } }
                        Ev::End => { visit = false; } // Xe: no press after this sees a visit until a new invitation commits
                        Ev::Close => { entry = false; visit = false; deferred = None; } // decision 2: a press made before an explicit close is dropped
                    }
                }
                count += 1;
            }
        }
        assert_eq!(count, (1..=5).map(|l| n.pow(l)).sum::<usize>());
    }
}
