# Audio Samples Provenance & Palette Notes (#113)

Both A/B music direction samples are **100% original procedural acoustic syntheses** generated directly by `generate_audio_samples.py` (Python 3 stdlib `math`/`wave`/`struct`, 22,050 Hz mono 16-bit PCM WAV) and authored specifically for Etxeak under the repository's own license (zero third-party samples or clearing risk).

| Sample | File | Duration | Size | Acoustic Palette & Mood | Silence Strategy |
|---|---|---|---|---|---|
| **Direction A** | `sample-a-urumea-dawn.wav` | 20.0s | ~882 KB | **Urumea Dawn:** Basque Dorian *txistu*-inspired breathy wooden flute, warm plucked guitar/harp fifths, and sparse soft *danbolin* tabor pulse. | Two 6s pastoral phrases separated by a 3.4s open valley rest and fading cleanly into 3s silence. |
| **Direction B** | `sample-b-kosta-sua.wav` | 20.0s | ~882 KB | **Kosta eta Sua:** Restrained coastal hearth: sparse wooden harp arpeggios in A Aeolian, soft low *alboka*-style fifth swell, and gentle Atlantic air texture. | Sparse 4–6s harp figures separated by 3.6s coastal quiet and open resonance decay. |

### Seasonal & Place Ambience + Event Cues (`../audio-engine.js`)
- **Zero extra binary download** for ambience and cues: synthesized live via Web Audio API only after a user gesture.
- **Seasonal & Place Ambience:** Smoothly crossfades gentle filtered air/wind, distant spring birdsong, summer livestock/meadow warmth, autumn hearth crackle, and winter rain/coastal swell (stronger coastal swell for coastal settlements like Getaria or Hondarribia).
- **Event Cues:** Distinct non-jarring timber/stone chime (`construction_complete`), warm rising fifth (`household_event` birth/marriage), solemn low fourth (`succession_warning`), and muted two-pulse wooden horn (`urgent_warning`, always paired with full visual UI). Optional soft wood tick (`ui_click`, default **OFF**).
- **Anti-Stacking & Lifecycle:** Cue cooldowns (`2200ms` per category) prevent cue spam during fast-forward; music tracks do **not** restart on season advance or reload/resume; `visibilitychange` / `pagehide` ramps gain to `0` and suspends `AudioContext` in the background without replaying queued cues on foreground return.
