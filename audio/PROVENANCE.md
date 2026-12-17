# Audio Samples Provenance & Palette Notes (#113)

Both A/B music direction samples are **100% original procedural acoustic syntheses** generated directly by `generate_audio_samples.py` (Python 3 stdlib `math`/`wave`/`struct`, 44,100 Hz mono 16-bit PCM WAV) and authored specifically for Etxeak under the repository's own license (zero third-party samples or clearing risk).

| Sample | File | Duration | Size | Acoustic Palette & Mood | Silence Strategy |
|---|---|---|---|---|---|
| **Direction A** | `sample-a-urumea-dawn.wav` | 28.0s | ~2.47 MB | **Urumea Dawn:** Studio-clean Basque Dorian wooden flute (`D5 -> C5 -> A4 -> B4 -> A4 -> G4 -> F4`), warm plucked fifths (`D3`, `A3`, `C3`), and light valley acoustic reverb (phase-integrated oscillators, zero artificial noise hiss). | Three serene pastoral phrases separated by 2.4–2.6s open valley rests and fading cleanly to silence at the 28.0s loop boundary. |
| **Direction B** | `sample-b-kosta-sua.wav` | 28.0s | ~2.47 MB | **Kosta eta Sua:** Restrained coastal hearth: warm A Aeolian wooden harp arpeggios, soft low `A2`/`E3` fifth drone swell, delicate flute echo, and warm chamber resonance. | Three sparse coastal harp figures separated by 2.2–2.4s stillness and clean 2.4s decay into loop boundary silence. |

### Seasonal & Place Ambience + Event Cues (`../audio-engine.js` / `src/audio.js`)
- **Zero extra binary download** for ambience and cues: synthesized live via Web Audio API only after a user gesture.
- **Seasonal & Place Ambience:** Smoothly crossfades gentle filtered air/wind, distant spring birdsong, summer meadow warmth, autumn hearth warmth, and winter coastal swell (richer coastal swell for coastal settlements like Zarautz or Jaizkibel), tuned gently behind the main music track.
- **Event Cues & Subtle Building Foley:** Distinct non-jarring timber/stone chime (`construction_complete`), warm rising fifth (`household_event` birth/marriage), solemn low fourth (`succession_warning`), muted two-pulse wooden horn (`urgent_warning`, always paired with full visual UI), plus subtle wooden/iron/stone building click accents and soft worked-building seasonal pulses. Optional soft UI tick (`ui_click`, default **OFF**).
- **Anti-Stacking & Lifecycle:** Cue cooldowns (`2200ms` per category) prevent cue spam during fast-forward; music tracks route at unity element volume through `musicGain -> masterGain` without double attenuation and do **not** restart on season advance or reload/resume; `visibilitychange` / `pagehide` ramps gain to `0` and suspends `AudioContext` in the background without replaying queued cues on foreground return.
