# Learnings

## 2026-06-17 — M1 Legibility

What worked:

- Locking the local-first Tauri boundary during plan review kept implementation decisions crisp: React owns display state, Rust owns workspace selection, settings, canonicalization, and scanning.
- A parser-first contract (`parseWorkspaceInventory(inventory): ParsedWorkspace`) kept folder heuristics out of the board/detail UI and made the first useful tests straightforward.
- Installing Rust locally was necessary to prove the Tauri build, not just the web shell.

What the plan missed:

- Tauri config validation requires an app icon even when distribution polish is out of scope. M1 includes a tiny placeholder icon; real icon/signing/updater remain deferred.
- Homebrew's Rust install updated shared dependencies and broke the existing Node link; reinstalling Node fixed the local toolchain before final verification.

New pattern:

- For local-first desktop apps, keep persisted workspace paths inside Rust-owned settings and expose narrow commands (`choose_workspace`, `scan_workspace`, `save_selection`) instead of letting frontend state become the file-access authority.
