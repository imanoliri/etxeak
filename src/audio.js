/**
 * Etxeak Soundscape Engine (#113)
 * - Autoplay-safe: creates/resumes AudioContext strictly on explicit user gesture.
 * - Persistent preferences in localStorage (`etxeak-audio-prefs-v1`).
 * - Default music track: Urumea Dawn ("a"); toggleable variant B: Kosta eta Sua ("b"); or "off".
 * - Restrained seasonal/place ambience (valley vs coast) + coalesced non-stacking event cues.
 * - Background/foreground pause via visibilitychange/pagehide without restarting tracks or replaying cues.
 */

export const AUDIO_STORAGE_KEY = "etxeak-audio-prefs-v1";
export const CUE_COOLDOWN_MS = 2200;

export const AUDIO_TRACKS = Object.freeze([
  {
    id: "a",
    label: "Urumea Dawn",
    isDefault: true,
    subtitle: "Default · Basque Dorian flute, guitar & tabor",
    url: "./audio/sample-a-urumea-dawn.wav"
  },
  {
    id: "b",
    label: "Kosta eta Sua",
    isDefault: false,
    subtitle: "Variant B · Coastal harp, alboka swell & Atlantic air",
    url: "./audio/sample-b-kosta-sua.wav"
  },
  {
    id: "off",
    label: "Music Off",
    isDefault: false,
    subtitle: "Seasonal ambience & event cues only",
    url: null
  }
]);

export const DEFAULT_AUDIO_PREFS = Object.freeze({
  master: 0.72,
  music: 0.55,
  ambience: 0.48,
  sfx: 0.70,
  muted: false,
  uiClicks: false,
  selectedTrack: "a",
  musicPaused: false
});

const TRACK_URL_BY_ID = Object.freeze(
  Object.fromEntries(AUDIO_TRACKS.filter((t) => t.url).map((t) => [t.id, t.url]))
);

const COASTAL_SCENARIO_IDS = new Set(["etxeberria-zarautz", "bidasoa-jaizkibel"]);

function clamp01(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function resolveStorage(explicitStorage = undefined) {
  if (explicitStorage !== undefined) {
    return explicitStorage &&
      typeof explicitStorage.getItem === "function" &&
      typeof explicitStorage.setItem === "function"
      ? explicitStorage
      : null;
  }
  try {
    const s = globalThis?.localStorage;
    return s && typeof s.getItem === "function" && typeof s.setItem === "function" ? s : null;
  } catch {
    return null;
  }
}

export function loadAudioPrefs(storage = undefined) {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_AUDIO_PREFS };
  try {
    const raw = target.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    const parsed = JSON.parse(raw);
    return {
      master: clamp01(parsed.master ?? DEFAULT_AUDIO_PREFS.master),
      music: clamp01(parsed.music ?? DEFAULT_AUDIO_PREFS.music),
      ambience: clamp01(parsed.ambience ?? DEFAULT_AUDIO_PREFS.ambience),
      sfx: clamp01(parsed.sfx ?? DEFAULT_AUDIO_PREFS.sfx),
      muted: Boolean(parsed.muted),
      uiClicks: Boolean(parsed.uiClicks),
      selectedTrack: ["a", "b", "off"].includes(parsed.selectedTrack) ? parsed.selectedTrack : "a",
      musicPaused: Boolean(parsed.musicPaused)
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(prefs, storage = undefined) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(AUDIO_STORAGE_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function resolvePlaceType(state) {
  if (!state) return "valley";
  if (COASTAL_SCENARIO_IDS.has(state.scenarioId)) return "coast";
  if ((state.assets ?? []).some((asset) => asset.type === "port")) return "coast";
  return "valley";
}

export function classifySeasonSummaryCues(summary, state) {
  const cues = [];
  const messages = summary?.messages ?? [];
  const livingCount = (state?.people ?? []).filter((person) => person.alive !== false).length;
  const foodSafe = Math.max(8, livingCount * 2);
  const lowFood = state?.stores ? (state.stores.food ?? 0) < foodSafe : false;

  const hasUrgent =
    Boolean(summary?.invasionBattle) ||
    Boolean(state?.invasions?.active) ||
    lowFood ||
    messages.some((msg) => /shortage|hunger|starv|raider|invasion|attack/i.test(msg));
  if (hasUrgent) cues.push("urgent_warning");

  const hasSuccession = messages.some((msg) =>
    /died|passed away|heir|succession|no heads|widow/i.test(msg)
  );
  if (hasSuccession) cues.push("succession_warning");

  const hasConstruction = messages.some((msg) =>
    /completed|finished building|opened\b|monument|ship built|chartered/i.test(msg)
  );
  if (hasConstruction) cues.push("construction_complete");

  const hasHousehold = messages.some((msg) =>
    /born|birth|married|marriage|era \d|dawned|expedition|returned|americas|voyage/i.test(msg)
  );
  if (hasHousehold) cues.push("household_event");

  return cues;
}

export class EtxeakSoundscape {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl ?? ".";
    this.storage = options.storage;
    this.audioContextFactory = options.audioContextFactory ?? null;
    this.audioElementFactory = options.audioElementFactory ?? null;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.prefs = loadAudioPrefs(this.storage);
    this.ctx = null;
    this.unlocked = false;
    this.inBackground = false;
    this.masterGain = null;
    this.musicGain = null;
    this.ambienceGain = null;
    this.sfxGain = null;

    this.season = "Spring";
    this.place = "valley";
    this.ambienceNodes = null;
    this.ambienceTimers = [];

    this.musicEl = null;
    this.musicSource = null;
    this.activeMusicKey = null;

    this.activeCueVoices = new Map();
    this.lastCueAt = new Map();
    this.listeners = new Set();

    this.stats = {
      unlocked: false,
      contextState: "uninitialized",
      trackStarts: 0,
      trackRestartsOnSeason: 0,
      cuesPlayed: 0,
      coalescedCues: 0,
      stackedVoices: 0,
      backgroundPauses: 0,
      foregroundResumes: 0,
      replayedCuesOnResume: 0,
      lastCueType: null,
      lastSeason: this.season,
      lastPlace: this.place
    };

    this._onVisibilityChange = () => {
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (hidden) this.enterBackground();
      else this.exitBackground();
    };
    this._onPageHide = () => this.enterBackground();
    this._onPageShow = () => this.exitBackground();

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", this._onPageHide);
      window.addEventListener("pageshow", this._onPageShow);
    }
    this._syncGlobalDebug();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    this._syncGlobalDebug();
    for (const fn of this.listeners) {
      try {
        fn(this.getSnapshot());
      } catch {
        // Ignore subscriber error
      }
    }
  }

  _syncGlobalDebug() {
    if (typeof window !== "undefined") {
      window.__etxeakAudioStats = this.getSnapshot();
    }
  }

  getSnapshot() {
    return {
      prefs: { ...this.prefs },
      unlocked: this.unlocked,
      inBackground: this.inBackground,
      season: this.season,
      place: this.place,
      contextState: this.ctx ? this.ctx.state : "uninitialized",
      stats: { ...this.stats }
    };
  }

  async unlockFromGesture() {
    const createCtx =
      this.audioContextFactory ||
      (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)
        ? () => {
            const Ctor = window.AudioContext || window.webkitAudioContext;
            return new Ctor();
          }
        : null);
    if (!createCtx) return false;

    if (!this.ctx) {
      this.ctx = createCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this._applyVolumes(0.02);
    }

    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Browser blocked non-gesture resume
      }
    }

    this.unlocked = this.ctx.state === "running";
    this.stats.unlocked = this.unlocked;
    this.stats.contextState = this.ctx.state;

    if (this.unlocked) {
      this._ensureAmbienceBed();
      if (!this.prefs.muted && !this.prefs.musicPaused && this.prefs.selectedTrack !== "off") {
        this._ensureMusicPlaying();
      }
    }
    this._emit();
    return this.unlocked;
  }

  updatePrefs(patch) {
    const prevTrack = this.prefs.selectedTrack;
    const prevPaused = this.prefs.musicPaused;
    this.prefs = {
      ...this.prefs,
      ...patch
    };
    this.prefs.master = clamp01(this.prefs.master);
    this.prefs.music = clamp01(this.prefs.music);
    this.prefs.ambience = clamp01(this.prefs.ambience);
    this.prefs.sfx = clamp01(this.prefs.sfx);
    this.prefs.muted = Boolean(this.prefs.muted);
    this.prefs.uiClicks = Boolean(this.prefs.uiClicks);
    this.prefs.musicPaused = Boolean(this.prefs.musicPaused);
    if (!["a", "b", "off"].includes(this.prefs.selectedTrack)) {
      this.prefs.selectedTrack = "a";
    }
    saveAudioPrefs(this.prefs, this.storage);
    this._applyVolumes(0.08);

    if (this.unlocked) {
      if (this.prefs.muted || this.prefs.musicPaused || this.prefs.selectedTrack === "off") {
        this._pauseMusicElement();
      } else if (
        prevTrack !== this.prefs.selectedTrack ||
        prevPaused !== this.prefs.musicPaused ||
        !this.musicEl ||
        this.musicEl.paused
      ) {
        this._ensureMusicPlaying({ forceSwitch: prevTrack !== this.prefs.selectedTrack });
      }
    }
    this._emit();
  }

  toggleMute() {
    this.updatePrefs({ muted: !this.prefs.muted });
    return this.prefs.muted;
  }

  setScene({ season, place } = {}) {
    const nextSeason = season || this.season;
    const nextPlace = place || this.place;
    const changed = nextSeason !== this.season || nextPlace !== this.place;
    this.season = nextSeason;
    this.place = nextPlace;
    this.stats.lastSeason = this.season;
    this.stats.lastPlace = this.place;
    if (changed && this.unlocked && this.ambienceNodes) {
      this._updateAmbienceProfile();
    }
    this._emit();
  }

  enterBackground() {
    if (this.inBackground) return;
    this.inBackground = true;
    this.stats.backgroundPauses += 1;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.04);
      if (this.ctx.state === "running") {
        this.ctx.suspend().catch(() => {});
      }
    }
    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
    this._emit();
  }

  exitBackground() {
    if (!this.inBackground) return;
    this.inBackground = false;
    this.stats.foregroundResumes += 1;
    this._emit();
    if (this.ctx && this.unlocked) {
      this.ctx
        .resume()
        .then(() => {
          this._applyVolumes(0.18);
          if (!this.prefs.muted && !this.prefs.musicPaused && this.prefs.selectedTrack !== "off") {
            this._ensureMusicPlaying({ forceSwitch: false });
          }
          this.stats.contextState = this.ctx.state;
          this._emit();
        })
        .catch(() => {
          this.stats.contextState = this.ctx?.state ?? "suspended";
          this._emit();
        });
    }
  }

  _applyVolumes(tau = 0.06) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const master = this.prefs.muted || this.inBackground ? 0 : this.prefs.master;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(master, now, tau);
    this.musicGain.gain.setTargetAtTime(this.prefs.music, now, tau);
    this.ambienceGain.gain.setTargetAtTime(this.prefs.ambience, now, tau);
    this.sfxGain.gain.setTargetAtTime(this.prefs.sfx, now, tau);
    if (this.musicEl) {
      this.musicEl.volume =
        this.prefs.muted || this.inBackground ? 0 : clamp01(this.prefs.master * this.prefs.music);
    }
  }

  _ensureMusicPlaying({ forceSwitch = false } = {}) {
    const key = this.prefs.selectedTrack;
    if (key === "off" || this.prefs.muted || this.prefs.musicPaused || this.inBackground) return;

    const rel = TRACK_URL_BY_ID[key];
    if (!rel) return;
    const url = `${this.baseUrl.replace(/\/$/, "")}/${rel.replace(/^\.\//, "")}`;

    const makeAudio =
      this.audioElementFactory ||
      (typeof Audio !== "undefined" ? (srcUrl) => new Audio(srcUrl) : null);
    if (!makeAudio) return;

    if (!this.musicEl) {
      this.musicEl = makeAudio(url);
      this.musicEl.loop = true;
      this.musicEl.preload = "auto";
      this.activeMusicKey = key;
      this.stats.trackStarts += 1;
      if (this.ctx && typeof this.ctx.createMediaElementSource === "function") {
        try {
          this.musicSource = this.ctx.createMediaElementSource(this.musicEl);
          this.musicSource.connect(this.musicGain);
        } catch {
          // Fallback to direct Audio element volume
        }
      }
    } else if (forceSwitch || this.activeMusicKey !== key) {
      this.musicEl.pause();
      this.musicEl.src = url;
      this.musicEl.currentTime = 0;
      this.activeMusicKey = key;
      this.stats.trackStarts += 1;
    }

    this._applyVolumes(0.1);
    if (this.musicEl.paused && typeof this.musicEl.play === "function") {
      Promise.resolve(this.musicEl.play()).catch(() => {});
    }
  }

  _pauseMusicElement() {
    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
  }

  _ensureAmbienceBed() {
    if (!this.ctx || this.ambienceNodes) return;

    const len = this.ctx.sampleRate * 4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 1.8;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = buf;
    noiseSrc.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 340;
    filter.Q.value = 0.85;

    const bedGain = this.ctx.createGain();
    bedGain.gain.value = 0.06;

    const lfo = this.ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.14;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.028;

    lfo.connect(lfoDepth);
    lfoDepth.connect(bedGain.gain);
    noiseSrc.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(this.ambienceGain);

    noiseSrc.start();
    lfo.start();

    this.ambienceNodes = { noiseSrc, filter, bedGain, lfo, lfoDepth };
    this._updateAmbienceProfile();

    const id = setInterval(() => {
      if (!this.ctx || !this.unlocked || this.inBackground || this.prefs.muted) return;
      this._playSubtlePlaceDetail();
    }, 3400);
    this.ambienceTimers.push(id);
  }

  _updateAmbienceProfile() {
    if (!this.ctx || !this.ambienceNodes) return;
    const now = this.ctx.currentTime;
    const { filter, bedGain, lfo, lfoDepth } = this.ambienceNodes;
    const profiles = {
      Spring: { freq: 380, q: 0.7, level: 0.045, lfoHz: 0.12, depth: 0.018 },
      Summer: { freq: 440, q: 0.65, level: 0.04, lfoHz: 0.1, depth: 0.015 },
      Autumn: { freq: 290, q: 0.9, level: 0.058, lfoHz: 0.18, depth: 0.024 },
      Winter: { freq: 230, q: 1.15, level: 0.08, lfoHz: 0.24, depth: 0.036 }
    };
    const prof = profiles[this.season] || profiles.Spring;
    const isCoast = this.place === "coast";
    const targetFreq = isCoast ? prof.freq * 0.85 : prof.freq;
    const targetLevel = isCoast ? prof.level * 1.28 : prof.level;
    const targetLfo = isCoast ? 0.15 : prof.lfoHz;

    filter.frequency.setTargetAtTime(targetFreq, now, 0.6);
    filter.Q.setTargetAtTime(prof.q, now, 0.6);
    bedGain.gain.setTargetAtTime(targetLevel, now, 0.6);
    lfo.frequency.setTargetAtTime(targetLfo, now, 0.6);
    lfoDepth.gain.setTargetAtTime(prof.depth, now, 0.6);
  }

  _playSubtlePlaceDetail() {
    if (!this.ctx || this.ctx.state !== "running" || this.prefs.ambience <= 0.02) return;
    const now = this.ctx.currentTime;
    if (this.season === "Spring" || this.season === "Summer") {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const base = this.season === "Spring" ? 1680 : 1420;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.22, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, now + 0.15);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (this.season === "Autumn") {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
      g.gain.setValueAtTime(0.014, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  playCue(type, { force = false } = {}) {
    if (type === "ui_click" && !this.prefs.uiClicks) {
      return { played: false, reason: "ui_clicks_disabled" };
    }
    if (this.inBackground || this.prefs.muted) {
      return { played: false, reason: this.inBackground ? "background" : "muted" };
    }
    if (!this.ctx || !this.unlocked || this.ctx.state !== "running") {
      return { played: false, reason: "locked_awaiting_gesture" };
    }

    const nowMs = this.nowFn();
    const cooldown = type === "ui_click" ? 90 : CUE_COOLDOWN_MS;
    const prevMs = this.lastCueAt.get(type) ?? 0;
    const activeCount = this.activeCueVoices.get(type) ?? 0;

    if (!force && (nowMs - prevMs < cooldown || activeCount >= 1)) {
      this.stats.coalescedCues += 1;
      this._emit();
      return { played: false, reason: "coalesced_anti_stack" };
    }

    this.lastCueAt.set(type, nowMs);
    this.activeCueVoices.set(type, activeCount + 1);
    if (activeCount >= 1) {
      this.stats.stackedVoices += 1;
    }

    this.stats.cuesPlayed += 1;
    this.stats.lastCueType = type;

    const releaseMs = this._synthesizeCue(type);
    setTimeout(() => {
      const cur = this.activeCueVoices.get(type) ?? 1;
      this.activeCueVoices.set(type, Math.max(0, cur - 1));
    }, releaseMs);

    this._emit();
    return { played: true, type };
  }

  _synthesizeCue(type) {
    const now = this.ctx.currentTime;
    const playTone = (freq, startOffset, dur, gainPeak, wave = "triangle") => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      g.gain.setValueAtTime(0.0001, now + startOffset);
      g.gain.linearRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.03);
    };

    if (type === "construction_complete") {
      playTone(293.66, 0.0, 0.35, 0.14, "triangle");
      playTone(440.0, 0.11, 0.42, 0.13, "triangle");
      playTone(587.33, 0.23, 0.65, 0.11, "sine");
      return 920;
    }
    if (type === "household_event") {
      playTone(329.63, 0.0, 0.4, 0.11, "sine");
      playTone(493.88, 0.14, 0.58, 0.1, "sine");
      return 750;
    }
    if (type === "succession_warning") {
      playTone(293.66, 0.0, 0.48, 0.12, "triangle");
      playTone(220.0, 0.18, 0.72, 0.13, "triangle");
      return 920;
    }
    if (type === "urgent_warning") {
      playTone(196.0, 0.0, 0.24, 0.15, "sawtooth");
      playTone(196.0, 0.26, 0.34, 0.14, "triangle");
      return 650;
    }
    playTone(520, 0.0, 0.045, 0.04, "triangle");
    return 70;
  }

  destroy() {
    for (const id of this.ambienceTimers) clearInterval(id);
    this.ambienceTimers = [];
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("pagehide", this._onPageHide);
      window.removeEventListener("pageshow", this._onPageShow);
    }
    this._pauseMusicElement();
    if (this.ctx && typeof this.ctx.close === "function") {
      Promise.resolve(this.ctx.close()).catch(() => {});
    }
  }
}
