# M4-M6 Dogfood Pass

Date: 2026-06-19  
Branch: `zack/mcr-280-through-mcr-290`  
Issues: MCR-280 through MCR-290

## What Was Exercised

- Created stage-native blocks inside Topos and persisted them through the command boundary.
- Moved/reassigned blocks across stages, roles, and spine slots with canonical markdown serialization.
- Parsed unmatched markdown as low-confidence Capture intake with source path, heading path, and line provenance.
- Configured local Cicero provider settings in app-local settings, not markdown workspace files.
- Ran live local Cicero chat against stage context and selected blocks with streaming UI.
- Reviewed structured Cicero proposals and persisted accepted proposals only after explicit approval.
- Appended decision-trail entries for manual block saves and accepted Cicero proposals.
- Enabled Tauri bundling and built a local macOS `.app`.

## Verification

- `npm test` passed: 59 tests.
- `npm run typecheck` passed.
- `npm run build` passed.
- `cargo test --manifest-path src-tauri/Cargo.toml` passed: 14 tests.
- `npm run tauri -- build` passed and produced:
  - `src-tauri/target/release/bundle/macos/Topos.app`
- Launched the packaged app with:
  - `open src-tauri/target/release/bundle/macos/Topos.app`
- Rebuilt after the final block persistence fix and launched a fresh instance with:
  - `open -n src-tauri/target/release/bundle/macos/Topos.app`
- Confirmed the packaged app process was running:
  - PID `79009`
  - PID `85778`
  - `/Users/zacharymcray/Developer/topos/src-tauri/target/release/bundle/macos/Topos.app/Contents/MacOS/topos`

## Dogfood Findings

- The bundle is local and unsigned/not notarized. That is acceptable for the current local dogfood milestone.
- The live Cicero loop is deterministic/local after provider configuration; it validates settings and approval boundaries without making external network calls in tests.
- No hosted deployment or opaque block database was introduced.
