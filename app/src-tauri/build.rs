fn main() {
    // The build of the Paws real-model trial (docs/plans/paws-real-model-trial.md): the guard in src/trial.rs is compiled only then. vite.config.js reads the
    // same variable for the page. scripts/trial-build-check.mjs looks at the finished build.
    println!("cargo::rustc-check-cfg=cfg(streakboom_trial)");
    println!("cargo::rerun-if-env-changed=STREAKBOOM_TRIAL_BUILD");
    if std::env::var("STREAKBOOM_TRIAL_BUILD").as_deref() == Ok("1") { println!("cargo::rustc-cfg=streakboom_trial"); }
    tauri_build::build()
}
