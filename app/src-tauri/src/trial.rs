//! The guard of the Paws real-model trial (docs/plans/paws-real-model-trial.md, V-261). Compiled only into the trial build (`streakboom_trial`, set by
//! build.rs when STREAKBOOM_TRIAL_BUILD=1) and into the unit tests; no other build holds it (scripts/trial-build-check.mjs looks at the build itself).
//!
//! The plan is part of the build. One request to the provider goes out only when it is the next one the plan allows; the first thing that is not in the plan,
//! or the first failure, closes the guard for the rest of the run. Everything is written to one numbered trace before it happens; no trace, no request.
//! A smoke run (STREAKBOOM_TRIAL_MODE=smoke) goes the same way up to the place of the POST and gets a canned answer there: no key is read, nothing is sent.
//! The trace holds no key, no header, no address and no text of an error: of an error only its kind.
#![cfg_attr(not(streakboom_trial), allow(dead_code))]

use crate::brain::{AiError, Kind, Provider, Turn};
use serde::Deserialize;
use serde_json::{Value, json};
use std::io::Write;
use std::sync::{Mutex, OnceLock};

/// Named in the first line of the trace, and what the check of the build looks for.
pub const MARKER: &str = "streakboom-trial-guard";
const PLAN: &str = include_str!("../../../scripts/windows/paws-trial-messages.json");
const MODEL: &str = "gemini-3.1-flash-lite";
/// Requests of the app, and with them attempts at the provider, in one run.
const MOST: u32 = 20;
pub const TRACE_FILE: &str = "trial-trace.jsonl";

#[derive(Deserialize, Clone, Debug)]
struct Item {
    id: String,
    text: String,
    #[serde(default)]
    to: Vec<String>,
    #[serde(default)]
    relay: Option<String>,
    #[serde(default)]
    quiet: bool,
}
impl Item {
    /// The pets this message may ask, each once.
    fn asks(&self) -> Vec<&str> {
        if self.quiet { return vec![]; }
        match &self.relay { Some(p) => vec![p], None => self.to.iter().map(String::as_str).collect() }
    }
}
#[derive(Deserialize)]
struct Plan { items: Vec<Item> }

/// What one brain_chat command brings, as far as the guard looks at it.
pub struct Ask<'a> {
    pub pet: Option<&'a str>,
    pub duo: bool,
    pub provider: Provider,
    pub model: &'a str,
    pub lang: &'a str,
    pub gentle: bool,
    pub history: &'a [Turn],
    pub situation: &'a str,
    /// Anything of a person's notes, a name, kept days, or a path other than the talk of a visit (skills, reminders, a remark after an event).
    pub extras: bool,
}

struct Guard { items: Vec<Item>, at: Option<usize>, asked: Vec<String>, pending: bool, attempted: bool, calls: u32, attempts: u32, closed: Option<String> }

impl Guard {
    fn new(plan: &str) -> Result<Guard, String> {
        let items = serde_json::from_str::<Plan>(plan).map_err(|e| format!("the plan does not read: {e}"))?.items;
        let total: usize = items.iter().map(|i| i.asks().len()).sum();
        if items.is_empty() || total > MOST as usize { return Err(format!("the plan asks {total} times, at most {MOST}")); }
        Ok(Guard { items, at: None, asked: vec![], pending: false, attempted: false, calls: 0, attempts: 0, closed: None })
    }
    /// Closes the guard for good; the first reason stays.
    fn close(&mut self, why: String) -> String { self.closed.get_or_insert(why).clone() }
    fn open(&self) -> Result<(), String> { match &self.closed { Some(w) => Err(format!("closed: {w}")), None => Ok(()) } }

    /// A message is about to enter the talk: only the next one of the plan may, once the one before has been answered, and in the Quiet the plan says.
    fn send(&mut self, text: &str, quiet: bool) -> Result<String, String> {
        self.open()?;
        let next = self.at.map_or(0, |i| i + 1);
        let why = match self.items.get(next) {
            None => "a message after the last one".to_string(),
            Some(i) if i.text != text => format!("a message that is not {}", i.id), // its words are not written down
            Some(i) if self.pending || self.at.is_some_and(|a| self.asked.len() < self.items[a].asks().len()) => format!("{} before the one before was answered", i.id),
            Some(i) if i.quiet != quiet => format!("{} with Quiet {}", i.id, if quiet { "on" } else { "off" }),
            Some(i) => { let id = i.id.clone(); self.at = Some(next); self.asked.clear(); return Ok(id); }
        };
        Err(self.close(why))
    }
    /// A request is about to be made: it is used up here, before the key is read and before any network.
    fn call(&mut self, a: &Ask) -> Result<(u32, String), String> {
        self.open()?;
        match self.wrong(a) {
            Some(why) => Err(self.close(why)),
            None => {
                self.calls += 1; self.pending = true; self.attempted = false;
                self.asked.push(a.pet.unwrap_or_default().to_string());
                Ok((self.calls, self.items[self.at.unwrap_or(0)].id.clone()))
            }
        }
    }
    fn wrong(&self, a: &Ask) -> Option<String> {
        let Some(item) = self.at.map(|i| &self.items[i]) else { return Some("a request before the first message".into()) };
        let id = &item.id;
        let pet = a.pet.unwrap_or("none");
        if self.calls >= MOST { return Some(format!("request {} of at most {MOST}", self.calls + 1)); }
        if self.pending { return Some(format!("{id}: a request while one is pending")); }
        if !item.asks().contains(&pet) { return Some(format!("{id}: a request of {}", if matches!(pet, "peak" | "paws") { pet } else { "no pet" })); }
        if self.asked.iter().any(|p| p == pet) { return Some(format!("{id}: {pet} asked twice")); }
        if !a.duo || a.extras || a.lang != "vi" || a.gentle { return Some(format!("{id}: a request that is not of the prepared talk")); }
        if a.provider != Provider::Gemini || a.model != MODEL { return Some(format!("{id}: another provider or model")); }
        // the relay is one of the page's own decisions, said in the situation text (conversation.ts)
        if a.situation.contains("to ask you something") != item.relay.is_some() { return Some(format!("{id}: a relay that is not in the plan, or none where it is")); }
        if a.situation.contains("likes to be called") { return Some(format!("{id}: a name of the person")); }
        // the person's last words in what this pet heard are this message; what the other pet said in the room comes joined to them, in brackets
        let last = a.history.iter().rev().find(|t| t.role == "user").map(|t| t.text.as_str()).unwrap_or("");
        if !last.lines().any(|l| l == item.text) { return Some(format!("{id}: a request without this message")); }
        None
    }
    /// One POST: allowed once for the request admitted just before.
    fn attempt(&mut self, provider: Provider, model: &str) -> Result<u32, String> {
        self.open()?;
        if !self.pending || self.attempted || self.attempts >= self.calls || provider != Provider::Gemini || model != MODEL { return Err(self.close("an attempt without a request of the plan".into())); }
        self.attempts += 1; self.attempted = true;
        Ok(self.attempts)
    }
    fn answered(&mut self, failed: Option<Kind>) {
        self.pending = false;
        if let Some(k) = failed { self.close(format!("the provider failed: {k:?}")); }
    }
}

/// The key never comes back in a reply; if a text ever held it, it would not be written or shown.
fn scrub(text: &str, key: &str) -> String { if key.is_empty() { text.to_string() } else { text.replace(key, "[key]") } }

/// What a run may do in the place of the POST. Real must be known for certain: nothing takes it as a default.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Mode { Smoke, Real }

struct Run { guard: Guard, mode: Mode, out: Box<dyn Write + Send>, seq: u64, broken: bool, now: fn() -> u64 }

impl Run {
    /// One line of the trace, handed to Windows whole when this returns true. After a failed write nothing more goes out.
    fn write(&mut self, k: &str, mut v: Value) -> bool {
        if self.broken { return false; }
        self.seq += 1;
        v["seq"] = json!(self.seq); v["ms"] = json!((self.now)()); v["k"] = json!(k);
        let ok = self.out.write_all(format!("{v}\n").as_bytes()).and_then(|_| self.out.flush()).is_ok();
        if !ok { self.broken = true; self.guard.close("the trace could not be written".into()); }
        ok
    }
    fn refused(&mut self, what: &str, why: &str) { self.write("refused", json!({ "what": what, "why": why })); }
    fn start(&mut self, run: &str) -> bool {
        let plan: Value = serde_json::from_str(PLAN).unwrap_or(Value::Null);
        self.write("start", json!({ "guard": MARKER, "run": run, "mode": if self.mode == Mode::Real { "real" } else { "smoke" }, "provider": "gemini", "model": MODEL, "most": MOST, "version": env!("CARGO_PKG_VERSION"), "plan": plan }))
    }
    fn send(&mut self, text: &str, quiet: bool) -> bool {
        match self.guard.send(text, quiet) {
            Ok(id) => self.write("send", json!({ "id": id, "quiet": quiet })),
            Err(why) => { self.refused("message", &why); false }
        }
    }
    fn call(&mut self, a: &Ask) -> Result<(), AiError> {
        match self.guard.call(a) {
            Ok((n, id)) => if self.write("call", json!({ "n": n, "id": id, "pet": a.pet })) { Ok(()) } else { Err(no()) },
            Err(why) => { self.refused("request", &why); Err(no()) }
        }
    }
    /// The attempt and the mode it is made in, admitted and written in one step.
    fn attempt(&mut self, p: Provider, model: &str) -> Result<(u32, Mode), AiError> {
        match self.guard.attempt(p, model) {
            Ok(n) => if self.write("attempt", json!({ "n": n, "sent": self.mode == Mode::Real })) { Ok((n, self.mode)) } else { Err(no()) },
            Err(why) => { self.refused("attempt", &why); Err(no()) }
        }
    }
    fn answered(&mut self, n: u32, r: Result<String, AiError>, key: &str) -> Result<String, AiError> {
        self.guard.answered(r.as_ref().err().map(|e| e.kind));
        match r {
            Ok(t) => { let t = scrub(&t, key); if self.write("result", json!({ "n": n, "ok": true, "text": t })) { Ok(t) } else { Err(no()) } }
            Err(e) => { self.write("result", json!({ "n": n, "ok": false, "kind": format!("{:?}", e.kind) })); Err(AiError::new(e.kind, "trial")) }
        }
    }
}
/// The answers of a smoke run: three languages, a line break, and a line longer than the 200 characters of the ordinary log. "[smoke]" is a tag the page takes off.
fn canned(n: u32) -> String {
    let words = match n % 4 {
        0 => "Dòng một đây.\nDòng hai đây, đó là chạy thử.".to_string(),
        1 => "Chào bạn, đây là câu trả lời giả để chạy thử.".to_string(),
        2 => "こんにちは、これはテストの返事です。".to_string(),
        _ => format!("A long canned answer: {}end.", "abcdefghijklmnop ".repeat(13)),
    };
    format!("[smoke] {words} ({n})")
}
/// Where a key comes from. `run`: the mode of the run; None when none was started or the guard cannot be read, and then there is no key.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum KeyFrom { Nowhere, StandIn, Store }
fn key_from(run: Option<Mode>, shared: bool) -> KeyFrom {
    match (run, shared) { (Some(Mode::Real), true) => KeyFrom::Store, (Some(Mode::Smoke), true) => KeyFrom::StandIn, _ => KeyFrom::Nowhere }
}
/// Which entry of the credential store may be opened: the shared Gemini one, to read it, in a real run.
fn store_may(run: Option<Mode>, shared: bool, write: bool) -> bool { !write && key_from(run, shared) == KeyFrom::Store }
fn no() -> AiError { AiError::new(Kind::Network, "trial: refused") }

/// The mode has no default: exactly one of the two words. 
fn mode(word: Option<&str>) -> Option<Mode> { match word { Some("smoke") => Some(Mode::Smoke), Some("real") => Some(Mode::Real), _ => None } }

static RUN: OnceLock<Mutex<Run>> = OnceLock::new();
/// The guard of this process; before its start, or after a panic inside it, nothing is allowed.
fn with<T>(f: impl FnOnce(&mut Run) -> T) -> Option<T> { with_in(RUN.get(), f) }
fn with_in<T>(run: Option<&Mutex<Run>>, f: impl FnOnce(&mut Run) -> T) -> Option<T> { run.and_then(|r| r.lock().ok().map(|mut r| f(&mut r))) }

/// A request that did not come from the talk (a note, a check of a key, the list of models): never, and the run is over.
pub fn refuse(what: &str) -> AiError {
    with(|r| { let why = r.guard.close(format!("{what} is not in the plan")); r.refused(what, &why); });
    no()
}
pub fn call(a: &Ask) -> Result<(), AiError> { with(|r| r.call(a)).unwrap_or_else(|| Err(no())) }
/// Asked before a key is read (brain.rs); `shared`: the shared Gemini one.
pub fn key_source(shared: bool) -> KeyFrom { key_from(with(|r| r.mode), shared) }
/// Asked by the one function that opens the credential store (brain.rs). An attempt to change it also ends the run.
pub fn store_open(shared: bool, write: bool) -> bool {
    if write { refuse("a change of a stored key"); }
    store_may(with(|r| r.mode), shared, write)
}
/// The one place where a POST is made: counted and written before it, its outcome after it. `post` runs only for an attempt that was admitted as a real one.
pub fn once(p: Provider, key: &str, model: &str, post: impl FnOnce() -> Result<String, AiError>) -> Result<String, AiError> { once_in(RUN.get(), p, key, model, post) }
fn once_in(run: Option<&Mutex<Run>>, p: Provider, key: &str, model: &str, post: impl FnOnce() -> Result<String, AiError>) -> Result<String, AiError> {
    // the number and the mode come out of one step under the lock; the mode is not asked again, and without an answer nothing is posted
    let (n, mode) = with_in(run, |r| r.attempt(p, model)).unwrap_or_else(|| Err(no()))?;
    let out = match mode { // not under the lock: the page goes on writing to the trace meanwhile
        Mode::Real => post(),
        Mode::Smoke => { std::thread::sleep(std::time::Duration::from_millis(400)); Ok(canned(n)) }
    };
    with_in(run, |r| r.answered(n, out, key)).unwrap_or_else(|| Err(no()))
}
/// The page's own log lines, whole, in the same numbering.
pub fn log_line(line: &str) { with(|r| r.write("log", json!({ "t": line }))); }

#[cfg(streakboom_trial)]
pub use build::*;
#[cfg(streakboom_trial)]
mod build {
    use super::*;
    use std::{fs, path::PathBuf};

    fn now() -> u64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

    /// The first thing the program does: the test identifier, a run and a mode named by the harness, and the test data folder, there already and with no run started in it.
    /// An error ends the program before it does anything, so a second start in the same run has no budget of its own.
    pub fn start(identifier: &str) -> Result<(), String> {
        if !crate::duo::is_test_build(identifier) { return Err("the trial build runs with the test identifier only".into()); }
        let mode = mode(std::env::var("STREAKBOOM_TRIAL_MODE").ok().as_deref()).ok_or("no mode was named")?;
        let dir = PathBuf::from(std::env::var_os("APPDATA").ok_or("no data folder")?).join(identifier);
        let run = std::env::var("STREAKBOOM_TRIAL_RUN").ok().filter(|r| r.len() >= 8 && r.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')).ok_or("the trial build is started by its harness only")?;
        let guard = Guard::new(PLAN)?;
        let file = fs::OpenOptions::new().write(true).create_new(true).open(dir.join(TRACE_FILE)).map_err(|_| "a run was already started in this data folder")?;
        let mut r = Run { guard, mode, out: Box::new(file), seq: 0, broken: false, now };
        if !r.start(&run) { return Err("the trace could not be written".into()); }
        RUN.set(Mutex::new(r)).map_err(|_| "started twice".to_string())
    }

    #[tauri::command]
    pub fn trial_send(text: String, quiet: bool) -> bool { with(|r| r.send(&text, quiet)).unwrap_or(false) }
    /// The chat box was used by hand: dropped, without its words, and the run is over.
    #[tauri::command]
    pub fn trial_input() { with(|r| { let why = r.guard.close("the chat box was used by hand".into()); r.refused("input", &why); }); }
    #[tauri::command]
    pub fn trial_line(id: u32, pet: String, act: String, to: Vec<String>, text: String) { with(|r| r.write("line", json!({ "line": id, "pet": pet, "act": act, "to": to, "text": text }))); }
    #[tauri::command]
    pub fn trial_presented(id: u32, pet: String, to: Vec<String>) { with(|r| r.write("presented", json!({ "line": id, "pet": pet, "to": to }))); }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    #[derive(Clone, Default)]
    struct Mem(Arc<Mutex<Vec<u8>>>, Arc<Mutex<bool>>);
    impl Write for Mem {
        fn write(&mut self, b: &[u8]) -> std::io::Result<usize> { if *self.1.lock().unwrap() { return Err(std::io::Error::other("full")); } self.0.lock().unwrap().extend(b); Ok(b.len()) }
        fn flush(&mut self) -> std::io::Result<()> { Ok(()) }
    }
    impl Mem { fn text(&self) -> String { String::from_utf8(self.0.lock().unwrap().clone()).unwrap() } }
    fn run() -> (Run, Mem) { let m = Mem::default(); (Run { guard: Guard::new(PLAN).unwrap(), mode: Mode::Real, out: Box::new(m.clone()), seq: 0, broken: false, now: || 7 }, m) }
    fn turn(text: &str) -> Vec<Turn> { vec![Turn { role: "user".into(), text: text.into() }] }
    fn ask<'a>(pet: &'a str, h: &'a [Turn], relay: bool) -> Ask<'a> {
        Ask { pet: Some(pet), duo: true, provider: Provider::Gemini, model: MODEL, lang: "vi", gentle: false, history: h, situation: if relay { "The person asked Peak to ask you something, and Peak has turned to you." } else { "The person is talking to you." }, extras: false }
    }
    /// The guard at message `n` (from 0), everything before it answered.
    fn at(n: usize) -> (Run, Mem) {
        let (mut r, m) = run();
        for i in r.guard.items.clone().iter().take(n) {
            assert!(r.send(&i.text, i.quiet));
            for p in i.asks() { r.call(&ask(p, &turn(&i.text), i.relay.is_some())).unwrap(); let k = r.attempt(Provider::Gemini, MODEL).unwrap().0; r.answered(k, Ok("ok".into()), "").unwrap(); }
        }
        (r, m)
    }

    #[test]
    fn the_whole_plan_goes_through_once_with_twenty_requests_and_twenty_attempts() {
        assert_eq!(crate::brain::Provider::Gemini.default_model(), MODEL);
        let (mut r, m) = at(16);
        assert_eq!((r.guard.items.len(), r.guard.calls, r.guard.attempts, r.guard.closed.clone()), (16, 20, 20, None));
        let again = r.guard.items[0].text.clone();
        assert!(!r.send(&again, false));
        let seqs: Vec<u64> = m.text().lines().map(|l| serde_json::from_str::<Value>(l).unwrap()["seq"].as_u64().unwrap()).collect();
        assert_eq!(seqs, (1..=seqs.len() as u64).collect::<Vec<_>>());
    }
    #[test]
    fn a_message_goes_in_only_as_the_next_of_the_plan() {
        for (n, text, quiet) in [(0, "something typed by hand 123", false), (0, "Paws, sao lại là món đó?", false), (15, "Hai bạn đang làm gì đó?", false), (1, "Paws ơi, bạn thích ăn món gì nhất?", true)] {
            let (mut r, m) = at(n);
            assert!(!r.send(text, quiet));
            assert!(r.guard.closed.is_some() && !m.text().contains("typed by hand"));
            let next = r.guard.items[n].clone();
            assert!(!r.send(&next.text, next.quiet), "closed for good");
        }
        let (mut r, _) = run();
        let (a, b) = (r.guard.items[0].text.clone(), r.guard.items[1].text.clone());
        assert!(r.send(&a, false) && !r.send(&b, false), "the one before is not answered yet");
    }
    #[test]
    fn a_request_goes_out_only_as_the_next_of_the_plan() {
        let hi = turn("Chào hai bạn, hôm nay trời lạnh ghê.");
        let fresh = || { let (mut r, m) = run(); let t = r.guard.items[0].text.clone(); assert!(r.send(&t, false)); (r, m) };
        assert!(fresh().0.call(&ask("peak", &hi, false)).is_ok() && fresh().0.call(&ask("paws", &hi, false)).is_ok());
        let bad: Vec<(&str, Ask)> = vec![
            ("no pet", Ask { pet: None, ..ask("peak", &hi, false) }), ("solo", Ask { duo: false, ..ask("peak", &hi, false) }),
            ("notes, skills or an event", Ask { extras: true, ..ask("peak", &hi, false) }), ("another provider", Ask { provider: Provider::Claude, ..ask("peak", &hi, false) }),
            ("another model", Ask { model: "gemini-pro", ..ask("peak", &hi, false) }), ("a relay", ask("paws", &hi, true)),
            ("a name", Ask { situation: "The person likes to be called X; both of you call them that.", ..ask("peak", &hi, false) }), ("another language", Ask { lang: "en", ..ask("peak", &hi, false) }),
        ];
        for (what, a) in &bad { let (mut r, _) = fresh(); assert!(r.call(a).is_err(), "{what}"); assert!(r.call(&ask("peak", &hi, false)).is_err(), "{what}: closed for good"); assert_eq!((r.guard.calls, r.guard.attempts), (0, 0)); }
        let other = turn("something else"); let (mut r, _) = fresh(); assert!(r.call(&ask("peak", &other, false)).is_err());
        let (mut r, _) = run(); assert!(r.call(&ask("peak", &hi, false)).is_err(), "before the first message");
        let (mut r, _) = fresh(); r.call(&ask("peak", &hi, false)).unwrap(); assert!(r.call(&ask("paws", &hi, false)).is_err(), "while one is pending");
        let (mut r, _) = at(1); assert!(r.call(&ask("peak", &hi, false)).is_err(), "twice");
        let (mut r, _) = at(1); let t = r.guard.items[1].text.clone(); r.send(&t, false); assert!(r.call(&ask("peak", &turn(&t), false)).is_err(), "a pet the message is not for");
        let (mut r, _) = at(3); let t = r.guard.items[3].text.clone(); r.send(&t, false); assert!(r.call(&ask("paws", &turn(&t), false)).is_err(), "the relay asked as an ordinary message");
        let (mut r, _) = at(15); let t = r.guard.items[15].text.clone(); assert!(r.send(&t, true)); assert!(r.call(&ask("peak", &turn(&t), false)).is_err(), "in Quiet");
        // what the other pet said in the room is joined to the person's words
        let both = turn("(Peak said: hm)\nChào hai bạn, hôm nay trời lạnh ghê."); assert!(fresh().0.call(&ask("paws", &both, false)).is_ok());
    }
    #[test]
    fn a_request_is_used_before_the_network_and_one_attempt_is_all() {
        let (mut r, m) = run(); let t = r.guard.items[0].text.clone(); r.send(&t, false);
        assert!(r.attempt(Provider::Gemini, MODEL).is_err(), "no request, no attempt");
        let (mut r, m2) = run(); r.send(&t, false); r.call(&ask("peak", &turn(&t), false)).unwrap();
        assert_eq!(r.guard.calls, 1); assert!(m2.text().contains("\"k\":\"call\"") && !m2.text().contains("\"k\":\"attempt\""));
        r.attempt(Provider::Gemini, MODEL).unwrap(); assert!(r.attempt(Provider::Gemini, MODEL).is_err(), "a second one");
        assert_eq!(r.guard.attempts, 1); let _ = m;
    }
    #[test]
    fn the_first_failure_ends_it_and_the_second_pet_is_not_asked() {
        for k in [Kind::Server, Kind::Network, Kind::Model, Kind::RateLimit, Kind::InvalidKey, Kind::Empty] {
            let (mut r, _) = run(); let t = r.guard.items[0].text.clone(); r.send(&t, false);
            r.call(&ask("peak", &turn(&t), false)).unwrap(); let n = r.attempt(Provider::Gemini, MODEL).unwrap().0;
            assert!(r.answered(n, Err(AiError::new(k, "x")), "").is_err());
            assert!(r.call(&ask("paws", &turn(&t), false)).is_err()); assert_eq!((r.guard.calls, r.guard.attempts), (1, 1));
        }
    }
    #[test]
    fn no_trace_no_request() {
        let (mut r, m) = run(); let t = r.guard.items[0].text.clone(); r.send(&t, false);
        *m.1.lock().unwrap() = true;
        assert!(r.call(&ask("peak", &turn(&t), false)).is_err()); assert!(r.attempt(Provider::Gemini, MODEL).is_err());
        *m.1.lock().unwrap() = false;
        assert!(r.call(&ask("paws", &turn(&t), false)).is_err(), "a gap is never written over");
    }
    #[test]
    fn a_made_up_key_never_reaches_the_trace_nor_the_page() {
        const KEY: &str = "AIzaMADEUP-not-a-real-key-0123456789";
        for out in [Ok(format!("here is {KEY} for you")), Err(AiError::new(Kind::InvalidKey, format!("transport: https://example.test/v1?key={KEY} x-goog-api-key: {KEY}")))] {
            let (mut r, m) = run(); assert!(r.start("test-run-1")); let t = r.guard.items[0].text.clone(); r.send(&t, false);
            r.call(&ask("peak", &turn(&t), false)).unwrap(); let n = r.attempt(Provider::Gemini, MODEL).unwrap().0;
            let back = match r.answered(n, out, KEY) { Ok(t) => t, Err(e) => e.message };
            assert!(!back.contains(KEY));
            for bad in [KEY, "MADEUP", "x-goog", "https://", "transport"] { assert!(!m.text().contains(bad), "{bad}"); }
        }
    }
    #[test]
    fn a_smoke_run_says_so_and_only_a_real_one_may_read_the_shared_key() {
        assert_eq!((mode(Some("smoke")), mode(Some("real")), mode(Some("")), mode(Some("Real")), mode(None)), (Some(Mode::Smoke), Some(Mode::Real), None, None, None));
        for (run, shared, from) in [(Some(Mode::Real), true, KeyFrom::Store), (Some(Mode::Real), false, KeyFrom::Nowhere), (Some(Mode::Smoke), true, KeyFrom::StandIn), (Some(Mode::Smoke), false, KeyFrom::Nowhere), (None, true, KeyFrom::Nowhere), (None, false, KeyFrom::Nowhere)] {
            assert_eq!(key_from(run, shared), from, "{run:?} {shared}");
            assert_eq!(store_may(run, shared, false), from == KeyFrom::Store); assert!(!store_may(run, shared, true));
        }
        for smoke in [true, false] {
            let (mut r, m) = run(); r.mode = if smoke { Mode::Smoke } else { Mode::Real }; assert!(r.start("test-run-1"));
            let t = r.guard.items[0].text.clone(); r.send(&t, false); r.call(&ask("peak", &turn(&t), false)).unwrap(); r.attempt(Provider::Gemini, MODEL).unwrap();
            assert!(m.text().contains(if smoke { "\"mode\":\"smoke\"" } else { "\"mode\":\"real\"" }) && m.text().contains(if smoke { "\"sent\":false" } else { "\"sent\":true" }));
        }
        assert!((1..=20).all(|n| canned(n).starts_with("[smoke] ") && canned(n).split_whitespace().count() <= 40) && canned(3).chars().count() > 200);
    }
    #[test]
    fn a_post_is_made_only_for_an_attempt_admitted_as_a_real_one() {
        use std::cell::Cell;
        let posted = Cell::new(0);
        let post = || { posted.set(posted.get() + 1); Ok("a real answer".to_string()) };
        let ready = |mode| { let (mut r, m) = run(); r.mode = mode; let t = r.guard.items[0].text.clone(); r.send(&t, false); r.call(&ask("peak", &turn(&t), false)).unwrap(); (Mutex::new(r), m) };
        // the spy itself works: a real run posts, once
        let (r, m) = ready(Mode::Real);
        assert_eq!(once_in(Some(&r), Provider::Gemini, "made-up-key-123", MODEL, post).unwrap(), "a real answer"); assert_eq!(posted.get(), 1); assert!(m.text().contains("\"sent\":true"));
        assert!(once_in(Some(&r), Provider::Gemini, "made-up-key-123", MODEL, post).is_err()); assert_eq!(posted.get(), 1, "a second attempt");
        // a smoke run never does
        let (r, m) = ready(Mode::Smoke);
        assert!(once_in(Some(&r), Provider::Gemini, "made-up-key-123", MODEL, post).unwrap().starts_with("[smoke] ")); assert_eq!(posted.get(), 1); assert!(m.text().contains("\"sent\":false"));
        // no guard, and a guard that cannot be read: no post, no key, no entry of the store, in either mode
        assert!(once_in(None, Provider::Gemini, "made-up-key-123", MODEL, post).is_err()); assert_eq!(posted.get(), 1);
        for mode in [Mode::Real, Mode::Smoke] {
            let (r, m) = ready(mode);
            std::thread::scope(|s| { assert!(s.spawn(|| { let _held = r.lock().unwrap(); panic!("poisons the guard, on purpose") }).join().is_err()); });
            let before = m.text();
            assert!(once_in(Some(&r), Provider::Gemini, "made-up-key-123", MODEL, post).is_err()); assert_eq!((posted.get(), m.text()), (1, before));
            let seen = with_in(Some(&r), |r| r.mode); assert_eq!((seen, key_from(seen, true), store_may(seen, true, false)), (None, KeyFrom::Nowhere, false));
        }
        // the trace cannot be written: no post either
        let (r, m) = ready(Mode::Real); *m.1.lock().unwrap() = true;
        assert!(once_in(Some(&r), Provider::Gemini, "made-up-key-123", MODEL, post).is_err()); assert_eq!(posted.get(), 1);
    }
    #[test]
    fn a_plan_over_the_limit_is_no_plan() {
        let many: Vec<String> = (0..21).map(|i| format!("{{\"id\":\"X{i}\",\"text\":\"t{i}\",\"to\":[\"paws\"]}}")).collect();
        assert!(Guard::new(&format!("{{\"items\":[{}]}}", many.join(","))).is_err() && Guard::new("{\"items\":[]}").is_err() && Guard::new("x").is_err());
    }
    #[test]
    fn before_its_start_the_guard_allows_nothing() {
        assert!(call(&ask("peak", &turn("Chào hai bạn, hôm nay trời lạnh ghê."), false)).is_err());
        assert!(once(Provider::Gemini, "k", MODEL, || panic!("no POST")).is_err());
        assert!(key_source(true) == KeyFrom::Nowhere && !store_open(true, false) && !store_open(true, true));
    }
}
