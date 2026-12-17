# Etxeak UX Rework (#114) & Soundscape (#113) — Pre-Selection Review Pack

> **Status:** Pre-selection review prototypes only. Production layout (`index.html`, `styles.css`, `src/*`, `tests/*`, `sw.js`) and `etxeak-autosave-v1` browser saves are completely untouched.

## Contents

- [`index.html`](./index.html) — Review Hub with side-by-side PC & Emulated Phone Portrait screenshots, prioritized findings, and benchmark comparison table.
- [`direction-a-map-first.html`](./direction-a-map-first.html) — **Direction A: Map-First (Recommended)** clickable prototype backed by Etxeak's real simulation & Leaflet map.
- [`direction-b-household-first.html`](./direction-b-household-first.html) — **Direction B: Household-First** clickable prototype (split-pane PC + 1-tap `Ledger | Valley Map` mobile switcher with automatic map handoff on placement).
- [`audio-lab.html`](./audio-lab.html) — **#113 Basque Soundscape & A/B Music Lab** (`sample-a-urumea-dawn.wav` vs `sample-b-kosta-sua.wav`, seasonal/place ambience, event cues, fast-forward coalescing, and background/foreground pause/resume).
- [`audio-engine.js`](./audio-engine.js) & [`audio/PROVENANCE.md`](./audio/PROVENANCE.md) — Web Audio API soundscape engine (`etxeak_proto_audio_v1`) + original procedural acoustic WAVs.
- [`shared/`](./shared/) — Contextual `ⓘ` help (`550ms` desktop hover delay + non-destructive touch tap + keyboard `Escape` focus return), 9-topic searchable In-Game Guide, remappable QWERTY/QWERTZ shortcut manager (`etxeak_proto_shortcuts_v1`, `.` hold-repeat blocked, typing-guard safe), and shared simulation controller.
- [`fixtures/`](./fixtures/) & [`generate-fixtures.mjs`](./generate-fixtures.mjs) — Three validated `etxeak-save` v1 saves (`early-game-1102.json`, `late-game-1365.json`, `crowded-warnings-1366.json`).
- [`screenshots/`](./screenshots/) — Real Chrome PC (`1440×900`) and Emulated Phone Portrait (`390×844`) captures of Baseline, Direction A, Direction B, and Audio Lab.

## Honest Verification Scope

- **Method:** Expert heuristic walkthrough + automated real-Chrome Playwright harness (`0` external unbriefed human participants in this pre-selection stage).
- **Devices:** PC desktop tested in real Google Chrome (`1440×900`); phone portrait tested in **Emulated Phone Portrait (`390×844`, `is_mobile=True`, `has_touch=True`, `device_scale_factor=2`)**. **Physical-phone verification: PENDING.**
