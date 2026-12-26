<p align="center">
  <img src="app/src-tauri/icons/128x128@2x.png" alt="Peak's face, the Streakboom app icon" width="128" height="128">
</p>

<h1 align="center">Streakboom</h1>

<p align="center"><b>A small desktop pet for Windows. Meet Peak, a golden mochi cat that keeps you company and stays out of your way.</b></p>

<p align="center">
  <a href="https://github.com/vinhcodon/streakboom/releases/latest"><img alt="latest release" src="https://img.shields.io/github/v/release/vinhcodon/streakboom"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/vinhcodon/streakboom"></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/platform-Windows%2010%2F11-blue">
  <img alt="Tauri 2, Rust and Svelte 5" src="https://img.shields.io/badge/built%20with-Tauri%202%20%C2%B7%20Rust%20%C2%B7%20Svelte%205-orange">
</p>

<p align="center">
  <a href="https://streakboom.com">Website</a> ·
  <a href="https://www.facebook.com/streakboom">Facebook</a> ·
  <a href="https://github.com/vinhcodon/streakboom/releases/latest">Download</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="docs/PROJECT.md">Project guide</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

> **Status: first official release line (v0.12.0), Windows 10/11 only.** The installer is not code-signed yet, so Windows SmartScreen will warn when you run it. The Claude and OpenAI brains have not yet been tried with real keys (Gemini has). Everything built but not yet checked is listed in [`docs/plans/verification-debt.md`](docs/plans/verification-debt.md).

Peak lives on top of your screen, reacts to being stroked, poked and carried, perches on the edges of your windows, and says short lines in Vietnamese, English or Japanese (the Japanese is written by Claude and not yet read by a native speaker). It is a companion, not an assistant: lovable with no AI at all, and with your own API key (Gemini, Claude or OpenAI) it can also chat and remember a few things about you. Paws, a dog who visits Peak, can join the chat when you invite it.

Streakboom is made for adults (18+). Peak is a small friend that makes the workday lighter; it is not a health product and makes no claim to treat or heal anything. If you need help now, please reach your local emergency number or a person you trust.

## What Peak promises

The short version of [`docs/charter.md`](docs/charter.md), which ranks what Peak is for:

- **It never reads what you type or what is on your screen.** It senses only activity (when you last used the keyboard or the mouse, never which keys) and the shape of the screen (where windows are, and whether something is just under its feet: the bare desktop, the taskbar or some window, never what is written in it), in memory, and sends none of it anywhere.
- **It keeps out of your way.** While you work it stays still and quiet and leaves when it is in the way. It walks, hops, climbs and speaks on its own only when you have stopped for a while, or while you play with it.
- **It never dies or starves, and it never guilts you.** Your absence costs nothing: it sleeps while you are away.
- **It is alive without any AI, and the key is yours.** A brain is optional, billed by the provider you choose with your own key.
- **It is a companion, not an assistant.** It does not draft, summarise, search or fix.

No account and no server of ours. Usage stats are off by default and stay on your computer unless you copy them. What it reads, keeps and sends, in full: [`docs/privacy.md`](docs/privacy.md).

## Highlights

- **Alive without any AI.** A mood and closeness model, 265 hand-written lines per language, a sleepy night (23:00 to 07:00 it dozes and says nothing on its own), and a gentle tone for those who prefer no sarcasm.
- **Gestures, not buttons.** Stroke its head or belly, click to poke, drag to carry it, right-click to ask it to step aside, double-click to chat.
- **It lives on your desktop.** It wanders, hops onto and climbs the edges of your windows, falls to the window below if its seat goes away, and gets out from under the Start menu.
- **Bring your own brain.** Gemini, Claude or OpenAI, billed by the provider under its own terms; read Google's [Gemini API terms](https://aistudio.google.com/docs/terms) before you use a Gemini key ([why](docs/privacy.md#what-the-ai-provider-receives)). Daily caps keep it frugal; it answers in the language you write in.
- **It remembers a little, and you control it.** Settings, Memory shows what it keeps and can forget it.
- **Light on your computer.** About 100 to 120 MB of memory across its processes with Peak alone (about 180 MB while Paws visits). Processor use, measured on one machine so far: about 4 to 6% of one core while it stands still and a median of about 9 to 11% in normal use.
- **Free and open source.** The app and its source code are MIT licensed. Updates are signed; you choose to install automatically, to be asked (the default), or not to check.

Everything in detail, with the gestures table: [`docs/features.md`](docs/features.md).

## Install

1. Download `Streakboom_<version>_x64-setup.exe` from the [latest release](https://github.com/vinhcodon/streakboom/releases/latest).
2. Run it. If SmartScreen says "Windows protected your PC", choose **More info**, then **Run anyway**. It installs for the current user only (no administrator rights) into `%LOCALAPPDATA%\Streakboom`. Windows needs the WebView2 runtime; the installer downloads it if it is missing.
3. Uninstall from Windows Settings, Apps. To remove everything, see [Removing everything](docs/features.md#removing-everything).

## Code signing policy

**The installers are not code-signed yet.** We are preparing to apply for free code signing from [SignPath.io](https://signpath.io) (certificate by [SignPath Foundation](https://signpath.org)), which needs releases built automatically in public CI. What is signed, by whom, how, and what the program does on your computer: [`CODE_SIGNING.md`](CODE_SIGNING.md). Team: Vinh Codon ([@vinhcodon](https://github.com/vinhcodon)) is the author, reviewer and approver. The dependencies and their licenses: [`docs/dependency-licenses.md`](docs/dependency-licenses.md).

## Build from source

Windows 10/11 with WebView2, [Node.js](https://nodejs.org) 24 or newer and [Rust](https://rustup.rs) stable with the MSVC build tools.

```powershell
cd app
npm install
npm run tauri dev          # run the app with hot reload
npm test                   # the pure logic
npm run check              # svelte-check
cd src-tauri; cargo test   # the Rust core
```

More in [`docs/development.md`](docs/development.md) and [`docs/releasing.md`](docs/releasing.md).

## Roadmap

Latest: **0.12.0**, in which Paws can visit the chat. Every version: [`CHANGELOG.md`](CHANGELOG.md) (GitHub keeps only the latest two releases). Next: the checks that need other machines (the Claude and OpenAI brains with real keys, a lower-end computer, several monitors). The ordered plan: [`docs/plans/roadmap.md`](docs/plans/roadmap.md).

## Contributing and documentation

Bug reports, ideas and pull requests are welcome: read [`CONTRIBUTING.md`](CONTRIBUTING.md) first. New here, or an AI assistant? Start with [`docs/PROJECT.md`](docs/PROJECT.md), then [`AGENTS.md`](AGENTS.md). Security issues: [`SECURITY.md`](SECURITY.md). Everyone is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md). The map of all documents: [`docs/README.md`](docs/README.md); how the product works now: [`spec/`](spec).

## Art and credits

Peak is an original character made for this project. The author chose the "mochi cat" direction from three concept sketches that Claude, an AI assistant made by Anthropic, proposed, and the animation rig was written with Claude's help. In the app, the cat is drawn entirely as vector shapes in code (`app/src/lib/rig/`); the app icon and the website's icons and share image are generated from that code, so they are covered by the same MIT license as the code. The story comics and the pictures of the Live page on the website were made with AI image tools from the author's ideas; they are not generated from the code. The style is inspired by mochi and kawaii illustration in general; Peak is not based on any existing character, brand or mascot and is not affiliated with any.

## License

The app, its source code and the images generated from it: [MIT](LICENSE). Copyright (c) 2026 Vinh Codon.
