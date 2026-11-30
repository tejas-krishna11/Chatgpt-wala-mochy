// ============================================================================
// The audio lab's sound: eq presets and curve math, autoeq profiles,
// Mochy Music Audio FX Suite (reverb, spatial/crossfeed/8D, compressor/loudness,
// speed/pitch, crossfade/transport fades), and the player's web audio chain
// ============================================================================
(function () {
  "use strict";

  const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const OCTAVE_Q = 1.41;
  const MIN_Q = 0.1;
  const MAX_Q = 18;
  const MIN_GAIN_DB = -18;
  const MAX_GAIN_DB = 18;
  const TRANSPORT_FADE_SEC = 0.12;

  const EQ_PRESETS = [
    { id: "flat", name: "Flat", gains: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
    { id: "acoustic", name: "Acoustic", gains: [4.5, 4.5, 3.5, 1.0, 1.5, 1.5, 3.0, 3.5, 3.0, 1.5] },
    { id: "bass_boost", name: "Bass Booster", gains: [5.5, 4.5, 3.5, 2.5, 1.2, 0.0, 0.0, 0.0, 0.0, 0.0] },
    { id: "bass_cut", name: "Bass Reducer", gains: [-5.5, -4.5, -3.5, -2.5, -1.2, 0.0, 0.0, 0.0, 0.0, 0.0] },
    { id: "classical", name: "Classical", gains: [4.5, 3.5, 3.0, 2.5, -1.5, -1.5, 0.0, 2.0, 3.0, 3.5] },
    { id: "dance", name: "Dance", gains: [3.5, 6.5, 5.0, 0.0, 2.0, 3.5, 5.0, 4.5, 3.5, 0.0] },
    { id: "deep", name: "Deep", gains: [5.0, 3.5, 1.5, 1.0, 3.0, 2.5, 1.5, -2.0, -3.5, -4.5] },
    { id: "electronic", name: "Electronic", gains: [4.5, 4.0, 1.5, 0.0, -2.0, 2.0, 1.0, 1.5, 4.5, 5.0] },
    { id: "hiphop", name: "Hip-Hop", gains: [5.0, 4.0, 1.5, 3.0, -1.0, -1.0, 1.5, -0.5, 2.0, 3.0] },
    { id: "jazz", name: "Jazz", gains: [4.0, 3.0, 1.5, 2.0, -1.5, -1.5, 0.0, 1.5, 3.0, 3.5] },
    { id: "loudness", name: "Loudness", gains: [6.0, 4.0, 0.0, 0.0, -2.0, 0.0, -1.0, -5.0, 5.0, 1.0] },
    { id: "lounge", name: "Lounge", gains: [-3.0, -1.5, -0.5, 1.5, 4.0, 2.5, 0.0, -1.5, 2.0, 1.0] },
    { id: "piano", name: "Piano", gains: [3.0, 2.0, 0.0, 2.5, 3.0, 1.5, 3.5, 4.5, 3.0, 3.5] },
    { id: "pop", name: "Pop", gains: [-1.5, -1.0, 0.0, 2.0, 4.0, 4.0, 2.0, 0.0, -1.0, -1.5] },
    { id: "rnb", name: "R&B", gains: [2.5, 7.0, 5.5, 1.5, -2.5, -1.5, 2.5, 3.0, 3.0, 3.5] },
    { id: "rock", name: "Rock", gains: [5.0, 4.0, 3.0, 1.5, -0.5, -1.0, 0.5, 2.5, 3.5, 4.5] },
    { id: "small_speakers", name: "Small Speakers", gains: [5.5, 4.0, 3.5, 2.5, 1.0, 0.0, -1.0, -2.0, -3.5, -4.0] },
    { id: "spoken", name: "Spoken Word", gains: [-3.5, -0.5, 0.0, 0.5, 3.5, 4.5, 5.0, 4.0, 2.5, 0.0] },
    { id: "treble_boost", name: "Treble Booster", gains: [0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 2.5, 3.5, 4.5, 5.5] },
    { id: "treble_cut", name: "Treble Reducer", gains: [0.0, 0.0, 0.0, 0.0, 0.0, -1.0, -2.5, -3.5, -4.5, -5.5] },
    { id: "vocal", name: "Vocal Booster", gains: [-1.5, -3.0, -3.0, 1.5, 3.5, 3.5, 3.0, 1.5, 0.0, -1.5] }
  ];

  // Offline flagship AutoEQ profiles (Harman Over-Ear / In-Ear targets) + live GitHub AutoEQ search support
  const BUILTIN_AUTOEQ_MODELS = [
    {
      model: "Apple AirPods Pro (2nd generation)",
      source: "crinacle",
      rig: "GRAS 43AG-7",
      path: "crinacle/GRAS 43AG-7 in-ear/Apple AirPods Pro 2",
      form: "InEar",
      preamp: -1.8,
      filters: [
        { freq: 31, gain: -2.5, q: 0.7, type: "LSC", enabled: true },
        { freq: 125, gain: -1.4, q: 1.2, type: "PK", enabled: true },
        { freq: 420, gain: 1.2, q: 1.4, type: "PK", enabled: true },
        { freq: 1850, gain: 1.6, q: 1.6, type: "PK", enabled: true },
        { freq: 3400, gain: -1.8, q: 2.2, type: "PK", enabled: true },
        { freq: 7200, gain: 1.8, q: 1.8, type: "PK", enabled: true },
        { freq: 12000, gain: -2.0, q: 0.7, type: "HSC", enabled: true }
      ]
    },
    {
      model: "Apple AirPods Max",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Apple AirPods Max",
      form: "OverEar",
      preamp: -5.4,
      filters: [
        { freq: 52, gain: -2.1, q: 1.1, type: "PK", enabled: true },
        { freq: 180, gain: -1.8, q: 1.2, type: "PK", enabled: true },
        { freq: 620, gain: 1.5, q: 1.6, type: "PK", enabled: true },
        { freq: 2700, gain: 5.2, q: 1.9, type: "PK", enabled: true },
        { freq: 5800, gain: -2.4, q: 2.3, type: "PK", enabled: true },
        { freq: 9200, gain: 3.1, q: 1.4, type: "PK", enabled: true }
      ]
    },
    {
      model: "Sony WH-1000XM5",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Sony WH-1000XM5",
      form: "OverEar",
      preamp: -4.8,
      filters: [
        { freq: 85, gain: -4.2, q: 0.7, type: "LSC", enabled: true },
        { freq: 210, gain: -3.5, q: 1.1, type: "PK", enabled: true },
        { freq: 950, gain: 1.8, q: 1.4, type: "PK", enabled: true },
        { freq: 2800, gain: 4.5, q: 1.7, type: "PK", enabled: true },
        { freq: 5200, gain: 2.2, q: 2.0, type: "PK", enabled: true },
        { freq: 8400, gain: -2.6, q: 2.4, type: "PK", enabled: true }
      ]
    },
    {
      model: "Sony WH-1000XM4",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Sony WH-1000XM4",
      form: "OverEar",
      preamp: -5.2,
      filters: [
        { freq: 105, gain: -5.4, q: 0.7, type: "LSC", enabled: true },
        { freq: 240, gain: -2.8, q: 1.2, type: "PK", enabled: true },
        { freq: 1200, gain: 2.2, q: 1.5, type: "PK", enabled: true },
        { freq: 3100, gain: 4.9, q: 1.8, type: "PK", enabled: true },
        { freq: 6400, gain: -2.0, q: 2.2, type: "PK", enabled: true },
        { freq: 10500, gain: 2.5, q: 0.7, type: "HSC", enabled: true }
      ]
    },
    {
      model: "Sennheiser HD 600",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Sennheiser HD 600",
      form: "OverEar",
      preamp: -5.6,
      filters: [
        { freq: 105, gain: 5.5, q: 0.7, type: "LSC", enabled: true },
        { freq: 215, gain: -1.3, q: 1.3, type: "PK", enabled: true },
        { freq: 1450, gain: -1.4, q: 1.6, type: "PK", enabled: true },
        { freq: 3300, gain: -2.2, q: 2.4, type: "PK", enabled: true },
        { freq: 5600, gain: 1.8, q: 2.0, type: "PK", enabled: true },
        { freq: 10000, gain: 2.2, q: 0.7, type: "HSC", enabled: true }
      ]
    },
    {
      model: "Sennheiser HD 650",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Sennheiser HD 650",
      form: "OverEar",
      preamp: -5.9,
      filters: [
        { freq: 105, gain: 5.8, q: 0.7, type: "LSC", enabled: true },
        { freq: 240, gain: -2.1, q: 1.2, type: "PK", enabled: true },
        { freq: 1350, gain: -1.2, q: 1.8, type: "PK", enabled: true },
        { freq: 3200, gain: 1.8, q: 2.0, type: "PK", enabled: true },
        { freq: 8200, gain: 3.0, q: 1.6, type: "PK", enabled: true }
      ]
    },
    {
      model: "Audio-Technica ATH-M50x",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Audio-Technica ATH-M50x",
      form: "OverEar",
      preamp: -4.2,
      filters: [
        { freq: 110, gain: -3.2, q: 0.7, type: "LSC", enabled: true },
        { freq: 275, gain: 2.4, q: 1.4, type: "PK", enabled: true },
        { freq: 1150, gain: -1.6, q: 1.6, type: "PK", enabled: true },
        { freq: 4400, gain: -3.4, q: 2.3, type: "PK", enabled: true },
        { freq: 6900, gain: 3.1, q: 1.9, type: "PK", enabled: true }
      ]
    },
    {
      model: "Beyerdynamic DT 770 Pro (250 Ohm)",
      source: "oratory1990",
      rig: "Harman Over-Ear",
      path: "oratory1990/Harman over-ear/Beyerdynamic DT 770 Pro 250 Ohm",
      form: "OverEar",
      preamp: -4.6,
      filters: [
        { freq: 105, gain: 2.5, q: 0.7, type: "LSC", enabled: true },
        { freq: 215, gain: 3.2, q: 1.4, type: "PK", enabled: true },
        { freq: 3750, gain: 3.8, q: 1.8, type: "PK", enabled: true },
        { freq: 6100, gain: -4.2, q: 3.2, type: "PK", enabled: true },
        { freq: 8500, gain: -5.4, q: 3.5, type: "PK", enabled: true }
      ]
    },
    {
      model: "Moondrop Blessing 3",
      source: "crinacle",
      rig: "5128 In-Ear",
      path: "crinacle/5128 in-ear/Moondrop Blessing 3",
      form: "InEar",
      preamp: -3.5,
      filters: [
        { freq: 95, gain: 3.4, q: 0.7, type: "LSC", enabled: true },
        { freq: 640, gain: -0.9, q: 1.3, type: "PK", enabled: true },
        { freq: 3100, gain: -2.1, q: 2.2, type: "PK", enabled: true },
        { freq: 6800, gain: -1.8, q: 2.4, type: "PK", enabled: true },
        { freq: 11500, gain: 1.5, q: 0.7, type: "HSC", enabled: true }
      ]
    },
    {
      model: "Bose QuietComfort Ultra Headphones",
      source: "Rtings",
      rig: "Harman Over-Ear",
      path: "Rtings/Harman over-ear/Bose QuietComfort Ultra",
      form: "OverEar",
      preamp: -4.1,
      filters: [
        { freq: 90, gain: -3.1, q: 0.7, type: "LSC", enabled: true },
        { freq: 320, gain: 1.5, q: 1.2, type: "PK", enabled: true },
        { freq: 2600, gain: 3.9, q: 1.7, type: "PK", enabled: true },
        { freq: 5900, gain: -2.3, q: 2.1, type: "PK", enabled: true }
      ]
    }
  ];

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!isFinite(n)) return lo;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function flatNodes() {
    return EQ_FREQUENCIES.map((freq) => ({
      freq,
      gain: 0.0,
      q: OCTAVE_Q,
      type: "PK",
      enabled: true
    }));
  }

  function defaultFxState() {
    return {
      reverb: {
        enabled: false,
        roomSize: 0.45,
        decay: 1.8,
        mix: 0.25
      },
      spatial: {
        crossfeedEnabled: false,
        stereoWidth: 1.0,
        eightDEnabled: false,
        eightDSpeed: 0.14,
        eightDDepth: 0.85
      },
      compressorEnabled: false,
      loudnessBoostDb: 0.0,
      crossfadeEnabled: false,
      crossfadeSeconds: 4.0,
      transportFadeEnabled: true
    };
  }

  const TRANSITION_EFFECTS = [
    { id: "crossfade", label: "Crossfade" },
    { id: "lowpass", label: "Low-Pass Sweep" },
    { id: "highpass", label: "High-Pass Sweep" },
    { id: "echo", label: "Echo Out" },
    { id: "reverb", label: "Reverb Wash" },
    { id: "tapestop", label: "Tape Stop" },
    { id: "backspin", label: "Vinyl Backspin" }
  ];

  function defaultStageState() {
    return {
      enabled: false,
      roomW: 8.0,
      roomD: 8.0,
      roomH: 3.5,
      damping: 0.35,
      listenerX: 0.0,
      listenerZ: 1.5,
      listenerYaw: 0.0,
      sources: [
        { id: "vocal", label: "Vocals", x: 0.0, y: 0.0, z: -2.0, gain: 1.0 },
        { id: "instruments", label: "Instruments", x: -2.2, y: 0.2, z: -1.4, gain: 0.9 },
        { id: "bass", label: "Bass", x: 2.0, y: -0.2, z: -1.6, gain: 0.9 },
        { id: "ambience", label: "Ambience", x: 0.0, y: 0.8, z: 2.2, gain: 0.7 }
      ]
    };
  }

  function normalizeStageState(input, prev) {
    const base = prev ? JSON.parse(JSON.stringify(prev)) : defaultStageState();
    if (!input || typeof input !== "object") return base;
    if (typeof input.enabled === "boolean") base.enabled = input.enabled;
    if (input.roomW !== undefined) base.roomW = clamp(input.roomW, 2, 30);
    if (input.roomD !== undefined) base.roomD = clamp(input.roomD, 2, 30);
    if (input.roomH !== undefined) base.roomH = clamp(input.roomH, 2, 16);
    if (input.damping !== undefined) base.damping = clamp(input.damping, 0, 1);
    if (input.listenerX !== undefined) base.listenerX = clamp(input.listenerX, -base.roomW / 2, base.roomW / 2);
    if (input.listenerZ !== undefined) base.listenerZ = clamp(input.listenerZ, -base.roomD / 2, base.roomD / 2);
    if (input.listenerYaw !== undefined) base.listenerYaw = Number(input.listenerYaw) || 0;
    if (Array.isArray(input.sources) && input.sources.length) {
      base.sources = input.sources.slice(0, 8).map((s, idx) => ({
        id: String(s?.id || `src_${idx}`),
        label: String(s?.label || `Source ${idx + 1}`),
        x: clamp(s?.x ?? 0, -base.roomW / 2, base.roomW / 2),
        y: clamp(s?.y ?? 0, -base.roomH / 2, base.roomH / 2),
        z: clamp(s?.z ?? -1.5, -base.roomD / 2, base.roomD / 2),
        gain: clamp(s?.gain ?? 1.0, 0, 2.0)
      }));
    }
    return base;
  }

  function defaultMixerState() {
    return {
      enabled: false,
      buses: [
        { id: "master", label: "Master", gainDb: 0, pan: 0, muted: false, solo: false },
        { id: "bass", label: "Bass (<180Hz)", gainDb: 0, pan: 0, muted: false, solo: false },
        { id: "mids", label: "Mids (180-3.5k)", gainDb: 0, pan: 0, muted: false, solo: false },
        { id: "highs", label: "Highs (>3.5kHz)", gainDb: 0, pan: 0, muted: false, solo: false }
      ]
    };
  }

  function normalizeMixerState(input, prev) {
    const base = prev ? JSON.parse(JSON.stringify(prev)) : defaultMixerState();
    if (!input || typeof input !== "object") return base;
    if (typeof input.enabled === "boolean") base.enabled = input.enabled;
    if (Array.isArray(input.buses)) {
      const byId = new Map(base.buses.map((b) => [b.id, b]));
      for (const b of input.buses) {
        if (!b || !b.id) continue;
        const cur = byId.get(b.id) || { id: String(b.id), label: String(b.label || b.id), gainDb: 0, pan: 0, muted: false, solo: false };
        if (b.gainDb !== undefined) cur.gainDb = clamp(b.gainDb, -24, 12);
        if (b.pan !== undefined) cur.pan = clamp(b.pan, -1, 1);
        if (typeof b.muted === "boolean") cur.muted = b.muted;
        if (typeof b.solo === "boolean") cur.solo = b.solo;
        if (b.label) cur.label = String(b.label);
        byId.set(cur.id, cur);
      }
      base.buses = ["master", "bass", "mids", "highs"].map((id) => byId.get(id)).filter(Boolean);
    }
    return base;
  }

  function defaultAudioLabState() {
    return {
      eq: {
        enabled: false,
        nodes: flatNodes(),
        preamp: 0.0,
        autoPreamp: true,
        presetId: "flat",
        correction: null,
        correctionEnabled: true
      },
      fx: defaultFxState(),
      speed: {
        rate: 1.0,
        preservesPitch: true
      },
      presets: [],
      quality: {
        stream: "auto"
      }
    };
  }

  function normalizeFxState(input, prev) {
    const base = prev ? JSON.parse(JSON.stringify(prev)) : defaultFxState();
    if (!input || typeof input !== "object") return base;

    // Support both nested (reverb/spatial) and flat property shapes
    const r = input.reverb || {};
    if (typeof r.enabled === "boolean") base.reverb.enabled = r.enabled;
    else if (typeof input.reverbEnabled === "boolean") base.reverb.enabled = input.reverbEnabled;
    if (r.roomSize !== undefined) base.reverb.roomSize = clamp(r.roomSize, 0.1, 1.0);
    else if (input.roomSize !== undefined) base.reverb.roomSize = clamp(input.roomSize, 0.1, 1.0);
    if (r.decay !== undefined) base.reverb.decay = clamp(r.decay, 0.4, 5.0);
    else if (input.decay !== undefined) base.reverb.decay = clamp(input.decay, 0.4, 5.0);
    if (r.mix !== undefined) base.reverb.mix = clamp(r.mix, 0, 0.65);
    else if (input.reverbMix !== undefined) base.reverb.mix = clamp(input.reverbMix, 0, 0.65);
    else if (input.mix !== undefined) base.reverb.mix = clamp(input.mix, 0, 0.65);

    const sp = input.spatial || {};
    if (typeof sp.crossfeedEnabled === "boolean") base.spatial.crossfeedEnabled = sp.crossfeedEnabled;
    else if (typeof input.crossfeedEnabled === "boolean") base.spatial.crossfeedEnabled = input.crossfeedEnabled;
    if (sp.stereoWidth !== undefined) base.spatial.stereoWidth = clamp(sp.stereoWidth, 0.5, 1.6);
    else if (input.stereoWidth !== undefined) base.spatial.stereoWidth = clamp(input.stereoWidth, 0.5, 1.6);
    if (typeof sp.eightDEnabled === "boolean") base.spatial.eightDEnabled = sp.eightDEnabled;
    else if (typeof input.eightDEnabled === "boolean") base.spatial.eightDEnabled = input.eightDEnabled;
    if (sp.eightDSpeed !== undefined) base.spatial.eightDSpeed = clamp(sp.eightDSpeed, 0.05, 0.5);
    else if (input.eightDSpeed !== undefined) base.spatial.eightDSpeed = clamp(input.eightDSpeed, 0.05, 0.5);
    if (sp.eightDDepth !== undefined) base.spatial.eightDDepth = clamp(sp.eightDDepth, 0.2, 1.0);
    else if (input.eightDDepth !== undefined) base.spatial.eightDDepth = clamp(input.eightDDepth, 0.2, 1.0);

    if (typeof input.compressorEnabled === "boolean") base.compressorEnabled = input.compressorEnabled;
    if (input.loudnessBoostDb !== undefined) base.loudnessBoostDb = clamp(input.loudnessBoostDb, 0, 8);
    if (typeof input.crossfadeEnabled === "boolean") base.crossfadeEnabled = input.crossfadeEnabled;
    if (input.crossfadeSeconds !== undefined) base.crossfadeSeconds = clamp(input.crossfadeSeconds, 0, 12);
    if (typeof input.transportFadeEnabled === "boolean") base.transportFadeEnabled = input.transportFadeEnabled;

    return base;
  }

  // Synthesize a stereo exponential-decay impulse response for ConvolverNode
  function buildImpulseResponse(ctx, roomSize, decaySec) {
    const rate = ctx.sampleRate || 48000;
    const duration = clamp(decaySec * (0.6 + 0.6 * roomSize), 0.35, 5.5);
    const length = Math.max(256, Math.floor(rate * duration));
    const ir = ctx.createBuffer(2, length, rate);
    const preDelaySamples = Math.floor(rate * (0.006 + roomSize * 0.022));
    const decayRate = 3.0 + (1.0 - roomSize) * 3.5;

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      // Slight deterministic decorrelation between L and R
      let seed = ch === 0 ? 1337 : 7919;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        seed = (seed * 16807) % 2147483647;
        const white = (seed / 1073741823.5) - 1.0;
        const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
        const env = Math.pow(1.0 - t, decayRate);
        // Gentle early-reflection density shaping
        data[i] = white * env * 0.48;
      }
    }
    return ir;
  }

  // Exact RBJ Audio EQ Cookbook magnitude response (in dB) at freq f (Hz), Fs = 48000 Hz
  function biquadResponseDb(band, f, fs = 48000) {
    if (!band || band.enabled === false || Math.abs(band.gain) < 0.01) return 0;
    const f0 = Math.max(20, Math.min(fs * 0.45, Number(band.freq) || 1000));
    const q = Math.max(MIN_Q, Math.min(MAX_Q, Number(band.q) || OCTAVE_Q));
    const dbGain = Math.max(MIN_GAIN_DB, Math.min(MAX_GAIN_DB, Number(band.gain) || 0));
    const A = Math.pow(10, dbGain / 40);
    const w0 = (2 * Math.PI * f0) / fs;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / (2 * q);

    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (band.type === "LSC") {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 - (A - 1) * cosW0 + sq);
      b1 = 2 * A * (A - 1 - (A + 1) * cosW0);
      b2 = A * (A + 1 - (A - 1) * cosW0 - sq);
      a0 = A + 1 + (A - 1) * cosW0 + sq;
      a1 = -2 * (A - 1 + (A + 1) * cosW0);
      a2 = A + 1 + (A - 1) * cosW0 - sq;
    } else if (band.type === "HSC") {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 + (A - 1) * cosW0 + sq);
      b1 = -2 * A * (A - 1 + (A + 1) * cosW0);
      b2 = A * (A + 1 + (A - 1) * cosW0 - sq);
      a0 = A + 1 - (A - 1) * cosW0 + sq;
      a1 = 2 * (A - 1 - (A + 1) * cosW0);
      a2 = A + 1 - (A - 1) * cosW0 - sq;
    } else {
      b0 = 1 + alpha * A;
      b1 = -2 * cosW0;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a1 = -2 * cosW0;
      a2 = 1 - alpha / A;
    }

    const w = (2 * Math.PI * f) / fs;
    const cw = Math.cos(w);
    const c2w = Math.cos(2 * w);
    const sw = Math.sin(w);
    const s2w = Math.sin(2 * w);

    const nr = (b0 + b1 * cw + b2 * c2w) / a0;
    const ni = (-b1 * sw - b2 * s2w) / a0;
    const dr = 1 + (a1 * cw + a2 * c2w) / a0;
    const di = (-a1 * sw - a2 * s2w) / a0;
    const magSq = Math.max(1e-12, (nr * nr + ni * ni) / Math.max(1e-12, dr * dr + di * di));
    return 10 * Math.log10(magSq);
  }

  function combinedEqResponseDb(eqState, f) {
    if (!eqState) return 0;
    let total = 0;
    for (const b of eqState.nodes || []) total += biquadResponseDb(b, f);
    if (eqState.correctionEnabled && eqState.correction?.filters?.length) {
      for (const b of eqState.correction.filters) total += biquadResponseDb(b, f);
    }
    return total;
  }

  function boostRoomDb(f) {
    return f <= 1000 ? 4.0 : 4.0 + 3.0 * Math.log2(f / 1000);
  }

  function computeAutoHeadroomDb(eqState) {
    if (!eqState) return 0;
    let over = 0;
    const steps = 80;
    const minLog = Math.log10(20);
    const maxLog = Math.log10(20000);
    for (let i = 0; i <= steps; i++) {
      const f = Math.pow(10, minLog + ((maxLog - minLog) * i) / steps);
      const gain = combinedEqResponseDb(eqState, f);
      over = Math.max(over, gain - boostRoomDb(f));
    }
    return -over;
  }

  // One audio element run through a modular Web Audio chain:
  // mediaSource -> eqPreampGain -> [eqFilters] -> fxInput -> [active FX] -> normGain -> masterGain -> analyser -> destination
  function createAudioEngine() {
    const deck = new Audio();
    deck.crossOrigin = "anonymous";
    deck.preload = "auto";

    let ctx = null;
    let eqPreampGain = null;
    let eqFilters = [];
    let fxInputGain = null;
    let normGain = null;
    let masterGain = null;
    let analyser = null;

    // Optional FX nodes (instantiated lazily or bypassed cleanly when disabled)
    let reverbDryGain = null;
    let reverbWetGain = null;
    let reverbConvolver = null;
    let reverbOutGain = null;
    let reverbIrKey = "";

    let cfSplitter = null;
    let cfMerger = null;
    let cfDirectL = null;
    let cfDirectR = null;
    let cfCrossL = null;
    let cfCrossR = null;
    let cfFilterL = null;
    let cfFilterR = null;

    let pannerNode = null;
    let eightDOsc = null;
    let eightDDepthGain = null;

    let compressorNode = null;
    let loudnessGain = null;

    // 3D HRTF Spatial Stage nodes
    let stageState = defaultStageState();
    let stageDampingFilter = null;
    let stageOutGain = null;
    let stageSourceNodes = []; // [{ id, filter, gain, panner }]

    // 4-Bus Audio Mixer nodes
    let mixerState = defaultMixerState();
    let mixerInGain = null;
    let mixerOutGain = null;
    let mixerMasterIn = null;
    let mixerBusNodes = null; // { master, bass, mids, highs }
    let meterScratchL = new Float32Array(256);
    let meterScratchR = new Float32Array(256);

    // MixIt DJ Transition FX nodes
    let transInGain = null;
    let transFilter = null;
    let transDryGain = null;
    let transOutGain = null;
    let transDelay = null;
    let transDelayFb = null;
    let transEchoWet = null;
    let transRevConv = null;
    let transRevWet = null;
    let transCancelToken = 0;
    let transTimers = [];

    let fxTopologyKey = "";

    const listeners = new Map();
    let volumeScalar = 0.85;
    let mutedState = false;
    let trackLoudnessDb = null;
    let labState = defaultAudioLabState();
    let fxState = defaultFxState();
    let speedState = { rate: 1.0, preservesPitch: true };
    let normalizeEnabled = true;
    let autoAdvanceCb = null;
    let silenceGapMs = 0;
    let lastSilenceCheckAt = 0;
    let silenceBuf = new Uint8Array(128);
    let pendingLoad = false;
    let pauseFadeTimer = null;
    let crossfadeFired = false;

    function emit(name, detail) {
      const set = listeners.get(name);
      if (!set) return;
      for (const fn of set) {
        try {
          fn(detail);
        } catch (_) {}
      }
    }

    function applyPlaybackRateToDeck() {
      const r = clamp(speedState.rate, 0.25, 2.5);
      const keepPitch = speedState.preservesPitch !== false;
      try {
        deck.playbackRate = r;
        deck.defaultPlaybackRate = r;
        if ("preservesPitch" in deck) deck.preservesPitch = keepPitch;
        if ("mozPreservesPitch" in deck) deck.mozPreservesPitch = keepPitch;
        if ("webkitPreservesPitch" in deck) deck.webkitPreservesPitch = keepPitch;
      } catch (_) {}
    }

    function stopEightDOsc() {
      if (eightDOsc) {
        try {
          eightDOsc.stop();
        } catch (_) {}
        try {
          eightDOsc.disconnect();
        } catch (_) {}
        eightDOsc = null;
      }
      if (eightDDepthGain) {
        try {
          eightDDepthGain.disconnect();
        } catch (_) {}
        eightDDepthGain = null;
      }
    }

    function safeDisconnect(node) {
      if (!node) return;
      try {
        node.disconnect();
      } catch (_) {}
    }

    // Rewires only the FX section between fxInputGain and normGain when active FX flags change.
    // Disabled effects are completely disconnected for zero CPU overhead.
    function rebuildFxRouting() {
      if (!ctx || !fxInputGain || !normGain) return;

      const useReverb = !!fxState.reverb.enabled;
      const useCrossfeed = !!fxState.spatial.crossfeedEnabled;
      const useEightD = !!fxState.spatial.eightDEnabled && typeof ctx.createStereoPanner === "function";
      const useStage = !!stageState.enabled && typeof ctx.createPanner === "function";
      const useMixer = !!mixerState.enabled;
      const useComp = !!fxState.compressorEnabled;
      const useLoudness = (fxState.loudnessBoostDb || 0) > 0.01;
      const stageCount = useStage ? (stageState.sources?.length || 1) : 0;
      const nextKey = `${useReverb ? 1 : 0}${useCrossfeed ? 1 : 0}${useEightD ? 1 : 0}${useStage ? stageCount : 0}${useMixer ? 1 : 0}${useComp ? 1 : 0}${useLoudness ? 1 : 0}`;

      if (nextKey === fxTopologyKey) {
        syncFxParams();
        return;
      }
      fxTopologyKey = nextKey;

      // Disconnect all FX nodes before wiring the active chain
      safeDisconnect(fxInputGain);
      safeDisconnect(reverbDryGain);
      safeDisconnect(reverbWetGain);
      safeDisconnect(reverbConvolver);
      safeDisconnect(reverbOutGain);
      safeDisconnect(cfSplitter);
      safeDisconnect(cfMerger);
      safeDisconnect(cfDirectL);
      safeDisconnect(cfDirectR);
      safeDisconnect(cfCrossL);
      safeDisconnect(cfCrossR);
      safeDisconnect(cfFilterL);
      safeDisconnect(cfFilterR);
      safeDisconnect(pannerNode);
      safeDisconnect(stageDampingFilter);
      safeDisconnect(stageOutGain);
      for (const sn of stageSourceNodes) {
        safeDisconnect(sn.filter);
        safeDisconnect(sn.gain);
        safeDisconnect(sn.panner);
      }
      stageSourceNodes = [];
      safeDisconnect(mixerInGain);
      safeDisconnect(mixerMasterIn);
      safeDisconnect(mixerOutGain);
      if (mixerBusNodes) {
        for (const k of Object.keys(mixerBusNodes)) {
          const b = mixerBusNodes[k];
          safeDisconnect(b.f1);
          safeDisconnect(b.f2);
          safeDisconnect(b.gain);
          safeDisconnect(b.pan);
          safeDisconnect(b.splitter);
          safeDisconnect(b.analyserL);
          safeDisconnect(b.analyserR);
        }
      }
      safeDisconnect(transInGain);
      safeDisconnect(transFilter);
      safeDisconnect(transDryGain);
      safeDisconnect(transOutGain);
      safeDisconnect(compressorNode);
      safeDisconnect(loudnessGain);
      if (!useEightD) stopEightDOsc();

      let tail = fxInputGain;

      // 1. Reverb (ConvolverNode parallel dry/wet)
      if (useReverb) {
        if (!reverbDryGain) reverbDryGain = ctx.createGain();
        if (!reverbWetGain) reverbWetGain = ctx.createGain();
        if (!reverbConvolver) reverbConvolver = ctx.createConvolver();
        if (!reverbOutGain) reverbOutGain = ctx.createGain();
        tail.connect(reverbDryGain);
        tail.connect(reverbConvolver);
        reverbConvolver.connect(reverbWetGain);
        reverbDryGain.connect(reverbOutGain);
        reverbWetGain.connect(reverbOutGain);
        tail = reverbOutGain;
      }

      // 2. Gentle Headphone Crossfeed
      if (useCrossfeed) {
        if (!cfSplitter) cfSplitter = ctx.createChannelSplitter(2);
        if (!cfMerger) cfMerger = ctx.createChannelMerger(2);
        if (!cfDirectL) cfDirectL = ctx.createGain();
        if (!cfDirectR) cfDirectR = ctx.createGain();
        if (!cfCrossL) cfCrossL = ctx.createGain();
        if (!cfCrossR) cfCrossR = ctx.createGain();
        if (!cfFilterL) {
          cfFilterL = ctx.createBiquadFilter();
          cfFilterL.type = "lowpass";
          cfFilterL.frequency.value = 700;
        }
        if (!cfFilterR) {
          cfFilterR = ctx.createBiquadFilter();
          cfFilterR.type = "lowpass";
          cfFilterR.frequency.value = 700;
        }
        tail.connect(cfSplitter);
        // Direct channels
        cfSplitter.connect(cfDirectL, 0);
        cfSplitter.connect(cfDirectR, 1);
        cfDirectL.connect(cfMerger, 0, 0);
        cfDirectR.connect(cfMerger, 0, 1);
        // Crossfed low-passed bleed (L -> R, R -> L)
        cfSplitter.connect(cfFilterL, 0);
        cfFilterL.connect(cfCrossL);
        cfCrossL.connect(cfMerger, 0, 1);
        cfSplitter.connect(cfFilterR, 1);
        cfFilterR.connect(cfCrossR);
        cfCrossR.connect(cfMerger, 0, 0);
        tail = cfMerger;
      }

      // 3. 8D Orbital Spatial Audio (StereoPannerNode + LFO)
      if (useEightD) {
        if (!pannerNode) pannerNode = ctx.createStereoPanner();
        if (!eightDOsc) {
          eightDOsc = ctx.createOscillator();
          eightDOsc.type = "sine";
          eightDDepthGain = ctx.createGain();
          eightDOsc.connect(eightDDepthGain);
          eightDDepthGain.connect(pannerNode.pan);
          eightDOsc.start();
        }
        tail.connect(pannerNode);
        tail = pannerNode;
      }

      // 3b. 3D HRTF Spatial Stage (PannerNode with panningModel="HRTF", distanceModel="inverse")
      if (useStage) {
        if (!stageDampingFilter) {
          stageDampingFilter = ctx.createBiquadFilter();
          stageDampingFilter.type = "lowpass";
          stageDampingFilter.frequency.value = 16000;
        }
        if (!stageOutGain) stageOutGain = ctx.createGain();
        tail.connect(stageDampingFilter);

        const sources = stageState.sources && stageState.sources.length ? stageState.sources : defaultStageState().sources;
        const normScale = 1.0 / Math.max(1, Math.sqrt(sources.length));
        for (const s of sources) {
          const flt = ctx.createBiquadFilter();
          if (s.id === "bass") {
            flt.type = "lowpass";
            flt.frequency.value = 260;
            flt.Q.value = 0.7;
          } else if (s.id === "vocal") {
            flt.type = "peaking";
            flt.frequency.value = 1800;
            flt.Q.value = 0.9;
            flt.gain.value = 2.5;
          } else if (s.id === "ambience") {
            flt.type = "highshelf";
            flt.frequency.value = 3200;
            flt.gain.value = 2.0;
          } else {
            flt.type = "peaking";
            flt.frequency.value = 900;
            flt.Q.value = 0.8;
            flt.gain.value = 1.0;
          }
          const g = ctx.createGain();
          g.gain.value = clamp(s.gain ?? 1.0, 0, 2.0) * normScale;
          const p = ctx.createPanner();
          p.panningModel = "HRTF";
          p.distanceModel = "inverse";
          p.refDistance = 1.0;
          p.maxDistance = Math.max(stageState.roomW, stageState.roomD, stageState.roomH) * 2.5;
          p.rolloffFactor = 0.8 + stageState.damping * 0.9;
          p.coneInnerAngle = 360;
          p.coneOuterAngle = 360;
          p.coneOuterGain = 0;

          stageDampingFilter.connect(flt);
          flt.connect(g);
          g.connect(p);
          p.connect(stageOutGain);
          stageSourceNodes.push({ id: s.id, filter: flt, gain: g, panner: p });
        }
        tail = stageOutGain;
      }

      // 3c. 4-Bus Audio Mixer (bass <180Hz, mids 180-3500Hz, highs >3500Hz -> master, each with stereo L/R Analysers)
      if (useMixer) {
        if (!mixerInGain) mixerInGain = ctx.createGain();
        if (!mixerMasterIn) mixerMasterIn = ctx.createGain();
        if (!mixerOutGain) mixerOutGain = ctx.createGain();

        const makeStereoMeter = () => {
          const splitter = ctx.createChannelSplitter(2);
          const analyserL = ctx.createAnalyser();
          const analyserR = ctx.createAnalyser();
          analyserL.fftSize = 256;
          analyserR.fftSize = 256;
          analyserL.smoothingTimeConstant = 0.72;
          analyserR.smoothingTimeConstant = 0.72;
          splitter.connect(analyserL, 0);
          splitter.connect(analyserR, 1);
          return { splitter, analyserL, analyserR };
        };

        const createBus = (id) => {
          const gain = ctx.createGain();
          const pan = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
          const meter = makeStereoMeter();
          let f1 = null;
          let f2 = null;
          if (id === "bass") {
            f1 = ctx.createBiquadFilter();
            f1.type = "lowpass";
            f1.frequency.value = 180;
            f1.Q.value = 0.707;
          } else if (id === "mids") {
            f1 = ctx.createBiquadFilter();
            f1.type = "highpass";
            f1.frequency.value = 180;
            f1.Q.value = 0.707;
            f2 = ctx.createBiquadFilter();
            f2.type = "lowpass";
            f2.frequency.value = 3500;
            f2.Q.value = 0.707;
          } else if (id === "highs") {
            f1 = ctx.createBiquadFilter();
            f1.type = "highpass";
            f1.frequency.value = 3500;
            f1.Q.value = 0.707;
          }
          return { id, f1, f2, gain, pan, ...meter };
        };

        mixerBusNodes = {
          bass: createBus("bass"),
          mids: createBus("mids"),
          highs: createBus("highs"),
          master: createBus("master")
        };

        tail.connect(mixerInGain);
        for (const id of ["bass", "mids", "highs"]) {
          const b = mixerBusNodes[id];
          let node = mixerInGain;
          if (b.f1) { node.connect(b.f1); node = b.f1; }
          if (b.f2) { node.connect(b.f2); node = b.f2; }
          node.connect(b.gain);
          node = b.gain;
          if (b.pan) { node.connect(b.pan); node = b.pan; }
          node.connect(b.splitter);
          node.connect(mixerMasterIn);
        }

        const mb = mixerBusNodes.master;
        mixerMasterIn.connect(mb.gain);
        let mTail = mb.gain;
        if (mb.pan) { mTail.connect(mb.pan); mTail = mb.pan; }
        mTail.connect(mb.splitter);
        mTail.connect(mixerOutGain);
        tail = mixerOutGain;
      }

      // 3d. MixIt Transition FX Insert (unity allpass when idle, zero-glitch automation on trigger)
      if (!transInGain) transInGain = ctx.createGain();
      if (!transFilter) {
        transFilter = ctx.createBiquadFilter();
        transFilter.type = "allpass";
        transFilter.frequency.value = 1000;
      }
      if (!transDryGain) transDryGain = ctx.createGain();
      if (!transOutGain) transOutGain = ctx.createGain();
      tail.connect(transInGain);
      transInGain.connect(transFilter);
      transFilter.connect(transDryGain);
      transDryGain.connect(transOutGain);
      tail = transOutGain;

      // 4. Dynamics Compressor
      if (useComp) {
        if (!compressorNode) {
          compressorNode = ctx.createDynamicsCompressor();
          compressorNode.threshold.value = -18;
          compressorNode.knee.value = 24;
          compressorNode.ratio.value = 3.5;
          compressorNode.attack.value = 0.008;
          compressorNode.release.value = 0.18;
        }
        tail.connect(compressorNode);
        tail = compressorNode;
      }

      // 5. Loudness Makeup Gain
      if (useLoudness) {
        if (!loudnessGain) loudnessGain = ctx.createGain();
        tail.connect(loudnessGain);
        tail = loudnessGain;
      }

      tail.connect(normGain);
      syncFxParams();
    }

    function syncFxParams() {
      if (!ctx) return;
      const now = ctx.currentTime;

      if (fxState.reverb.enabled && reverbConvolver && reverbDryGain && reverbWetGain) {
        const room = clamp(fxState.reverb.roomSize, 0.1, 1.0);
        const decay = clamp(fxState.reverb.decay, 0.4, 5.0);
        const mix = clamp(fxState.reverb.mix, 0, 0.65);
        const key = `${room.toFixed(2)}_${decay.toFixed(2)}_${ctx.sampleRate}`;
        if (key !== reverbIrKey) {
          reverbIrKey = key;
          reverbConvolver.buffer = buildImpulseResponse(ctx, room, decay);
        }
        reverbDryGain.gain.setTargetAtTime(1.0 - mix * 0.45, now, 0.03);
        reverbWetGain.gain.setTargetAtTime(mix, now, 0.03);
      }

      if (fxState.spatial.crossfeedEnabled && cfDirectL && cfDirectR && cfCrossL && cfCrossR) {
        const w = clamp(fxState.spatial.stereoWidth ?? 1.0, 0.5, 1.6);
        const crossAmt = clamp(0.18 * (2.0 - w), 0.06, 0.28);
        const directAmt = 1.0 - crossAmt * 0.65;
        cfDirectL.gain.setTargetAtTime(directAmt, now, 0.03);
        cfDirectR.gain.setTargetAtTime(directAmt, now, 0.03);
        cfCrossL.gain.setTargetAtTime(crossAmt, now, 0.03);
        cfCrossR.gain.setTargetAtTime(crossAmt, now, 0.03);
      }

      if (fxState.spatial.eightDEnabled && eightDOsc && eightDDepthGain) {
        const speed = clamp(fxState.spatial.eightDSpeed, 0.05, 0.5);
        const depth = clamp(fxState.spatial.eightDDepth, 0.2, 1.0);
        eightDOsc.frequency.setTargetAtTime(speed, now, 0.05);
        eightDDepthGain.gain.setTargetAtTime(depth, now, 0.05);
      } else if (pannerNode) {
        pannerNode.pan.setTargetAtTime(0, now, 0.03);
      }

      if (loudnessGain && (fxState.loudnessBoostDb || 0) > 0.01) {
        const boostDb = clamp(fxState.loudnessBoostDb, 0, 8);
        loudnessGain.gain.setTargetAtTime(Math.pow(10, boostDb / 20), now, 0.03);
      }

      syncStageParams();
      syncMixerParams();
    }

    function syncStageParams() {
      if (!ctx || !stageState.enabled) return;
      const now = ctx.currentTime;
      const listener = ctx.listener;
      const lx = stageState.listenerX || 0;
      const lz = stageState.listenerZ || 0;
      const yawRad = ((stageState.listenerYaw || 0) * Math.PI) / 180;
      const fx = Math.sin(yawRad);
      const fz = -Math.cos(yawRad);

      if (listener) {
        try {
          if (listener.positionX) {
            listener.positionX.setTargetAtTime(lx, now, 0.03);
            listener.positionY.setTargetAtTime(0, now, 0.03);
            listener.positionZ.setTargetAtTime(lz, now, 0.03);
          } else if (typeof listener.setPosition === "function") {
            listener.setPosition(lx, 0, lz);
          }
          if (listener.forwardX) {
            listener.forwardX.setTargetAtTime(fx, now, 0.03);
            listener.forwardY.setTargetAtTime(0, now, 0.03);
            listener.forwardZ.setTargetAtTime(fz, now, 0.03);
            listener.upX.setTargetAtTime(0, now, 0.03);
            listener.upY.setTargetAtTime(1, now, 0.03);
            listener.upZ.setTargetAtTime(0, now, 0.03);
          } else if (typeof listener.setOrientation === "function") {
            listener.setOrientation(fx, 0, fz, 0, 1, 0);
          }
        } catch (_) {}
      }

      if (stageDampingFilter) {
        const cutoff = clamp(20000 - stageState.damping * 13500, 2200, 20000);
        stageDampingFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
      }

      const sources = stageState.sources || [];
      const normScale = 1.0 / Math.max(1, Math.sqrt(sources.length || 1));
      const maxDist = Math.max(stageState.roomW, stageState.roomD, stageState.roomH) * 2.5;
      const rolloff = 0.8 + stageState.damping * 0.9;

      for (let i = 0; i < stageSourceNodes.length; i++) {
        const sn = stageSourceNodes[i];
        const cfg = sources.find((s) => s.id === sn.id) || sources[i];
        if (!cfg) continue;
        sn.gain.gain.setTargetAtTime(clamp(cfg.gain ?? 1.0, 0, 2.0) * normScale, now, 0.03);
        const p = sn.panner;
        p.maxDistance = maxDist;
        p.rolloffFactor = rolloff;
        try {
          if (p.positionX) {
            p.positionX.setTargetAtTime(cfg.x || 0, now, 0.03);
            p.positionY.setTargetAtTime(cfg.y || 0, now, 0.03);
            p.positionZ.setTargetAtTime(cfg.z || 0, now, 0.03);
          } else if (typeof p.setPosition === "function") {
            p.setPosition(cfg.x || 0, cfg.y || 0, cfg.z || 0);
          }
        } catch (_) {}
      }
    }

    function syncMixerParams() {
      if (!ctx || !mixerState.enabled || !mixerBusNodes) return;
      const now = ctx.currentTime;
      const stemBuses = mixerState.buses.filter((b) => b.id !== "master");
      const anySolo = stemBuses.some((b) => b.solo);

      for (const cfg of mixerState.buses) {
        const node = mixerBusNodes[cfg.id];
        if (!node) continue;
        const isStem = cfg.id !== "master";
        const silent = cfg.muted || (isStem && anySolo && !cfg.solo);
        const lin = silent ? 0 : Math.pow(10, clamp(cfg.gainDb || 0, -24, 12) / 20);
        node.gain.gain.setTargetAtTime(lin, now, 0.02);
        if (node.pan) {
          node.pan.pan.setTargetAtTime(clamp(cfg.pan || 0, -1, 1), now, 0.02);
        }
      }
    }

    function readAnalyserMetrics(an, scratch) {
      if (!an) return { rms: 0, peak: 0, rmsDb: -96, peakDb: -96 };
      if (typeof an.getFloatTimeDomainData === "function") {
        an.getFloatTimeDomainData(scratch);
      } else {
        const tmp = new Uint8Array(scratch.length);
        an.getByteTimeDomainData(tmp);
        for (let i = 0; i < tmp.length; i++) scratch[i] = (tmp[i] - 128) / 128;
      }
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < scratch.length; i++) {
        const v = Math.abs(scratch[i]);
        sumSq += v * v;
        if (v > peak) peak = v;
      }
      const rms = Math.sqrt(sumSq / scratch.length);
      const rmsDb = rms > 1e-5 ? Math.max(-96, 20 * Math.log10(rms)) : -96;
      const peakDb = peak > 1e-5 ? Math.max(-96, 20 * Math.log10(peak)) : -96;
      return { rms, peak, rmsDb, peakDb };
    }

    function getMixerMeters() {
      const zero = () => ({ rmsL: 0, rmsR: 0, peakL: 0, peakR: 0, rmsDbL: -96, rmsDbR: -96, peakDbL: -96, peakDbR: -96 });
      const out = { enabled: !!mixerState.enabled, master: zero(), bass: zero(), mids: zero(), highs: zero() };
      if (!ctx) {
        out.buses = { master: out.master, bass: out.bass, mids: out.mids, highs: out.highs };
        return out;
      }
      if (mixerState.enabled && mixerBusNodes) {
        for (const id of ["master", "bass", "mids", "highs"]) {
          const b = mixerBusNodes[id];
          if (!b) continue;
          const mL = readAnalyserMetrics(b.analyserL, meterScratchL);
          const mR = readAnalyserMetrics(b.analyserR, meterScratchR);
          out[id] = {
            rmsL: mL.rms,
            rmsR: mR.rms,
            peakL: mL.peak,
            peakR: mR.peak,
            rmsDbL: mL.rmsDb,
            rmsDbR: mR.rmsDb,
            peakDbL: mL.peakDb,
            peakDbR: mR.peakDb
          };
        }
      } else if (analyser) {
        const m = readAnalyserMetrics(analyser, meterScratchL);
        out.master = {
          rmsL: m.rms,
          rmsR: m.rms,
          peakL: m.peak,
          peakR: m.peak,
          rmsDbL: m.rmsDb,
          rmsDbR: m.rmsDb,
          peakDbL: m.peakDb,
          peakDbR: m.peakDb
        };
      }
      out.buses = { master: out.master, bass: out.bass, mids: out.mids, highs: out.highs };
      return out;
    }

    function setStageState(nextStage) {
      stageState = normalizeStageState(nextStage, stageState);
      if (ctx) {
        rebuildFxRouting();
      }
      return JSON.parse(JSON.stringify(stageState));
    }

    function setMixerState(nextMixer) {
      mixerState = normalizeMixerState(nextMixer, mixerState);
      if (ctx) {
        rebuildFxRouting();
      }
      return JSON.parse(JSON.stringify(mixerState));
    }

    function clearTransitionTimers() {
      for (const id of transTimers) {
        clearTimeout(id);
        clearInterval(id);
      }
      transTimers = [];
    }

    function cleanupTransitionSendNodes() {
      safeDisconnect(transDelay);
      safeDisconnect(transDelayFb);
      safeDisconnect(transEchoWet);
      safeDisconnect(transRevConv);
      safeDisconnect(transRevWet);
      transDelay = null;
      transDelayFb = null;
      transEchoWet = null;
      transRevConv = null;
      transRevWet = null;
    }

    function resetTransitionFx() {
      clearTransitionTimers();
      cleanupTransitionSendNodes();
      if (ctx && transFilter && transDryGain) {
        const now = ctx.currentTime;
        transFilter.frequency.cancelScheduledValues(now);
        transFilter.Q.cancelScheduledValues(now);
        transFilter.type = "allpass";
        transFilter.frequency.setValueAtTime(1000, now);
        transFilter.Q.setValueAtTime(1, now);
        transDryGain.gain.cancelScheduledValues(now);
        transDryGain.gain.setTargetAtTime(1.0, now, 0.03);
      }
      applyPlaybackRateToDeck();
      syncMasterVolumeGain();
    }

    function triggerTransitionFx(effect = "crossfade", durationSec = 2.0) {
      ensureGraph();
      const token = ++transCancelToken;
      resetTransitionFx();
      const dur = clamp(durationSec, 0.25, 10.0);
      const fx = String(effect || "crossfade").toLowerCase();

      if (!ctx || !transFilter || !transDryGain || !transOutGain) {
        return Promise.resolve({ effect: fx, durationSec: dur });
      }

      const now = ctx.currentTime;
      const ms = Math.round(dur * 1000);

      return new Promise((resolve) => {
        const finish = () => {
          if (token !== transCancelToken) return resolve({ effect: fx, cancelled: true });
          resetTransitionFx();
          resolve({ effect: fx, durationSec: dur });
        };

        if (fx === "crossfade") {
          transDryGain.gain.cancelScheduledValues(now);
          transDryGain.gain.setValueAtTime(1.0, now);
          transDryGain.gain.linearRampToValueAtTime(0.05, now + dur * 0.65);
          transDryGain.gain.linearRampToValueAtTime(1.0, now + dur);
          transTimers.push(setTimeout(finish, ms + 40));
          return;
        }

        if (fx === "lowpass") {
          transFilter.type = "lowpass";
          transFilter.Q.setValueAtTime(2.2, now);
          transFilter.frequency.setValueAtTime(18000, now);
          transFilter.frequency.exponentialRampToValueAtTime(140, now + dur * 0.82);
          transFilter.frequency.exponentialRampToValueAtTime(18000, now + dur);
          transTimers.push(setTimeout(finish, ms + 50));
          return;
        }

        if (fx === "highpass") {
          transFilter.type = "highpass";
          transFilter.Q.setValueAtTime(2.0, now);
          transFilter.frequency.setValueAtTime(30, now);
          transFilter.frequency.exponentialRampToValueAtTime(6200, now + dur * 0.82);
          transFilter.frequency.exponentialRampToValueAtTime(30, now + dur);
          transTimers.push(setTimeout(finish, ms + 50));
          return;
        }

        if (fx === "echo") {
          transDelay = ctx.createDelay(1.5);
          transDelay.delayTime.value = 0.28;
          transDelayFb = ctx.createGain();
          transDelayFb.gain.value = 0.56;
          transEchoWet = ctx.createGain();
          transEchoWet.gain.setValueAtTime(0.001, now);
          transEchoWet.gain.linearRampToValueAtTime(0.75, now + dur * 0.45);
          transEchoWet.gain.linearRampToValueAtTime(0.001, now + dur);

          transInGain.connect(transDelay);
          transDelay.connect(transDelayFb);
          transDelayFb.connect(transDelay);
          transDelay.connect(transEchoWet);
          transEchoWet.connect(transOutGain);

          transDryGain.gain.setValueAtTime(1.0, now);
          transDryGain.gain.linearRampToValueAtTime(0.25, now + dur * 0.55);
          transDryGain.gain.linearRampToValueAtTime(1.0, now + dur);

          transTimers.push(setTimeout(finish, ms + 80));
          return;
        }

        if (fx === "reverb") {
          transRevConv = ctx.createConvolver();
          transRevConv.buffer = buildImpulseResponse(ctx, 0.92, 3.2);
          transRevWet = ctx.createGain();
          transRevWet.gain.setValueAtTime(0.001, now);
          transRevWet.gain.linearRampToValueAtTime(0.85, now + dur * 0.55);
          transRevWet.gain.linearRampToValueAtTime(0.001, now + dur);

          transInGain.connect(transRevConv);
          transRevConv.connect(transRevWet);
          transRevWet.connect(transOutGain);

          transDryGain.gain.setValueAtTime(1.0, now);
          transDryGain.gain.linearRampToValueAtTime(0.3, now + dur * 0.6);
          transDryGain.gain.linearRampToValueAtTime(1.0, now + dur);

          transTimers.push(setTimeout(finish, ms + 80));
          return;
        }

        if (fx === "tapestop") {
          const startRate = clamp(speedState.rate || 1.0, 0.25, 2.5);
          try {
            if ("preservesPitch" in deck) deck.preservesPitch = false;
            if ("mozPreservesPitch" in deck) deck.mozPreservesPitch = false;
            if ("webkitPreservesPitch" in deck) deck.webkitPreservesPitch = false;
          } catch (_) {}

          const steps = Math.max(12, Math.round(dur * 30));
          const stepMs = Math.max(16, Math.round((dur * 1000) / steps));
          let step = 0;
          transDryGain.gain.setValueAtTime(1.0, now);
          transDryGain.gain.setValueAtTime(1.0, now + dur * 0.72);
          transDryGain.gain.linearRampToValueAtTime(0.0001, now + dur);

          const iv = setInterval(() => {
            if (token !== transCancelToken) {
              clearInterval(iv);
              return;
            }
            step++;
            const t = Math.min(1, step / steps);
            const eased = 1 - Math.pow(t, 1.55);
            const rate = Math.max(0.08, 0.08 + (startRate - 0.08) * eased);
            try { deck.playbackRate = rate; } catch (_) {}
            if (step >= steps) {
              clearInterval(iv);
              transTimers.push(setTimeout(finish, 90));
            }
          }, stepMs);
          transTimers.push(iv);
          return;
        }

        if (fx === "backspin") {
          const startRate = clamp(speedState.rate || 1.0, 0.25, 2.5);
          try {
            if ("preservesPitch" in deck) deck.preservesPitch = false;
            if ("mozPreservesPitch" in deck) deck.mozPreservesPitch = false;
            if ("webkitPreservesPitch" in deck) deck.webkitPreservesPitch = false;
          } catch (_) {}

          transFilter.type = "bandpass";
          transFilter.Q.setValueAtTime(1.4, now);
          transFilter.frequency.setValueAtTime(1400, now);
          transFilter.frequency.exponentialRampToValueAtTime(4200, now + dur * 0.55);
          transFilter.frequency.exponentialRampToValueAtTime(320, now + dur);

          transDryGain.gain.setValueAtTime(1.0, now);
          transDryGain.gain.linearRampToValueAtTime(0.001, now + dur);

          const steps = Math.max(10, Math.round(dur * 24));
          const stepMs = Math.max(20, Math.round((dur * 1000) / steps));
          let step = 0;
          const iv = setInterval(() => {
            if (token !== transCancelToken) {
              clearInterval(iv);
              return;
            }
            step++;
            const t = Math.min(1, step / steps);
            // Whip speed up then decay, stepping backward through audio buffer
            const whipRate = t < 0.45 ? startRate + (2.4 - startRate) * (t / 0.45) : Math.max(0.2, 2.4 * (1 - (t - 0.45) / 0.55));
            try {
              deck.playbackRate = clamp(whipRate, 0.15, 2.5);
              if (!deck.paused && deck.currentTime > 0.18) {
                deck.currentTime = Math.max(0, deck.currentTime - 0.12);
              }
            } catch (_) {}
            if (step >= steps) {
              clearInterval(iv);
              transTimers.push(setTimeout(finish, 60));
            }
          }, stepMs);
          transTimers.push(iv);
          return;
        }

        // Unknown effect fallback: quick smooth crossfade
        transTimers.push(setTimeout(finish, ms));
      });
    }

    // built on the first play, because an audio context only starts after a click
    function ensureGraph() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();

        eqPreampGain = ctx.createGain();
        fxInputGain = ctx.createGain();
        normGain = ctx.createGain();
        masterGain = ctx.createGain();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        if (silenceBuf.length !== analyser.frequencyBinCount) {
          silenceBuf = new Uint8Array(analyser.frequencyBinCount);
        }

        normGain.connect(masterGain);
        masterGain.connect(analyser);
        analyser.connect(ctx.destination);
        ctx.createMediaElementSource(deck).connect(eqPreampGain);

        rebuildEqChain(true);
        rebuildFxRouting();
        syncGraphParams();
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return true;
    }

    // One filter per active band; updates AudioParams in-place via setTargetAtTime when filter count is unchanged
    function rebuildEqChain(forceReconnect = false) {
      if (!ctx) return;

      const eqCfg = labState.eq || {};
      const activeBands = [];
      if (eqCfg.enabled) {
        for (const n of eqCfg.nodes || []) {
          if (n && n.enabled !== false && Math.abs(n.gain || 0) >= 0.01) activeBands.push(n);
        }
        if (eqCfg.correctionEnabled && eqCfg.correction?.filters?.length) {
          for (const n of eqCfg.correction.filters) {
            if (n && n.enabled !== false && Math.abs(n.gain || 0) >= 0.01) activeBands.push(n);
          }
        }
      }

      // Fast click-free in-place AudioParam update when filter count hasn't changed
      if (!forceReconnect && activeBands.length === eqFilters.length) {
        const now = ctx.currentTime;
        for (let i = 0; i < activeBands.length; i++) {
          const b = activeBands[i];
          const node = eqFilters[i];
          const nextType = b.type === "LSC" ? "lowshelf" : b.type === "HSC" ? "highshelf" : "peaking";
          if (node.type !== nextType) node.type = nextType;
          node.frequency.setTargetAtTime(clamp(b.freq || 1000, 20, 20000), now, 0.015);
          node.Q.setTargetAtTime(clamp(b.q || OCTAVE_Q, MIN_Q, MAX_Q), now, 0.015);
          node.gain.setTargetAtTime(clamp(b.gain || 0, MIN_GAIN_DB, MAX_GAIN_DB), now, 0.015);
        }
        return;
      }

      safeDisconnect(eqPreampGain);
      for (const f of eqFilters) safeDisconnect(f);
      eqFilters = [];

      let tail = eqPreampGain;
      for (const b of activeBands) {
        const node = ctx.createBiquadFilter();
        node.type = b.type === "LSC" ? "lowshelf" : b.type === "HSC" ? "highshelf" : "peaking";
        node.frequency.value = clamp(b.freq || 1000, 20, 20000);
        node.Q.value = clamp(b.q || OCTAVE_Q, MIN_Q, MAX_Q);
        node.gain.value = clamp(b.gain || 0, MIN_GAIN_DB, MAX_GAIN_DB);
        tail.connect(node);
        eqFilters.push(node);
        tail = node;
      }
      tail.connect(fxInputGain);
    }

    function syncGraphParams() {
      if (!ctx) return;
      const now = ctx.currentTime;

      // the eq preamp, backed off by the auto headroom so big boosts don't clip
      const eqCfg = labState.eq || {};
      let preampDb = 0;
      if (eqCfg.enabled) {
        const headroom = eqCfg.autoPreamp
          ? computeAutoHeadroomDb(eqCfg)
          : eqCfg.correctionEnabled && eqCfg.correction
          ? eqCfg.correction.preamp || 0
          : 0;
        preampDb = (eqCfg.preamp || 0) + headroom;
      }
      eqPreampGain.gain.setTargetAtTime(Math.pow(10, clamp(preampDb, -24, 12) / 20), now, 0.03);

      // even songs out using the loudness youtube reports for each one
      let normLinear = 1.0;
      if (normalizeEnabled && trackLoudnessDb != null) {
        normLinear = Math.min(1.4, Math.max(0.18, Math.pow(10, -trackLoudnessDb / 20)));
      }
      normGain.gain.setTargetAtTime(normLinear, now, 0.05);

      syncFxParams();
      syncMasterVolumeGain();
    }

    function effectiveVolume() {
      if (mutedState) return 0;
      return clamp(volumeScalar, 0, 1);
    }

    // once the graph exists the volume lives on its master gain, before that on the element
    function syncMasterVolumeGain() {
      const vol = effectiveVolume();
      if (masterGain && ctx) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.025);
        deck.volume = 1;
      } else {
        deck.volume = vol;
      }
    }

    // hop forward through a quiet stretch once it has lasted about a second
    function skipSilentStretch() {
      if (!analyser || deck.paused) return;
      const now = performance.now();
      const dt = lastSilenceCheckAt ? Math.min(1000, now - lastSilenceCheckAt) : 0;
      lastSilenceCheckAt = now;

      if (silenceBuf.length !== analyser.frequencyBinCount) {
        silenceBuf = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteTimeDomainData(silenceBuf);
      let peak = 0;
      for (let i = 0; i < silenceBuf.length; i++) {
        const v = Math.abs(silenceBuf[i] - 128) / 128;
        if (v > peak) peak = v;
      }
      if (peak < 0.008 && deck.currentTime > 1.5 && deck.duration - deck.currentTime > 2.5) {
        silenceGapMs += dt;
        if (silenceGapMs > 900) {
          deck.currentTime = Math.min(deck.duration - 0.5, deck.currentTime + 0.65);
        }
      } else {
        silenceGapMs = 0;
      }
    }

    function emitProgress() {
      if (pendingLoad) return;
      emit("timeupdate", { currentTime: deck.currentTime || 0, duration: isFinite(deck.duration) ? deck.duration : 0 });
    }

    deck.addEventListener("timeupdate", () => {
      if (pendingLoad) return;
      emitProgress();
      if (window.MochyAppSettings?.skipSilence) skipSilentStretch();
      // Crossfade auto-trigger near track end
      if (
        fxState.crossfadeEnabled &&
        fxState.crossfadeSeconds > 0 &&
        !crossfadeFired &&
        isFinite(deck.duration) &&
        deck.duration > fxState.crossfadeSeconds + 2 &&
        deck.duration - deck.currentTime <= fxState.crossfadeSeconds
      ) {
        crossfadeFired = true;
        emit("crossfade", { remaining: deck.duration - deck.currentTime });
        if (autoAdvanceCb && listeners.get("crossfade")?.size === 0) {
          fadeOutAndSwitch(Math.min(fxState.crossfadeSeconds, 3.0)).then(() => {
            if (!pendingLoad) autoAdvanceCb?.();
          });
        }
      }
    });
    deck.addEventListener("loadedmetadata", emitProgress);
    deck.addEventListener("durationchange", emitProgress);
    deck.addEventListener("play", () => {
      if (!pendingLoad) emit("play");
    });
    deck.addEventListener("pause", () => {
      if (!pendingLoad) emit("pause");
    });
    deck.addEventListener("ended", () => {
      if (!pendingLoad) autoAdvanceCb?.();
    });
    deck.addEventListener("error", () => {
      if (!pendingLoad) emit("error", deck.error);
    });

    function clearPauseFade() {
      if (pauseFadeTimer) {
        clearTimeout(pauseFadeTimer);
        pauseFadeTimer = null;
      }
    }

    function prepareLoad() {
      clearPauseFade();
      pendingLoad = true;
      silenceGapMs = 0;
      lastSilenceCheckAt = 0;
      crossfadeFired = false;
      deck.pause();
    }

    async function loadUrl(url, { autoPlay = true, loudnessDb = null } = {}) {
      clearPauseFade();
      ensureGraph();
      trackLoudnessDb = loudnessDb;
      syncGraphParams();
      applyPlaybackRateToDeck();
      silenceGapMs = 0;
      lastSilenceCheckAt = 0;
      crossfadeFired = false;
      pendingLoad = false;
      deck.src = url;
      if (autoPlay) {
        if (fxState.transportFadeEnabled && masterGain && ctx) {
          const now = ctx.currentTime;
          const vol = effectiveVolume();
          const fadeInSec = fxState.crossfadeEnabled ? Math.min(0.6, Math.max(TRANSPORT_FADE_SEC, fxState.crossfadeSeconds * 0.25)) : TRANSPORT_FADE_SEC;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(0.0001, now);
          await deck.play();
          masterGain.gain.linearRampToValueAtTime(vol, ctx.currentTime + fadeInSec);
        } else {
          await deck.play();
        }
      }
    }

    async function play() {
      clearPauseFade();
      ensureGraph();
      pendingLoad = false;
      applyPlaybackRateToDeck();
      if (fxState.transportFadeEnabled && masterGain && ctx && deck.paused) {
        const now = ctx.currentTime;
        const vol = effectiveVolume();
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.min(masterGain.gain.value, 0.0001), now);
        const res = await deck.play();
        masterGain.gain.linearRampToValueAtTime(vol, ctx.currentTime + TRANSPORT_FADE_SEC);
        return res;
      }
      return deck.play();
    }

    function pause() {
      clearPauseFade();
      lastSilenceCheckAt = 0;
      if (fxState.transportFadeEnabled && masterGain && ctx && !deck.paused) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + TRANSPORT_FADE_SEC);
        pauseFadeTimer = setTimeout(() => {
          pauseFadeTimer = null;
          deck.pause();
        }, Math.round(TRANSPORT_FADE_SEC * 1000));
        return;
      }
      deck.pause();
    }

    function fadeOutAndSwitch(durationSec) {
      clearPauseFade();
      const sec = clamp(
        durationSec !== undefined ? durationSec : fxState.crossfadeEnabled ? Math.min(fxState.crossfadeSeconds, 3.0) : TRANSPORT_FADE_SEC,
        0.04,
        5.0
      );
      if (!masterGain || !ctx || deck.paused) {
        return Promise.resolve();
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + sec);
      return new Promise((resolve) => {
        setTimeout(resolve, Math.round(sec * 1000));
      });
    }

    function setPlaybackRate(rate, preservesPitch = true) {
      speedState = {
        rate: clamp(rate, 0.25, 2.5),
        preservesPitch: preservesPitch !== false
      };
      labState.speed = { ...speedState };
      applyPlaybackRateToDeck();
      return { ...speedState };
    }

    function setCrossfade(enabled, seconds) {
      fxState.crossfadeEnabled = !!enabled;
      if (seconds !== undefined) fxState.crossfadeSeconds = clamp(seconds, 0, 12);
      labState.fx = JSON.parse(JSON.stringify(fxState));
      return { enabled: fxState.crossfadeEnabled, seconds: fxState.crossfadeSeconds };
    }

    function updateFxState(nextFx) {
      fxState = normalizeFxState(nextFx, fxState);
      labState.fx = JSON.parse(JSON.stringify(fxState));
      if (nextFx?.speed) {
        setPlaybackRate(
          nextFx.speed.rate ?? speedState.rate,
          nextFx.speed.preservesPitch ?? speedState.preservesPitch
        );
      } else if (nextFx?.rate !== undefined) {
        setPlaybackRate(nextFx.rate, nextFx.preservesPitch ?? speedState.preservesPitch);
      }
      if (ctx) {
        rebuildFxRouting();
      }
      return JSON.parse(JSON.stringify(fxState));
    }

    return {
      addEventListener(name, fn) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
      },
      removeEventListener(name, fn) {
        listeners.get(name)?.delete(fn);
      },
      onAutoAdvance(fn) {
        autoAdvanceCb = fn;
      },
      ensureContext() {
        ensureGraph();
        return ctx;
      },
      updateLabState(nextLab, { normalize = true, loudnessDb } = {}) {
        labState = nextLab || defaultAudioLabState();
        if (labState.fx) fxState = normalizeFxState(labState.fx, fxState);
        if (labState.speed) {
          speedState = {
            rate: clamp(labState.speed.rate ?? 1.0, 0.25, 2.5),
            preservesPitch: labState.speed.preservesPitch !== false
          };
          applyPlaybackRateToDeck();
        }
        normalizeEnabled = !!normalize;
        if (loudnessDb !== undefined) trackLoudnessDb = loudnessDb;
        if (ctx) {
          rebuildEqChain();
          rebuildFxRouting();
          syncGraphParams();
        }
      },
      updateFxState,
      getFxState() {
        return JSON.parse(JSON.stringify(fxState));
      },
      setStageState,
      getStageState() {
        return JSON.parse(JSON.stringify(stageState));
      },
      setMixerState,
      getMixerState() {
        return JSON.parse(JSON.stringify(mixerState));
      },
      getMixerMeters,
      triggerTransitionFx,
      resetTransitionFx,
      getAudioElement() {
        return deck;
      },
      setPlaybackRate,
      setCrossfade,
      fadeOutAndSwitch,
      setLoudnessDb(db) {
        trackLoudnessDb = db;
        syncGraphParams();
      },
      setVolume(v, muted) {
        volumeScalar = v;
        if (typeof muted === "boolean") mutedState = muted;
        syncMasterVolumeGain();
      },
      prepareLoad,
      loadUrl,
      play,
      pause,
      get currentTime() {
        return pendingLoad ? 0 : deck.currentTime || 0;
      },
      set currentTime(val) {
        try {
          deck.currentTime = val;
        } catch (_) {}
      },
      get duration() {
        return !pendingLoad && isFinite(deck.duration) ? deck.duration : 0;
      },
      get paused() {
        return deck.paused;
      },
      get src() {
        return pendingLoad ? "" : deck.src;
      },
      get volume() {
        return volumeScalar;
      },
      set volume(v) {
        volumeScalar = v;
        syncMasterVolumeGain();
      },
      get playbackRate() {
        return speedState.rate;
      },
      set playbackRate(v) {
        setPlaybackRate(v, speedState.preservesPitch);
      }
    };
  }

  window.MochyAudioFX = {
    EQ_FREQUENCIES,
    EQ_PRESETS,
    BUILTIN_AUTOEQ_MODELS,
    flatNodes,
    TRANSITION_EFFECTS,
    defaultFxState,
    defaultStageState,
    defaultMixerState,
    defaultAudioLabState,
    biquadResponseDb,
    combinedEqResponseDb,
    computeAutoHeadroomDb,
    createAudioEngine
  };
})();
