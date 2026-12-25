//! The duo (ADR-0139, ADR-0205): who is on the screen, Peak and Paws. **On in every build; `STREAKBOOM_DUO=0` switches it
//! off, for baselines and tests.** The rule is the one of `app/src/lib/duo.ts` (pure logic, tested there);
//! the tray needs it while the pet page may be hidden, so it is mirrored here with its own tests. The state is `duo.json` in the data
//! folder (not `pet.json`: a Stable build rewrites that file and drops fields it does not know).
//!
//! Step 2: Paws is a second window (`/paws`) that exists only while it is out and slides in and out through its entrance. It is click-through
//! (the hit test of a second window is step 3). Peak goes in and out with the existing show and hide (no walk yet).

use serde::{Deserialize, Serialize};
use std::{
    path::PathBuf,
    sync::{atomic::{AtomicBool, AtomicU64, Ordering}, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --disable-gpu";
const PAWS_LABEL: &str = "paws";
/// Logical size of a pet window (the real window of Peak is 140 by 140, see WIN_W in lib.rs).
const PET: f64 = 140.0;
/// The drawn pet inside its window, as in lib.rs (PET_LEFT, PET_TOP, PET_SIZE): the window is 140 and the pet 120 at offset 10.
const INSET: f64 = 10.0;
const BODY: f64 = 120.0;
/// Logical size of the shared object window.
const BALL: f64 = 48.0;
const SLIDE: Duration = Duration::from_millis(900);

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Id { Peak, Paws }

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Edge { Left, Right, Top, Bottom }

#[derive(Clone, PartialEq, Serialize, Deserialize, Debug)]
pub struct Entrance { pub monitor: Option<String>, pub edge: Edge, pub along: f64 }

#[derive(Clone, PartialEq, Serialize, Deserialize, Debug, Default)]
pub struct Presence {
    #[serde(default)] pub out: bool,
    #[serde(default, rename = "tuckedAt")] pub tucked_at: u64,
    #[serde(default)] pub entrance: Option<Entrance>,
}

#[derive(Clone, PartialEq, Serialize, Deserialize, Debug)]
pub struct Pets { #[serde(default)] pub peak: Presence, #[serde(default)] pub paws: Presence }

#[derive(Clone, PartialEq, Serialize, Deserialize, Debug)]
pub struct DuoState { #[serde(default = "one")] pub v: u8, #[serde(default = "default_pets")] pub pets: Pets }
fn one() -> u8 { 1 }
fn default_pets() -> Pets { Pets { peak: Presence { out: true, ..Default::default() }, paws: Presence::default() } }

impl Default for DuoState { fn default() -> Self { DuoState { v: 1, pets: default_pets() } } }

impl DuoState {
    pub fn parse(raw: &str) -> DuoState { serde_json::from_str(raw).unwrap_or_default() }
    fn get(&self, id: Id) -> &Presence { if id == Id::Peak { &self.pets.peak } else { &self.pets.paws } }
    fn get_mut(&mut self, id: Id) -> &mut Presence { if id == Id::Peak { &mut self.pets.peak } else { &mut self.pets.paws } }
    pub fn out(&self) -> Vec<Id> { [Id::Peak, Id::Paws].into_iter().filter(|i| self.get(*i).out).collect() }
    /// The pet tucked away last; with no tuck on record, Peak.
    pub fn last_tucked(&self) -> Id {
        if self.pets.paws.tucked_at > self.pets.peak.tucked_at { Id::Paws } else { Id::Peak }
    }
    /// The tray click: with any pet out, everyone goes in; with none out, the one tucked last comes out. Returns (send in, bring out).
    pub fn tray_click(&mut self, now: u64) -> (Vec<Id>, Vec<Id>) {
        let out = self.out();
        if !out.is_empty() {
            for id in &out { let p = self.get_mut(*id); p.out = false; p.tucked_at = now; }
            return (out, vec![]);
        }
        let id = self.last_tucked();
        self.get_mut(id).out = true;
        (vec![], vec![id])
    }
    pub fn tuck(&mut self, id: Id, now: u64, entrance: Option<Entrance>) -> bool {
        if !self.get(id).out { return false; }
        let p = self.get_mut(id);
        p.out = false; p.tucked_at = now;
        if entrance.is_some() { p.entrance = entrance; }
        true
    }
    /// The pet on the screen may call the other; nobody else.
    pub fn call(&mut self, caller: Id, target: Id) -> bool {
        if caller == target || !self.get(caller).out || self.get(target).out { return false; }
        self.get_mut(target).out = true;
        true
    }
    /// The person asks for `target` to come out ("call Peak out", the slash list): the pet that is on the screen calls it, whichever pet that is (it was Peak
    /// only, so with Paws out Peak could not be called); with nobody on the screen the person brings it out by name.
    pub fn request_out(&mut self, target: Id) -> bool {
        if self.get(target).out { return false; }
        if self.out().is_empty() { return self.bring_when_none_out(target); }
        let caller = if target == Id::Peak { Id::Paws } else { Id::Peak };
        self.call(caller, target)
    }
    /// With nobody out the person may bring either pet out by name (the slash list of the chat box, ADR-0145): there is no pet on the screen to call it.
    pub fn bring_when_none_out(&mut self, target: Id) -> bool {
        if !self.out().is_empty() { return false; }
        self.get_mut(target).out = true;
        true
    }
}

#[derive(Clone, Debug)]
pub struct Mon { pub id: String, pub x: i32, pub y: i32, pub w: i32, pub h: i32 }

/// The remembered entrance if its monitor is present, else the same edge on the first monitor; the bottom edge when nothing is remembered.
pub fn resolve_entrance(e: &Option<Entrance>, mons: &[Mon]) -> Option<(Entrance, Mon)> {
    let first = mons.first()?;
    match e {
        None => Some((Entrance { monitor: Some(first.id.clone()), edge: Edge::Bottom, along: 0.5 }, first.clone())),
        Some(e) => {
            let m = mons.iter().find(|m| Some(&m.id) == e.monitor.as_ref()).unwrap_or(first);
            Some((Entrance { monitor: Some(m.id.clone()), edge: e.edge, along: e.along.clamp(0.0, 1.0) }, m.clone()))
        }
    }
}

/// Top-left of the WINDOW of a pet (`body` px square drawn `inset` px inside a window) standing flush with the edge, and the same window pushed
/// fully outside the monitor (the work area).
pub fn entrance_pos(e: &Entrance, m: &Mon, body: i32, inset: i32) -> ((i32, i32), (i32, i32)) {
    let win = body + 2 * inset;
    let span = |len: i32| ((len - body).max(0) as f64 * e.along.clamp(0.0, 1.0)).round() as i32;
    match e.edge {
        Edge::Left => ((m.x - inset, m.y + span(m.h) - inset), (m.x - win, m.y + span(m.h) - inset)),
        Edge::Right => ((m.x + m.w - body - inset, m.y + span(m.h) - inset), (m.x + m.w, m.y + span(m.h) - inset)),
        Edge::Top => ((m.x + span(m.w) - inset, m.y - inset), (m.x + span(m.w) - inset, m.y - win)),
        Edge::Bottom => ((m.x + span(m.w) - inset, m.y + m.h - body - inset), (m.x + span(m.w) - inset, m.y + m.h)),
    }
}

/// The nearest edge of the monitor that holds the centre of a window, and where along it: how Peak's entrance is learned.
pub fn nearest_entrance(x: i32, y: i32, size: i32, mons: &[Mon]) -> Option<Entrance> {
    let (cx, cy) = (x + size / 2, y + size / 2);
    let m = mons.iter().find(|m| cx >= m.x && cx < m.x + m.w && cy >= m.y && cy < m.y + m.h).or(mons.first())?;
    let d = [(Edge::Left, (cx - m.x).abs()), (Edge::Right, (m.x + m.w - cx).abs()), (Edge::Top, (cy - m.y).abs()), (Edge::Bottom, (m.y + m.h - cy).abs())];
    let edge = d.iter().min_by_key(|(_, v)| *v)?.0;
    let along = match edge {
        Edge::Left | Edge::Right => (y - m.y) as f64 / ((m.h - size).max(1)) as f64,
        _ => (x - m.x) as f64 / ((m.w - size).max(1)) as f64,
    };
    Some(Entrance { monitor: Some(m.id.clone()), edge, along: along.clamp(0.0, 1.0) })
}

// ------------------------------------------------------------------ runtime

pub struct Duo { state: Mutex<DuoState>, path: PathBuf, busy: AtomicBool }

pub fn enabled() -> bool { duo_on(std::env::var("STREAKBOOM_DUO").ok().as_deref()) }
pub fn duo_on(var: Option<&str>) -> bool { var != Some("0") }
/// Whether this is the test build, noted once at the start of the setup for the questions asked without a handle to the app. Not noted reads as "no".
static TEST_BUILD: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
pub fn note_build(app: &AppHandle) { let _ = TEST_BUILD.set(test_build(app)); }

/// The identifier of the test build (`tauri.duospike.conf.json`). The developer channels of the duo are honoured there and nowhere else: the command file with
/// its result and dump files, the log, the canned replies and the no-brain switch. Decided from the app's own identifier, never from the environment, so no
/// program on the computer can open one; any other identifier means off.
pub const TEST_IDENTIFIER: &str = "com.streakboom.duospike";
pub fn is_test_build(identifier: &str) -> bool { identifier == TEST_IDENTIFIER }
pub fn test_build(app: &AppHandle) -> bool { is_test_build(&app.config().identifier) }
/// For the pages: they send no word of the person or of a pet to the log outside the test build.
#[tauri::command]
pub fn duo_test_build(app: AppHandle) -> bool { test_build(&app) }

/// Issue 15's round portrait beside the chat: a reference kept for the test build only (`STREAKBOOM_PAWS_PORTRAIT=1`); no release reaches it.
pub fn portrait() -> bool { portrait_on(enabled(), *TEST_BUILD.get().unwrap_or(&false), std::env::var("STREAKBOOM_PAWS_PORTRAIT").ok().as_deref()) }
pub fn portrait_on(duo: bool, test_build: bool, var: Option<&str>) -> bool { duo && test_build && var == Some("1") }
#[tauri::command]
pub fn duo_portrait() -> bool { portrait() }

/// Paws joins the chat as a member (issue 17, ADR-0165, ADR-0205), with no window at all; Peak stays the only pet on the desktop. The only way Paws appears
/// outside the test build's portrait: the walking Paws of the prototype is not reached while the duo is on.
pub fn chat_member() -> bool { enabled() && !portrait() }
/// A visit: Paws belongs to one opening of the chat (the portrait and the chat member both).
pub fn visit_mode() -> bool { portrait() || chat_member() }
/// How Paws appears: "chat", "portrait" (test build), or "walk" with the duo switched off (the pages then ignore it). The pages ask it once.
#[tauri::command]
pub fn duo_paws_mode() -> String { (if chat_member() { "chat" } else if portrait() { "portrait" } else { "walk" }).into() }
const PORTRAIT: f64 = 104.0; // logical px: the round frame beside the chat

fn now_ms() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

fn monitors(app: &AppHandle) -> Vec<Mon> {
    app.available_monitors().unwrap_or_default().iter().enumerate().map(|(i, m)| {
        // the work area: the screen without the taskbar (a pet that stands on the bottom edge must stand on the taskbar, not behind it)
        let wa = m.work_area(); let p = wa.position; let s = wa.size;
        Mon { id: m.name().cloned().unwrap_or_else(|| format!("m{i}")), x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 }
    }).collect()
}

fn scale(app: &AppHandle) -> f64 { app.primary_monitor().ok().flatten().map(|m| m.scale_factor()).unwrap_or(1.0) }

fn save(d: &Duo, s: &DuoState) { let _ = write_state(&d.path, s); presence_changed(); }

static APP: std::sync::OnceLock<AppHandle> = std::sync::OnceLock::new();
/// The tray's Paws item follows Paws's presence (ADR-0200 decision 2a). Told from its own thread: `save` is called with the state locked, setting a menu text
/// waits for the main thread, and the menu handler on the main thread takes that lock.
fn presence_changed() {
    let Some(app) = APP.get().cloned() else { return };
    std::thread::spawn(move || { if chat_member() { let now = paws_in(&app); crate::tray_paws_changed(&app, now); } });
}

/// The state written to disk (a temporary file, then a rename), with the truth of it: an error if serialising, writing or renaming failed.
fn write_state(path: &std::path::Path, s: &DuoState) -> std::io::Result<()> {
    let j = serde_json::to_string(s).map_err(std::io::Error::other)?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, j)?;
    std::fs::rename(&tmp, path)
}

/// T2a (issue 23, R4): Paws's membership of the chat changed only if the change is written. "changed", "unchanged" (it already was so), or an error, in
/// which case the state in memory is put back as it was: an acknowledgement of "saved" is never given for a change that is not on disk.
pub fn set_member(s: &mut DuoState, out: bool, now: u64, persist: impl FnOnce(&DuoState) -> std::io::Result<()>) -> Result<bool, String> {
    let before = s.pets.paws.clone();
    let changed = if out { if s.pets.paws.out { false } else { s.pets.paws.out = true; true } } else { s.tuck(Id::Paws, now, None) };
    if !changed { return Ok(false); }
    if let Err(e) = persist(s) { s.pets.paws = before; return Err(e.to_string()); }
    Ok(true)
}

/// The entry's membership change (T2a): "changed", "unchanged" or "error: ...". Only with the chat-member visit.
#[tauri::command]
pub fn duo_membership(app: AppHandle, out: bool) -> String {
    if !chat_member() { return "error: not the chat-member visit".into(); }
    let Some(d) = app.try_state::<Duo>() else { return "error: no state".into() };
    let r = { let mut s = d.state.lock().unwrap(); set_member(&mut s, out, now_ms(), |st| write_state(&d.path, st)) };
    match r {
        Ok(true) => { log(&app, if out { "paws joined the chat" } else { "paws left the chat" }); let _ = app.emit_to(BOX_LABEL, "chatbox-members", ()); "changed".into() }
        Ok(false) => "unchanged".into(),
        Err(e) => { log(&app, &format!("membership not saved: {e}")); format!("error: {e}") }
    }
}

/// Called at the end of the setup, unless the duo is switched off: restores who was out.
pub fn init(app: &AppHandle) {
    let Ok(dir) = app.path().app_data_dir() else { return };
    let path = dir.join("duo.json");
    let state = std::fs::read_to_string(&path).map(|r| DuoState::parse(&r)).unwrap_or_default();
    let (peak_out, paws_out) = (state.pets.peak.out, state.pets.paws.out);
    app.manage(Duo { state: Mutex::new(state), path, busy: AtomicBool::new(false) });
    if !peak_out { if let Some(w) = app.get_webview_window("main") { crate::platform::hide_window(&w); } } // the system call: the library's hide made a later hover hide Peak again
    if paws_out && visit_mode() {
        // the portrait belongs to an invitation: a restart in the middle of a visit is Peak alone until a fresh one (r1, AC7)
        let d = app.state::<Duo>();
        let mut s = d.state.lock().unwrap();
        s.pets.paws.out = false;
        save(&d, &s);
    } else if paws_out { paws_in_thread(app.clone(), true); }
    crate::duo_keys::init(app);
    let _ = APP.set(app.clone());
    presence_changed(); // at start
    if test_build(app) { spawn_dev_commands(app.clone(), dir); }
    let a = app.clone();
    std::thread::spawn(move || loop { std::thread::sleep(Duration::from_secs(3)); sync_windows(&a); });
}

/// The developer channel of the prototype (instead of menu items): a line written to `duo-cmd.txt` in the data folder is run once and the file is
/// removed. `call` (the pet on the screen calls the other), `scene`, `tray`, `cancel`, `dump` (the state and the windows to `duo-dump.txt`).
fn spawn_dev_commands(app: AppHandle, dir: PathBuf) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(300));
        let f = dir.join("duo-cmd.txt");
        let Ok(text) = std::fs::read_to_string(&f) else { continue };
        let _ = std::fs::remove_file(&f);
        for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
            match line {
                "call" => call_other(&app),
                "scene" => scene_start(&app, ""),
                l if l.starts_with("scene:") => scene_start(&app, &l[6..]),
                "tray" => tray(&app),
                l if l.starts_with("openbox:") => duo_open_box(app.clone(), l[8..].to_string()), // a double click on a pet, without the mouse
                "opensettings" => crate::open_settings_window(&app, None),
                // `setkey:box:Ctrl+Alt+F9`: the Settings field, without the keys; the answer goes to duo-cmd-result.txt
                l if l.starts_with("setkey:") => {
                    let mut p = l[7..].splitn(2, ':');
                    if let (Some(w), Some(c)) = (p.next(), p.next()) {
                        let r = crate::duo_keys::duo_keys_set(w.into(), c.into());
                        let _ = std::fs::write(dir.join("duo-cmd-result.txt"), format!("{l} -> {}", match r { Ok(_) => "ok".to_string(), Err(e) => format!("refused: {e}") }));
                    }
                }
                "hotbox" => if chat_member() { press(&app, crate::press::Press::Shortcut) } else { chatbox_toggle(&app) }, // what the global shortcut does, without the keys
                // T3b1: a press without the mouse or the keys (`press:double click`, `press:shortcut`, `press:second-start`, `press:tray`), routed as the real one
                l if l.starts_with("press:") => { if let Some(p) = crate::press::Press::parse(&l[6..]) { press(&app, p); } }
                "boxclose" => chatbox_hide(app.clone(), BOX_SERIAL.load(Ordering::SeqCst)), // an explicit close of the box (its Esc), without the key (T2a: a close during an entry)
                "hotall" => tray(&app),
                // T3a test aids: the box gives the keyboard back as on a blur (the native path), and a draft in the box's own field, without a key
                "boxleave" => { if app.get_webview_window(BOX_LABEL).is_some_and(|w| w.is_visible().unwrap_or(false)) { on_live_box(&app, BOX_SERIAL.load(Ordering::SeqCst), leave_engaged); } }
                // the faithful form (T3a's second live check: the plain form calls leave_engaged while the box has the keyboard, and the box stays in front):
                // the box gives the foreground to the test's own stand-in window, and the native blur path runs as when a person goes to another program
                l if l.starts_with("boxleave:") => leave_to_standin(&app, &l[9..]),
                l if l.starts_with("draft:") => { let _ = app.emit_to(BOX_LABEL, "chatbox-dev-draft", l[6..].to_string()); }
                "pinbox" => chatbox_pin(true, BOX_SERIAL.load(Ordering::SeqCst)), // the pin without a click: the person's own windows may take the focus while a script runs
                "unpinbox" => chatbox_pin(false, BOX_SERIAL.load(Ordering::SeqCst)),
                "traysingle" => tray_single(&app), // the tray clicks without the mouse (the real tray is for the person to try)
                "traydouble" => tray_double(&app),
                "cancel" => scene_cleanup(&app),
                // test aids for row 30a (ADR-0186 decision 4): the box window destroyed or its page loaded again; logged yes or no
                "boxdestroy" => { let ok = app.get_webview_window(BOX_LABEL).is_some_and(|w| w.destroy().is_ok()); log(&app, &format!("boxdestroy: {}", if ok { "yes" } else { "no" })); }
                "boxreload" => { let ok = app.get_webview_window(BOX_LABEL).is_some_and(|w| w.eval("location.reload()").is_ok()); log(&app, &format!("boxreload: {}", if ok { "yes" } else { "no" })); }
                "pawsinvite" => paws_invite(&app), // what the tray's items call (ADR-0200)
                "pawsleave" => paws_leave(&app),
                "boxgap" => box_gap(&app), // test aid (ADR-0203): a showing of the box inside the moment of its idle destroy
                "bubblegap" => crate::arm_bubble_gap(), // test aid (V-249): a bubble_ensure inside the moment of the destroy
                // a message typed to the pets without the box: `type:<text>` (the page routes it like the chat box does)
                l if l.starts_with("type:") => { let _ = app.emit_to("main", "duo-type", l[5..].to_string()); }
                // Quiet on or off as the page hears it, without the tray menu (the page handler only; the saved preference is not touched): `quiet:on`, `quiet:off`
                // a test aid: hold Peak in a pose (`peakpose:sleep`) or give it back (`peakpose:release`), to check what depends on Peak's real state (#17)
                l if l.starts_with("peakpose:") => { let pose = &l[9..]; let hold = pose != "release"; let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": if hold { pose } else { "idle" }, "dir": 1, "hold": hold })); }
                l if l.starts_with("quiet:") => { let _ = app.emit_to("main", "quiet-changed", &l[6..] == "on"); }
                // a line in the bubble of a pet without the model: `say:paws:text`
                l if l.starts_with("say:") => {
                    let mut p = l[4..].splitn(2, ':');
                    if let (Some(t), Some(x)) = (p.next(), p.next()) { let _ = app.emit_to("main", "duo-say", serde_json::json!({ "pet": t, "text": x })); }
                }
                // the chat command without the chat box: `cmd:paws:out`, `cmd:paws:in`, `cmd:peak:in`
                l if l.starts_with("cmd:") => {
                    let mut p = l[4..].split(':');
                    if let (Some(t), Some(a)) = (p.next(), p.next()) {
                        let ok = duo_command(app.clone(), t.into(), a.into());
                        let _ = std::fs::write(dir.join("duo-cmd-result.txt"), format!("{l} ok={ok}"));
                    }
                }
                "dump" => dump(&app, &dir),
                _ => {}
            }
        }
    });
}

fn dump(app: &AppHandle, dir: &PathBuf) {
    let mut o = String::new();
    for l in ["main", "paws", "ball", "bubble", "chatbox"] {
        match app.get_webview_window(l) {
            Some(w) => {
                let (p, s) = (w.outer_position().ok(), w.outer_size().ok());
                o += &format!("{l} visible={} pos={:?} size={:?}
", w.is_visible().unwrap_or(false), p.map(|p| (p.x, p.y)), s.map(|s| (s.width, s.height)));
            }
            None => o += &format!("{l} none
"),
        }
    }
    for m in monitors(app) { o += &format!("work-area {} x={} y={} w={} h={}
", m.id, m.x, m.y, m.w, m.h); }
    if let Some(d) = app.try_state::<Duo>() { o += &format!("state {}
", serde_json::to_string(&*d.state.lock().unwrap()).unwrap_or_default()); }
    if let Some(k) = crate::duo_keys::current() { o += &format!("hotkeys box={} ok={} all={} ok={}\n", k.r#box.combo, k.r#box.ok, k.all.combo, k.all.ok); }
    o += &format!("scale {}
", scale(app));
    let _ = std::fs::write(dir.join("duo-dump.txt"), o);
}

/// The tray click (with the flag): everyone goes in, or the pet tucked last comes out. Ignored while an entrance is running.
pub fn tray(app: &AppHandle) {
    let Some(d) = app.try_state::<Duo>() else { return };
    if d.busy.swap(true, Ordering::SeqCst) { return; }
    scene_cleanup(app);
    let (send_in, bring_out) = { let mut s = d.state.lock().unwrap(); let r = s.tray_click(now_ms()); save(&d, &s); r };
    apply(app, send_in, bring_out);
}

#[tauri::command]
pub fn duo_enabled() -> bool { enabled() }

/// Developer channel: canned replies instead of the model (`STREAKBOOM_DUO_FAKE=1`), so the talk is checked without a key.
#[tauri::command]
pub fn duo_fake(app: AppHandle) -> bool { fake_on(enabled(), std::env::var("STREAKBOOM_DUO_FAKE").ok().as_deref(), &app.config().identifier) }
pub fn fake_on(duo: bool, var: Option<&str>, identifier: &str) -> bool { duo && var == Some("1") && is_test_build(identifier) }

fn label_of(pet: &str) -> &'static str { if pet == "paws" { PAWS_LABEL } else { "main" } }

/// The talk (ADR-0141): the listener turns its head toward the speaker (the side it stands on), before the line appears.
#[tauri::command]
pub fn duo_face(app: AppHandle, listener: String, speaker: String) {
    let (Some(l), Some(s)) = (app.get_webview_window(label_of(&listener)), app.get_webview_window(label_of(&speaker))) else { return };
    let (Ok(lp), Ok(sp)) = (l.outer_position(), s.outer_position()) else { return };
    let dir = if sp.x >= lp.x { 1 } else { -1 };
    let _ = app.emit_to(label_of(&listener), "duo-face", serde_json::json!({ "dir": dir }));
}

/// A nod (a pass, or a gesture instead of words) of the pet.
#[tauri::command]
pub fn duo_nod(app: AppHandle, pet: String) { let _ = app.emit_to(label_of(&pet), "duo-nod", ()); }

#[tauri::command]
pub fn duo_paws_out(app: AppHandle) -> bool { app.get_webview_window(PAWS_LABEL).is_some() }

/// The bubble belongs to the pet that answers (ADR-0139/0140): it stands next to `pet` ("peak" or "paws") for `ms` milliseconds, then goes
/// back to Peak. The bubble window is the same one; only the window it is placed against changes.
#[tauri::command]
pub fn duo_bubble_to(app: AppHandle, pet: String, ms: u64) -> bool {
    // a pet with no body on the screen has no bubble: Paws's words were anchored above Peak when its window did not exist (#18, point 2)
    if pet == "paws" && app.get_webview_window(PAWS_LABEL).is_none() { log(&app, "bubble paws refused: no window"); return false; }
    let state = app.state::<crate::AppState>();
    let label = if pet == "paws" { PAWS_LABEL } else { "main" };
    log(&app, &format!("bubble {pet} anchor={label}"));
    *state.bubble_anchor.lock().unwrap() = label.to_string();
    crate::place_bubble(&app); // a bubble already on the screen moves to the pet it now belongs to
    let stamp = BUBBLE_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    if label == PAWS_LABEL {
        let app2 = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(ms));
            if BUBBLE_GEN.load(Ordering::SeqCst) == stamp { *app2.state::<crate::AppState>().bubble_anchor.lock().unwrap() = "main".to_string(); } // a later call keeps its own anchor
        });
    }
    true
}

static BUBBLE_GEN: AtomicU64 = AtomicU64::new(0);

/// A touch on Paws (its window is click-through except over the pet, see `spawn_paws_hit_test`): a scene ends, the talk is cancelled (the page of Peak does it).
#[tauri::command]
pub fn duo_touch(app: AppHandle, pet: String) {
    scene_cleanup(&app);
    let _ = app.emit_to("main", "duo-touch", pet);
}


static PAWS_DRAGGING: AtomicBool = AtomicBool::new(false);

/// The page of Paws is dragging it (DU-11): the window keeps the pointer even when the pet lags behind it.
#[tauri::command]
pub fn duo_paws_drag(on: bool) { PAWS_DRAGGING.store(on, Ordering::SeqCst); }

/// Where the window of Paws is (physical px, top-left).
#[tauri::command]
pub fn duo_paws_pos(app: AppHandle) -> Option<(i32, i32)> {
    let p = app.get_webview_window(PAWS_LABEL)?.outer_position().ok()?;
    Some((p.x, p.y))
}

/// The top of the window of Paws when it stands on the floor of the work area under (x, y): where it falls to when it is let go.
#[tauri::command]
pub fn duo_paws_floor(app: AppHandle, x: i32, y: i32) -> i32 {
    let (body, inset) = ((BODY * scale(&app)).round() as i32, (INSET * scale(&app)).round() as i32);
    let size = body + 2 * inset;
    let mons = monitors(&app);
    let (cx, cy) = (x + size / 2, y + size / 2);
    match mons.iter().find(|m| cx >= m.x && cx < m.x + m.w && cy >= m.y && cy < m.y + m.h).or(mons.first()) {
        Some(m) => m.y + m.h - body - inset,
        None => y,
    }
}

/// The hit test of the Paws window: the window takes the pointer only while it is over the pet, as Peak's does, and lets it through elsewhere.
/// It also tells the page (every 120 ms, when it changed) where the pointer is when it is near but not on the pet, and where Peak is when Peak is close,
/// so that Paws looks at them (DU-11): the window lets the pointer through there, so the page cannot hear it.
fn spawn_paws_hit_test(app: AppHandle) {
    std::thread::spawn(move || {
        let mut ignoring: Option<bool> = None;
        let mut grab: Option<(f64, f64)> = None;
        let mut last_x = i32::MIN / 2;
        let mut tick = 0u32;
        let mut last: (Option<(f64, f64)>, Option<f64>) = (None, None);
        loop {
            std::thread::sleep(Duration::from_millis(30));
            let Some(win) = app.get_webview_window(PAWS_LABEL) else { return }; // the window exists only while Paws is out
            let (Ok(cur), Ok(pos), Ok(scale)) = (win.cursor_position(), win.outer_position(), win.scale_factor()) else { continue };
            let (lx, ly) = ((cur.x - pos.x as f64) / scale, (cur.y - pos.y as f64) / scale);
            // the art: 100 px wide, bottom-aligned in the 140 px window (10 px padding)
            let inside = lx >= 20.0 && lx <= 120.0 && ly >= 30.0 && ly <= 130.0;
            let keep = inside || PAWS_DRAGGING.load(Ordering::SeqCst);
            if ignoring != Some(!keep) { let _ = win.set_ignore_cursor_events(!keep); ignoring = Some(!keep); }
            // carried: the window follows the pointer while the button is down (the page does not get the pointer once the window moves under it: seen with the
            // real mouse, one move and then nothing), and when the button is up it tells the page where it was let go
            if PAWS_DRAGGING.load(Ordering::SeqCst) {
                let down = crate::platform::primary_button_raw() < 0;
                if down {
                    let (gx, gy) = *grab.get_or_insert((cur.x - pos.x as f64, cur.y - pos.y as f64));
                    let (nx, ny) = ((cur.x - gx).round() as i32, (cur.y - gy).round() as i32);
                    let _ = win.set_position(PhysicalPosition::new(nx, ny));
                    if (nx - last_x).abs() > 2 { let _ = app.emit_to(PAWS_LABEL, "duo-paws-dir", if nx > last_x { 1 } else { -1 }); last_x = nx; }
                } else {
                    PAWS_DRAGGING.store(false, Ordering::SeqCst);
                    grab = None;
                    let p = win.outer_position().map(|p| (p.x, p.y)).unwrap_or((pos.x, pos.y));
                    let _ = app.emit_to(PAWS_LABEL, "duo-paws-dropped", serde_json::json!({ "x": p.0, "y": p.1 }));
                }
            } else { grab = None; }
            tick += 1;
            if tick % 4 != 0 { continue; }
            // the pointer, relative to the middle of the pet (70, 80 in the window), when it is near and not on the pet
            let pointer = { let (dx, dy) = (lx - 70.0, ly - 80.0); if !inside && dx.abs() < 280.0 && dy.abs() < 220.0 { Some((dx.round(), dy.round())) } else { None } };
            let peak = app.get_webview_window("main").filter(|m| m.is_visible().unwrap_or(false)).and_then(|m| m.outer_position().ok()).and_then(|p| {
                let (dx, dy) = ((p.x - pos.x) as f64 / scale, (p.y - pos.y) as f64 / scale);
                if dx.abs() < 260.0 && dy.abs() < 120.0 { Some(dx.round()) } else { None }
            });
            let changed = pointer.is_some() != last.0.is_some() || peak.is_some() != last.1.is_some()
                || matches!((pointer, last.0), (Some(a), Some(b)) if (a.0 - b.0).abs() > 10.0 || (a.1 - b.1).abs() > 10.0)
                || matches!((peak, last.1), (Some(a), Some(b)) if (a - b).abs() > 10.0);
            if changed {
                last = (pointer, peak);
                let _ = app.emit_to(PAWS_LABEL, "duo-look", serde_json::json!({ "pointer": pointer, "peak": peak }));
            }
        }
    });
}

/// The chat command (step 4), said to the pet on the screen (Peak's chat): `act` "out" has Peak call `target` out, "in" sends `target` in.
/// False when it changes nothing (already out, already in, busy), so the page can stay silent. No model, no key.
#[tauri::command]
pub fn duo_command(app: AppHandle, target: String, act: String) -> bool {
    if !enabled() { return false; }
    let Some(d) = app.try_state::<Duo>() else { return false };
    if chat_member() && target == "paws" {
        // #17: Paws's membership of the chat is a state only (no window, no walk), so it never waits for Peak's walk (the busy flag) and needs no caller on the screen
        let go_in = act == "in";
        // the change counts only if it is written (T2a R4): a failed write gives false and the state in memory as it was
        let r = { let mut s = d.state.lock().unwrap(); set_member(&mut s, !go_in, now_ms(), |st| write_state(&d.path, st)) };
        if let Err(e) = &r { log(&app, &format!("membership not saved: {e}")); }
        let ok = matches!(r, Ok(true));
        if ok { log(&app, if go_in { "paws left the chat" } else { "paws joined the chat" }); let _ = app.emit_to(BOX_LABEL, "chatbox-members", ()); }
        return ok;
    }
    if d.busy.swap(true, Ordering::SeqCst) { return false; }
    let id = if target == "peak" { Id::Peak } else { Id::Paws };
    let go_in = act == "in";
    let done = {
        let mut s = d.state.lock().unwrap();
        let ok = if go_in { s.tuck(id, now_ms(), None) } else { s.request_out(id) };
        if ok { save(&d, &s); }
        ok
    };
    if !done { d.busy.store(false, Ordering::SeqCst); return false; }
    scene_cleanup(&app);
    if go_in { apply(&app, vec![id], vec![]); } else { apply(&app, vec![], vec![id]); }
    true
}

/// A prototype helper for the developer channel: the pet on the screen calls the other one.
pub fn call_other(app: &AppHandle) {
    let Some(d) = app.try_state::<Duo>() else { return };
    if d.busy.swap(true, Ordering::SeqCst) { return; }
    let (ok, target) = {
        let mut s = d.state.lock().unwrap();
        let (caller, target) = if s.pets.peak.out { (Id::Peak, Id::Paws) } else { (Id::Paws, Id::Peak) };
        let ok = s.call(caller, target);
        if ok { save(&d, &s); }
        (ok, target)
    };
    if ok { apply(app, vec![], vec![target]); } else { d.busy.store(false, Ordering::SeqCst); }
}

fn apply(app: &AppHandle, send_in: Vec<Id>, bring_out: Vec<Id>) {
    let d = app.state::<Duo>();
    let mut paws_work = false;
    let mut peak_work = false;
    let mut peak_in = false;
    for id in &send_in {
        match id {
            Id::Peak => {
                if let Some(w) = app.get_webview_window("main") {
                    if let Ok(p) = w.outer_position() {
                        let e = nearest_entrance(p.x, p.y, (PET * scale(app)) as i32, &monitors(app));
                        let mut s = d.state.lock().unwrap();
                        if let Some(e) = e { s.pets.peak.entrance = Some(e); save(&d, &s); }
                    }
                    peak_in = true; // it walks out through the nearest edge before it is hidden (the author: an invisible door at the edge, not a vanishing on the spot)
                }
            }
            Id::Paws => {
                // it comes out again where it goes in now (ADR-0139)
                if let Some(w) = app.get_webview_window(PAWS_LABEL) {
                    if let Ok(p) = w.outer_position() {
                        let e = nearest_entrance(p.x, p.y, (PET * scale(app)) as i32, &monitors(app));
                        let mut s = d.state.lock().unwrap();
                        if let Some(e) = e { s.pets.paws.entrance = Some(e); save(&d, &s); }
                    }
                }
                paws_work = true;
            }
        }
    }
    for id in &bring_out {
        match id {
            Id::Peak => peak_work = true,
            Id::Paws => paws_work = true,
        }
    }
    if peak_in { peak_work = true; }
    if paws_work || peak_work {
        let out = bring_out.contains(&Id::Paws);
        let app2 = app.clone();
        std::thread::spawn(move || {
            if peak_in { peak_go_in(&app2); } else if peak_work { peak_come_out(&app2); }
            if paws_work { if out { paws_come_out(&app2, false) } else { paws_go_in(&app2) } }
            app2.state::<Duo>().busy.store(false, Ordering::SeqCst);
            let _ = app2.emit_to(BOX_LABEL, "chatbox-members", ());
        });
    } else {
        d.busy.store(false, Ordering::SeqCst);
        let _ = app.emit_to(BOX_LABEL, "chatbox-members", ());
    }
}

/// Peak comes out as Paws does (ADR-0158): from its remembered edge, walking in. If its window is already shown nothing moves. The window is set to shown
/// only after it has been put outside the screen, so that it does not flash where it was.
fn peak_come_out(app: &AppHandle) {
    let Some(win) = app.get_webview_window("main") else { return };
    if win.is_visible().unwrap_or(false) { return; }
    let Some(d) = app.try_state::<Duo>() else { crate::set_peak_visible(app, true); return };
    let entrance = d.state.lock().unwrap().pets.peak.entrance.clone();
    let Some((e, m)) = resolve_entrance(&entrance, &monitors(app)) else { crate::set_peak_visible(app, true); return };
    let (at, door_x) = peak_door(app, &e, &m);
    let from = (door_x, at.1);
    let _ = win.set_position(PhysicalPosition::new(from.0, from.1));
    crate::set_peak_visible(app, true);
    peak_walk(app, &win, from, at);
}

/// Where Peak stands when it is in (`at`, from its remembered entrance) and the x of its door: an invisible door in the side of the screen, left or right,
/// whichever is nearer (Peak lives on the floor: it walks through a side, it does not sink into the taskbar). The author asked for a door, not a vanishing.
fn peak_door(app: &AppHandle, e: &Entrance, m: &Mon) -> ((i32, i32), i32) {
    let (body, inset) = ((BODY * scale(app)).round() as i32, (INSET * scale(app)).round() as i32);
    let (at, outside) = entrance_pos(e, m, body, inset);
    let win = body + 2 * inset;
    let door_x = match e.edge {
        Edge::Left | Edge::Right => outside.0,
        Edge::Top | Edge::Bottom => if e.along < 0.5 { m.x - win } else { m.x + m.w },
    };
    // Peak lives on the floor: an entrance learned at the top of the screen (it was on a high ledge) brings it back on the floor, not along the ceiling
    let at = if e.edge == Edge::Top { entrance_pos(&Entrance { edge: Edge::Bottom, ..e.clone() }, m, body, inset).0 } else { at };
    (at, door_x)
}

/// Peak walks (its walking pose, held by the page as in a scene) from one point to another in a straight line at a walking pace, then is given its own
/// behaviour back. Not a slide: the page shows the steps.
fn peak_walk(app: &AppHandle, win: &tauri::WebviewWindow, from: (i32, i32), to: (i32, i32)) {
    let dist = ((to.0 - from.0) as f64).abs().max(((to.1 - from.1) as f64).abs());
    let speed = 60.0 * scale(app); // physical px per second: the one unhurried pace of every walk on purpose (ADR-0161; it was at least 230 with a 4 s cap)
    let dur = Duration::from_secs_f64((dist / speed).max(0.2));
    let dir = if to.0 >= from.0 { 1 } else { -1 };
    let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": "walk", "dir": dir, "hold": true }));
    let t0 = Instant::now();
    loop {
        let t = (t0.elapsed().as_secs_f64() / dur.as_secs_f64()).min(1.0);
        let x = from.0 as f64 + (to.0 - from.0) as f64 * t;
        let y = from.1 as f64 + (to.1 - from.1) as f64 * t;
        let _ = win.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32));
        if t >= 1.0 { break; }
        std::thread::sleep(Duration::from_millis(16));
    }
    let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": "idle", "dir": dir, "hold": false }));
}

/// Peak goes in through its entrance (the nearest edge, saved just before): it walks out of the screen and only then is hidden.
fn peak_go_in(app: &AppHandle) {
    let Some(win) = app.get_webview_window("main") else { return };
    if win.is_visible().unwrap_or(false) {
        let entrance = app.try_state::<Duo>().and_then(|d| d.state.lock().unwrap().pets.peak.entrance.clone());
        if let (Some((e, m)), Ok(p)) = (resolve_entrance(&entrance, &monitors(app)), win.outer_position()) {
            let (_, door_x) = peak_door(app, &e, &m);
            peak_walk(app, &win, (p.x, p.y), (door_x, p.y)); // along the floor to the nearer side, then out of sight
        }
    }
    crate::set_peak_visible(app, false);
}

/// Lượn đi (ADR-0160): the page has walked Peak to the edge; it walks on through its door, out of sight, and only then is it hidden and "in".
pub fn peak_walk_off(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let Some(d) = app.try_state::<Duo>() else { return };
        let mine = !d.busy.swap(true, Ordering::SeqCst);
        if let Some(win) = app.get_webview_window("main") {
            if let (Ok(p), Some(e)) = (win.outer_position(), nearest_entrance_of(&app, &win)) {
                if let Some((e, m)) = resolve_entrance(&Some(e), &monitors(&app)) {
                    let (_, door_x) = peak_door(&app, &e, &m);
                    peak_walk(&app, &win, (p.x, p.y), (door_x, p.y));
                }
            }
        }
        peak_present(&app, false); // saves the side it left by, before the window is hidden
        crate::set_peak_visible(&app, false);
        if mine { d.busy.store(false, Ordering::SeqCst); }
    });
}

fn nearest_entrance_of(app: &AppHandle, win: &tauri::WebviewWindow) -> Option<Entrance> {
    let p = win.outer_position().ok()?;
    nearest_entrance(p.x, p.y, (PET * scale(app)) as i32, &monitors(app))
}

/// Lượn đi is over (ADR-0160): Peak comes back through its door, walking in from the side it left by, as when it is called out.
pub fn peak_walk_back(app: &AppHandle) {
    peak_present(app, true);
    let app = app.clone();
    std::thread::spawn(move || {
        let Some(d) = app.try_state::<Duo>() else { return };
        let mine = !d.busy.swap(true, Ordering::SeqCst);
        peak_come_out(&app);
        if mine { d.busy.store(false, Ordering::SeqCst); }
    });
}

/// The state follows a change of Peak's window made elsewhere (the away flow hides and shows it): away is a tuck. Does nothing without the flag.
pub fn peak_present(app: &AppHandle, out: bool) {
    if !enabled() { return; }
    let Some(d) = app.try_state::<Duo>() else { return };
    let mut s = d.state.lock().unwrap();
    if s.pets.peak.out == out { return; }
    s.pets.peak.out = out;
    if !out {
        s.pets.peak.tucked_at = now_ms();
        // it left by the side it walked to: it comes back by the same one
        if let Some(w) = app.get_webview_window("main") { if let Ok(p) = w.outer_position() { if let Some(e) = nearest_entrance(p.x, p.y, (PET * scale(app)) as i32, &monitors(app)) { s.pets.peak.entrance = Some(e); } } }
    }
    save(&d, &s);
}

/// Whether a pet is still coming or going: the page waits for this to be false before the pet speaks (ADR-0158; it was a fixed wait).
#[tauri::command]
pub fn duo_busy(app: AppHandle) -> bool {
    app.try_state::<Duo>().map(|d| d.busy.load(Ordering::SeqCst)).unwrap_or(false)
}

/// The check of ADR-0158: the windows follow the saved state. Called every few seconds and never while a pet is coming or going. A disagreement is
/// put right and written in the log, so that it can be found afterwards.
fn sync_windows(app: &AppHandle) {
    let Some(d) = app.try_state::<Duo>() else { return };
    let look = || {
        let (peak_out, paws_out) = { let s = d.state.lock().unwrap(); (s.pets.peak.out, s.pets.paws.out) };
        let peak_vis = app.get_webview_window("main").map(|w| w.is_visible().unwrap_or(false));
        let paws_win = if chat_member() { paws_out } else { app.get_webview_window(PAWS_LABEL).is_some() }; // a chat member has no window
        (peak_out, paws_out, peak_vis, paws_win)
    };
    let off = |t: (bool, bool, Option<bool>, bool)| t.2.is_some_and(|v| v != t.0) || t.3 != t.1;
    if d.busy.load(Ordering::SeqCst) || !off(look()) { return; }
    std::thread::sleep(Duration::from_millis(900)); // a change in progress (a window being made, a state just written) settles first: only a disagreement seen twice is put right
    if d.busy.load(Ordering::SeqCst) { return; }
    let (peak_out, paws_out, peak_vis, paws_window) = look();
    if let Some(v) = peak_vis {
        if v != peak_out {
            log(app, &format!("sync_fix peak state_out={peak_out}"));
            crate::set_peak_visible(app, peak_out);
        }
    }
    if paws_window != paws_out {
        if d.busy.swap(true, Ordering::SeqCst) { return; }
        log(app, &format!("sync_fix paws state_out={paws_out}"));
        if paws_out { paws_come_out(app, true); } else if let Some(w) = app.get_webview_window(PAWS_LABEL) { let _ = w.destroy(); }
        d.busy.store(false, Ordering::SeqCst);
    }
}

fn paws_in_thread(app: AppHandle, quiet: bool) {
    std::thread::spawn(move || { paws_come_out(&app, quiet); app.state::<Duo>().busy.store(false, Ordering::SeqCst); });
}

fn slide(win: &tauri::WebviewWindow, from: (i32, i32), to: (i32, i32)) {
    let t0 = Instant::now();
    loop {
        let t = (t0.elapsed().as_secs_f64() / SLIDE.as_secs_f64()).min(1.0);
        let k = 1.0 - (1.0 - t).powi(3); // ease out
        let x = from.0 as f64 + (to.0 - from.0) as f64 * k;
        let y = from.1 as f64 + (to.1 - from.1) as f64 * k;
        let _ = win.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32));
        if t >= 1.0 { break; }
        std::thread::sleep(Duration::from_millis(16));
    }
}

/// Paws comes out through its entrance. `quiet`: at the start of the program it is simply there, no walk.
fn paws_come_out(app: &AppHandle, quiet: bool) {
    if portrait() { portrait_open(app); return; }
    if chat_member() { log(app, "paws joined the chat"); let _ = app.emit_to(BOX_LABEL, "chatbox-members", ()); return; } // no window: the saved state is the membership (#17)
    let Some(d) = app.try_state::<Duo>() else { return };
    let entrance = d.state.lock().unwrap().pets.paws.entrance.clone();
    let mons = monitors(app);
    let Some((e, m)) = resolve_entrance(&entrance, &mons) else { return };
    let (body, inset) = ((BODY * scale(app)).round() as i32, (INSET * scale(app)).round() as i32);
    let size = body + 2 * inset;
    let (at, outside) = entrance_pos(&e, &m, body, inset);
    let from = if quiet { at } else { outside };
    let facing = match e.edge { Edge::Left => "right", Edge::Right => "left", Edge::Top => "down", Edge::Bottom => "up" };
    let url = format!("paws?from={facing}");
    let built = WebviewWindowBuilder::new(app, PAWS_LABEL, WebviewUrl::App(url.into()))
        .title("Streakboom Paws")
        .inner_size(PET, PET)
        .decorations(false).transparent(true).always_on_top(true).skip_taskbar(true).resizable(false).shadow(false).focused(false) // a pet coming out must not take the keyboard from the chat box (or from the program the person is in)
        .additional_browser_args(BROWSER_ARGS)
        .build();
    let Ok(win) = built else { return };
    let _ = win.set_size(PhysicalSize::new(size as u32, size as u32));
    let _ = win.set_position(PhysicalPosition::new(from.0, from.1));
    let _ = win.set_ignore_cursor_events(true); // opened by the hit test thread only over the pet
    spawn_paws_hit_test(app.clone());
    if !quiet { slide(&win, from, at); }
    let mut s = d.state.lock().unwrap();
    s.pets.paws.entrance = Some(e);
    save(&d, &s);
}

/// Paws goes in through its entrance and the window is closed: it exists only while Paws is out.
fn paws_go_in(app: &AppHandle) {
    if chat_member() { log(app, "paws left the chat"); let _ = app.emit_to(BOX_LABEL, "chatbox-members", ()); return; }
    let Some(win) = app.get_webview_window(PAWS_LABEL) else { return };
    if portrait() {
        // the frame fades out (its page), then the window is closed
        let _ = app.emit_to(PAWS_LABEL, "portrait-leave", ());
        std::thread::sleep(Duration::from_millis(330));
        let _ = win.destroy();
        return;
    }
    let Some(d) = app.try_state::<Duo>() else { return };
    let entrance = d.state.lock().unwrap().pets.paws.entrance.clone();
    if let Some((e, m)) = resolve_entrance(&entrance, &monitors(app)) {
        let (body, inset) = ((BODY * scale(app)).round() as i32, (INSET * scale(app)).round() as i32);
        let (at, outside) = entrance_pos(&e, &m, body, inset);
        if let Ok(p) = win.outer_position() { slide(&win, (p.x, p.y), outside); } else { slide(&win, at, outside); }
    }
    let _ = win.destroy();
}

/// Where the portrait stands (ADR-0161): left of the box, level with its top, like the picture of someone taking part; never lower than the height of Peak above
/// the floor, so that a short box does not put it in Peak's lane (Peak steps aside to the left of the box). It follows the box when the box grows or shrinks.
fn portrait_place(app: &AppHandle) -> (i32, i32) {
    let s = scale(app);
    let size = (PORTRAIT * s).round() as i32;
    let (bx, by) = box_position(app);
    let x = bx - size - (12.0 * s).round() as i32; // the window is wider than the frame, which sits in its middle
    let floor = monitors(app).first().map(|m| m.y + m.h).unwrap_or(by + size);
    let lane_top = floor - (PET * s).round() as i32; // the top of Peak's window when it stands on the floor
    let y = (by + (10.0 * s).round() as i32).min(lane_top - size);
    (x, y)
}

/// The round portrait (issue 15): the window of Paws (the same label, so the talk, the bubble and the saved presence work as before), small, beside the chat
/// box on its left and level with its bottom, letting the mouse through and never taking the keyboard. No hit test, no walk, no scene.
fn portrait_open(app: &AppHandle) {
    if app.get_webview_window(PAWS_LABEL).is_some() { return; } // a repeated mention reuses the portrait that is showing
    let (x, y) = portrait_place(app);
    let built = WebviewWindowBuilder::new(app, PAWS_LABEL, WebviewUrl::App("pawsportrait".into()))
        .title("Streakboom Paws")
        .inner_size(PORTRAIT, PORTRAIT)
        .decorations(false).transparent(true).always_on_top(true).skip_taskbar(true).resizable(false).shadow(false).focused(false)
        .additional_browser_args(BROWSER_ARGS)
        .build();
    let Ok(win) = built else { return };
    // the system keeps a window at least about 133 logical px wide: the frame is drawn square in the middle (vmin) and the rest is transparent and lets the mouse
    // through. Resizing it here took the keyboard (found in the check: Esc went to the portrait).
    let _ = win.set_position(PhysicalPosition::new(x, y));
    let _ = win.set_ignore_cursor_events(true);
    log(app, "portrait open");
}

/// The chat went away (the person hid it, or it faded): the visit is over. Paws is sent in and its frame fades with the box (r1, AC7), so the next ordinary
/// message is Peak's alone. Nothing without the portrait flag.
fn portrait_dismiss(app: &AppHandle) -> bool {
    if !visit_mode() { return false; }
    let Some(d) = app.try_state::<Duo>() else { return false };
    let tucked = { let mut s = d.state.lock().unwrap(); let ok = s.tuck(Id::Paws, now_ms(), None); if ok { save(&d, &s); } ok };
    if !tucked { return false; }
    log(app, "visit ended with the chat: paws is no longer a member");
    let _ = app.emit_to("main", "duo-tucked", "paws");
    let _ = app.emit_to("main", "duo-visit-ended", ()); // the talk of the visit is dropped: a reply, a retry or a timer of it cannot reach a later visit (#17)
    let _ = app.emit_to(BOX_LABEL, "chatbox-members", ());
    let app = app.clone();
    std::thread::spawn(move || {
        let d = app.state::<Duo>();
        let mine = !d.busy.swap(true, Ordering::SeqCst);
        paws_go_in(&app);
        if mine { d.busy.store(false, Ordering::SeqCst); }
    });
    true
}

// ------------------------------------------------------------------ scenes (step 3)
// The scene engine is `app/src/lib/scene.ts`; it runs in the page of Paws (a scene needs both pets out, and that page exists exactly then).
// Rust only moves windows, shows the shared ball, and tells Peak's page to hold its own wandering and show a pose.

static BALL_LOCK: Mutex<()> = Mutex::new(());

#[derive(Serialize)]
pub struct Stage { pub peak: (i32, i32), pub paws: (i32, i32), pub size: i32, pub inset: i32, pub body: i32, pub scale: f64 }

/// Where the two pet windows are (physical px, top-left) and how big a pet window is; None unless both are out.
#[tauri::command]
pub fn duo_stage(app: AppHandle) -> Option<Stage> {
    let main = app.get_webview_window("main")?;
    let paws = app.get_webview_window(PAWS_LABEL)?;
    if !main.is_visible().unwrap_or(false) { return None; }
    let (a, b) = (main.outer_position().ok()?, paws.outer_position().ok()?);
    let scale = scale(&app);
    Some(Stage { peak: (a.x, a.y), paws: (b.x, b.y), size: (PET * scale).round() as i32, inset: (INSET * scale).round() as i32, body: (BODY * scale).round() as i32, scale })
}

/// Move one of the windows of a scene: "main" (Peak), "paws" or "ball".
#[tauri::command]
pub fn duo_pos(app: AppHandle, label: String, x: i32, y: i32) {
    let l = if label == "peak" { "main" } else { label.as_str() };
    if !matches!(l, "main" | "paws" | "ball") { return; }
    if let Some(w) = app.get_webview_window(l) { let _ = w.set_position(PhysicalPosition::new(x, y)); }
}

/// Show the shared object (a window of its own, click-through) or take it away. `kind` is "ball" or "cushion".
#[tauri::command]
pub async fn duo_ball(app: AppHandle, show: bool, kind: String, x: i32, y: i32) -> Result<(), String> {
    // one call at a time: the page asks every frame, and two calls that both find no window would build two (seen as several balls)
    let _one = BALL_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if !show {
        if let Some(w) = app.get_webview_window("ball") { let _ = w.destroy(); }
        return Ok(());
    }
    let kind = if kind == "cushion" { "cushion" } else { "ball" };
    if let Some(w) = app.get_webview_window("ball") {
        let _ = w.set_position(PhysicalPosition::new(x, y));
        let _ = app.emit_to("ball", "ball-kind", kind);
        return Ok(());
    }
    let url = format!("ball?kind={kind}");
    let w = WebviewWindowBuilder::new(&app, "ball", WebviewUrl::App(url.into()))
        .title("Streakboom ball").inner_size(BALL, BALL)
        .decorations(false).transparent(true).always_on_top(true).skip_taskbar(true).resizable(false).shadow(false).focused(false)
        .additional_browser_args(BROWSER_ARGS).build().map_err(|e| e.to_string())?;
    let _ = w.set_position(PhysicalPosition::new(x, y));
    let _ = w.set_ignore_cursor_events(true);
    Ok(())
}

/// Peak's page holds its own wandering while a scene runs and shows the pose given; `hold: false` gives the control back.
#[tauri::command]
pub fn duo_peak_pose(app: AppHandle, pose: String, dir: i32, hold: bool) {
    let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": pose, "dir": dir, "hold": hold }));
}

/// Start a scene (a prototype menu item for now; the automatic start needs the attention mode of Peak's page). Needs both pets out.
pub fn scene_start(app: &AppHandle, id: &str) {
    if visit_mode() { return; } // no full-body scenes with the portrait or the chat member (non-goals of #15 and #17)
    if let Some(d) = app.try_state::<Duo>() {
        let s = d.state.lock().unwrap();
        if s.out().len() != 2 || d.busy.load(Ordering::SeqCst) { return; }
    } else { return; }
    let _ = app.emit_to(PAWS_LABEL, "scene-start", id.to_string());
}

/// A touch, or a pet going in: the scene ends at once, the object goes, Peak gets its own behaviour back.
pub fn scene_cleanup(app: &AppHandle) {
    let _ = app.emit_to(PAWS_LABEL, "scene-cancel", ());
    { let _one = BALL_LOCK.lock().unwrap_or_else(|e| e.into_inner()); if let Some(w) = app.get_webview_window("ball") { let _ = w.destroy(); } }
    let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": "idle", "dir": 1, "hold": false }));
}

/// A line for `duo-log.txt` in the data folder (why a scene did not start, when it ended): the prototype's own trace, read by the test script.
#[tauri::command]
pub fn duo_log(app: AppHandle, line: String) { log(&app, &line); }

pub fn log(app: &AppHandle, line: &str) {
    use std::io::Write;
    if !test_build(app) { return; } // a release writes no duo log at all
    let Ok(dir) = app.path().app_data_dir() else { return };
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join("duo-log.txt")) {
        let _ = writeln!(f, "{} {}", now_ms(), line.chars().take(200).collect::<String>());
    }
}

#[tauri::command]
pub fn duo_scene_cancel(app: AppHandle) { scene_cleanup(&app); }

#[cfg(test)]
mod tests {
    use super::*;
    fn both() -> DuoState { let mut s = DuoState::default(); s.pets.paws.out = true; s }
    fn m1() -> Mon { Mon { id: "m1".into(), x: 0, y: 0, w: 1920, h: 1080 } }
    fn m2() -> Mon { Mon { id: "m2".into(), x: 1920, y: 0, w: 1280, h: 1024 } }

    #[test]
    fn a_deferred_press_names_the_entry_it_waited_for() {
        // the page binds the press to this entry (`press@g`) and replays it only for that entry (R1 of #28)
        assert_eq!(deferred_payload("double click", 7), "double click@7");
        assert_eq!(deferred_payload("second-start", 12), "second-start@12");
    }

    #[test]
    fn an_entry_effect_is_done_only_for_the_current_armed_entry_and_a_held_worker_cannot_land_after_the_end() {
        // T2a second return: accept now, effect later. A worker that is past its check holds the lock until its effect is done; an end waits for it;
        // a worker that runs after the end is refused.
        let gate = std::sync::Arc::new(EntryGate::new());
        gate.set(7);
        assert!(!gate.guarded(7, true, || {}), "not armed yet: no focus");
        gate.arm(7);
        let done = std::sync::Arc::new(AtomicU64::new(0));
        assert!(gate.guarded(7, true, || { done.fetch_add(1, Ordering::SeqCst); }), "the current armed entry is focused");
        // a worker held inside its effect: the end waits for it, so the effect is not done after the end
        let (in_effect_tx, in_effect_rx) = std::sync::mpsc::channel::<()>();
        let (release_tx, release_rx) = std::sync::mpsc::channel::<()>();
        let g2 = gate.clone();
        let d2 = done.clone();
        let worker = std::thread::spawn(move || g2.guarded(7, true, || { in_effect_tx.send(()).unwrap(); release_rx.recv().unwrap(); d2.fetch_add(1, Ordering::SeqCst); }));
        in_effect_rx.recv().unwrap();
        let g3 = gate.clone();
        let ender = std::thread::spawn(move || g3.set(0));
        std::thread::sleep(std::time::Duration::from_millis(50));
        assert_eq!(gate.current(), 7, "the end waits for the worker that is inside its effect");
        release_tx.send(()).unwrap();
        assert!(worker.join().unwrap());
        ender.join().unwrap();
        assert_eq!(gate.current(), 0);
        // a worker scheduled before the end but run after it: refused
        let before = done.load(Ordering::SeqCst);
        assert!(!gate.guarded(7, true, || { done.fetch_add(1, Ordering::SeqCst); }));
        assert_eq!(done.load(Ordering::SeqCst), before);
        // an explicit close marks the end at once; a worker that checks after it is refused
        gate.set(5); gate.arm(5); gate.set_now(0);
        assert!(!gate.guarded(5, true, || {}));
        // the effects count tells a close that a worker's effect landed while it waited
        gate.set(6); gate.arm(6);
        let e0 = gate.effects();
        assert!(gate.guarded(6, true, || {}));
        assert_eq!(gate.effects(), e0 + 1);
        // Quiet or a composition disarms: the entry is still in progress, but no focus
        gate.set(8); gate.arm(8); gate.disarm();
        assert!(!gate.guarded(8, true, || {}));
        assert!(gate.guarded(8, false, || {}), "a show (not a focus) does not need the arming");
        gate.end_if(7); // an old entry's end does not clear the newer one
        assert_eq!(gate.current(), 8);
        gate.end_if(8);
        assert_eq!(gate.current(), 0);
        gate.set(8);
        gate.arm(9); // arming another entry than the current one does nothing
        assert!(!gate.guarded(9, true, || {}));
    }

    #[test]
    fn the_focus_report_is_the_effect_s_own_result_combined_with_the_gate() {
        // T2a (comment 7238418647): a permitted focus that fails is reported false; only an eligible effect that succeeded is true
        let gate = EntryGate::new();
        gate.set(3); gate.arm(3);
        let (ok, why) = focus_report(&gate, 3, || Err("the box did not get the keyboard within 1 s".into()));
        assert!(!ok, "a permitted but failed focus is not reported as focused");
        assert!(why.contains("did not get the keyboard"));
        assert_eq!(focus_report(&gate, 3, || Ok(())), (true, "focused".to_string()));
        gate.disarm();
        let mut ran = false;
        let (ok, why) = focus_report(&gate, 3, || { ran = true; Ok(()) });
        assert!(!ok && !ran, "not armed: the effect does not run");
        assert!(why.starts_with("not eligible"));
        gate.set(0);
        assert!(!focus_report(&gate, 3, || Ok(())).0, "an ended entry: refused");
    }

    #[test]
    fn a_membership_change_that_cannot_be_written_is_not_acknowledged_and_is_undone_in_memory() {
        // T2a R4: a failing write (as a rename refused by the system) gives an error and the state in memory as it was
        let mut s = DuoState::default();
        let r = set_member(&mut s, true, 5, |_| Err(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "rename refused")));
        assert!(r.is_err());
        assert!(!s.pets.paws.out, "not a member in memory either");
        assert_eq!(set_member(&mut s, true, 5, |_| Ok(())), Ok(true));
        assert!(s.pets.paws.out);
        assert_eq!(set_member(&mut s, true, 6, |_| Ok(())), Ok(false), "already a member: unchanged");
        let before = s.pets.paws.clone();
        assert!(set_member(&mut s, false, 7, |_| Err(std::io::Error::other("disk full"))).is_err());
        assert_eq!(s.pets.paws, before, "a refused undo leaves the member as the disk has it");
        assert_eq!(set_member(&mut s, false, 8, |_| Ok(())), Ok(true));
        assert!(!s.pets.paws.out);
    }

    #[test]
    fn the_state_is_written_through_a_temporary_file_and_a_failure_is_reported() {
        let dir = std::env::temp_dir().join(format!("streakboom-t2a-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("duo.json");
        assert!(write_state(&path, &DuoState::default()).is_ok());
        assert!(path.exists());
        // a path whose folder does not exist cannot be written: an error, not a silent success
        assert!(write_state(&dir.join("missing").join("duo.json"), &DuoState::default()).is_err());
        // the membership through the real write to a path that cannot be written: refused, and not a member in memory
        let mut s = DuoState::default();
        let bad = dir.join("missing").join("duo.json");
        assert!(set_member(&mut s, true, 9, |st| write_state(&bad, st)).is_err());
        assert!(!s.pets.paws.out);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_new_state_is_peak_alone_and_junk_gives_the_default() {
        assert_eq!(DuoState::default().out(), vec![Id::Peak]);
        assert_eq!(DuoState::parse("not json").out(), vec![Id::Peak]);
        assert_eq!(DuoState::parse("{}").out(), vec![Id::Peak]);
    }
    #[test]
    fn the_file_round_trips_and_matches_the_shape_of_duo_ts() {
        let mut s = both();
        s.pets.paws.entrance = Some(Entrance { monitor: Some("m2".into()), edge: Edge::Left, along: 0.25 });
        s.pets.peak.tucked_at = 5;
        let j = serde_json::to_string(&s).unwrap();
        assert!(j.contains("\"tuckedAt\":5") && j.contains("\"edge\":\"left\""));
        assert_eq!(DuoState::parse(&j), s);
    }
    #[test]
    fn with_nobody_out_the_person_may_bring_either_pet_out_by_name_and_with_one_out_only_that_pet_calls() {
        let mut s = DuoState::default();
        s.pets.peak.out = false;
        assert!(s.bring_when_none_out(Id::Paws));
        assert!(s.pets.paws.out && !s.pets.peak.out);
        assert!(!s.bring_when_none_out(Id::Peak)); // Paws is out now: only a pet on the screen calls
        assert!(s.call(Id::Paws, Id::Peak));
    }
    #[test]
    fn a_pet_that_is_out_is_called_by_whichever_pet_is_on_the_screen() {
        let mut s = DuoState::default(); // Peak out
        assert!(s.request_out(Id::Paws)); // Peak calls Paws
        assert!(!s.request_out(Id::Paws)); // already out
        let mut t = DuoState::default();
        t.pets.peak.out = false; t.pets.paws.out = true; // the case the author hit: Paws out, Peak in
        assert!(t.request_out(Id::Peak)); // Paws calls Peak
        assert!(t.pets.peak.out && t.pets.paws.out);
        let mut n = DuoState::default();
        n.pets.peak.out = false; // nobody out: by name
        assert!(n.request_out(Id::Paws));
    }
    #[test]
    fn the_tray_sends_everyone_in_then_brings_out_the_last_tucked() {
        let mut s = both();
        let (send, out) = s.tray_click(100);
        assert_eq!((send, out), (vec![Id::Peak, Id::Paws], vec![]));
        assert!(s.out().is_empty());
        s.pets.paws.tucked_at = 200; // Paws went in last
        let (send, out) = s.tray_click(300);
        assert_eq!((send, out), (vec![], vec![Id::Paws]));
        assert_eq!(s.out(), vec![Id::Paws]);
    }
    #[test]
    fn one_tucked_leaves_the_other_and_only_the_pet_on_the_screen_may_call() {
        let mut s = both();
        assert!(s.tuck(Id::Paws, 10, None));
        assert!(!s.tuck(Id::Paws, 11, None));
        assert_eq!(s.out(), vec![Id::Peak]);
        assert!(s.call(Id::Peak, Id::Paws));
        assert!(!s.call(Id::Peak, Id::Paws), "already out");
        let mut none = DuoState::default(); none.pets.peak.out = false;
        assert!(!none.call(Id::Peak, Id::Paws), "a pet that is not out cannot call");
    }
    /// ADR-0200: a close ends the box session and the talk, also when Paws had left before; the press routing reads the session, not Paws alone.
    #[test]
    fn the_box_session_outlives_paws_and_ends_with_the_close() {
        let src = include_str!("duo.rs").replace("\r\n", "\n");
        for f in ["fn hide_box_soft(", "pub fn chatbox_end("] {
            let body = &src[src.find(f).unwrap()..];
            assert!(body[..body.find("\n}\n").unwrap()].contains("end_box_session("), "{f}");
        }
        assert!(src.contains(concat!("chat_member() && (BOX_OPEN.load(Ordering::SeqCst) || ", "paws_in(app))")));
        assert!(src.contains(concat!("tick(matters || ", "chat_member(), ")), "no fade in a chat visit");
    }

    /// Row 31: the box's place on fake monitor lists and scales.
    #[test]
    fn the_box_sits_at_the_bottom_right_of_the_work_area_at_any_scale_and_stays_inside_it() {
        let m = |x, y, w, h| Mon { id: "m".into(), x, y, w, h };
        assert_eq!(box_place(&[m(0, 0, 1920, 1040)], 1.0, 200), (1580, 840));
        assert_eq!(box_place(&[m(0, 0, 2560, 1380)], 1.5, 200), (2050, 1080));
        assert_eq!(box_place(&[m(-1920, 0, 1920, 1040), m(0, 0, 1366, 728)], 1.25, 200), (-425, 790), "the first of the list, also at negative coordinates");
        assert_eq!(box_place(&[m(0, 40, 1280, 680)], 1.0, 200), (940, 520), "a taskbar at the top");
        assert_eq!(box_place(&[m(0, 0, 400, 300)], 2.0, 400), (0, 0), "larger than the area: never past its left or top edge");
        assert_eq!(box_place(&[], 1.0, 200), (100, 100));
    }

    /// Rows 29 and 30a: only a close of the box, a completed fade and a lost box end a visit; no body event (drag, sleep, leaving, an outside hide) calls it.
    #[test]
    fn a_visit_is_ended_only_by_a_close_a_completed_fade_or_a_lost_box() {
        let src = include_str!("duo.rs").replace("\r\n", "\n");
        let callers = src.matches(concat!("portrait_dismiss(", "app)")).count() + src.matches(concat!("portrait_dismiss(", "&app)")).count();
        assert_eq!(callers, 1, "one place: the end of the box session");
        for f in ["fn hide_box_soft(", "pub fn chatbox_end(", "fn box_lost("] {
            let body = &src[src.find(f).unwrap()..];
            assert!(body[..body.find("\n}\n").unwrap()].contains("end_box_session("), "{f}");
        }
        assert!(!include_str!("lib.rs").contains("portrait_dismiss"));
    }

    #[test]
    fn the_entrance_is_flush_with_the_edge_and_falls_back_to_a_present_monitor() {
        let e = Entrance { monitor: Some("m2".into()), edge: Edge::Right, along: 0.0 };
        let ((x, _), (ox, _)) = entrance_pos(&e, &m2(), 120, 10);
        assert_eq!((x, ox), (1920 + 1280 - 120 - 10, 1920 + 1280));
        let (r, m) = resolve_entrance(&Some(e), &[m1()]).unwrap();
        assert_eq!((r.monitor.as_deref(), m.id.as_str()), (Some("m1"), "m1"));
        assert!(resolve_entrance(&None, &[]).is_none());
        assert_eq!(resolve_entrance(&None, &[m1()]).unwrap().0.edge, Edge::Bottom);
    }
    #[test]
    fn the_nearest_edge_is_learned_from_where_a_window_stands() {
        let e = nearest_entrance(1700, 400, 250, &[m1()]).unwrap();
        assert_eq!(e.edge, Edge::Right);
        let e = nearest_entrance(500, 820, 250, &[m1()]).unwrap();
        assert_eq!(e.edge, Edge::Bottom);
    }
}

// ------------------------------------------------------------------ the chat box (ADR-0142)
// One floating box for the person, at the bottom right of the work area. The tray: one click shows or hides it, a double click sends everyone in
// or brings the last one out. The box hides when it loses focus unless pinned; it never opens itself.

const BOX_LABEL: &str = "chatbox";
const BOX_W: f64 = 340.0;
const BOX_H: f64 = 460.0;
const BOX_FADE_HEAD: f64 = 0.0; // the clear strip at the top of the window where the scrim fades away: it does not count as the box for the pointer (the page has the same number)
const BOX_MARGIN: f64 = 0.0; // flush with the work area (the stack has its own 8 px inside); 16 was the gap of the old floating card (ADR-0147)
const BLUR_GRACE_MS: u64 = 600; // a blur this soon after the box was shown is the box taking focus, not the person leaving
const BLUR_TOGGLE_MS: u64 = 900; // a tray click this soon after a blur-hide is the click that took the focus away: it must not show the box again

// Two modes (ADR-0147): AMBIENT (transparent, click-through, no focus: only the pills of the recent messages) and ENGAGED (solid, with the field, the
// keyboard). Pinned (the default) keeps the ambient window between messages; unpinned, the page hides it when no message is alive.
static BOX_PINNED: AtomicBool = AtomicBool::new(false); // pinned: the box never fades away (`/pin`); not pinned (the default): it fades after the person has been elsewhere for a while
// T3a: the clock of the automatic fade (`fade.rs`): since when nothing has made the box matter, and the completion the pet page is asked about
static WAS_WHOLE: AtomicBool = AtomicBool::new(true); // the box was whole at the last look (for the log of the live check)
static FADE: Mutex<crate::fade::FadeClock> = Mutex::new(crate::fade::FadeClock { idle_since: 0, round: 0, asked: None, held: false, held_seq: 0 });
/// The box matters again (a show, a new line, the pin, a close): the fade is called off, and a question already asked about a completion is void.
fn fade_reset() { FADE.lock().unwrap().reset(); }
static BOX_FADE_PERMILLE: AtomicU64 = AtomicU64::new(1000); // the opacity the page was last told (1000 = whole)
static BOX_ENGAGED: AtomicBool = AtomicBool::new(false);
const BOX_START_H: u64 = 120;
static BOX_CUR_H: AtomicU64 = AtomicU64::new(BOX_START_H); // the height the page asked for (logical px): the window is as tall as the stack
static BOX_DRAFT_EMPTY: AtomicBool = AtomicBool::new(true); // the page tells: the field is empty (the pointer leaving may then take the box back to reading)
static BOX_HAS_CONTENT: AtomicBool = AtomicBool::new(false); // the page tells: something is showing (the pointer resting on an empty window engages nothing)
const HOVER_IN_MS: u64 = 250; // the pointer must rest this long on the box to engage it (ADR-0147)
const HOVER_OUT_MS: u64 = 800; // and be away this long, with an empty field, to give it back
const HOVER_MARGIN: f64 = 8.0; // logical px around the box that still count as on it
static BOX_SHOWN_AT: AtomicU64 = AtomicU64::new(0);
static BOX_BLUR_HID_AT: AtomicU64 = AtomicU64::new(0);
static TRAY_GEN: AtomicU64 = AtomicU64::new(0);

/// ADR-0200: a box session is open from the first show of a visit until the person closes the box (or it is lost); Paws may have left meanwhile.
static BOX_OPEN: AtomicBool = AtomicBool::new(false);
fn box_session(app: &AppHandle, open: bool) -> bool {
    let was = BOX_OPEN.swap(open, Ordering::SeqCst);
    if was != open { let _ = app.emit_to("main", "duo-box-session", open); log(app, &format!("box session {}", if open { "begins" } else { "ends" })); }
    was
}
/// The person closed the box: the session ends and Paws, if still in, goes with it. The talk's end is told to the page once.
fn end_box_session(app: &AppHandle) {
    let was = box_session(app, false);
    let tucked = portrait_dismiss(app);
    if was && !tucked && chat_member() {
        log(app, "visit ended with the chat: the box session ended after Paws had left");
        let _ = app.emit_to("main", "duo-visit-ended", ());
    }
}

/// ADR-0200 decision 2, the two calls of the tray (C3): they return at once; the pet page does the work and owns the lines.
pub fn paws_invite(app: &AppHandle) { if chat_member() { let _ = app.emit_to("main", "duo-paws-invite", ()); } }
pub fn paws_leave(app: &AppHandle) { if chat_member() { let _ = app.emit_to("main", "duo-paws-leave", ()); } }
pub fn paws_in(app: &AppHandle) -> bool { chat_member() && app.try_state::<Duo>().is_some_and(|d| d.state.lock().unwrap().pets.paws.out) }

/// An invitation that failed leaves no box behind (the page asks only when the box was not open before it).
#[tauri::command]
pub fn duo_box_drop(app: AppHandle, g: u64) {
    // the count is taken as the request arrives (`named` is a leaf lock, held for a moment): a reloaded page's entry of the same number cannot stand in for it
    let Some(entry) = ENTRY.count_of(g) else { return };
    // off the main thread, and one step under the box's lock (the order of the locks: entry gate, not taken here; box; composition), so that no showing comes
    // between the yes and the hide
    std::thread::spawn(move || {
        with_box(&app, |w| {
            if !chat_member() || paws_in(&app) || BOX_RETIRED.load(Ordering::SeqCst) == BOX_SERIAL.load(Ordering::SeqCst) { return; }
            // only what entry `g`, and nothing else, has shown since the last close: not a newer entry's box, not one the person or a later message showed
            let Some(close) = BOX_COMPOSITION.lock().unwrap().drop_for(entry) else { return };
            box_session(&app, false);
            if let Some(w) = w { hide_box(&w, close); }
        });
    });
}

/// A single click on the tray (with the flag): after the wait, if no second click came, the box is shown or hidden.
pub fn tray_single(app: &AppHandle) {
    dismiss_tray_flyout();
    TRAY_GEN.fetch_add(1, Ordering::SeqCst);
    let app = app.clone();
    // no double click any more (ADR-0160): no wait to tell the two apart. With the group chat the press is routed (T3b1): in solo the tray hides or shows Peak
    std::thread::spawn(move || if chat_member() { press(&app, crate::press::Press::Tray) } else { box_toggle(&app, true) });
}

/// A double click on the tray (with the flag): it cancels the single click that came with it, then everyone goes in or the last one comes out.
pub fn tray_double(app: &AppHandle) {
    dismiss_tray_flyout();
    TRAY_GEN.fetch_add(1, Ordering::SeqCst);
    tray(app);
}

/// The hidden-icons flyout of the taskbar stays open when a program clicked in it opens a window of its own (the author saw it stay behind the chat box;
/// reproduced: the box had the foreground and the flyout stayed visible). The click on our icon is the person's way of saying they are done with the
/// flyout, so it is hidden, as the shell would do for a click elsewhere. Windows 10 and 11 name it differently; nothing happens when it is not showing.
fn dismiss_tray_flyout() {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, IsWindowVisible, PostMessageW, WM_KEYDOWN, WM_KEYUP};
        const VK_ESCAPE: usize = 0x1B;
        for class in ["NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland"] {
            let w: Vec<u16> = class.encode_utf16().chain(std::iter::once(0)).collect();
            let h = FindWindowW(w.as_ptr(), std::ptr::null());
            // Esc, as the person would press it: the shell closes its flyout and knows it is closed. Hiding the window behind its back (as before) left the
            // shell thinking it was open, so the next click on the chevron did nothing (the author saw it; reproduced: hide, then the chevron fails; Esc, then it opens)
            if !h.is_null() && IsWindowVisible(h) != 0 { PostMessageW(h, WM_KEYDOWN, VK_ESCAPE, 0); PostMessageW(h, WM_KEYUP, VK_ESCAPE, 0); }
        }
    }
}

fn box_position(app: &AppHandle) -> (i32, i32) { box_place(&monitors(app), scale(app), BOX_CUR_H.load(Ordering::SeqCst)) }

/// Where the box goes: the bottom right of the first work area, at the screen's scale; never past that area's left or top edge (row 31).
pub fn box_place(mons: &[Mon], s: f64, height: u64) -> (i32, i32) {
    let (w, h, m) = ((BOX_W * s).round() as i32, (height as f64 * s).round() as i32, (BOX_MARGIN * s).round() as i32);
    match mons.first() {
        Some(mon) => ((mon.x + mon.w - w - m).max(mon.x), (mon.y + mon.h - h - m).max(mon.y)),
        None => (100, 100),
    }
}

/// T3b2 (row 31): the box that shows is put back where it belongs after a change of the display, the work area or the scale.
fn box_replace(app: &AppHandle, win: &tauri::WebviewWindow) {
    if chat_member() && BOX_COMPOSITION.lock().unwrap().blocks_fit() { return; }
    let (x, y) = box_position(app);
    let Ok(p) = win.outer_position() else { return };
    if (p.x, p.y) != (x, y) {
        let _ = win.set_position(PhysicalPosition::new(x, y));
        log(app, &format!("box placed again: x={x} y={y}"));
    }
}

/// T3b2 (row 30a): the box window is gone or its page was loaded again: the native side of an entry ends, and the visit ends once (`portrait_dismiss` does
/// nothing when Paws is already out). Nothing is focused.
fn box_lost(app: &AppHandle) {
    if chat_member() { reset_box_composition(); }
    ENTRY.set_now(0);
    fade_reset();
    BOX_ENGAGED.store(false, Ordering::SeqCst);
    log(app, "box lost");
    end_box_session(app);
}

/// ADR-0203: a box window has exactly one page in its life. The window number whose second load has been acted on (0: none).
static BOX_RELOADED: AtomicU64 = AtomicU64::new(0);
/// Window `serial`'s page was loaded again: the window is lost. Once per window, and never on the caller's thread: the caller is the main thread, and the
/// box's lock may be held by a build or a destroy that waits for it.
fn box_reloaded(app: &AppHandle, serial: u64) {
    if BOX_RELOADED.swap(serial, Ordering::SeqCst) == serial { return; }
    let app = app.clone();
    std::thread::spawn(move || end_reloaded_box(&app, serial));
}
fn end_reloaded_box(app: &AppHandle, serial: u64) {
    let _l = BOX_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if !crate::boxlife::still_that_window(serial, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; } // replaced or retired meanwhile
    log(app, &format!("box page loaded again (window {serial})"));
    let _ = app.emit_to("main", "chatbox-reloaded", serde_json::json!({ "win": serial, "entry": ENTRY.named() }));
    box_lost(app); // before the window is marked: a retired window's session is not ended
    let Some(win) = app.get_webview_window(BOX_LABEL) else { return };
    BOX_RETIRED.store(serial, Ordering::SeqCst); // its end is not a second loss, and a showing waits for it and builds the next
    if chat_member() { drop_composition(app); } // a start heard since the lost path: no entry waits on an ended window (none is taken from here on)
    // destroy() fails only when the event loop no longer takes messages (C3 reading tauri-runtime-wry): the program is ending, so no hidden window with a page
    // nobody knows stays behind
    if win.destroy().is_err() {
        BOX_RETIRED.store(0, Ordering::SeqCst);
        log(app, "box page loaded again: the destroy was refused");
        hide_box(&win, next_close_gen());
        return;
    }
    drop(win);
    let end = Instant::now() + BOX_GONE_BOUND;
    while app.get_webview_window(BOX_LABEL).is_some() && Instant::now() < end { std::thread::sleep(Duration::from_millis(20)); }
}

/// The pet page heard two pages for window `w`: the same end, should the program not have seen the second load.
#[tauri::command]
pub fn chatbox_lost(app: AppHandle, w: u64) {
    if !enabled() || !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; }
    box_reloaded(&app, w);
}

/// The box as the ambient log: transparent to the mouse, no focus, shown without taking the keyboard from the program that has it.
/// Tell the page how opaque to be (it fades by itself with this), only when the figure changed.
fn emit_fade(app: &AppHandle, permille: u64) {
    if BOX_FADE_PERMILLE.swap(permille, Ordering::SeqCst) != permille { let _ = app.emit_to(BOX_LABEL, "chatbox-fade", permille as f64 / 1000.0); }
}

/// The box is wanted now: a close still fading or waiting is judged against this, and the session is open.
fn keep_box(app: &AppHandle) {
    cancel_box_hide(app);
    if chat_member() { box_session(app, true); }
}

fn show_ambient(app: &AppHandle, win: &tauri::WebviewWindow) {
    keep_box(app);
    fade_reset(); emit_fade(app, 1000);
    let (x, y) = box_position(app);
    let _ = win.set_position(PhysicalPosition::new(x, y));
    BOX_ENGAGED.store(false, Ordering::SeqCst);
    let _ = win.set_focusable(false);
    let _ = win.set_ignore_cursor_events(true);
    crate::platform::show_without_activating(win);
    let _ = app.emit_to(BOX_LABEL, "chatbox-mode", false);
    peak_yield_to_box(app);
}

/// Engaged: solid, takes clicks and the keyboard (the tray, the shortcut and a double click on a pet open it).
fn show_box(app: &AppHandle, win: &tauri::WebviewWindow) {
    keep_box(app);
    fade_reset(); emit_fade(app, 1000);
    let (x, y) = box_position(app);
    let _ = win.set_position(PhysicalPosition::new(x, y));
    BOX_SHOWN_AT.store(now_ms(), Ordering::SeqCst);
    BOX_ENGAGED.store(true, Ordering::SeqCst);
    let _ = win.set_focusable(true);
    let _ = win.set_ignore_cursor_events(false);
    let _ = app.emit_to(BOX_LABEL, "chatbox-mode", true);
    let _ = win.show();
    let _ = win.set_focus();
    take_foreground(win);
    let _ = app.emit_to(BOX_LABEL, "chatbox-open", ());
    peak_yield_to_box(app);
}

/// The box has appeared over Peak (ADR-0161): Peak lifts its ears for a moment, then walks at its unhurried pace to the nearer side of the box that has room on
/// the screen, until its body is clear. Also when it was asleep (it wakes to step aside). Nothing if Peak is in, hidden, busy, or not under the box.
fn peak_yield_to_box(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(400)); // the box has taken its place and size
        let Some(d) = app.try_state::<Duo>() else { return };
        if !d.state.lock().unwrap().pets.peak.out { return; }
        let (Some(win), Some(bw)) = (app.get_webview_window("main"), app.get_webview_window(BOX_LABEL)) else { return };
        if !win.is_visible().unwrap_or(false) || !bw.is_visible().unwrap_or(false) { return; }
        let (Ok(p), Ok(sz), Ok(bp), Ok(bs)) = (win.outer_position(), win.outer_size(), bw.outer_position(), bw.outer_size()) else { return };
        let (pw, ph) = (sz.width as i32, sz.height as i32);
        let body = (p.x + pw / 4, p.y + ph / 3, p.x + pw * 3 / 4, p.y + ph); // Peak's body: the middle of its window, the lower two thirds
        let bx = (bp.x, bp.y, bp.x + bs.width as i32, bp.y + bs.height as i32);
        if !(body.0 < bx.2 && body.2 > bx.0 && body.1 < bx.3 && body.3 > bx.1) { return; }
        let m = (12.0 * scale(&app)).round() as i32;
        let mon = monitors(&app).into_iter().find(|mo| bx.0 >= mo.x && bx.0 < mo.x + mo.w).or_else(|| monitors(&app).into_iter().next());
        let Some(mon) = mon else { return };
        let left = bx.0 - m - pw * 3 / 4; // its body ends just left of the box
        let right = bx.2 + m - pw / 4; // its body starts just right of the box
        let mut options = vec![];
        if left + pw / 4 >= mon.x { options.push(left); }
        if right + pw * 3 / 4 <= mon.x + mon.w { options.push(right); }
        let Some(to) = options.into_iter().min_by_key(|x| (x - p.x).abs()) else { return };
        if d.busy.swap(true, Ordering::SeqCst) { return; }
        log(&app, &format!("peak yields to the box: {} -> {}", p.x, to));
        let dir = if to >= p.x { 1 } else { -1 };
        let _ = app.emit_to("main", "duo-scene-pose", serde_json::json!({ "pose": "notice", "dir": dir, "hold": true })); // look before moving: ears up
        std::thread::sleep(Duration::from_millis(700));
        peak_walk(&app, &win, (p.x, p.y), (to, p.y));
        d.busy.store(false, Ordering::SeqCst);
    });
}

/// Make the box the window in front that has the keyboard, also when another program (the hidden-icons flyout of the taskbar, where the person just
/// clicked our icon) is in front. Windows refuses `SetForegroundWindow` to a program that is not allowed to take the foreground, and the box then
/// opens behind the flyout, which stays open (seen by the author). The usual remedy: for a moment share the input queue of the window now in front.
fn take_foreground(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::{
            System::Threading::{AttachThreadInput, GetCurrentThreadId},
            UI::{
                WindowsAndMessaging::{BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, SetForegroundWindow},
            },
        };
        let Ok(h) = win.hwnd() else { return };
        let target = h.0 as isize as _;
        unsafe {
            let front = GetForegroundWindow();
            if front == target { return; }
            PREV_FRONT.store(front as isize, Ordering::SeqCst); // the program the person was in: the keyboard goes back to it when the box is hidden
            let (mine, theirs) = (GetCurrentThreadId(), GetWindowThreadProcessId(front, std::ptr::null_mut()));
            let attached = theirs != 0 && theirs != mine && AttachThreadInput(mine, theirs, 1) != 0;
            BringWindowToTop(target);
            SetForegroundWindow(target);
            if attached { AttachThreadInput(mine, theirs, 0); }
        }
    }
    #[cfg(not(windows))]
    let _ = win;
}

/// T2a (issue 23, row 28a): while the page enters a group visit, the shortcut and a second start do not open or focus anything themselves; the page is told and
/// focuses the entry's box once the entry has its outcome (a press made before an explicit close is dropped there). Set only by the page with the experiment.
/// T2a: the native side of an entry. `g` is the entry in progress (0: none); `armed` is the entry the page allows to take the keyboard now (it disarms on
/// Quiet, on a composition and at the end). A show or a focus of the box is done by a worker that checks, under the one lock that every change of `g` or
/// `armed` also takes, right before the effect: so an effect never lands for an entry that ended, and a close cannot be undone by a worker still running.
/// The page's commands that change it (`duo_entry_gen`, `_arm`, `_disarm`) are async, so they wait for the lock off the main thread (a worker inside its effect
/// needs the main thread for its window calls); an explicit close on the main thread marks the end at once without the lock and its hide waits for the lock.
pub struct EntryGate { lock: Mutex<()>, g: AtomicU64, armed: AtomicU64, effects: AtomicU64, high: AtomicU64, named: Mutex<(u64, u64)> }
impl EntryGate {
    pub const fn new() -> Self { Self { lock: Mutex::new(()), g: AtomicU64::new(0), armed: AtomicU64::new(0), effects: AtomicU64::new(0), high: AtomicU64::new(0), named: Mutex::new((0, 0)) } }
    pub fn current(&self) -> u64 { self.g.load(Ordering::SeqCst) }
    /// The page's own number of the newest entry it has named (0: none), kept when the entry is over: a loss says which entries it can be about.
    pub fn named(&self) -> u64 { self.named.lock().unwrap().0 }
    /// The count here (`highest`) of the page's entry `g`, only while no newer one has been named.
    pub fn count_of(&self, g: u64) -> Option<u64> { let n = self.named.lock().unwrap(); (g != 0 && n.0 == g).then_some(n.1) }
    /// How many effects have been done (the gate's tests).
    #[cfg(test)]
    pub fn effects(&self) -> u64 { self.effects.load(Ordering::SeqCst) }
    /// The page's entry in progress, or 0 (which also disarms); returns once no worker is inside its effect.
    pub fn set(&self, g: u64) { let _l = self.lock.lock().unwrap(); self.set_now(g); }
    /// The same at once, without waiting (an explicit close on the main thread): a worker that checks after this is refused.
    pub fn set_now(&self, g: u64) { if g != 0 && self.g.load(Ordering::SeqCst) != g { self.high.fetch_add(1, Ordering::SeqCst); } if g != 0 { *self.named.lock().unwrap() = (g, self.high.load(Ordering::SeqCst)); } self.g.store(g, Ordering::SeqCst); if g == 0 { self.armed.store(0, Ordering::SeqCst); } }
    /// Entry `g` is over: forgotten only if it is still the current one.
    pub fn end_if(&self, g: u64) { let _l = self.lock.lock().unwrap(); if self.g.load(Ordering::SeqCst) == g { self.set_now(0); } }
    /// Waits until no worker is inside its effect.
    pub fn wait_idle(&self) { drop(self.lock.lock().unwrap()); }
    pub fn arm(&self, g: u64) { let _l = self.lock.lock().unwrap(); if self.g.load(Ordering::SeqCst) == g { self.armed.store(g, Ordering::SeqCst); } }
    pub fn disarm(&self) { let _l = self.lock.lock().unwrap(); self.armed.store(0, Ordering::SeqCst); }
    /// The effect for entry `g`, done only if `g` is still the entry in progress (and armed, for a focus) at this moment, under the lock. True if it was done.
    pub fn guarded(&self, g: u64, need_armed: bool, effect: impl FnOnce()) -> bool {
        let _l = self.lock.lock().unwrap();
        let ok = g != 0 && self.g.load(Ordering::SeqCst) == g && (!need_armed || self.armed.load(Ordering::SeqCst) == g);
        if ok { EFFECT_ENTRY.with(|e| e.set(self.highest())); effect(); EFFECT_ENTRY.with(|e| e.set(0)); self.effects.fetch_add(1, Ordering::SeqCst); }
        ok
    }
}
static ENTRY: EntryGate = EntryGate::new();
impl EntryGate {
    /// The number of the newest entry named to this gate, counted here (the page's own numbers start again when it is loaded again): a close made now cancels it
    /// and every older one.
    pub fn highest(&self) -> u64 { self.high.load(Ordering::SeqCst) }
}
thread_local! {
    /// The entry whose effect this thread is inside (0: none), so that a showing of the box knows who made it.
    static EFFECT_ENTRY: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// The focus worker's report (T2a): the gate's eligibility AND the result of the effect itself. False with the reason when the entry was not eligible (ended,
/// Quiet, a composition) or when the effect ran and failed; true only when it ran and succeeded.
pub fn focus_report(gate: &EntryGate, g: u64, effect: impl FnOnce() -> Result<(), String>) -> (bool, String) {
    let mut result: Option<Result<(), String>> = None;
    let allowed = gate.guarded(g, true, || { result = Some(effect()); });
    match (allowed, result) {
        (true, Some(Ok(()))) => (true, "focused".into()),
        (true, Some(Err(e))) => (false, e),
        _ => (false, "not eligible: the entry ended, Quiet or a composition".into()),
    }
}

/// The entry's focus as an effect with a result: the box shown and engaged, then checked within a bounded wait to be visible, engaged and the foreground
/// window (has_keyboard). An error when the window cannot be made or does not get the keyboard in time.
fn entry_focus_effect(app: &AppHandle) -> Result<(), String> {
    dismiss_tray_flyout();
    let win = with_box(app, |w| {
        let win = match w {
            Some(w) => w,
            None => { make_box(app, true); app.get_webview_window(BOX_LABEL).ok_or_else(|| "the box window could not be made".to_string())? }
        };
        if !(win.is_visible().unwrap_or(false) && BOX_ENGAGED.load(Ordering::SeqCst) && has_keyboard(&win)) { show_box(app, &win); } else { keep_box(app); }
        Ok::<_, String>(win)
    }).ok_or_else(|| "the box window is still being destroyed".to_string())??;
    for _ in 0..50 {
        if win.is_visible().unwrap_or(false) && BOX_ENGAGED.load(Ordering::SeqCst) && has_keyboard(&win) { return Ok(()); }
        std::thread::sleep(Duration::from_millis(20));
    }
    Err(format!("the box did not get the keyboard within 1 s (visible={}, engaged={}, foreground={})",
        win.is_visible().unwrap_or(false), BOX_ENGAGED.load(Ordering::SeqCst), has_keyboard(&win)))
}
/// The entry in progress (0: none): a deferred press names it (`press@g`), so that the page replays it only for that entry (R1 of #28).
pub fn entry_gen() -> u64 { if enabled() { ENTRY.current() } else { 0 } }
/// The payload of `duo-open-deferred`.
pub fn deferred_payload(press: &str, g: u64) -> String { format!("{press}@{g}") }

/// The page says which entry is in progress (its generation) or that none is (0).
#[tauri::command]
pub async fn duo_entry_gen(g: u64) { ENTRY.set(g); }

/// The entry `g` has its outcome: the native side forgets it, only if it is still the one in progress (an old entry's end never clears a newer one).
#[tauri::command]
pub async fn duo_entry_end(g: u64) { ENTRY.end_if(g); }

/// The page allows entry `g` to take the keyboard now (not in Quiet, no composition), or takes that back.
#[tauri::command]
pub async fn duo_entry_arm(g: u64) { ENTRY.arm(g); }
#[tauri::command]
pub async fn duo_entry_disarm() { ENTRY.disarm(); }

/// The box shown for entry `g` without taking the keyboard, only if `g` is still the entry in progress when the window is shown; true if it was shown.
#[tauri::command]
pub fn duo_entry_show(app: AppHandle, g: u64) {
    if !enabled() { return; }
    std::thread::spawn(move || {
        let mut reached = true; // false: the box's destroy had not finished (with_box logged it)
        let done = ENTRY.guarded(g, false, || { reached = with_box(&app, |w| match w {
            // also for a box still on the screen as the faded log or in a close's fade: a new entry's showing has to be known to the close
            Some(win) => { fade_reset(); emit_fade(&app, 1000); if !win.is_visible().unwrap_or(false) || !BOX_ENGAGED.load(Ordering::SeqCst) { show_ambient(&app, &win); } else { keep_box(&app); } }
            None => make_box(&app, false),
        }).is_some(); });
        if !done { log(&app, &format!("entry g={g}: the box is not shown, the entry ended")); }
        else if !reached { log(&app, &format!("entry g={g}: the box is not shown, its destroy has not finished")); }
    });
}

/// Row 6 (ADR-0167; Vinh 2026-11-28): at the commit of entry `g` the box is shown and given the keyboard, also when it was hidden; only while `g` is still
/// the entry in progress when the thread does it (an ended or cancelled entry never takes the focus). The page never asks this in Quiet or while composing.
/// The worker checks the generation and the arming under the gate's lock right before the effect, and the page is told the result of the effect itself
/// (`duo-entry-focused` {g, ok}), not that the work was accepted.
#[tauri::command]
pub fn duo_entry_focus(app: AppHandle, g: u64) {
    if !enabled() { return; }
    std::thread::spawn(move || {
        let (ok, why) = focus_report(&ENTRY, g, || entry_focus_effect(&app));
        log(&app, &format!("entry g={g}: {}", if ok { "the box shown and focused at the commit".to_string() } else { format!("not focused: {why}") }));
        let _ = app.emit_to("main", "duo-entry-focused", serde_json::json!({ "g": g, "ok": ok, "why": why }));
    });
}

/// The page focuses the box after an entry (row 28a): shown if it was not and given the keyboard, with no `@Name` written in the field.
#[tauri::command]
pub fn duo_focus_box(app: AppHandle) {
    if !enabled() { return; }
    std::thread::spawn(move || open_box_now(&app));
}

/// The shortcut (ADR-0159): open the box, or give it the keyboard if it is showing; never hide it (Esc, a click elsewhere and the fade do that).
pub fn chatbox_open(app: &AppHandle) {
    if chat_member() { press(app, crate::press::Press::Shortcut); return; } // T3b1: routed; in solo it opens Peak's solo input, never the box
    let g = entry_gen();
    if g != 0 { log(app, "shortcut during an entry: deferred to the page"); let _ = app.emit_to("main", "duo-open-deferred", deferred_payload("shortcut", g)); return; }
    open_box_now(app);
}
fn open_box_now(app: &AppHandle) {
    with_box(app, |w| match w {
        Some(win) => { if !(win.is_visible().unwrap_or(false) && BOX_ENGAGED.load(Ordering::SeqCst) && has_keyboard(&win)) { show_box(app, &win); } else { keep_box(app); } }
        None => make_box(app, true),
    });
}

/// Show the box, or hide it if it is showing. The window is made the first time and kept after that.
pub fn chatbox_toggle(app: &AppHandle) { box_toggle(app, false); }

/// Paws is a member of the chat now (the chat-member mode with Paws out): a visit is open.
fn visit_open(app: &AppHandle) -> bool {
    chat_member() && (BOX_OPEN.load(Ordering::SeqCst) || paws_in(app)) // ADR-0200: the box is the chat's surface while it is open, with or without Paws
}

/// T3b1 (issue 28): a press with the group chat, routed by `press::route` and done here. Logged with its route (no text, no title).
pub fn press(app: &AppHandle, p: crate::press::Press) { press_as(app, p, false); }
fn press_as(app: &AppHandle, p: crate::press::Press, settled: bool) {
    use crate::press::Route;
    let peak_visible = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false));
    let eg = entry_gen(); // read once: the press is deferred for this entry, and names it
    let (pending, in_visit) = (eg != 0 && !settled, visit_open(app));
    let r = crate::press::route(p, pending, in_visit, peak_visible);
    log(app, &format!("press {}: entry={pending} visit={in_visit} peak_visible={peak_visible} -> {r:?}", p.name()));
    match r {
        Route::Defer => { let _ = app.emit_to("main", "duo-open-deferred", deferred_payload(p.name(), eg)); }
        Route::FocusBox => {
            dismiss_tray_flyout();
            if p == crate::press::Press::DoubleClick { duo_open_box(app.clone(), "peak".into()); } else { open_box_now(app); } // a double click keeps ADR-0145's `@Name`
        }
        Route::BoxTray => box_toggle(app, true),
        Route::SoloInput { show_peak } => {
            if show_peak { peak_shown_by_press(app, true); }
            let _ = app.emit_to("main", "duo-solo-input", p.name());
        }
        Route::ShowPeak => peak_shown_by_press(app, true),
        Route::TogglePeak => peak_shown_by_press(app, !peak_visible),
        Route::Nothing => {}
    }
}

/// A press shows or hides Peak in solo (the tray, a second start, the shortcut with Peak hidden): its window with the system pair (`set_peak_visible`, as the tray
/// without the experiment; ADR-0186 decision 6) and the saved state with it, so that the check of ADR-0158 does not undo it. At once, no walk (as without the
/// experiment).
fn peak_shown_by_press(app: &AppHandle, show: bool) {
    peak_present(app, show);
    crate::set_peak_visible(app, show);
}

/// The page asks for a press (its double click, a press it kept during an entry): routed as the native ones. `settled`: the page says the entry this press
/// waited for has its outcome, so it is not deferred again (the native generation may not be cleared yet when this arrives).
#[tauri::command]
pub fn duo_press(app: AppHandle, press: String, settled: Option<bool>) {
    if !chat_member() { return; }
    let Some(p) = crate::press::Press::parse(&press) else { return };
    let settled = settled.unwrap_or(false);
    std::thread::spawn(move || press_as(&app, p, settled));
}

/// The tray and the shortcut on the box (`fade::tray_act`): the person writing in it asks again, off the screen; showing but the mouse goes through it, it takes
/// the keyboard, unless a click on the tray has just taken the keyboard away from it; hidden, shown. `tray`: during a visit a tray click hides the box in any mode
/// and the visit ends (ADR-0184 decision 3, once switched on); the shortcut never hides it (ADR-0159 point 3) and is T3b's.
fn box_toggle(app: &AppHandle, tray: bool) {
    with_box(app, |win| {
    let (visible, kb) = win.as_ref().map(|w| (w.is_visible().unwrap_or(false), BOX_ENGAGED.load(Ordering::SeqCst) && has_keyboard(w))).unwrap_or((false, false));
    let blurred = now_ms().saturating_sub(BOX_BLUR_HID_AT.load(Ordering::SeqCst)) <= BLUR_TOGGLE_MS;
    let act = crate::fade::tray_act(win.is_some(), visible, kb, blurred, tray && visit_open(app), crate::fade::TRAY_HIDES_IN_VISIT);
    match (act, win) {
        (crate::fade::TrayAct::Hide, Some(w)) => hide_box_soft(app, &w),
        (crate::fade::TrayAct::Show, Some(w)) => show_box(app, &w),
        (crate::fade::TrayAct::Show, None) => make_box(app, true),
        _ => {}
    }
    });
}

/// The pointer rests on the reading log: the same window starts to take clicks and keys (the scroll, the field) without taking the keyboard from the program
/// in front; a click in the field then gives it the focus. No move, no `set_focus`.
fn hover_engage(app: &AppHandle, win: &tauri::WebviewWindow) {
    if BOX_CLOSING.load(Ordering::SeqCst) { return; }
    log(app, "hover_engage");
    BOX_ENGAGED.store(true, Ordering::SeqCst);
    let _ = win.set_focusable(true);
    let _ = win.set_ignore_cursor_events(false);
    crate::platform::show_without_activating(win); // changing the focusable style takes the window off the screen: it is shown again, still without taking the keyboard (found with the real mouse)
    let _ = app.emit_to(BOX_LABEL, "chatbox-mode", true);
}

/// Whether the window is the one in front, that has the keyboard (`is_focused` also says yes for the window that is merely the last one of this program to have been active).
fn has_keyboard(win: &tauri::WebviewWindow) -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
        // a hidden box can stay the foreground window after Esc (nothing else took it): hidden, it has no keyboard (#17 check: it never faded, so the visit never ended)
        if let Ok(h) = win.hwnd() { return win.is_visible().unwrap_or(false) && unsafe { GetForegroundWindow() } == h.0 as isize as _; }
    }
    win.is_focused().unwrap_or(false)
}

#[cfg(windows)]
fn cursor_pos() -> Option<(i32, i32)> {
    use windows_sys::Win32::{Foundation::POINT, UI::WindowsAndMessaging::GetCursorPos};
    let mut p = POINT { x: 0, y: 0 };
    if unsafe { GetCursorPos(&mut p) } != 0 { Some((p.x, p.y)) } else { None }
}
#[cfg(not(windows))]
fn cursor_pos() -> Option<(i32, i32)> { None }

/// The pointer watcher of the box: the reading log lets the mouse through, so it cannot hear the pointer; this reads where it is every 100 ms (as the
/// hit test of the pets does) and, with a delay and a margin so that it does not flicker, engages the box when the pointer rests on it and gives it back
/// when the pointer has gone, the field is empty and the box does not have the keyboard.
fn spawn_hover(app: AppHandle) {
    std::thread::spawn(move || {
        let (mut inside_since, mut outside_since): (Option<u64>, Option<u64>) = (None, None);
        let mut ticks = 0u32;
        let (mut idle, mut kept) = (crate::boxlife::Idle::default(), "");
        loop {
            std::thread::sleep(Duration::from_millis(100));
            let Some(win) = app.get_webview_window(BOX_LABEL) else { idle.showing(); continue };
            if !win.is_visible().unwrap_or(false) {
                inside_since = None; outside_since = None; fade_reset(); WAS_WHOLE.store(true, Ordering::SeqCst);
                // ADR-0203: hidden since when, and since which showing or close
                let (seen, now) = (BOX_COMPOSITION.lock().unwrap().generation, now_ms());
                let (first, due) = idle.hidden(seen, now);
                if first { kept = ""; if chat_member() { log(&app, &format!("box hidden (window {})", BOX_SERIAL.load(Ordering::SeqCst))); } }
                if let (true, Some(age)) = (chat_member(), due) {
                    let done = destroy_idle_box(&app, seen, age, || {});
                    idle.answered(done != Err(NO_ANSWER), now_ms());
                    if let Err(why) = done { if why != kept { kept = why; log(&app, &format!("box kept: {why}")); } }
                }
                continue;
            }
            idle.showing();
            ticks = ticks.wrapping_add(1);
            if ticks % 10 == 0 { box_replace(&app, &win); }
            let Some((inside, (px, py), pos, size)) = pointer_on_box(&app, &win) else { continue };
            let now = now_ms();
            // the fade: nothing has made the box matter for a while (the keyboard is elsewhere, the pointer is not on it, no draft, not pinned): it fades slowly and goes
            // the last program in front other than the box: where the keyboard goes back when the box is hidden (the box may have been clicked into, not opened)
            #[cfg(windows)]
            if let Ok(h) = win.hwnd() { let f = unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow() }; if !f.is_null() && f != h.0 as isize as _ { PREV_FRONT.store(f as isize, Ordering::SeqCst); } }
            let matters = box_matters(inside, &win);
            static LAST_MATTERS: AtomicBool = AtomicBool::new(true);
            if LAST_MATTERS.swap(matters, Ordering::SeqCst) != matters { log(&app, &format!("box matters={matters} inside={inside} keyboard={} draft_empty={} pinned={} cursor=({px},{py}) box=({},{} {}x{})", has_keyboard(&win), BOX_DRAFT_EMPTY.load(Ordering::SeqCst), BOX_PINNED.load(Ordering::SeqCst), pos.x, pos.y, size.width, size.height)); }
            // T3a: the clock decides (`fade.rs`); at a completed fade the pet page, which owns the pending work and the visit, is asked, and only its answer for that
            // completion ends the visit (`chatbox_end`): activity, a show or held work meanwhile voids the question (rows 16 to 19)
            let t = FADE.lock().unwrap().tick(matters || chat_member(), crate::fade::HOLD_ACTS_ON_FADE, now);
            // the evidence of the live check (T3a): when the fade begins and when it is called off, from the change of the opacity the page is told
            let whole = t.permille >= 1000;
            if WAS_WHOLE.swap(whole, Ordering::SeqCst) != whole { log(&app, if whole { "box fade called off" } else { "box fade begins" }); }
            emit_fade(&app, t.permille);
            if let Some(g) = t.ask { log(&app, &format!("box fade complete: asking the page (completion {g})")); let _ = app.emit_to("main", "chatbox-fade-done", g); }
            if !BOX_ENGAGED.load(Ordering::SeqCst) {
                outside_since = None;
                if inside && BOX_HAS_CONTENT.load(Ordering::SeqCst) {
                    let since = *inside_since.get_or_insert(now);
                    if now.saturating_sub(since) >= HOVER_IN_MS { on_live_box(&app, BOX_SERIAL.load(Ordering::SeqCst), hover_engage); inside_since = None; }
                } else { inside_since = None; }
            } else {
                inside_since = None;
                if !inside && BOX_DRAFT_EMPTY.load(Ordering::SeqCst) && !has_keyboard(&win) {
                    let since = *outside_since.get_or_insert(now);
                    if now.saturating_sub(since) >= HOVER_OUT_MS { on_live_box(&app, BOX_SERIAL.load(Ordering::SeqCst), leave_engaged); outside_since = None; }
                } else { outside_since = None; }
            }
        }
    });
}

/// Whether the pointer is on the box (with the margin, below its fading head), with the pointer and the window's place; None when either cannot be read.
fn pointer_on_box(app: &AppHandle, win: &tauri::WebviewWindow) -> Option<(bool, (i32, i32), PhysicalPosition<i32>, tauri::PhysicalSize<u32>)> {
    let (Some((px, py)), Ok(pos), Ok(size)) = (cursor_pos(), win.outer_position(), win.outer_size()) else { return None };
    let m = (HOVER_MARGIN * scale(app)).round() as i32;
    let inside = px >= pos.x - m && px <= pos.x + size.width as i32 + m && py >= pos.y + (BOX_FADE_HEAD * scale(app)).round() as i32 - m && py <= pos.y + size.height as i32 + m;
    Some((inside, (px, py), pos, size))
}

/// The box matters: the pointer on it, its keyboard, a draft or the pin (what keeps it from fading).
fn box_matters(inside: bool, win: &tauri::WebviewWindow) -> bool {
    inside || has_keyboard(win) || !BOX_DRAFT_EMPTY.load(Ordering::SeqCst) || BOX_PINNED.load(Ordering::SeqCst)
}

/// The page says how tall the stack is: the window takes that height (within a part of the screen) and stays at the bottom right.
#[tauri::command]
pub fn chatbox_fit(app: AppHandle, h: f64, w: u64) {
    if !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; }
    if chat_member() && BOX_COMPOSITION.lock().unwrap().blocks_fit() { return; }
    let s = scale(&app);
    let cap = monitors(&app).first().map(|m| (m.h as f64 * 0.6 / s).round()).unwrap_or(600.0);
    let h = h.clamp(48.0, cap.max(120.0));
    BOX_CUR_H.store(h.round() as u64, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window(BOX_LABEL) {
        let _ = win.set_size(tauri::LogicalSize::new(BOX_W, h));
        let (x, y) = box_position(&app);
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }
    if portrait() { if let Some(pw) = app.get_webview_window(PAWS_LABEL) { let (x, y) = portrait_place(&app); let _ = pw.set_position(PhysicalPosition::new(x, y)); } } // the portrait follows the top of the box
}

/// The stamp of the last report taken from the box's page.
static BOX_STATE_STAMP: Mutex<(u64, u64)> = Mutex::new((0, 0));
/// What the page knows that the pointer watcher needs: whether the field is empty and whether anything is showing.
#[tauri::command]
pub fn chatbox_state(empty: bool, content: bool, w: u64, seq: u64) {
    if !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; } // the late word of an ended window's page (ADR-0203)
    // the order in which two of a page's commands reach the program is not promised: an older report does not undo a newer one
    let mut last = BOX_STATE_STAMP.lock().unwrap();
    if !crate::boxlife::newer(*last, (w, seq)) { return; }
    *last = (w, seq);
    BOX_DRAFT_EMPTY.store(empty, Ordering::SeqCst);
    BOX_HAS_CONTENT.store(content, Ordering::SeqCst);
}

/// The box goes off the screen (the shortcut, the tray, Esc): the only thing besides showing it.
/// The box goes after a fade (ADR-0159: a window never vanishes on the spot): the page fades (its own 0.3 s transition), then the window is hidden, unless
/// it was shown again meanwhile. It stops taking clicks and keys at once.
static BOX_CLOSING: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, Default)]
struct BoxComposition {
    active: bool,
    pending_hide: Option<(u64, u64)>, // a close waiting for the composition: (its hide generation, the newest entry it cancelled)
    generation: u64,      // the box's generation: every showing and every close takes the next one
    latest_close: u64,    // the generation of the latest close of any kind (a loss and a hide at once are closes too)
    since_other: bool,    // since that close: a showing that no entry made (the person's, a message's, a blur's)
    since_entry: u64,     // since that close: the newest entry that showed the box (0: none)
}

impl BoxComposition {
    fn blocks_fit(&self) -> bool { self.pending_hide.is_some() }
    fn blocks_leave(&self) -> bool { self.active }

    fn cancel_hide(&mut self) {
        self.pending_hide = None;
    }

    /// The box is shown by entry `entry` (0: not by an entry). A close waiting for the composition is dropped, unless the showing is the late
    /// effect of an entry that close cancelled.
    fn showing(&mut self, entry: u64) {
        if entry == 0 { self.since_other = true; } else { self.since_entry = self.since_entry.max(entry); }
        if !matches!(self.pending_hide, Some((_, cancelled)) if entry != 0 && entry <= cancelled) { self.cancel_hide(); }
    }

    /// Whether the close (`close_g`, `cancelled`) may still hide the box; the generation the hide is then for. Only the latest close may, and only while nothing
    /// has shown the box since it but late effects of the entries it cancelled.
    fn may_hide(&self, close_g: u64, cancelled: u64) -> Option<u64> {
        (close_g == self.latest_close && !self.since_other && self.since_entry <= cancelled).then_some(self.generation)
    }

    /// A showing by entry `entry` (0: not an entry); its generation.
    fn show(&mut self, entry: u64) -> u64 {
        self.generation += 1;
        self.showing(entry);
        self.generation
    }

    /// The close of a failed invitation's box: only when entry `entry`, and nothing else, has shown it since the latest close. An entry that showed none closes
    /// nothing.
    fn drop_for(&mut self, entry: u64) -> Option<u64> {
        (entry != 0 && self.since_entry == entry && !self.since_other).then(|| self.drop_now())
    }

    /// An explicit close that cancels every entry up to `cancelled`: its generation, and whether it waits for the composition (`may_wait`: the group chat).
    fn close(&mut self, cancelled: u64, may_wait: bool) -> (u64, bool) {
        let g = self.drop_now();
        (g, may_wait && self.defer_hide(g, cancelled))
    }

    /// A close that hides at once (a completed fade, a dropped box): the latest close from here; a close still waiting is over.
    fn drop_now(&mut self) -> u64 {
        self.generation += 1;
        self.latest_close = self.generation;
        self.since_other = false;
        self.since_entry = 0;
        self.pending_hide = None;
        self.generation
    }

    /// The box is lost or destroyed: a close, and the composition is gone with it.
    fn lose(&mut self) {
        self.drop_now();
        self.active = false;
    }

    /// The end of a close's fade: refused (nothing is touched) or the generation the hide is for, with what became of the composition.
    fn last_step(&mut self, close_g: u64, cancelled: u64) -> Option<(u64, CompositionEnd)> {
        let g = self.may_hide(close_g, cancelled)?;
        Some((g, self.on_blur()))
    }

    fn defer_hide(&mut self, generation: u64, cancelled: u64) -> bool {
        if !self.active { return false; }
        self.pending_hide = Some((generation, cancelled));
        true
    }

    fn begin(&mut self) -> bool { !std::mem::replace(&mut self.active, true) }

    fn on_blur(&mut self) -> CompositionEnd {
        let was_active = std::mem::take(&mut self.active);
        match self.pending_hide.take() {
            Some((generation, cancelled)) => CompositionEnd::Close(generation, cancelled),
            None if was_active => CompositionEnd::Settled,
            None => CompositionEnd::Idle,
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum CompositionEnd { Idle, Settled, Close(u64, u64) }

/// ADR-0203: the closed box's destroy timer among everything else that happens to the box, in every order of up to six events, with the real composition state.
#[cfg(test)]
mod prefill_tests {
    use super::*;

    #[test]
    fn a_failed_opening_takes_back_its_own_name_and_no_newer_one() {
        let older = set_prefill("peak".into());
        let newer = set_prefill("peak".into());
        drop_prefill(older);
        assert_eq!(BOX_PREFILL.lock().unwrap().as_deref(), Some("peak"));
        drop_prefill(newer);
        assert_eq!(*BOX_PREFILL.lock().unwrap(), None);
    }
}

#[cfg(test)]
mod named_entry_tests {
    #[test]
    fn the_newest_named_entry_outlives_its_end() {
        let gate = super::EntryGate::new();
        assert_eq!(gate.named(), 0);
        gate.set_now(3);
        gate.set_now(0);
        assert_eq!(gate.named(), 3);
        gate.set_now(1); // a pet page loaded again starts its numbers again
        assert_eq!(gate.named(), 1);
    }
}

#[cfg(test)]
mod old_blur_tests {
    use super::*;

    #[test]
    fn an_old_windows_blur_after_a_retire_and_a_reopen_changes_nothing() {
        BOX_RETIRED.store(1, Ordering::SeqCst);
        BOX_SERIAL.store(2, Ordering::SeqCst);
        let ran = std::cell::Cell::new(0);
        of_live_window(1, || ran.set(ran.get() + 1));
        assert_eq!(ran.get(), 0);
        of_live_window(2, || ran.set(ran.get() + 1));
        assert_eq!(ran.get(), 1, "the new window's own blur still counts");
        BOX_RETIRED.store(2, Ordering::SeqCst);
        of_live_window(2, || ran.set(ran.get() + 1));
        assert_eq!(ran.get(), 1, "its destroy was sent");
        // and the callback does all of its work behind that door
        let src = include_str!("duo.rs").replace("\r\n", "\n");
        let from = src.find("fn make_box(").unwrap();
        let blur = &src[from + src[from..].find("WindowEvent::Focused(false) = e {").unwrap()..];
        let door = blur.find("of_live_window(serial, ||").unwrap();
        for effect in ["finish_box_composition(&app2, &w)", "BOX_BLUR_HID_AT.store"] { assert!(door < blur.find(effect).unwrap(), "{effect}"); }
        BOX_SERIAL.store(0, Ordering::SeqCst);
        BOX_RETIRED.store(0, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod forget_box_page_tests {
    use super::*;

    #[test]
    fn the_next_page_starts_from_the_same_figures_as_the_first() {
        BOX_CUR_H.store(440, Ordering::SeqCst);
        BOX_HAS_CONTENT.store(true, Ordering::SeqCst);
        BOX_FADE_PERMILLE.store(0, Ordering::SeqCst);
        BOX_ENGAGED.store(true, Ordering::SeqCst);
        forget_box_page();
        assert_eq!(BOX_CUR_H.load(Ordering::SeqCst), BOX_START_H);
        assert!(!BOX_HAS_CONTENT.load(Ordering::SeqCst) && !BOX_ENGAGED.load(Ordering::SeqCst) && BOX_DRAFT_EMPTY.load(Ordering::SeqCst));
        assert_eq!(BOX_FADE_PERMILLE.load(Ordering::SeqCst), 1000);
    }
}

#[cfg(test)]
mod box_destroy_order_tests {
    use super::{BoxComposition, CompositionEnd};
    use crate::boxlife::{may_destroy, BoxState, IDLE_MS};

    #[derive(Clone, Copy, Default)]
    struct World {
        comp: BoxComposition,
        window: bool,
        visible: bool,
        session: bool,
        paws: bool,
        entry: bool,
        draft: bool,
        hidden_ms: u64,
        seen: u64, // the generation the hidden time was counted from
        closed_by_person: bool,
    }

    #[derive(Clone, Copy, Debug)]
    enum Ev { Open, Close, Invite, Commit, Leave, Type, Clear, Compose, ComposeEnd, Lost, Wait }
    const ALL: [Ev; 11] = [Ev::Open, Ev::Close, Ev::Invite, Ev::Commit, Ev::Leave, Ev::Type, Ev::Clear, Ev::Compose, Ev::ComposeEnd, Ev::Lost, Ev::Wait];

    fn show(w: &mut World) {
        w.window = true;
        w.comp.show(0);
        w.visible = true;
        w.session = true;
        w.closed_by_person = false;
        w.hidden_ms = 0;
    }

    fn step(w: &mut World, e: Ev, path: &[Ev], destroyed: &mut u64) {
        match e {
            Ev::Open => show(w),
            Ev::Invite => { show(w); w.paws = true; w.entry = true; }
            Ev::Commit => w.entry = false,
            Ev::Leave => w.paws = false,
            Ev::Close if w.window => {
                let (_, deferred) = w.comp.close(0, true);
                (w.session, w.paws, w.entry, w.closed_by_person) = (false, false, false, true);
                if !deferred { w.visible = false; }
            }
            Ev::Type if w.visible => w.draft = true,
            Ev::Clear if w.visible => w.draft = false,
            Ev::Compose if w.visible => { w.comp.begin(); }
            Ev::ComposeEnd => if let CompositionEnd::Close(..) = w.comp.on_blur() { w.visible = false; },
            Ev::Lost if w.window => {
                w.comp.lose();
                (w.window, w.visible, w.session, w.paws, w.entry, w.draft) = (false, false, false, false, false, false);
            }
            Ev::Wait if w.window && !w.visible => {
                if w.seen != w.comp.generation { w.seen = w.comp.generation; w.hidden_ms = 0; }
                w.hidden_ms += IDLE_MS;
                let composing = w.comp.active || w.comp.pending_hide.is_some();
                let ok = may_destroy(BoxState {
                    chat_member: true, visible: w.visible, hidden_ms: w.hidden_ms, session_open: w.session, paws_in: w.paws, entry: w.entry,
                    composing, draft_empty: !w.draft, pinned: false, page_busy: false,
                }).is_ok();
                if ok {
                    assert!(w.closed_by_person && !w.draft && !composing && !w.session && !w.paws && !w.entry, "destroyed too soon after {path:?}");
                    w.comp.lose();
                    w.window = false;
                    *destroyed += 1;
                } else {
                    // nothing speaks for keeping a box the person closed with nothing in it: it must go
                    assert!(!(w.closed_by_person && !w.draft && !composing && !w.session), "kept without a reason after {path:?}");
                }
            }
            _ => {}
        }
    }

    fn walk(w: World, path: &mut Vec<Ev>, depth: usize, destroyed: &mut u64) {
        if depth == 0 { return; }
        for e in ALL {
            path.push(e);
            let mut next = w;
            step(&mut next, e, path, destroyed);
            walk(next, path, depth - 1, destroyed);
            path.pop();
        }
    }

    #[test]
    fn a_failed_entry_closes_only_the_box_it_alone_has_shown() {
        use super::BoxComposition as C;
        let mut c = C::default();
        c.show(3);
        assert!(c.drop_for(3).is_some(), "the control: it closes its own");
        assert!(c.drop_for(3).is_none(), "already closed");
        let mut c = C::default();
        c.show(3);
        c.show(4);
        assert!(c.drop_for(3).is_none(), "a late drop after a newer entry's showing");
        let mut c = C::default();
        c.show(3);
        c.show(0);
        assert!(c.drop_for(3).is_none(), "after the person's or a message's showing");
        let mut c = C::default();
        assert!(c.drop_for(3).is_none(), "an entry that showed none");
        c.show(0);
        assert!(c.drop_for(3).is_none() && c.drop_for(0).is_none());
    }

    #[test]
    fn an_entry_s_count_is_known_only_while_no_newer_one_is_named() {
        let gate = super::EntryGate::new();
        gate.set_now(7);
        assert_eq!(gate.count_of(7), Some(1));
        gate.set_now(0);
        assert_eq!(gate.count_of(7), Some(1), "over, and still the newest named");
        gate.set_now(8);
        assert_eq!((gate.count_of(7), gate.count_of(8)), (None, Some(2)));
    }

    #[test]
    fn a_closed_box_is_destroyed_only_with_nothing_to_lose_in_any_order() {
        let mut destroyed = 0;
        walk(World::default(), &mut Vec::new(), 6, &mut destroyed);
        assert!(destroyed > 1000, "the orders reach the destroy: {destroyed}");
    }
}

#[cfg(test)]
mod box_composition_tests {
    use super::{BoxComposition, CompositionEnd};

    #[test]
    fn explicit_close_waits_for_composition_and_releases_the_latest_hide_once() {
        let mut state = BoxComposition::default();
        assert!(!state.defer_hide(1, 2));
        state.begin();
        assert!(state.defer_hide(3, 4));
        assert!(state.defer_hide(5, 6));
        state.begin();
        assert_eq!(state.on_blur(), CompositionEnd::Close(5, 6));
        assert_eq!(state.on_blur(), CompositionEnd::Idle);
        assert!(!state.defer_hide(7, 8));
    }

    #[test]
    fn native_blur_releases_a_close_even_without_a_webview_compositionend() {
        let mut state = BoxComposition::default();
        assert!(!state.blocks_leave());
        assert!(!state.blocks_fit());
        state.begin();
        assert!(state.blocks_leave());
        assert!(!state.blocks_fit());
        assert!(state.defer_hide(9, 10));
        assert!(state.blocks_fit());

        assert_eq!(state.on_blur(), CompositionEnd::Close(9, 10));
        assert!(!state.blocks_leave());
        assert!(!state.blocks_fit());
        assert_eq!(state.on_blur(), CompositionEnd::Idle);
    }

    #[test]
    fn reopening_discards_a_previous_close_without_ending_a_live_composition() {
        let mut state = BoxComposition::default();
        state.begin();
        assert!(state.defer_hide(9, 10));
        state.cancel_hide();
        assert!(state.blocks_leave());
        assert!(!state.blocks_fit());
        assert_eq!(state.on_blur(), CompositionEnd::Settled);
    }

    #[test]
    fn blur_before_close_clears_composition_and_the_later_close_does_not_wait() {
        let mut state = BoxComposition::default();
        state.begin();
        assert_eq!(state.on_blur(), CompositionEnd::Settled);
        assert!(!state.defer_hide(9, 10));
        assert_eq!(state.on_blur(), CompositionEnd::Idle);
    }

    /// Codex on #29, over every order rather than chosen ones. The rule, written apart from the code: the box is hidden by a close if and only if that is the latest close and nothing but late effects of entries it
    /// cancelled has shown the box since. An old close takes nothing with it: no composition and no waiting close of anything newer.
    #[derive(Clone, Default)]
    struct Model {
        closes: Vec<u64>,        // per close, the newest entry it cancelled
        shown_since: Vec<u64>,   // who showed the box since the latest close (0: no entry)
        composing: bool,
        waiting: Option<usize>,  // the close waiting for the composition, by its place in `closes`
        entries: u64,
    }

    #[derive(Clone, Default)]
    struct Run {
        real: BoxComposition,
        model: Model,
        workers: Vec<(u64, u64, usize)>, // (generation, cancelled, model's close) of every fade under way
        gens: Vec<u64>,
    }

    const EVENTS: [&str; 12] = ["new entry", "late effect of the newest cancelled entry", "late effect of the oldest entry", "reopening", "composition begins",
        "close", "close while composing", "blur", "box lost", "hide at once", "newest worker ends", "oldest worker ends"];

    impl Run {
        fn show(&mut self, entry: u64) {
            self.real.show(entry);
            let m = &mut self.model;
            if let Some(k) = m.waiting { if !(entry != 0 && entry <= m.closes[k]) { m.waiting = None; } }
            m.shown_since.push(entry);
        }
        fn close(&mut self) {
            let cancelled = self.model.entries;
            let (g, deferred) = self.real.close(cancelled, true);
            let m = &mut self.model;
            m.closes.push(cancelled);
            m.shown_since.clear();
            let k = m.closes.len() - 1;
            self.gens.push(g);
            assert_eq!(deferred, m.composing, "a close waits exactly for a composition");
            if m.composing { m.waiting = Some(k); } else { m.waiting = None; self.workers.push((g, cancelled, k)); }
        }
        fn may(&self, k: usize) -> bool {
            let m = &self.model;
            k + 1 == m.closes.len() && m.shown_since.iter().all(|&e| e != 0 && e <= m.closes[k])
        }
        /// False when the event cannot happen here.
        fn step(&mut self, event: usize) -> bool {
            let cancelled_so_far = self.model.closes.last().copied().unwrap_or(0);
            match event {
                0 => { self.model.entries += 1; let e = self.model.entries; self.show(e); }
                1 => { if cancelled_so_far == 0 { return false; } self.show(cancelled_so_far); }
                2 => { if cancelled_so_far < 2 { return false; } self.show(1); }
                3 => self.show(0),
                4 => { self.real.begin(); self.model.composing = true; }
                5 => self.close(),
                6 => { self.real.begin(); self.model.composing = true; self.close(); }
                7 => {
                    let released = self.real.on_blur();
                    self.model.composing = false;
                    match self.model.waiting.take() {
                        Some(k) => { assert_eq!(released, CompositionEnd::Close(self.gens[k], self.model.closes[k])); self.workers.push((self.gens[k], self.model.closes[k], k)); }
                        None => assert!(!matches!(released, CompositionEnd::Close(..)), "a blur releases only a waiting close"),
                    }
                }
                8 | 9 => {
                    let g = if event == 8 { self.real.lose(); 0 } else { let g = self.real.drop_now(); self.real.on_blur(); g };
                    let m = &mut self.model;
                    m.closes.push(m.entries);
                    m.shown_since.clear();
                    m.composing = false;
                    m.waiting = None;
                    self.gens.push(g);
                }
                10 | 11 => {
                    if self.workers.is_empty() { return false; }
                    let (g, cancelled, k) = if event == 10 { self.workers.pop().unwrap() } else { self.workers.remove(0) };
                    let may = self.may(k);
                    assert_eq!(self.real.may_hide(g, cancelled).is_some(), may, "the judgement");
                    assert_eq!(self.real.last_step(g, cancelled).is_some(), may, "the hide");
                    if may { self.model.composing = false; self.model.waiting = None; }
                }
                _ => unreachable!(),
            }
            // nothing is consumed that the rule does not consume
            assert_eq!(self.real.blocks_leave(), self.model.composing, "the composition");
            assert_eq!(self.real.pending_hide.map(|p| p.0), self.model.waiting.map(|k| self.gens[k]), "the waiting close");
            true
        }
    }

    fn all_orders(run: &Run, left: usize, path: &mut Vec<usize>, count: &mut u64) {
        if left == 0 { return; }
        for event in 0..EVENTS.len() {
            let mut next = run.clone();
            path.push(event);
            match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| next.step(event))) {
                Ok(true) => { *count += 1; all_orders(&next, left - 1, path, count); }
                Ok(false) => {}
                Err(panic) => {
                    eprintln!("the order: {:?}", path.iter().map(|&e| EVENTS[e]).collect::<Vec<_>>());
                    std::panic::resume_unwind(panic);
                }
            }
            path.pop();
        }
    }

    #[test]
    fn every_order_of_up_to_six_events_agrees_with_the_rule() {
        let mut count = 0;
        all_orders(&Run::default(), 6, &mut Vec::new(), &mut count);
        println!("orders checked: {count}");
        assert_eq!(count, 448_190, "every order that can happen, up to six events");
    }

    #[test]
    fn a_showing_knows_the_entry_that_made_it_and_a_close_cancels_every_entry_named_so_far() {
        let gate = super::EntryGate::new();
        gate.set(7);
        gate.set(8);
        gate.set(8);
        let mut inside = 0;
        assert!(gate.guarded(8, false, || inside = super::EFFECT_ENTRY.with(|e| e.get())));
        assert_eq!((inside, super::EFFECT_ENTRY.with(|e| e.get())), (2, 0));
        gate.set_now(0);
        assert_eq!(gate.highest(), 2);
        gate.set(1); // the page loaded again: its numbers start over, this entry is still a new one
        assert!(gate.highest() > 2);
    }

    #[test]
    fn native_close_fit_blur_and_reopen_use_the_composition_guards() {
        let src = include_str!("duo.rs");
        let body = |name: &str| {
            let declaration = src.find(&format!("\n{name}")).or_else(|| src.find(&format!("\npub {name}"))).unwrap();
            let start = &src[declaration..];
            &start[..start.find("\n}").unwrap()]
        };
        assert!(body("fn hide_box_soft(").contains(".close(cancelled, may_wait)"));
        assert!(body("fn hide_box_soft(").contains("if !deferred { start_box_hide("));
        assert!(body("fn start_box_hide(").contains("run_on_main_thread(") && body("fn finish_close(").contains("close_takes_effect(app, close_g, cancelled, true)"));
        assert!(body("fn chatbox_fit(").contains(".blocks_fit() { return; }"));
        assert!(body("fn leave_engaged(").contains(".blocks_leave() { return; }"));
        assert!(body("fn make_box(").contains("finish_box_composition(&app2, &w) { return; }"));
        assert!(body("fn make_box(").contains("box_lost(&app2);"));
        assert!(body("fn box_lost(").contains("reset_box_composition();"));
        assert!(body("fn hide_box_soft(").contains("end_box_session(app);"));
        assert!(!body("fn start_box_hide(").contains("end_box_session("));
        assert!(body("fn show_box(").contains("keep_box(app);") && body("fn keep_box(").contains("cancel_box_hide(app);"));
        assert!(body("fn show_ambient(").contains("keep_box(app);"));
        assert!(body("fn cancel_box_hide(").contains("composition.show(EFFECT_ENTRY"));
        assert!(body("fn hide_box(").contains("reset_box_page(win.app_handle(), g)") && !body("fn hide_box(").contains("BOX_COMPOSITION.lock().unwrap().drop_now"));
        assert!(!body("fn finish_box_composition(").contains("chatbox-reset"));
        assert!(!body("fn start_box_hide(").contains("effects()"));
        assert!(body("fn cancel_box_hide(").contains("\"chatbox-shown\", g"));
    }
}

static BOX_COMPOSITION: Mutex<BoxComposition> = Mutex::new(BoxComposition { active: false, pending_hide: None, generation: 0, latest_close: 0, since_other: false, since_entry: 0 });

fn cancel_box_hide(app: &AppHandle) {
    let mut composition = BOX_COMPOSITION.lock().unwrap();
    let g = composition.show(EFFECT_ENTRY.with(|e| e.get()));
    BOX_CLOSING.store(false, Ordering::SeqCst);
    let _ = app.emit_to(BOX_LABEL, "chatbox-shown", g); // the box's generation: a reset of an earlier close is ignored by the page
}

/// Judge a close against what has shown the box since, and if it still holds, reset the box's page for it: both under the composition's lock, so that a showing is
/// either wholly before (the close is judged against it) or wholly after (its newer generation follows the reset). The reset goes once per generation.
/// `last`: the end of the fade, where the native composition, the engagement and the session are given up under the same lock.
fn close_takes_effect(app: &AppHandle, close_g: u64, cancelled: u64, last: bool) -> Option<u64> {
    let mut composition = BOX_COMPOSITION.lock().unwrap();
    let (g, end) = if last { composition.last_step(close_g, cancelled)? } else { (composition.may_hide(close_g, cancelled)?, CompositionEnd::Idle) };
    reset_box_page(app, g);
    BOX_CLOSING.store(!last, Ordering::SeqCst);
    if last {
        if end != CompositionEnd::Idle { let _ = app.emit_to("main", "chatbox-composing", false); }
        BOX_ENGAGED.store(false, Ordering::SeqCst);
        if g != close_g && chat_member() { box_session(app, false); } // the late effect of a cancelled entry had opened it again
    }
    Some(g)
}

/// The end of a close's fade. Runs on the main thread: a showing from another thread either was recorded before the judgement (refused) or its window calls
/// wait for this and land after the hide.
fn finish_close(app: &AppHandle, win: &tauri::WebviewWindow, close_g: u64, cancelled: u64) {
    if close_takes_effect(app, close_g, cancelled, true).is_none() { return; } // shown again during the fade
    hide_window_of_box(win);
    emit_fade(app, 1000); // ready to be seen whole the next time it shows
}

/// The box page drops a composition the typing program never ended. `g` is the caller's own generation, never read here.
fn reset_box_page(app: &AppHandle, g: u64) {
    static LAST: AtomicU64 = AtomicU64::new(u64::MAX);
    if LAST.swap(g, Ordering::SeqCst) != g { let _ = app.emit_to(BOX_LABEL, "chatbox-reset", g); }
}

/// The generation of a hide made at once (a completed fade, a dropped or lost box): a close of its own.
fn next_close_gen() -> u64 {
    BOX_COMPOSITION.lock().unwrap().drop_now()
}

/// A window starts with no composition, and the pet page is told when one was open: a start can be heard from a window as it ends.
fn drop_composition(app: &AppHandle) {
    let was = BOX_COMPOSITION.lock().unwrap().active;
    reset_box_composition();
    if was { let _ = app.emit_to("main", "chatbox-composing", false); }
}

fn reset_box_composition() {
    BOX_COMPOSITION.lock().unwrap().lose();
}

fn finish_box_composition(app: &AppHandle, win: &tauri::WebviewWindow) -> bool {
    let end = BOX_COMPOSITION.lock().unwrap().on_blur();
    if end != CompositionEnd::Idle { let _ = app.emit_to("main", "chatbox-composing", false); }
    if let CompositionEnd::Close(generation, cancelled) = end {
        start_box_hide(app, win, generation, cancelled);
        return true;
    }
    false
}

#[tauri::command]
pub fn chatbox_composition(app: AppHandle, window: tauri::WebviewWindow, active: bool, w: u64) {
    if window.label() != BOX_LABEL || !chat_member() || !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; }
    if !active {
        finish_box_composition(&app, &window);
        return;
    }
    // Ignore a start report delivered after the native window has already blurred.
    if !has_keyboard(&window) { return; }
    let changed = BOX_COMPOSITION.lock().unwrap().begin();
    if changed { let _ = app.emit_to("main", "chatbox-composing", true); }
}

fn hide_box_soft(app: &AppHandle, win: &tauri::WebviewWindow) {
    // an explicit close ends the native side of an entry at once (no worker checks in after this); a worker already inside its show or focus finishes, and the
    // hide below waits for it and then hides even if that worker's show called the fade off: the close wins. A later entry or reopening is not undone.
    let cancelled = ENTRY.highest();
    fade_reset(); // a completed fade still asked about is void: the close is the end (row 30b: no second end)
    ENTRY.set_now(0);
    let _ = app.emit_to("main", "chatbox-closed", ()); // T2a (note 3): an explicit close ends an entry in progress at this instant, even while the box still fades
    let may_wait = chat_member();
    let (g, deferred) = BOX_COMPOSITION.lock().unwrap().close(cancelled, may_wait);
    if !deferred { start_box_hide(app, win, g, cancelled); }
    end_box_session(app); // ADR-0200: close the session immediately, including during composition
}

fn start_box_hide(app: &AppHandle, win: &tauri::WebviewWindow, g: u64, cancelled: u64) {
    if close_takes_effect(app, g, cancelled, false).is_none() { return; } // from here the box fades, also for a close decided by a blur with no end of the composition
    BOX_ENGAGED.store(false, Ordering::SeqCst);
    let _ = win.set_ignore_cursor_events(true);
    emit_fade(app, 0);
    let (app, win) = (app.clone(), win.clone());
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(320));
        ENTRY.wait_idle();
        let a = app.clone();
        let _ = app.run_on_main_thread(move || finish_close(&a, &win, g, cancelled));
    });
}

fn hide_box(win: &tauri::WebviewWindow, g: u64) {
    if chat_member() {
        let end = BOX_COMPOSITION.lock().unwrap().on_blur();
        if end != CompositionEnd::Idle { let _ = win.app_handle().emit_to("main", "chatbox-composing", false); }
    }
    BOX_ENGAGED.store(false, Ordering::SeqCst);
    reset_box_page(win.app_handle(), g); // a real hide: the page drops a composition left open
    hide_window_of_box(win);
}

/// The system's part of a hide, and the keyboard back to where it was.
fn hide_window_of_box(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    let had_keyboard = has_keyboard(win);
    crate::platform::hide_window(win); // the system call: the ambient box is shown by one too (ADR-0158, the same trap as Peak's window)
    // the keyboard goes back to the program the person was in. Left alone, a hidden box could stay the foreground window: the keys typed next went nowhere,
    // and the box, "having the keyboard", never faded (#17 check: the visit never ended)
    #[cfg(windows)]
    if had_keyboard {
        use windows_sys::Win32::UI::WindowsAndMessaging::{IsWindow, IsWindowVisible, SetForegroundWindow};
        let prev = PREV_FRONT.swap(0, Ordering::SeqCst);
        if prev != 0 { unsafe { if IsWindow(prev as _) != 0 && IsWindowVisible(prev as _) != 0 { SetForegroundWindow(prev as _); } } }
    }
}
static PREV_FRONT: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

/// T3a test aid (`boxleave:<hwnd>`, the developer command file, experiment only): a person leaving the box for another program, without a key or a click.
/// The harness opens a small window of its own in another process (window class `StreakboomLeaveStandIn`) and passes its handle; the box, which has the
/// foreground and so may give it, gives it to that window, and the box's own blur event runs the native path. Any other window is refused, so only the test's
/// stand-in is ever activated. The result is logged as yes or no, never a title.
const STANDIN_CLASS: &str = "StreakboomLeaveStandIn";
fn leave_to_standin(app: &AppHandle, arg: &str) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::{
            System::Threading::GetCurrentProcessId,
            UI::WindowsAndMessaging::{GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId, IsWindow, IsWindowVisible, SetForegroundWindow},
        };
        let yn = |b: bool| if b { "yes" } else { "no" };
        let Ok(n) = arg.trim().parse::<isize>() else { log(app, "boxleave: refused, not a window handle"); return };
        let h = n as windows_sys::Win32::Foundation::HWND;
        // SAFETY: plain calls with a window handle and a buffer of ours; a handle that is not a window makes them fail, which is checked
        let standin = unsafe {
            let mut buf = [0u16; 64];
            let len = GetClassNameW(h, buf.as_mut_ptr(), buf.len() as i32);
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, &mut pid);
            IsWindow(h) != 0 && IsWindowVisible(h) != 0 && len > 0 && String::from_utf16_lossy(&buf[..len as usize]) == STANDIN_CLASS
                && pid != 0 && pid != GetCurrentProcessId()
        };
        if !standin { log(app, "boxleave: refused, not the test's stand-in window"); return; }
        let Some(win) = app.get_webview_window(BOX_LABEL) else { log(app, "boxleave: no box"); return };
        let had = has_keyboard(&win);
        unsafe { SetForegroundWindow(h); }
        let mut took = false;
        for _ in 0..50 {
            if unsafe { GetForegroundWindow() } == h { took = true; break; }
            std::thread::sleep(Duration::from_millis(20));
        }
        std::thread::sleep(Duration::from_millis(300)); // the box's blur event runs on the main thread
        log(app, &format!("boxleave: the box had the keyboard before: {}; the stand-in took the foreground: {}; the box has the keyboard now: {}",
            yn(had), yn(took), yn(has_keyboard(&win))));
    }
    #[cfg(not(windows))]
    { let _ = (app, arg); }
}

/// The box loses the keyboard or the pointer has left it: it looks the same, lets the mouse through (pinned, the default), or goes off the screen (not pinned).
/// If it is still the window in front, it is shown again without the focus so that the keyboard goes back to the program the person was in.
fn leave_engaged(app: &AppHandle, win: &tauri::WebviewWindow) {
    // reached through `on_live_box` only

    // A tray press can also blur the box. Do not move it or replace a deferred close while the IME owns the field.
    if chat_member() && BOX_COMPOSITION.lock().unwrap().blocks_leave() { return; }
    log(app, "leave_engaged");
    let front = has_keyboard(win);
    if front { crate::platform::hide_window(win); }
    show_ambient(app, win);
}

/// ADR-0203: every showing or building of the box goes through this lock, and so does the idle destroy, so that a showing never lands on a window that is on its
/// way out: it waits for the destroy and then builds. Never taken on the main thread (the destroy waits for the event loop).
static BOX_LOCK: Mutex<()> = Mutex::new(());
/// `None` (nothing shown, said in the log) when a destroy that was sent has still not finished after the bound: a showing must never land on that window.
fn with_box<R>(app: &AppHandle, f: impl FnOnce(Option<tauri::WebviewWindow>) -> R) -> Option<R> {
    let _l = BOX_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let dying = || crate::boxlife::slot(app.get_webview_window(BOX_LABEL).is_some(), BOX_RETIRED.load(Ordering::SeqCst), BOX_SERIAL.load(Ordering::SeqCst)) == crate::boxlife::Slot::Dying;
    let end = Instant::now() + BOX_GONE_BOUND;
    while dying() && Instant::now() < end { std::thread::sleep(Duration::from_millis(20)); }
    if dying() { log(app, "box not shown: its destroy has not finished"); return None; }
    Some(f(app.get_webview_window(BOX_LABEL)))
}
const BOX_GONE_BOUND: Duration = Duration::from_secs(5);
/// The number of the retired window whose end the pet page has been told (`chatbox-retired`): the destroy waits for it, so that the word of the old page reaches
/// the pet page before a new one can exist.
static BOX_RETIRE_TOLD: AtomicU64 = AtomicU64::new(0);
/// Which window of the box this is (each build takes the next number), and the one the program itself destroyed: its end is not a loss.
static BOX_SERIAL: AtomicU64 = AtomicU64::new(0);
static BOX_RETIRED: AtomicU64 = AtomicU64::new(0);
/// ADR-0203: the question to the pet page at the moment of a destroy (its number) and the page's answer. No answer, or another number's, keeps the box.
static IDLE_ASK: AtomicU64 = AtomicU64::new(0);
static IDLE_ANSWER: Mutex<(u64, u64, bool)> = Mutex::new((0, 0, false));
const IDLE_ANSWER_BOUND: Duration = Duration::from_secs(1);
const NO_ANSWER: &str = "no answer from the pet page";
#[tauri::command]
pub fn chatbox_idle_answer(ask: u64, win: u64, ok: bool) { *IDLE_ANSWER.lock().unwrap() = (ask, win, ok); }
/// `Some`: what the page answered to question `ask` within the bound. Not on the main thread.
fn ask_idle(app: &AppHandle, ask: u64, window: u64) -> Option<bool> {
    let _ = app.emit_to("main", "chatbox-idle-ask", serde_json::json!({ "ask": ask, "win": window }));
    let end = Instant::now() + IDLE_ANSWER_BOUND;
    while Instant::now() < end {
        let answer = *IDLE_ANSWER.lock().unwrap();
        if let Some(ok) = crate::boxlife::answer_for(answer, ask, window) { return Some(ok); }
        std::thread::sleep(Duration::from_millis(20));
    }
    None
}

/// The conditions the program itself knows, read now; `page_busy` is the page's own answer.
fn box_state(app: &AppHandle, win: &tauri::WebviewWindow, seen: u64, hidden_ms: u64, page_busy: bool) -> Result<(), &'static str> {
    let composing = { let c = BOX_COMPOSITION.lock().unwrap(); if c.generation != seen { return Err("shown or closed since"); } c.active || c.pending_hide.is_some() };
    crate::boxlife::may_destroy(crate::boxlife::BoxState {
        chat_member: chat_member(),
        visible: win.is_visible().unwrap_or(true),
        hidden_ms,
        session_open: BOX_OPEN.load(Ordering::SeqCst),
        paws_in: paws_in(app),
        entry: ENTRY.current() != 0,
        composing,
        draft_empty: BOX_DRAFT_EMPTY.load(Ordering::SeqCst),
        page_busy,
        pinned: BOX_PINNED.load(Ordering::SeqCst),
    })
}

/// TEST AID (developer command `boxgap`, duo experiment only): the idle destroy of a closed box is run now, without its 45 s, with the event loop held so that the
/// moment is certain, and a showing is asked for while the window is still recorded. Each step is logged; what cannot be exercised is said as such.
fn box_gap(app: &AppHandle) {
    let say = |l: &str| log(app, &format!("boxgap: {l}"));
    let Some(old) = app.get_webview_window(BOX_LABEL) else { return say("skipped: no box window") };
    if old.is_visible().unwrap_or(true) { return say("skipped: the box is showing"); }
    let old_handle = crate::platform::own_handle(&old).unwrap_or(0);
    drop(old);
    let app2 = app.clone();
    let seen = BOX_COMPOSITION.lock().unwrap().generation;
    let (held, is_held) = std::sync::mpsc::channel();
    let destroyer = std::thread::spawn(move || {
        let app3 = app2.clone();
        destroy_idle_box(&app2, seen, crate::boxlife::IDLE_MS, move || {
            let _ = app3.run_on_main_thread(|| std::thread::sleep(Duration::from_millis(800)));
            let _ = held.send(());
        })
    });
    if is_held.recv_timeout(Duration::from_secs(3)).is_ok() { std::thread::sleep(Duration::from_millis(200)); } // the destroy is posted and waits for the event loop
    say(&format!("showing asked, the old window still recorded: {}", if app.get_webview_window(BOX_LABEL).is_some() { "yes" } else { "no" }));
    open_box_now(app);
    if let Err(why) = destroyer.join().unwrap_or(Err("the destroyer failed")) { say(&format!("rejected: {why}")); }
    let new_handle = app.get_webview_window(BOX_LABEL).and_then(|w| crate::platform::own_handle(&w)).unwrap_or(0);
    say(&format!("done: a new window: {}", if new_handle != 0 && new_handle != old_handle { "yes" } else { "no" }));
}

/// ADR-0203: what the program remembers of the box's page goes back to its start values with the page, so that the next one is not placed, engaged or faded by the
/// old one's figures.
fn forget_box_page() {
    fade_reset();
    BOX_FADE_PERMILLE.store(1000, Ordering::SeqCst);
    BOX_ENGAGED.store(false, Ordering::SeqCst);
    BOX_CUR_H.store(BOX_START_H, Ordering::SeqCst);
    BOX_HAS_CONTENT.store(false, Ordering::SeqCst);
    BOX_DRAFT_EMPTY.store(true, Ordering::SeqCst);
    BOX_CLOSING.store(false, Ordering::SeqCst);
}

/// ADR-0203: the box has been hidden for `hidden_ms` with nothing showing it since generation `seen`: destroy its window if nothing speaks for keeping it. The
/// program's conditions and then the pet page's answer are read under the lock, at the moment of the destroy; a showing asked meanwhile waits and builds a new
/// window. `before` runs between the answer and the destroy (the test aid). Returns the reason when it is kept.
fn destroy_idle_box(app: &AppHandle, seen: u64, hidden_ms: u64, before: impl FnOnce()) -> Result<(), &'static str> {
    with_box(app, |win| {
        let Some(win) = win else { return Ok(()) };
        box_state(app, &win, seen, hidden_ms, false)?;
        let serial = BOX_SERIAL.load(Ordering::SeqCst);
        let ask = IDLE_ASK.fetch_add(1, Ordering::SeqCst) + 1; // never starts again in a process, also when the pet page is loaded again
        let answer = ask_idle(app, ask, serial);
        // the outcome the page is waiting for after a yes: "kept" lifts its fence, the window's end ("chatbox-retired") is the other. The question and "kept"
        // leave from this one thread (the watcher; the developer command `boxgap` is the one other caller), so the pet page hears them in this order
        let kept = |why: &'static str| { let _ = app.emit_to("main", "chatbox-idle-kept", serde_json::json!({ "ask": ask, "win": serial })); Err(why) };
        match answer {
            None => return kept(NO_ANSWER),
            Some(ok) => if let Err(why) = box_state(app, &win, seen, hidden_ms, !ok) { return kept(why); }
        }
        before();
        BOX_RETIRED.store(serial, Ordering::SeqCst);
        if win.destroy().is_err() { BOX_RETIRED.store(0, Ordering::SeqCst); return kept("the destroy was refused"); }
        drop(win);
        let end = Instant::now() + BOX_GONE_BOUND;
        while (app.get_webview_window(BOX_LABEL).is_some() || BOX_RETIRE_TOLD.load(Ordering::SeqCst) != serial) && Instant::now() < end { std::thread::sleep(Duration::from_millis(20)); }
        log(app, &if app.get_webview_window(BOX_LABEL).is_none() { format!("box destroyed after 45 s hidden (window {serial})") } else { format!("box destroy sent, the window is still recorded (window {serial})") });
        Ok(())
    })
    .unwrap_or(Err("its destroy has not finished"))
}

/// ADR-0203: a showing that is not asked through `with_box` (the pointer resting on the box, the box losing the keyboard) runs only on the window it was meant for
/// and never beside a destroy. It never waits on the event loop: with the lock held it is handed to a worker, which looks again at the window's number.
fn on_live_box(app: &AppHandle, window: u64, effect: fn(&AppHandle, &tauri::WebviewWindow)) {
    let generation = || BOX_COMPOSITION.lock().unwrap().generation;
    let said = generation();
    // under the lock, everything is looked at again: the caller's own look was before any wait for it
    let run = move |app: &AppHandle| {
        let same = crate::boxlife::still_that_window(window, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst));
        let Some(w) = app.get_webview_window(BOX_LABEL) else { return };
        let now = BOX_COMPOSITION.lock().unwrap().generation;
        if crate::boxlife::still_stands(same, w.is_visible().unwrap_or(false), BOX_CLOSING.load(Ordering::SeqCst), said, now) { effect(app, &w); }
    };
    match BOX_LOCK.try_lock() {
        Ok(_l) => run(app),
        Err(std::sync::TryLockError::Poisoned(e)) => { let _l = e.into_inner(); run(app) }
        Err(std::sync::TryLockError::WouldBlock) => {
            let app = app.clone();
            std::thread::spawn(move || {
                let _l = BOX_LOCK.lock().unwrap_or_else(|e| e.into_inner());
                run(&app);
            });
        }
    }
}

/// Run `effects` only if the window numbered `window` is the last built and its destroy was not sent (ADR-0203). Numbers only: no lock on the event loop.
fn of_live_window(window: u64, effects: impl FnOnce()) {
    if crate::boxlife::still_that_window(window, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { effects(); }
}

/// Make the window of the box (hidden), set its blur rule, and show it (`engaged`: for the person to write in; else as the ambient log). Called when it does not
/// exist yet, under the box's lock: this is the one place that builds it.
fn make_box(app: &AppHandle, engaged: bool) {
    // the number and the start values are set before the build: the new page's first reports may arrive before it returns (builds only under the box's lock)
    let serial = BOX_SERIAL.load(Ordering::SeqCst) + 1;
    BOX_SERIAL.store(serial, Ordering::SeqCst);
    forget_box_page(); // also when the old window's end has not arrived yet
    if chat_member() { drop_composition(app); } // a word the old window's page began composing, heard as it was ending, does not hold the new one
    let app_load = app.clone();
    let loads = AtomicU64::new(0);
    let built = WebviewWindowBuilder::new(app, BOX_LABEL, WebviewUrl::App(format!("chatbox?w={serial}").into()))
        .on_page_load(move |_, p| {
            // only the box's own address counts (not a blank page before the first navigation)
            if !matches!(p.event(), tauri::webview::PageLoadEvent::Started) || !crate::boxlife::is_box_page(p.url().path()) { return; }
            if loads.fetch_add(1, Ordering::SeqCst) == 0 { log(&app_load, &format!("box page loaded (window {serial})")); } else { box_reloaded(&app_load, serial); }
        })
        .title("Streakboom chat")
        .inner_size(BOX_W, BOX_H)
        .decorations(false).transparent(true).always_on_top(true).skip_taskbar(true).resizable(false).shadow(false)
        .visible(false)
        .focused(engaged) // made by a message that arrives (the faded log), it must not take the keyboard: it then "had the keyboard" and never faded (#17 check)
        .additional_browser_args(BROWSER_ARGS)
        .build();
    let Ok(win) = built else { BOX_SERIAL.store(serial - 1, Ordering::SeqCst); return }; // no window carries that number; the figures stay at their start values
    log(app, &format!("box built (window {serial})"));
    static WATCHER: std::sync::Once = std::sync::Once::new();
    WATCHER.call_once(|| spawn_hover(app.clone()));
    let app2 = app.clone();
    win.on_window_event(move |e| {
        if let tauri::WindowEvent::Destroyed = e {
            // ADR-0203: the program's own idle destroy of a closed box is not a loss: the page only forgets that page. The end of an older window than the last
            // built clears nothing
            let end = crate::boxlife::end_of(serial, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst));
            if end.retired {
                if end.clear { forget_box_page(); }
                let _ = app2.emit_to("main", "chatbox-retired", serde_json::json!({ "win": serial }));
                BOX_RETIRE_TOLD.store(serial, Ordering::SeqCst);
                return;
            }
            // "lost" and "retired" both leave from here, the window's own callback on the main thread, so the pet page hears them in this order
            let _ = app2.emit_to("main", "chatbox-lost", serde_json::json!({ "win": serial, "late": !end.clear, "entry": ENTRY.named() }));
            if end.clear { box_lost(&app2); } else { log(&app2, &format!("box lost: the late end of window {serial}, nothing cleared")); }
            return;
        }
        if let tauri::WindowEvent::Focused(false) = e {
            // an old window's blur touches nothing: not the composition, not the blur's time, no other window
            of_live_window(serial, || {
                if chat_member() {
                    if let Some(w) = app2.get_webview_window(BOX_LABEL) {
                        // The native blur also settles a composition when WebView2 never sends compositionend.
                        // A released close owns the fade, so the blur must not reopen it as an ambient box.
                        if finish_box_composition(&app2, &w) { return; }
                    }
                }
                let recently = now_ms().saturating_sub(BOX_SHOWN_AT.load(Ordering::SeqCst)) < BLUR_GRACE_MS;
                if BOX_ENGAGED.load(Ordering::SeqCst) && !recently {
                    if let Some(w) = app2.get_webview_window(BOX_LABEL) {
                        if w.is_visible().unwrap_or(false) { BOX_BLUR_HID_AT.store(now_ms(), Ordering::SeqCst); on_live_box(&app2, serial, leave_engaged); }
                    }
                }
            });
        }
    });
    if engaged { show_box(app, &win); } else { show_ambient(app, &win); }
}

/// A double click on Peak or Paws (ADR-0145): the box is shown if it was not, takes the keyboard, and the pet that was clicked is kept for the page,
/// which writes `@Name ` in the field when both are out. The pet is kept here because the page may not exist yet when the box is made.
#[tauri::command]
pub fn duo_open_box(app: AppHandle, pet: String) {
    log(&app, &format!("open_box pet={pet} exists={}", app.get_webview_window(BOX_LABEL).is_some()));
    let press = set_prefill(pet);
    std::thread::spawn(move || {
        dismiss_tray_flyout();
        let opened = with_box(&app, |w| match w {
            Some(win) => show_box(&app, &win), // also when it is showing: it takes the keyboard and the page reads the pet
            None => make_box(&app, true),
        });
        if opened.is_none() { drop_prefill(press); } // nothing opened: no later opening writes this pet's name
    });
}

/// A message arrived (the main page asks) or is still alive: the ambient log is shown if the box is not showing. Never takes the focus, never leaves engaged.
#[tauri::command]
pub fn duo_box_ambient(app: AppHandle) {
    // on a thread of its own: making a window from a synchronous command takes the main thread that has to run it, and the program hangs (found when a message
    // arrived before the box had ever been made: nothing answered any more)
    std::thread::spawn(move || {
        let show = || {
            with_box(&app, |w| match w {
                Some(win) => { fade_reset(); emit_fade(&app, 1000); if !win.is_visible().unwrap_or(false) { show_ambient(&app, &win); } } // a new message: the box matters again
                None => make_box(&app, false),
            });
        };
        // a row that arrives while an entry is in progress is that entry's: a box it brings up goes with the entry if it fails
        if !ENTRY.guarded(ENTRY.current(), false, show) { show(); }
    });
}

/// Whether the chat box is on the screen (engaged or as the faded log): the page says a pet's line in a bubble only when it is not (ADR-0161).
#[tauri::command]
pub fn chatbox_showing(app: AppHandle) -> bool { app.get_webview_window(BOX_LABEL).is_some_and(|w| w.is_visible().unwrap_or(false)) }

/// Whether the box is engaged now (the page asks when it starts; it is also told by `chatbox-mode`).
#[tauri::command]
pub fn chatbox_mode() -> bool { BOX_ENGAGED.load(Ordering::SeqCst) }

/// The page of the box takes the pet that was double clicked (once).
#[tauri::command]
pub fn chatbox_take_prefill(w: u64) -> Option<String> { if !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return None; } BOX_PREFILL.lock().unwrap().take() }

static BOX_PREFILL: Mutex<Option<String>> = Mutex::new(None);
static PREFILL_PRESS: AtomicU64 = AtomicU64::new(0); // which press set it, changed under its lock
fn set_prefill(pet: String) -> u64 {
    let mut p = BOX_PREFILL.lock().unwrap();
    *p = Some(pet);
    PREFILL_PRESS.fetch_add(1, Ordering::SeqCst) + 1
}
/// The name set by `press` is taken back, unless a newer press has set one since.
fn drop_prefill(press: u64) {
    let mut p = BOX_PREFILL.lock().unwrap();
    if PREFILL_PRESS.load(Ordering::SeqCst) == press { *p = None; }
}

/// The box asks to hide (Esc, or its own button).
#[tauri::command]
pub fn chatbox_hide(app: AppHandle, w: u64) {
    if !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; }
    if let Some(w) = app.get_webview_window(BOX_LABEL) { hide_box_soft(&app, &w); }
}

/// The pin of the box: pinned, it stays when it loses focus.
#[tauri::command]
pub fn chatbox_pin(on: bool, w: u64) { if !crate::boxlife::still_that_window(w, BOX_SERIAL.load(Ordering::SeqCst), BOX_RETIRED.load(Ordering::SeqCst)) { return; } BOX_PINNED.store(on, Ordering::SeqCst); fade_reset(); }

/// T3a: the pet page's report of pending work (P of ADR-0167), numbered; it holds the fade once the hold acts (`fade::HOLD_ACTS_ON_FADE`).
#[tauri::command]
pub fn chatbox_hold(app: AppHandle, held: bool, seq: u64) {
    let mut f = FADE.lock().unwrap();
    let before = f.held;
    // with the hold acting, a report taken is activity at once: a hold voids a completion still waiting, a hold or release restarts the 20 s (Codex's R1)
    f.report(held, seq, crate::fade::HOLD_ACTS_ON_FADE);
    if f.held != before { log(&app, &format!("box hold {} (report {seq})", f.held)); } // the evidence of the live check (T3a)
}

/// T3a: the pet page answers a completed fade with "end" for that completion (row 19): the visit ends once, and only if nothing has called the fade off since.
#[tauri::command]
pub fn chatbox_end(app: AppHandle, round: u64) {
    // the guards are read now, when the answer arrives, not at the watcher's next look (Codex's R1): the pointer, the keyboard, a draft, the pin; a box whose
    // pointer cannot be read counts as mattering (no end on a state not seen): the clock is reset and this completion is void, so the 20 s start again
    let matters = match app.get_webview_window(BOX_LABEL) {
        Some(w) if w.is_visible().unwrap_or(false) => match pointer_on_box(&app, &w) { Some((inside, ..)) => box_matters(inside, &w), None => true },
        _ => false,
    };
    if !FADE.lock().unwrap().end(round, matters, crate::fade::HOLD_ACTS_ON_FADE) {
        log(&app, &format!("box fade completion {round}: no longer current, or the box matters or work is held now; nothing ends (matters={matters})"));
        return;
    }
    let Some(win) = app.get_webview_window(BOX_LABEL) else { return };
    ENTRY.set_now(0);
    let _ = app.emit_to("main", "chatbox-closed", ());
    end_box_session(&app);
    hide_box(&win, next_close_gen());
    emit_fade(&app, 1000);
    log(&app, &format!("box faded away (completion {round})"));
}

/// Who is out now, for the dots of the box.
#[tauri::command]
pub fn duo_presence(app: AppHandle) -> serde_json::Value {
    let Some(d) = app.try_state::<Duo>() else { return serde_json::json!({ "peak": true, "paws": false }) };
    let s = d.state.lock().unwrap();
    serde_json::json!({ "peak": s.pets.peak.out, "paws": s.pets.paws.out })
}
