import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  AUDIO_STORAGE_KEY,
  AUDIO_TRACKS,
  DEFAULT_AUDIO_PREFS,
  EtxeakSoundscape,
  classifySeasonSummaryCues,
  extractWorkedBuildingKinds,
  loadAudioPrefs,
  normalizeBuildingKind,
  resolvePlaceType,
  saveAudioPrefs
} from "../src/audio.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function createFakeAudioContext() {
  const makeGain = () => ({
    gain: {
      value: 0,
      cancelScheduledValues() {},
      setTargetAtTime(val) {
        this.value = val;
      },
      setValueAtTime(val) {
        this.value = val;
      },
      linearRampToValueAtTime(val) {
        this.value = val;
      },
      exponentialRampToValueAtTime(val) {
        this.value = val;
      }
    },
    connect() {}
  });
  const ctx = {
    state: "suspended",
    sampleRate: 22050,
    currentTime: 0,
    destination: {},
    createGain: makeGain,
    createBuffer: (_ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ buffer: null, loop: false, connect() {}, start() {}, stop() {} }),
    createBiquadFilter: () => ({
      type: "bandpass",
      frequency: { value: 300, setTargetAtTime() {} },
      Q: { value: 1, setTargetAtTime() {} },
      connect() {}
    }),
    createOscillator: () => ({
      type: "sine",
      frequency: { value: 440, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
      start() {},
      stop() {}
    }),
    createMediaElementSource: () => ({ connect() {} }),
    resume: async () => {
      ctx.state = "running";
    },
    suspend: async () => {
      ctx.state = "suspended";
    },
    close: async () => {
      ctx.state = "closed";
    }
  };
  return ctx;
}

function createFakeAudioElement(src) {
  return {
    src,
    loop: false,
    preload: "auto",
    paused: true,
    volume: 1,
    currentTime: 0,
    play() {
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    }
  };
}

test("audio catalog sets Urumea Dawn ('a') as default and exposes Kosta eta Sua ('b') plus 'off'", () => {
  const repoRoot = process.cwd();
  assert.equal(DEFAULT_AUDIO_PREFS.selectedTrack, "a");
  assert.equal(DEFAULT_AUDIO_PREFS.uiClicks, false);

  const trackIds = AUDIO_TRACKS.map((t) => t.id);
  assert.deepEqual(trackIds, ["a", "b", "off"]);
  assert.equal(AUDIO_TRACKS.find((t) => t.id === "a")?.isDefault, true);
  assert.equal(AUDIO_TRACKS.find((t) => t.id === "b")?.label, "Kosta eta Sua");

  for (const rel of ["audio/sample-a-urumea-dawn.wav", "audio/sample-b-kosta-sua.wav", "audio/PROVENANCE.md"]) {
    assert.equal(fs.existsSync(path.join(repoRoot, rel)), true, `Missing production audio file: ${rel}`);
  }
});

test("audio preferences persist and clamp cleanly in storage", () => {
  const storage = createMemoryStorage();
  assert.equal(loadAudioPrefs(storage).selectedTrack, "a");

  saveAudioPrefs(
    { master: 1.5, music: 0.4, ambience: -0.2, sfx: 0.8, muted: true, selectedTrack: "b", uiClicks: false },
    storage
  );
  const loaded = loadAudioPrefs(storage);
  assert.equal(loaded.selectedTrack, "b");
  assert.equal(loaded.muted, true);
  assert.equal(loaded.master, 1);
  assert.equal(loaded.ambience, 0);
  assert.ok(storage.getItem(AUDIO_STORAGE_KEY));
});

test("EtxeakSoundscape unlocks only on gesture, switches tracks without season restart, coalesces fast-forward cues, and suspends in background", async () => {
  const storage = createMemoryStorage();
  let fakeNow = 10000;
  const sound = new EtxeakSoundscape({
    storage,
    nowFn: () => fakeNow,
    audioContextFactory: () => createFakeAudioContext(),
    audioElementFactory: (src) => createFakeAudioElement(src)
  });

  // Pre-gesture: remains locked and does not play cues
  assert.equal(sound.unlocked, false);
  assert.equal(sound.playCue("construction_complete").reason, "locked_awaiting_gesture");

  // Unlock via user gesture
  const unlocked = await sound.unlockFromGesture();
  assert.equal(unlocked, true);
  assert.equal(sound.prefs.selectedTrack, "a");
  assert.equal(sound.stats.trackStarts, 1);
  assert.equal(sound.musicEl.paused, false);
  assert.equal(sound.musicEl.volume, 1);
  assert.equal(sound.musicGain.gain.value, sound.prefs.music);
  assert.match(sound.musicEl.src, /sample-a-urumea-dawn\.wav/);

  // Toggle Variant B -> switches source & persists
  sound.updatePrefs({ selectedTrack: "b" });
  assert.equal(loadAudioPrefs(storage).selectedTrack, "b");
  assert.equal(sound.stats.trackStarts, 2);
  assert.match(sound.musicEl.src, /sample-b-kosta-sua\.wav/);

  // Changing season / place never restarts music track
  sound.setScene({ season: "Autumn", place: "coast" });
  sound.setScene({ season: "Winter", place: "valley" });
  assert.equal(sound.stats.trackStarts, 2);
  assert.equal(sound.stats.trackRestartsOnSeason, 0);

  // Rapid fast-forward cues coalesce within 2200ms window without stacking voices
  assert.equal(sound.playCue("construction_complete").played, true);
  fakeNow += 100;
  assert.equal(sound.playCue("construction_complete").reason, "coalesced_anti_stack");
  fakeNow += 100;
  assert.equal(sound.playCue("construction_complete").reason, "coalesced_anti_stack");
  assert.equal(sound.stats.stackedVoices, 0);
  assert.equal(sound.stats.coalescedCues, 2);

  // Wait beyond cooldown and release timeout
  fakeNow += 3000;
  sound.activeCueVoices.clear();
  assert.equal(sound.playCue("urgent_warning").played, true);

  // Background pause -> foreground resume does not replay cues or restart track
  sound.enterBackground();
  assert.equal(sound.inBackground, true);
  assert.equal(sound.musicEl.paused, true);
  assert.equal(sound.playCue("household_event").reason, "background");

  sound.exitBackground();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(sound.inBackground, false);
  assert.equal(sound.musicEl.paused, false);
  assert.equal(sound.stats.trackStarts, 2);
  assert.equal(sound.stats.replayedCuesOnResume, 0);

  sound.destroy();
});

test("resolvePlaceType and classifySeasonSummaryCues identify coast vs valley and prioritized cues", () => {
  assert.equal(resolvePlaceType({ scenarioId: "etxeberria-zarautz", assets: [] }), "coast");
  assert.equal(resolvePlaceType({ scenarioId: "irizar-etxezarreta", assets: [] }), "valley");
  assert.equal(resolvePlaceType({ scenarioId: "irizar-etxezarreta", assets: [{ type: "port" }] }), "coast");

  const cues = classifySeasonSummaryCues(
    {
      messages: [
        "New field completed.",
        "Era 2 (Herriak & Ports) dawned in 1200.",
        "Eneko Irizar died at age 64."
      ],
      invasionBattle: null
    },
    {
      stores: { food: 3 },
      people: [{ alive: true }, { alive: true }, { alive: true }, { alive: true }, { alive: true }],
      invasions: { active: null }
    }
  );
  assert.deepEqual(cues, [
    "urgent_warning",
    "succession_warning",
    "construction_complete",
    "household_event"
  ]);
});

test("extractWorkedBuildingKinds prioritizes and deduplicates worked assets and construction projects", () => {
  assert.equal(normalizeBuildingKind("smithy"), "smithy");
  assert.equal(normalizeBuildingKind("unknown_type"), "etxe");

  const worked = extractWorkedBuildingKinds(
    {
      activities: [
        { targetType: "asset", targetId: "a-field" },
        { targetType: "asset", targetId: "a-field-2" },
        { targetType: "project", targetId: "p-1" },
        { targetType: "asset", targetId: "a-smithy" },
        { targetType: "asset", targetId: "a-mine" }
      ]
    },
    {
      assets: [
        { id: "a-field", type: "field" },
        { id: "a-field-2", type: "field" },
        { id: "a-smithy", type: "smithy" },
        { id: "a-mine", type: "ironMine" }
      ]
    }
  );
  assert.deepEqual(worked, ["smithy", "ironMine", "project", "field"]);
});

test("building click & worked-building foley debounce rapidly, cap voices, suppress under priority cues, and cancel on background", async () => {
  const storage = createMemoryStorage();
  let fakeNow = 50000;
  const sound = new EtxeakSoundscape({
    storage,
    nowFn: () => fakeNow,
    audioContextFactory: () => createFakeAudioContext(),
    audioElementFactory: (src) => createFakeAudioElement(src)
  });

  // Pre-gesture blocked
  assert.equal(sound.playBuildingClick("etxe").reason, "locked_awaiting_gesture");
  assert.equal(sound.playWorkedBuildings(["field"]).reason, "locked_awaiting_gesture");

  await sound.unlockFromGesture();

  // Click plays for etxe and debounces rapid clicks within 220ms
  const c1 = sound.playBuildingClick("hiri");
  assert.equal(c1.played, true);
  assert.equal(c1.kind, "hiri");
  fakeNow += 80;
  assert.equal(sound.playBuildingClick("smithy").reason, "coalesced_anti_stack");
  fakeNow += 300;
  assert.equal(sound.playBuildingClick("smithy").played, true);
  assert.equal(sound.stats.buildingClicksPlayed, 2);

  // Worked buildings: suppressed when priority cue present
  assert.equal(sound.playWorkedBuildings(["smithy", "field"], { hasPriorityCue: true }).reason, "suppressed_by_priority_cue");

  // Plays max 2 deduplicated kinds per turn & debounces rapid fast-forward within 2400ms
  const w1 = sound.playWorkedBuildings(["smithy", "field", "forest", "smithy"]);
  assert.equal(w1.played, true);
  assert.deepEqual(w1.kinds, ["smithy", "field"]);
  assert.equal(sound.workStaggerTimers.length, 1);

  fakeNow += 400;
  assert.equal(sound.playWorkedBuildings(["forest"]).reason, "coalesced_anti_stack");
  assert.equal(sound.stats.buildingWorkPlayed, 1);
  assert.equal(sound.stats.stackedVoices, 0);

  // Backgrounding cancels pending stagger timer immediately
  sound.enterBackground();
  assert.equal(sound.workStaggerTimers.length, 0);
  assert.equal(sound.playBuildingClick("mine").reason, "background");

  sound.destroy();
});

function parsePcm16MonoWav(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WAVE");
  const audioFormat = buf.readUInt16LE(20);
  const numChannels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bitsPerSample = buf.readUInt16LE(34);
  assert.equal(audioFormat, 1);
  assert.equal(numChannels, 1);
  assert.equal(bitsPerSample, 16);

  let offset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "data") {
      dataOffset = offset + 8;
      dataSize = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  assert.ok(dataOffset > 0 && dataSize > 0, `Missing data chunk in ${filePath}`);
  const count = Math.floor(dataSize / 2);
  const samples = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    samples[i] = buf.readInt16LE(dataOffset + i * 2) / 32768;
  }
  return { sampleRate, samples };
}

function goertzelEnergy(samples, sampleRate, startSec, endSec, targetHz) {
  const i0 = Math.max(0, Math.round(startSec * sampleRate));
  const i1 = Math.min(samples.length, Math.round(endSec * sampleRate));
  const omega = (2 * Math.PI * targetHz) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let sPrev = 0;
  let sPrev2 = 0;
  for (let i = i0; i < i1; i += 1) {
    const s = samples[i] + coeff * sPrev - sPrev2;
    sPrev2 = sPrev;
    sPrev = s;
  }
  const n = Math.max(1, i1 - i0);
  return (sPrev2 * sPrev2 + sPrev * sPrev - coeff * sPrev * sPrev2) / (n * n);
}

test("generated soundtrack WAVs have 44.1kHz fidelity, clean loop boundaries, no clipping, and pitch-accurate D5 motif", () => {
  const repoRoot = process.cwd();
  for (const rel of ["audio/sample-a-urumea-dawn.wav", "audio/sample-b-kosta-sua.wav"]) {
    const { sampleRate, samples } = parsePcm16MonoWav(path.join(repoRoot, rel));
    assert.equal(sampleRate, 44100, `${rel} must be 44100 Hz`);
    const duration = samples.length / sampleRate;
    assert.ok(duration >= 24 && duration <= 32, `${rel} duration ${duration.toFixed(1)}s out of range`);

    let peak = 0;
    let boundaryMax = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
      if (i < 200 || i >= samples.length - 200) {
        if (a > boundaryMax) boundaryMax = a;
      }
    }
    assert.ok(peak >= 0.65 && peak <= 0.90, `${rel} peak ${peak.toFixed(3)} out of [0.65, 0.90]`);
    assert.ok(boundaryMax < 0.002, `${rel} boundaryMax ${boundaryMax.toFixed(5)} too high for click-free loop`);
  }

  const urumea = parsePcm16MonoWav(path.join(repoRoot, "audio/sample-a-urumea-dawn.wav"));
  const d5Energy = goertzelEnergy(urumea.samples, urumea.sampleRate, 0.45, 0.95, 587.33);
  const offLowEnergy = goertzelEnergy(urumea.samples, urumea.sampleRate, 0.45, 0.95, 540.0);
  const offHighEnergy = goertzelEnergy(urumea.samples, urumea.sampleRate, 0.45, 0.95, 635.0);
  const dominantRatio = d5Energy / Math.max(1e-12, offLowEnergy, offHighEnergy);
  assert.ok(dominantRatio > 50, `Expected D5 pitch stability ratio > 50x, got ${dominantRatio.toFixed(1)}x`);
});
