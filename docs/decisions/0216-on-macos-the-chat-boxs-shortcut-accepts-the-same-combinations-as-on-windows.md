# ADR-0216: On macOS the chat box's shortcut accepts the same combinations as on Windows

- **Status:** accepted on 2026-12-28; built on `macos-spike` (`app/src-tauri/src/duo_keys/mac.rs`). The number is provisional until the coordinator confirms it (0215 is used by PR #42).
- **Date:** 2026-12-28
- **Decided by:** Vinh (author), as a multiple choice in the session that built the shortcut (as that session reported it).

## Context
The shortcut is set by the person in Settings and there is none until then (ADR-0205). The file's Ctrl, Alt and Win are Control, Option and Command on a Mac. On a Mac one modifier with a letter is often in use: Command+C copies, Option+P types a character.

## Decision
One of Control, Option or Command is enough, with a letter, a digit, F1 to F12 or Space, as on Windows. Combinations macOS lists as its own, and those another program holds exclusively, are refused with the reason.

## Rejected
- At least two of Control, Option and Command.
- The same rule with a warning.

## Consequences
A person can choose a combination that programs use themselves, and it then stops working in them while Streakboom runs. Removing the shortcut in Settings gives it back.

## Charter check
Few settings, no surprise: nothing is taken unless the person chooses it.
