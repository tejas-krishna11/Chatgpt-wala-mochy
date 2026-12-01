/* ==========================================================================
   Mochy Desktop v1.0.1 — UI & Shell Features
   Namespaced under window.MochyV101UI
   ========================================================================== */
(() => {
  "use strict";

  const LS_PREFS = "mochy.v101.prefs";
  const LS_PROFILES = "mochy.v101.profiles";
  const LS_WEB_MODULES = "mochy.v101.webModules";
  const LS_PL_COVERS = "mochy.v101.playlistCovers";
  const LS_LYRICS_CHOICE = "mochy.v101.lyricsChoice";
  const LS_LISTEN_MINS = "mochy.v101.listenedMinutes";

  const SVG = {
    lock: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
    close: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
    back: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
    chevRight: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>`,
    download: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>`,
    playNext: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
    playlistAdd: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h12M4 12h12M4 18h8"/><path d="M18 14v8M14 18h8"/></svg>`,
    share: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>`,
    album: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>`,
    artist: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/></svg>`,
    radio: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7m7-7a5 5 0 0 1 0 7"/><path d="M5.5 5.5a9.2 9.2 0 0 0 0 13m13-13a9.2 9.2 0 0 1 0 13"/></svg>`,
    queue: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>`,
    sparkle: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    users: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 19c0-3.2 2.9-5 6.5-5s6.5 1.8 6.5 5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17.5 14c2.3 0 4 1.2 4 3.5"/></svg>`,
    winMax: `<svg viewBox="0 0 16 16" width="15" height="15"><rect x="3.3" y="3.3" width="9.4" height="9.4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
    winRestore: `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="5.1" width="8.1" height="8.1" rx="1.1"/><path d="M5.2 5.1V3.9a1.1 1.1 0 0 1 1.1-1.1h5.8a1.1 1.1 0 0 1 1.1 1.1v5.8a1.1 1.1 0 0 1-1.1 1.1h-1.2"/></svg>`,
    pin: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1h.5a1 1 0 0 0 0-2h-9a1 1 0 0 0 0 2H8a1 1 0 0 1 1 1z"/></svg>`,
    miniPlayer: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><rect x="11" y="11" width="8" height="6" rx="1.2" fill="currentColor" stroke="none"/></svg>`,
    exitMini: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
    prev: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`,
    play: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"/></svg>`,
    pause: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4.5" height="14" rx="1.2"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.2"/></svg>`,
    next: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m0 0l-4 4m4-4l4 4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>`,
    exportFile: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    headphones: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`
  };

  // Captured hooks from app.js / settings.js / remote.js / shelves.js
  const bridge = {
    settingsCtx: null,
    remotePlayer: null,
    shelvesDeps: null,
    currentSong: null,
    currentLyrics: null,
    lastCtxSong: null
  };

  // Local v1.0.1 preferences (mirrored to settings.prefs when available)
  function defaultV101Prefs() {
    return {
      playback: {
        autoplay: true,
        sponsorBlock: true,
        transitionMode: "gapless", // "gapless" | "crossfade"
        crossfadeSec: 4,
        skipTimeoutSec: 8
      },
      nowPlaying: {
        canvasBackground: true,
        lyricsOrderOverride: false
      },
      updates: {
        autoCheck: true,
        includePreviews: false
      },
      integrations: {
        discord: {
          enabled: true,
          hideWhenPaused: false,
          showButtons: true,
          activityType: "listening", // "listening" | "playing"
          detailsTemplate: "{name}",
          stateTemplate: "by {artist} • {album}",
          largeTextTemplate: "{album} on {app}"
        },
        lastfm: {
          connected: false,
          username: "",
          pendingToken: ""
        },
        listenbrainz: {
          token: "",
          valid: false,
          username: "",
          scrobbleAfterPct: 50
        }
      }
    };
  }

  function deepMerge(base, patch) {
    if (!patch || typeof patch !== "object") return base;
    const out = Array.isArray(base) ? base.slice() : { ...base };
    for (const k of Object.keys(patch)) {
      if (patch[k] && typeof patch[k] === "object" && !Array.isArray(patch[k]) && out[k] && typeof out[k] === "object") {
        out[k] = deepMerge(out[k], patch[k]);
      } else {
        out[k] = patch[k];
      }
    }
    return out;
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(LS_PREFS);
      return deepMerge(defaultV101Prefs(), raw ? JSON.parse(raw) : {});
    } catch (_) {
      return defaultV101Prefs();
    }
  }

  let v101Prefs = loadPrefs();

  function savePrefs() {
    try {
      localStorage.setItem(LS_PREFS, JSON.stringify(v101Prefs));
    } catch (_) {}
    const ctx = bridge.settingsCtx;
    if (ctx?.getSettings) {
      const s = ctx.getSettings();
      if (s) {
        s.prefs = s.prefs || {};
        s.prefs.playback = { ...(s.prefs.playback || {}), ...v101Prefs.playback };
        s.prefs.nowPlaying = { ...(s.prefs.nowPlaying || {}), ...v101Prefs.nowPlaying };
        s.prefs.updates = { ...(s.prefs.updates || {}), ...v101Prefs.updates };
        s.prefs.integrations = { ...(s.prefs.integrations || {}), ...v101Prefs.integrations };
        try {
          ctx.saveSettings?.();
        } catch (_) {}
      }
    }
    applyV101PrefEffects();
  }

  function applyV101PrefEffects() {
    document.body.classList.toggle("v101-canvas-bg", !!v101Prefs.nowPlaying.canvasBackground);
    window.MochyAppSettings = { ...(window.MochyAppSettings || {}), ...v101Prefs.playback };
  }

  // Safe Tauri invoke wrapper with graceful fallback
  async function safeInvoke(cmd, args = {}, fallbackFn = null) {
    const inv = window.__TAURI__?.core?.invoke;
    if (typeof inv === "function") {
      try {
        return await inv(cmd, args);
      } catch (err) {
        if (typeof fallbackFn === "function") return await fallbackFn(err);
        throw err;
      }
    }
    if (typeof fallbackFn === "function") return await fallbackFn(null);
    return null;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hashStr(s) {
    let h = 2166136261;
    const str = String(s || "mochy");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0);
  }

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById("v101-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "v101-toast";
      el.className = "v101-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function getCurrentSong() {
    if (bridge.remotePlayer?.snapshot) {
      const snap = bridge.remotePlayer.snapshot();
      if (snap?.song) return snap.song;
    }
    if (bridge.settingsCtx?.state?.currentSong) return bridge.settingsCtx.state.currentSong;
    return bridge.currentSong;
  }

  function getLibrary() {
    if (bridge.settingsCtx?.state?.library) return bridge.settingsCtx.state.library;
    try {
      const raw = localStorage.getItem("mochy.v101.libraryFallback");
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { playlists: [], likedSongs: [], recentSongs: [] };
  }

  function saveLibraryFallback(lib) {
    try {
      localStorage.setItem("mochy.v101.libraryFallback", JSON.stringify(lib));
    } catch (_) {}
  }

  function artistLabel(song) {
    if (!song) return "";
    if (bridge.shelvesDeps?.artistNames) return bridge.shelvesDeps.artistNames(song);
    if (Array.isArray(song.artists) && song.artists.length) {
      return song.artists.map((a) => (typeof a === "string" ? a : a.name)).filter(Boolean).join(", ");
    }
    return song.artist || "";
  }

  function coverUrl(song) {
    if (!song) return "";
    if (bridge.shelvesDeps?.songThumb) {
      const t = bridge.shelvesDeps.songThumb(song);
      return bridge.shelvesDeps.proxyImg ? bridge.shelvesDeps.proxyImg(t) : t;
    }
    return song.thumbnail || song.thumbnails?.[0]?.url || song.cover || "";
  }

  // ==========================================================================
  // 1. "Who's listening?" Profile Gate & 6-Digit Passcode Pad + Profiles Modal
  // ==========================================================================
  const AVATAR_GRADIENTS = [
    ["#ff375f", "#ff9f0a", "rgba(255,55,95,0.45)"],
    ["#5e5ce6", "#bf5af2", "rgba(94,92,230,0.45)"],
    ["#0a84ff", "#64d2ff", "rgba(10,132,255,0.45)"],
    ["#30d158", "#00c7be", "rgba(48,209,88,0.45)"],
    ["#ff6b6b", "#ee5a24", "rgba(255,107,107,0.45)"],
    ["#a29bfe", "#fd79a8", "rgba(162,155,254,0.45)"]
  ];

  function profileGradient(p) {
    const idx = hashStr(p?.id || p?.name || "M") % AVATAR_GRADIENTS.length;
    return AVATAR_GRADIENTS[idx];
  }

  function profileInitial(name) {
    const clean = String(name || "M").trim();
    return (clean[0] || "M").toUpperCase();
  }

  function readLocalProfiles() {
    try {
      const raw = localStorage.getItem(LS_PROFILES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.profiles) && parsed.profiles.length) return parsed;
      }
    } catch (_) {}
    const def = {
      activeId: "default",
      profiles: [{ id: "default", name: "Default", hasPasscode: false, passcode: "" }]
    };
    writeLocalProfiles(def);
    return def;
  }

  function writeLocalProfiles(store) {
    try {
      localStorage.setItem(LS_PROFILES, JSON.stringify(store));
    } catch (_) {}
  }

  function normalizeProfilesPayload(res) {
    if (!res) return readLocalProfiles();
    const list = Array.isArray(res) ? res : res.profiles || [];
    const activeId = res.activeId || res.active_id || list.find((p) => p.active || p.isActive)?.id || list[0]?.id || "default";
    return {
      activeId,
      profiles: list.map((p) => ({
        id: p.id,
        name: p.name || "Listener",
        hasPasscode: !!(p.hasPasscode ?? p.has_passcode ?? p.passcode),
        passcode: p.passcode || ""
      }))
    };
  }

  async function fetchProfiles() {
    const res = await safeInvoke("profiles_list", {}, () => readLocalProfiles());
    return normalizeProfilesPayload(res);
  }

  async function createProfile(name) {
    const trimmed = String(name || "").trim();
    if (!trimmed) return null;
    return safeInvoke(
      "profiles_create",
      { name: trimmed },
      () => {
        const store = readLocalProfiles();
        const id = `prof_${Date.now().toString(36)}`;
        store.profiles.push({ id, name: trimmed, hasPasscode: false, passcode: "" });
        writeLocalProfiles(store);
        return store;
      }
    );
  }

  async function renameProfile(id, name) {
    const trimmed = String(name || "").trim();
    if (!trimmed) return null;
    return safeInvoke(
      "profiles_rename",
      { id, profileId: id, name: trimmed },
      () => {
        const store = readLocalProfiles();
        const p = store.profiles.find((x) => x.id === id);
        if (p) p.name = trimmed;
        writeLocalProfiles(store);
        return store;
      }
    );
  }

  async function deleteProfile(id) {
    return safeInvoke(
      "profiles_delete",
      { id, profileId: id },
      () => {
        const store = readLocalProfiles();
        if (store.profiles.length <= 1) return store;
        store.profiles = store.profiles.filter((x) => x.id !== id);
        if (store.activeId === id) store.activeId = store.profiles[0].id;
        writeLocalProfiles(store);
        return store;
      }
    );
  }

  async function setActiveProfile(id) {
    return safeInvoke(
      "profiles_set_active",
      { id, profileId: id },
      () => {
        const store = readLocalProfiles();
        store.activeId = id;
        writeLocalProfiles(store);
        return store;
      }
    );
  }

  async function switchProfileAndRelaunch(id, currentActiveId) {
    if (id === currentActiveId) {
      return setActiveProfile(id);
    }
    const inv = window.__TAURI__?.core?.invoke;
    if (typeof inv === "function") {
      try {
        await inv("profiles_switch_and_relaunch", { id });
        return;
      } catch (_) {
        // Fallback if backend command unavailable
      }
    }
    await setActiveProfile(id);
    try {
      location.reload();
    } catch (_) {}
  }

  async function setProfilePasscode(id, passcode) {
    return safeInvoke(
      "profiles_set_passcode",
      { id, profileId: id, passcode: passcode || null },
      () => {
        const store = readLocalProfiles();
        const p = store.profiles.find((x) => x.id === id);
        if (p) {
          p.passcode = passcode || "";
          p.hasPasscode = !!passcode;
        }
        writeLocalProfiles(store);
        return store;
      }
    );
  }

  async function checkProfilePasscode(id, passcode) {
    const res = await safeInvoke(
      "profiles_check_passcode",
      { id, profileId: id, passcode },
      () => {
        const store = readLocalProfiles();
        const p = store.profiles.find((x) => x.id === id);
        if (!p || !p.hasPasscode) return { valid: true };
        return { valid: p.passcode === passcode };
      }
    );
    if (typeof res === "boolean") return { valid: res };
    return {
      valid: !!(res?.valid ?? res?.ok ?? res?.matched),
      triesLeft: res?.triesLeft ?? res?.tries_left,
      lockoutSeconds: res?.lockoutSeconds ?? res?.lockout_seconds
    };
  }

  // Reusable 6-digit Passcode Pad controller
  function mountPasscodePad(container, { profile, title, subtitle, mode = "verify", onCancel, onSuccess }) {
    let digits = "";
    let firstEntry = "";
    let step = mode === "set" ? 1 : 0; // 1 = enter new, 2 = confirm new
    let triesLeft = 5;
    let lockoutUntil = 0;
    let lockTimer = null;

    const [c1, c2] = profileGradient(profile);

    function render() {
      const now = Date.now();
      const lockedSec = Math.max(0, Math.ceil((lockoutUntil - now) / 1000));
      const subText =
        lockedSec > 0
          ? `Too many attempts. Try again in ${lockedSec}s`
          : subtitle ||
            (step === 1
              ? "Enter a new 6-digit passcode"
              : step === 2
              ? "Re-enter passcode to confirm"
              : "Enter 6-digit passcode");

      container.innerHTML = `
        <div class="v101-pin-stage">
          <div class="v101-pin-avatar" style="background:linear-gradient(135deg,${c1},${c2});">${esc(profileInitial(profile?.name))}</div>
          <div class="v101-pin-heading">${esc(title || profile?.name || "Profile")}</div>
          <div class="v101-pin-sub ${lockedSec > 0 ? "error" : ""}" id="v101-pin-sub">${esc(subText)}</div>
          <div class="v101-pin-dots" id="v101-pin-dots">
            ${[0, 1, 2, 3, 4, 5].map((i) => `<span class="v101-pin-dot ${i < digits.length ? "filled" : ""}"></span>`).join("")}
          </div>
          <div class="v101-keypad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="v101-key" data-pin-key="${n}">${n}</button>`).join("")}
            <button class="v101-key ghost" data-pin-action="cancel">${onCancel ? "Back" : ""}</button>
            <button class="v101-key" data-pin-key="0">0</button>
            <button class="v101-key ghost" data-pin-action="bksp">⌫</button>
          </div>
        </div>
      `;

      container.querySelectorAll("[data-pin-key]").forEach((btn) => {
        btn.onclick = () => pushDigit(btn.dataset.pinKey);
      });
      const bksp = container.querySelector('[data-pin-action="bksp"]');
      if (bksp) bksp.onclick = popDigit;
      const cancel = container.querySelector('[data-pin-action="cancel"]');
      if (cancel && onCancel) cancel.onclick = () => cleanupAnd(onCancel);
    }

    function updateDots() {
      const dots = container.querySelectorAll(".v101-pin-dot");
      dots.forEach((d, i) => d.classList.toggle("filled", i < digits.length));
    }

    function triggerShake(msg) {
      const dotsEl = container.querySelector("#v101-pin-dots");
      const subEl = container.querySelector("#v101-pin-sub");
      if (subEl && msg) {
        subEl.textContent = msg;
        subEl.classList.add("error");
      }
      if (dotsEl) {
        dotsEl.classList.remove("shake");
        void dotsEl.offsetWidth;
        dotsEl.classList.add("shake");
      }
      setTimeout(() => {
        digits = "";
        updateDots();
      }, 460);
    }

    function startLockout(sec) {
      lockoutUntil = Date.now() + sec * 1000;
      clearInterval(lockTimer);
      lockTimer = setInterval(() => {
        const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
        const subEl = container.querySelector("#v101-pin-sub");
        if (rem <= 0) {
          clearInterval(lockTimer);
          triesLeft = 5;
          if (subEl) {
            subEl.textContent = "Enter 6-digit passcode";
            subEl.classList.remove("error");
          }
        } else if (subEl) {
          subEl.textContent = `Too many attempts. Try again in ${rem}s`;
          subEl.classList.add("error");
        }
      }, 250);
    }

    async function pushDigit(d) {
      if (Date.now() < lockoutUntil) return;
      if (digits.length >= 6) return;
      digits += String(d);
      updateDots();
      if (digits.length === 6) {
        const entered = digits;
        if (mode === "set") {
          if (step === 1) {
            firstEntry = entered;
            digits = "";
            step = 2;
            render();
            return;
          }
          if (entered !== firstEntry) {
            step = 1;
            firstEntry = "";
            triggerShake("Passcodes didn't match — try again");
            setTimeout(() => render(), 520);
            return;
          }
          cleanupAnd(() => onSuccess(entered));
          return;
        }
        const check = await checkProfilePasscode(profile.id, entered);
        if (check.valid) {
          cleanupAnd(() => onSuccess(entered));
        } else {
          if (typeof check.triesLeft === "number") triesLeft = check.triesLeft;
          else triesLeft = Math.max(0, triesLeft - 1);
          if (check.lockoutSeconds > 0) {
            startLockout(check.lockoutSeconds);
            triggerShake(`Locked for ${check.lockoutSeconds}s`);
          } else if (triesLeft <= 0) {
            startLockout(30);
            triggerShake("Too many attempts. Try again in 30s");
          } else {
            triggerShake(`Incorrect passcode — ${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left`);
          }
        }
      }
    }

    function popDigit() {
      if (!digits.length) return;
      digits = digits.slice(0, -1);
      updateDots();
    }

    function onKeyDown(e) {
      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        popDigit();
      } else if (e.key === "Escape" && onCancel) {
        e.preventDefault();
        cleanupAnd(onCancel);
      }
    }

    function cleanupAnd(fn) {
      clearInterval(lockTimer);
      window.removeEventListener("keydown", onKeyDown, true);
      if (typeof fn === "function") fn();
    }

    window.addEventListener("keydown", onKeyDown, true);
    render();
    return () => cleanupAnd(null);
  }

  async function openProfileGate(force = false) {
    const data = await fetchProfiles();
    const active = data.profiles.find((p) => p.id === data.activeId) || data.profiles[0];
    if (!force && data.profiles.length <= 1 && !active?.hasPasscode) return;

    const existing = document.getElementById("v101-gate-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "v101-gate-overlay";
    overlay.className = "v101-gate-overlay";
    document.body.appendChild(overlay);

    function renderGrid() {
      overlay.innerHTML = `
        <div class="v101-gate-brand">Mochy</div>
        <h1 class="v101-gate-title">Who's listening?</h1>
        <div class="v101-gate-grid">
          ${data.profiles
            .map((p) => {
              const [c1, c2, glow] = profileGradient(p);
              return `
                <button class="v101-profile-tile" data-gate-prof="${esc(p.id)}">
                  <div class="v101-avatar-120" style="background:linear-gradient(135deg,${c1},${c2});--v101-avatar-glow:${glow};">
                    ${esc(profileInitial(p.name))}
                    ${p.hasPasscode ? `<span class="v101-lock-badge" title="Passcode protected">${SVG.lock}</span>` : ""}
                  </div>
                  <span class="v101-profile-name">${esc(p.name)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
        <div class="v101-gate-footer">
          <button class="v101-btn" id="v101-gate-manage-btn">${SVG.users}<span>Manage profiles</span></button>
        </div>
      `;

      overlay.querySelectorAll("[data-gate-prof]").forEach((btn) => {
        btn.onclick = async () => {
          const prof = data.profiles.find((x) => x.id === btn.dataset.gateProf);
          if (!prof) return;
          if (prof.hasPasscode) {
            mountPasscodePad(overlay, {
              profile: prof,
              mode: "verify",
              onCancel: renderGrid,
              onSuccess: async () => {
                overlay.remove();
                showToast(`Switched to ${prof.name}`);
                await switchProfileAndRelaunch(prof.id, data.activeId);
              }
            });
          } else {
            overlay.remove();
            showToast(`Listening as ${prof.name}`);
            await switchProfileAndRelaunch(prof.id, data.activeId);
          }
        };
      });

      const manageBtn = overlay.querySelector("#v101-gate-manage-btn");
      if (manageBtn) {
        manageBtn.onclick = () => {
          openProfilesModal(() => openProfileGate(true));
        };
      }
    }

    if (data.profiles.length === 1 && active?.hasPasscode) {
      mountPasscodePad(overlay, {
        profile: active,
        mode: "verify",
        onCancel: null,
        onSuccess: async () => {
          await setActiveProfile(active.id);
          overlay.remove();
        }
      });
    } else {
      renderGrid();
    }
  }

  async function openProfilesModal(onUpdated = null) {
    let data = await fetchProfiles();
    let armedDeleteId = null;
    let armedTimer = null;

    const backdrop = document.createElement("div");
    backdrop.className = "v101-backdrop";
    backdrop.id = "v101-profiles-modal";
    document.body.appendChild(backdrop);

    const close = () => {
      clearTimeout(armedTimer);
      backdrop.remove();
    };
    backdrop.onclick = (e) => {
      if (e.target === backdrop) close();
    };

    function renderModal() {
      backdrop.innerHTML = `
        <div class="v101-modal" role="dialog" aria-modal="true">
          <div class="v101-modal-head">
            <h2 class="v101-modal-title">Profiles</h2>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="v101-btn sm" id="v101-open-gate-btn">Who's listening?</button>
              <button class="v101-icon-btn" id="v101-prof-close">${SVG.close}</button>
            </div>
          </div>
          <div class="v101-prof-list">
            ${data.profiles
              .map((p) => {
                const [c1, c2] = profileGradient(p);
                const isActive = p.id === data.activeId;
                const isArmed = armedDeleteId === p.id;
                return `
                  <div class="v101-prof-row ${isActive ? "active" : ""}">
                    <div class="v101-avatar-42" style="background:linear-gradient(135deg,${c1},${c2});">${esc(profileInitial(p.name))}</div>
                    <div class="v101-prof-meta">
                      <div class="v101-prof-title">
                        <span>${esc(p.name)}</span>
                        ${isActive ? `<span class="v101-pill-tag green">Active</span>` : ""}
                        ${p.hasPasscode ? `<span class="v101-pill-tag">${SVG.lock} PIN</span>` : ""}
                      </div>
                    </div>
                    <div class="v101-prof-actions">
                      ${!isActive ? `<button class="v101-btn sm primary" data-prof-switch="${esc(p.id)}">Switch</button>` : ""}
                      <button class="v101-btn sm" data-prof-rename="${esc(p.id)}">Rename</button>
                      <button class="v101-btn sm" data-prof-pin="${esc(p.id)}">${p.hasPasscode ? "Change PIN" : "Set PIN"}</button>
                      ${p.hasPasscode ? `<button class="v101-btn sm" data-prof-rmpin="${esc(p.id)}">Remove PIN</button>` : ""}
                      ${
                        data.profiles.length > 1
                          ? `<button class="v101-btn sm danger ${isArmed ? "armed" : ""}" data-prof-del="${esc(p.id)}">${isArmed ? "Confirm delete?" : "Delete"}</button>`
                          : ""
                      }
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
          <form class="v101-add-prof-form" id="v101-add-prof-form">
            <input class="v101-input" id="v101-new-prof-name" type="text" placeholder="Add someone (profile name)..." maxlength="36" autocomplete="off" />
            <button class="v101-btn primary" type="submit">${SVG.plus}<span>Add</span></button>
          </form>
        </div>
      `;

      const modal = backdrop.querySelector(".v101-modal");
      backdrop.querySelector("#v101-prof-close").onclick = close;
      backdrop.querySelector("#v101-open-gate-btn").onclick = () => {
        close();
        openProfileGate(true);
      };

      backdrop.querySelectorAll("[data-prof-switch]").forEach((btn) => {
        btn.onclick = async () => {
          const prof = data.profiles.find((x) => x.id === btn.dataset.profSwitch);
          if (!prof) return;
          if (prof.hasPasscode) {
            mountPasscodePad(modal, {
              profile: prof,
              mode: "verify",
              onCancel: renderModal,
              onSuccess: async () => {
                showToast(`Switching to ${prof.name}…`);
                await switchProfileAndRelaunch(prof.id, data.activeId);
                data = await fetchProfiles();
                renderModal();
                onUpdated?.();
              }
            });
          } else {
            showToast(`Switching to ${prof.name}…`);
            await switchProfileAndRelaunch(prof.id, data.activeId);
            data = await fetchProfiles();
            renderModal();
            onUpdated?.();
          }
        };
      });

      backdrop.querySelectorAll("[data-prof-rename]").forEach((btn) => {
        btn.onclick = async () => {
          const prof = data.profiles.find((x) => x.id === btn.dataset.profRename);
          if (!prof) return;
          const next = window.MochyParity?.promptModal
            ? await window.MochyParity.promptModal("Rename Profile", prof.name, "Profile name...")
            : window.prompt("Rename profile:", prof.name);
          if (next && next.trim()) {
            await renameProfile(prof.id, next.trim());
            data = await fetchProfiles();
            renderModal();
            onUpdated?.();
          }
        };
      });

      backdrop.querySelectorAll("[data-prof-pin]").forEach((btn) => {
        btn.onclick = () => {
          const prof = data.profiles.find((x) => x.id === btn.dataset.profPin);
          if (!prof) return;
          mountPasscodePad(modal, {
            profile: prof,
            title: prof.hasPasscode ? `Change PIN for ${prof.name}` : `Set PIN for ${prof.name}`,
            mode: "set",
            onCancel: renderModal,
            onSuccess: async (pin) => {
              await setProfilePasscode(prof.id, pin);
              data = await fetchProfiles();
              showToast(`Passcode saved for ${prof.name}`);
              renderModal();
              onUpdated?.();
            }
          });
        };
      });

      backdrop.querySelectorAll("[data-prof-rmpin]").forEach((btn) => {
        btn.onclick = () => {
          const prof = data.profiles.find((x) => x.id === btn.dataset.profRmpin);
          if (!prof) return;
          mountPasscodePad(modal, {
            profile: prof,
            title: `Remove PIN for ${prof.name}`,
            subtitle: "Enter current 6-digit passcode to remove",
            mode: "verify",
            onCancel: renderModal,
            onSuccess: async () => {
              await setProfilePasscode(prof.id, null);
              data = await fetchProfiles();
              showToast(`Passcode removed for ${prof.name}`);
              renderModal();
              onUpdated?.();
            }
          });
        };
      });

      backdrop.querySelectorAll("[data-prof-del]").forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.profDel;
          if (armedDeleteId !== pid) {
            armedDeleteId = pid;
            clearTimeout(armedTimer);
            armedTimer = setTimeout(() => {
              armedDeleteId = null;
              renderModal();
            }, 4000);
            renderModal();
            return;
          }
          clearTimeout(armedTimer);
          armedDeleteId = null;
          await deleteProfile(pid);
          data = await fetchProfiles();
          showToast("Profile deleted");
          renderModal();
          onUpdated?.();
        };
      });

      backdrop.querySelector("#v101-add-prof-form").onsubmit = async (e) => {
        e.preventDefault();
        const inp = backdrop.querySelector("#v101-new-prof-name");
        const val = inp.value.trim();
        if (!val) return;
        await createProfile(val);
        data = await fetchProfiles();
        showToast(`Added profile "${val}"`);
        renderModal();
        onUpdated?.();
      };
    }

    renderModal();
  }

  // ==========================================================================
  // 2. Inline Lyrics Source Picker Popover
  // ==========================================================================
  const DEFAULT_LYRICS_PROVIDERS = [
    { id: "apple", name: "Apple Music" },
    { id: "musixmatch", name: "Musixmatch" },
    { id: "lrclib", name: "LRCLIB" },
    { id: "netease", name: "NetEase" },
    { id: "qq", name: "QQ Music" },
    { id: "genius", name: "Genius" },
    { id: "kugou", name: "KuGou" },
    { id: "ytmusic", name: "YouTube Music" }
  ];

  function getSelectedLyricsProvider(songId) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_LYRICS_CHOICE) || "{}");
      return songId && map[songId] ? map[songId] : "auto";
    } catch (_) {
      return "auto";
    }
  }

  function setSelectedLyricsProvider(songId, providerId) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_LYRICS_CHOICE) || "{}");
      if (!providerId || providerId === "auto") delete map[songId];
      else map[songId] = providerId;
      localStorage.setItem(LS_LYRICS_CHOICE, JSON.stringify(map));
    } catch (_) {}
  }

  function badgeMetaForProvider(status) {
    const s = String(status || "").toLowerCase();
    if (s === "word" || s === "karaoke" || s === "syllable") return { label: "Word", cls: "green" };
    if (s === "line" || s === "synced") return { label: "Line", cls: "blue" };
    if (s === "plain" || s === "unsynced") return { label: "Plain", cls: "amber" };
    if (s === "loading" || s === "scanning" || s === "...") return { label: "...", cls: "muted" };
    return { label: "None", cls: "muted" };
  }

  function closeLyricsPopover() {
    document.getElementById("v101-lyrics-popover")?.remove();
  }

  function formatLrcTimestamp(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    const whole = Math.floor(rem);
    const cs = Math.floor((rem - whole) * 100);
    return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  }

  function parseLrcFallback(lrcText, providerName = "Imported LRC") {
    const lines = [];
    let synced = false;
    for (const rawLine of String(lrcText || "").split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const matches = [...trimmed.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (matches.length) {
        synced = true;
        const text = trimmed.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, "").trim();
        for (const m of matches) {
          const mins = parseInt(m[1], 10) || 0;
          const secs = parseInt(m[2], 10) || 0;
          const fracStr = m[3] || "0";
          const frac = parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
          lines.push({ time: mins * 60 + secs + frac, text, words: [] });
        }
      } else if (!/^\[[a-zA-Z]+:.*\]$/.test(trimmed)) {
        lines.push({ time: 0, text: trimmed, words: [] });
      }
    }
    if (synced) lines.sort((a, b) => a.time - b.time);
    return {
      lines,
      isSynced: synced,
      syncLabel: synced ? "Line" : "Plain",
      providerName
    };
  }

  function serializeActiveLyricsToLrc(song) {
    const lyr = bridge.currentLyrics || bridge.settingsCtx?.state?.currentLyrics;
    const header = [];
    if (song?.title) header.push(`[ti:${song.title}]`);
    const artist = artistLabel(song);
    if (artist) header.push(`[ar:${artist}]`);

    if (lyr && Array.isArray(lyr.lines) && lyr.lines.length) {
      const body = lyr.lines.map((l) => {
        const text = l.text || (Array.isArray(l.words) ? l.words.map((w) => w.text + (w.spaceAfter ? " " : "")).join("").trim() : "");
        return lyr.isSynced ? `[${formatLrcTimestamp(l.time)}]${text}` : text;
      });
      return [...header, ...body].join("\n");
    }

    // Fallback: scrape currently mounted lyrics DOM
    const lineEls = document.querySelectorAll(".synced-lyrics-scroll .lyric-line");
    if (lineEls.length) {
      const body = Array.from(lineEls).map((el) => {
        const t = parseFloat(el.dataset.lyricSeek);
        const text = (el.querySelector(".lyric-words-wrap")?.textContent || el.firstElementChild?.textContent || el.textContent || "").trim();
        return Number.isFinite(t) ? `[${formatLrcTimestamp(t)}]${text}` : text;
      });
      return [...header, ...body].join("\n");
    }
    return "";
  }

  function applyLiveLyricsUpdate(song, lyricsObj) {
    bridge.currentLyrics = lyricsObj || null;
    if (bridge.settingsCtx?.state) {
      bridge.settingsCtx.state.currentLyrics = lyricsObj || null;
      try {
        bridge.settingsCtx.applyAllEffects?.();
      } catch (_) {}
    }

    // Directly re-render mounted lyrics containers so the switch is immediate even before Settings is opened
    const renderIntoHost = (hostEl, fullSize) => {
      if (!hostEl) return;
      if (!lyricsObj || !Array.isArray(lyricsObj.lines) || !lyricsObj.lines.length) return;
      let scrollEl = hostEl.querySelector(".synced-lyrics-scroll");
      if (!scrollEl) {
        const emptyEl = hostEl.querySelector(".lyrics-empty");
        if (!emptyEl) return;
        scrollEl = document.createElement("div");
        scrollEl.className = "synced-lyrics-scroll";
        emptyEl.replaceWith(scrollEl);
      }

      const linesHtml = lyricsObj.lines
        .map((line, idx) => {
          const alignClass = line.isOppositeVoice ? "align-right" : line.isGroupVoice ? "align-center" : "";
          const wordsHtml =
            line.words && line.words.length
              ? `<div class="lyric-words-wrap">${line.words
                  .map((w) => `<span class="lyric-word unsung">${esc(w.text)}${w.spaceAfter ? " " : ""}</span>`)
                  .join("")}</div>`
              : `<div>${esc(line.text || "")}</div>`;
          return `
            <div class="lyric-line ${fullSize ? "full-size" : ""} ${alignClass}" data-lyric-seek="${Number(line.time) || 0}" data-lyric-idx="${idx}">
              ${wordsHtml}
              ${line._romanized ? `<div class="lyr-romanized">${esc(line._romanized)}</div>` : ""}
              ${line.subLine ? `<div class="lyric-translation">${esc(line.subLine)}</div>` : ""}
              ${line.backing?.text ? `<div class="lyric-bg-vocal">(${esc(line.backing.text)})</div>` : ""}
            </div>
          `;
        })
        .join("");

      const provName = (lyricsObj.providerName || "").trim();
      const footerHtml =
        provName && provName !== "Unknown"
          ? `<div class="lyrics-source-footer"><span class="lyrics-source-text"><b>Source</b> ${esc(provName)}</span></div>`
          : "";

      scrollEl.innerHTML = linesHtml + footerHtml;
      scrollEl._lyrLines = lyricsObj.lines;
      scrollEl._lyrEls = scrollEl.querySelectorAll(".lyric-line");
      scrollEl._lyrActive = -2;

      scrollEl.querySelectorAll(".lyric-line[data-lyric-seek]").forEach((lineEl) => {
        lineEl.onclick = () => {
          const t = parseFloat(lineEl.dataset.lyricSeek);
          if (Number.isFinite(t) && bridge.remotePlayer?.seek) {
            bridge.remotePlayer.seek(t);
          }
        };
      });
    };

    renderIntoHost(document.getElementById("right-pane"), false);
    const fp = document.getElementById("full-player");
    if (fp && !fp.classList.contains("hidden")) {
      renderIntoHost(fp.querySelector(".fp-right-column") || fp, true);
    }

    try {
      window.dispatchEvent(new CustomEvent("mochy:lyrics-updated", { detail: { songId: song?.id, lyrics: lyricsObj } }));
    } catch (_) {}
    window.MochyV101Anim?.enhanceMountedDom?.();
  }

  async function openLyricsSourcePopover(anchorEl) {
    closeLyricsPopover();
    const song = getCurrentSong();
    const rect = anchorEl.getBoundingClientRect();
    const left = Math.min(window.innerWidth - 328, Math.max(12, rect.right - 312));
    const top = Math.min(window.innerHeight - 440, Math.max(48, rect.bottom + 8));

    const pop = document.createElement("div");
    pop.id = "v101-lyrics-popover";
    pop.className = "v101-lyrics-popover";
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    document.body.appendChild(pop);

    const activeChoice = getSelectedLyricsProvider(song?.id);
    let currentProviders = [];

    function renderProviders(providers) {
      currentProviders = providers || [];
      pop.innerHTML = `
        <div class="v101-lyrics-pop-head">
          <span>Lyrics Source</span>
          <button class="v101-icon-btn" id="v101-lp-close" style="width:26px;height:26px;">${SVG.close}</button>
        </div>
        <div class="v101-lyrics-pop-list">
          <button class="v101-lyrics-prov-tile ${activeChoice === "auto" ? "selected" : ""}" data-lp-id="auto">
            <span><strong>Automatic</strong></span>
            <span class="v101-pill-tag purple">Auto</span>
          </button>
          ${currentProviders
            .map((p, idx) => {
              const syncVal = p.syncLabel || p.sync || p.kind || p.status || p.syncType || (p.available === false ? "none" : "");
              const b = badgeMetaForProvider(syncVal);
              const pid = p.provider || p.id || p.providerId || p.providerName || p.name;
              const pname = p.providerName || p.name || pid;
              const isSel = activeChoice === pid;
              const disabled = p.available === false && !p.candidate && syncVal !== "loading";
              return `
                <button class="v101-lyrics-prov-tile ${isSel ? "selected" : ""}" data-lp-id="${esc(pid)}" data-lp-idx="${idx}" ${disabled ? 'style="opacity:0.55;"' : ""}>
                  <span>${esc(pname)}</span>
                  <span class="v101-pill-tag ${b.cls}">${esc(b.label)}</span>
                </button>
              `;
            })
            .join("")}
        </div>
        <div class="v101-lyrics-pop-foot">
          <div class="v101-lyrics-pop-foot-group">
            <input type="file" id="v101-lp-import-input" accept=".lrc,.txt,text/plain" style="display:none;" />
            <button class="v101-btn sm" id="v101-lp-import-btn" title="Import .lrc lyrics file">${SVG.upload}<span>Import .lrc</span></button>
            <button class="v101-btn sm" id="v101-lp-export-btn" title="Export active lyrics as .lrc">${SVG.exportFile}<span>Export .lrc</span></button>
          </div>
          <button class="v101-btn sm" id="v101-lp-order-btn">Order…</button>
        </div>
      `;

      pop.querySelector("#v101-lp-close").onclick = closeLyricsPopover;
      pop.querySelector("#v101-lp-order-btn").onclick = () => {
        closeLyricsPopover();
        if (bridge.settingsCtx && window.MochySettingsUI?.open) {
          window.MochySettingsUI.open(bridge.settingsCtx, "integrations", null);
        } else {
          document.getElementById("sidebar-profile-btn")?.click();
          showToast("Open Settings → Advanced for Lyrics Source Order");
        }
      };

      // Import .lrc button
      const importInput = pop.querySelector("#v101-lp-import-input");
      const importBtn = pop.querySelector("#v101-lp-import-btn");
      if (importBtn && importInput) {
        importBtn.onclick = () => {
          if (!song?.id) {
            showToast("Play a song first to import .lrc lyrics");
            return;
          }
          importInput.click();
        };
        importInput.onchange = async () => {
          const file = importInput.files?.[0];
          if (!file || !song?.id) return;
          try {
            const lrcText = await file.text();
            const imported = await safeInvoke(
              "lyrics_import_lrc",
              { songId: song.id, lrcText, fileName: file.name },
              () => parseLrcFallback(lrcText, file.name)
            );
            if (imported) {
              setSelectedLyricsProvider(song.id, "Imported");
              updateLyricsChipsLabel();
              applyLiveLyricsUpdate(song, imported);
              showToast(`Imported lyrics from ${file.name}`);
            }
          } catch (err) {
            showToast(`Import failed: ${err}`);
          } finally {
            closeLyricsPopover();
          }
        };
      }

      // Export .lrc button
      const exportBtn = pop.querySelector("#v101-lp-export-btn");
      if (exportBtn) {
        exportBtn.onclick = async () => {
          if (!song) {
            showToast("No active track to export");
            return;
          }
          const lrcText = serializeActiveLyricsToLrc(song);
          if (!lrcText.trim()) {
            showToast("No lyrics available to export");
            return;
          }
          const title = song.title || "Lyrics";
          const artist = artistLabel(song) || "Unknown";
          try {
            const savedPath = await safeInvoke(
              "lyrics_export_lrc",
              { title, artist, lrcText },
              () => {
                const blob = new Blob([lrcText], { type: "text/plain;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${artist} - ${title}.lrc`.replace(/[\\/:*?"<>|]/g, "_");
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                return a.download;
              }
            );
            showToast(savedPath ? `Exported ${savedPath}` : "Exported .lrc lyrics");
          } catch (err) {
            showToast(`Export failed: ${err}`);
          }
          closeLyricsPopover();
        };
      }

      pop.querySelectorAll("[data-lp-id]").forEach((btn) => {
        btn.onclick = async () => {
          const pid = btn.dataset.lpId;
          const idx = btn.dataset.lpIdx !== undefined ? Number(btn.dataset.lpIdx) : -1;
          const provItem = idx >= 0 ? currentProviders[idx] : null;
          if (song?.id) setSelectedLyricsProvider(song.id, pid);
          closeLyricsPopover();
          updateLyricsChipsLabel();

          if (!song?.id) {
            showToast(pid === "auto" ? "Lyrics source set to Automatic" : `Switched lyrics source to ${pid}`);
            return;
          }

          if (pid === "auto") {
            showToast("Lyrics source set to Automatic");
            await safeInvoke("lyrics_forget", { videoId: song.id }, () => null);
            const outcome = await safeInvoke(
              "lyrics_get",
              { song, duration: song.duration ? Math.round(song.duration) : null, lyricsBrowseId: null },
              () => null
            );
            if (outcome?.best) applyLiveLyricsUpdate(song, outcome.best);
            return;
          }

          const chosenLyrics = provItem?.candidate?.lyrics || provItem?.lyrics || null;
          if (chosenLyrics) {
            await safeInvoke("lyrics_choose", { videoId: song.id, lyrics: chosenLyrics }, () => null);
            applyLiveLyricsUpdate(song, chosenLyrics);
            showToast(`Switched lyrics to ${provItem.providerName || provItem.name || pid}`);
          } else {
            showToast(`No lyrics candidate available from ${provItem?.providerName || pid}`);
          }
        };
      });
    }

    // Initial scanning state with "..." badges
    renderProviders(DEFAULT_LYRICS_PROVIDERS.map((p) => ({ ...p, status: "loading" })));

    const onOutside = (e) => {
      if (!pop.contains(e.target) && !anchorEl.contains(e.target)) {
        closeLyricsPopover();
        document.removeEventListener("pointerdown", onOutside, true);
      }
    };
    setTimeout(() => document.addEventListener("pointerdown", onOutside, true), 0);

    // Scan live providers via backend command (matches Rust lyrics_scan_providers signature)
    const scanned = song
      ? await safeInvoke(
          "lyrics_scan_providers",
          {
            song,
            duration: song.duration ? Math.round(song.duration) : null,
            lyricsBrowseId: null
          },
          () =>
            DEFAULT_LYRICS_PROVIDERS.map((p, idx) => ({
              ...p,
              status: idx === 0 ? "word" : idx < 3 ? "line" : idx < 5 ? "plain" : "none"
            }))
        )
      : DEFAULT_LYRICS_PROVIDERS.map((p) => ({ ...p, status: "none" }));

    if (document.body.contains(pop)) {
      const list = Array.isArray(scanned) ? scanned : scanned?.providers || DEFAULT_LYRICS_PROVIDERS;
      renderProviders(list);
    }
  }

  function updateLyricsChipsLabel() {
    const song = getCurrentSong();
    const choice = getSelectedLyricsProvider(song?.id);
    const label = choice === "auto" ? "Source: Auto" : `Source: ${choice}`;
    document.querySelectorAll(".v101-lyrics-src-chip").forEach((chip) => {
      const span = chip.querySelector("span");
      if (span) span.textContent = label;
    });
  }

  function injectLyricsSourceChips() {
    const song = getCurrentSong();
    const choice = getSelectedLyricsProvider(song?.id);
    const label = choice === "auto" ? "Source: Auto" : `Source: ${choice}`;

    // 1) Right pane lyrics subbar
    const rpSub = document.querySelector("#right-pane .right-pane-subbar");
    const rpHeading = rpSub?.querySelector(".right-pane-heading");
    if (rpSub && rpHeading && /lyrics/i.test(rpHeading.textContent || "")) {
      if (!rpSub.querySelector(".v101-lyrics-src-chip")) {
        const chip = document.createElement("button");
        chip.className = "v101-lyrics-src-chip";
        chip.title = "Switch lyrics source";
        chip.innerHTML = `${SVG.sparkle}<span>${esc(label)}</span>`;
        chip.onclick = (e) => {
          e.stopPropagation();
          openLyricsSourcePopover(chip);
        };
        rpSub.appendChild(chip);
      }
    }

    // 2) Full player lyrics header
    const fpRight = document.querySelector("#full-player:not(.hidden) .fp-right-column");
    if (fpRight && !fpRight.querySelector(".v101-lyrics-src-chip")) {
      const toolsBar = fpRight.querySelector(".lyr-tools-bar");
      const chip = document.createElement("button");
      chip.className = "v101-lyrics-src-chip";
      chip.title = "Switch lyrics source";
      chip.innerHTML = `${SVG.sparkle}<span>${esc(label)}</span>`;
      chip.onclick = (e) => {
        e.stopPropagation();
        openLyricsSourcePopover(chip);
      };
      if (toolsBar) {
        toolsBar.appendChild(chip);
      } else if (fpRight.querySelector(".lyrics-empty, .synced-lyrics-scroll")) {
        const bar = document.createElement("div");
        bar.style.cssText = "display:flex;justify-content:flex-end;margin-bottom:8px;";
        bar.appendChild(chip);
        fpRight.prepend(bar);
      }
    }
  }

  // ==========================================================================
  // 3. Upgraded Song Context Menu + In-Panel Playlist Picker
  // ==========================================================================
  function closeV101ContextMenu() {
    document.getElementById("v101-ctx-backdrop")?.remove();
  }

  function openSongContextMenuV101(x, y, song, nativeHandlers = {}) {
    closeV101ContextMenu();
    const backdrop = document.createElement("div");
    backdrop.id = "v101-ctx-backdrop";
    backdrop.style.cssText = "position:fixed;inset:0;z-index:9740;";
    document.body.appendChild(backdrop);

    const menu = document.createElement("div");
    menu.className = "v101-ctx-menu";
    const left = Math.min(window.innerWidth - 284, Math.max(12, x));
    const top = Math.min(window.innerHeight - 360, Math.max(12, y));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    backdrop.appendChild(menu);

    backdrop.onclick = (e) => {
      if (e.target === backdrop) closeV101ContextMenu();
    };

    const thumb = coverUrl(song);

    function renderMainTier() {
      menu.innerHTML = `
        ${
          song?.title
            ? `<div class="v101-ctx-song-head">
                 ${thumb ? `<img class="v101-ctx-song-thumb" src="${esc(thumb)}" alt="" />` : `<div class="v101-ctx-song-thumb"></div>`}
                 <div class="v101-ctx-song-meta">
                   <div class="v101-ctx-song-title">${esc(song.title)}</div>
                   <div class="v101-ctx-song-artist">${esc(artistLabel(song))}</div>
                 </div>
               </div>`
            : ""
        }
        <div class="v101-ctx-top-cards">
          <button class="v101-ctx-card-btn" id="v101-ctx-download">${SVG.download}<span>Download</span></button>
          <button class="v101-ctx-card-btn" id="v101-ctx-play-next">${SVG.playNext}<span>Play next</span></button>
        </div>
        <div class="v101-ctx-group">
          <button class="v101-ctx-tile" id="v101-ctx-add-pl">
            ${SVG.playlistAdd}<span>Add to a playlist</span><span class="v101-ctx-chev">${SVG.chevRight}</span>
          </button>
          <button class="v101-ctx-tile" id="v101-ctx-share">
            ${SVG.share}<span>Share</span>
          </button>
        </div>
        <div class="v101-ctx-group">
          <button class="v101-ctx-tile" id="v101-ctx-view-album">${SVG.album}<span>View album</span></button>
          <button class="v101-ctx-tile" id="v101-ctx-view-artist">${SVG.artist}<span>View artist</span></button>
          <button class="v101-ctx-tile" id="v101-ctx-start-radio">${SVG.radio}<span>Start radio</span></button>
          <button class="v101-ctx-tile" id="v101-ctx-add-queue">${SVG.queue}<span>Add to queue</span></button>
        </div>
      `;

      menu.querySelector("#v101-ctx-download").onclick = async () => {
        closeV101ContextMenu();
        if (nativeHandlers.download) return nativeHandlers.download();
        if (song) {
          showToast(`Downloading "${song.title}"...`);
          await safeInvoke("download_song", { song }, () => null);
        }
      };

      menu.querySelector("#v101-ctx-play-next").onclick = () => {
        closeV101ContextMenu();
        if (nativeHandlers.playNext) return nativeHandlers.playNext();
        if (song && bridge.remotePlayer?.playNext) bridge.remotePlayer.playNext([song]);
        showToast("Playing next");
      };

      menu.querySelector("#v101-ctx-add-pl").onclick = (e) => {
        e.stopPropagation();
        renderPlaylistPicker();
      };

      menu.querySelector("#v101-ctx-share").onclick = async () => {
        closeV101ContextMenu();
        const id = song?.id || "";
        const url = `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`;
        try {
          await navigator.clipboard.writeText(url);
          showToast("Link copied to clipboard");
        } catch (_) {
          showToast(url);
        }
      };

      menu.querySelector("#v101-ctx-view-album").onclick = () => {
        closeV101ContextMenu();
        if (nativeHandlers.viewAlbum) return nativeHandlers.viewAlbum();
        showToast("Album info unavailable for this track");
      };

      menu.querySelector("#v101-ctx-view-artist").onclick = () => {
        closeV101ContextMenu();
        if (nativeHandlers.viewArtist) return nativeHandlers.viewArtist();
        showToast("Artist info unavailable for this track");
      };

      menu.querySelector("#v101-ctx-start-radio").onclick = async () => {
        closeV101ContextMenu();
        if (!song) return;
        showToast(`Starting radio from "${song.title}"...`);
        const radio = await safeInvoke("yt_next", { songId: song.id, videoId: song.id }, () => null);
        if (Array.isArray(radio) && radio.length && bridge.remotePlayer?.playQueue) {
          bridge.remotePlayer.playQueue(radio, 0, 0);
        } else if (nativeHandlers.playNow) {
          nativeHandlers.playNow();
        }
      };

      menu.querySelector("#v101-ctx-add-queue").onclick = () => {
        closeV101ContextMenu();
        if (nativeHandlers.addQueue) return nativeHandlers.addQueue();
        if (song && bridge.remotePlayer?.addToQueue) bridge.remotePlayer.addToQueue([song]);
        showToast("Added to queue");
      };
    }

    function renderPlaylistPicker() {
      const lib = getLibrary();
      const playlists = lib.playlists || [];

      menu.innerHTML = `
        <div class="v101-pl-picker-head">
          <button class="v101-icon-btn" id="v101-pl-back" style="width:28px;height:28px;">${SVG.back}</button>
          <span style="font-size:13px;font-weight:700;">Add to a playlist</span>
        </div>
        <form class="v101-pl-new-row" id="v101-pl-new-form">
          <input class="v101-input" id="v101-pl-new-input" type="text" placeholder="New playlist..." autocomplete="off" style="padding:7px 10px;font-size:12.5px;" />
          <button class="v101-btn sm primary" type="submit" title="Create playlist">${SVG.plus}</button>
        </form>
        <div class="v101-pl-picker-list" id="v101-pl-picker-list">
          ${
            playlists.length
              ? playlists
                  .map(
                    (pl) => `
                    <button class="v101-pl-pick-item" data-pick-pl="${esc(pl.id)}">
                      <span class="v101-pl-pick-thumb"><canvas width="60" height="60" data-pl-mini-cover="${esc(pl.id)}"></canvas></span>
                      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(pl.name)}</span>
                      <span style="font-size:11px;color:var(--v101-text-3);">${(pl.songs || pl.tracks || []).length}</span>
                    </button>`
                  )
                  .join("")
              : `<div style="padding:14px 8px;text-align:center;font-size:12px;color:var(--v101-text-3);">No playlists yet — create one above</div>`
          }
        </div>
      `;

      menu.querySelector("#v101-pl-back").onclick = (e) => {
        e.stopPropagation();
        renderMainTier();
      };

      // Paint mini generated covers
      playlists.forEach((pl) => {
        const cv = menu.querySelector(`canvas[data-pl-mini-cover="${CSS.escape(pl.id)}"]`);
        if (cv) renderPlaylistCoverCanvas(cv, pl);
      });

      const addToPlaylistById = async (plId, plName) => {
        closeV101ContextMenu();
        if (nativeHandlers.addToPl && nativeHandlers.addToPl[plId]) {
          nativeHandlers.addToPl[plId]();
          showToast(`Added to "${plName}"`);
          return;
        }
        await safeInvoke("lib_add_to_playlist", { playlistId: plId, song }, () => {
          const l = getLibrary();
          const p = (l.playlists || []).find((x) => x.id === plId);
          if (p && song) {
            p.songs = p.songs || [];
            if (!p.songs.some((s) => s.id === song.id)) p.songs.push(song);
            saveLibraryFallback(l);
          }
        });
        showToast(`Added to "${plName}"`);
      };

      menu.querySelectorAll("[data-pick-pl]").forEach((btn) => {
        btn.onclick = () => {
          const pl = playlists.find((p) => p.id === btn.dataset.pickPl);
          if (pl) addToPlaylistById(pl.id, pl.name);
        };
      });

      menu.querySelector("#v101-pl-new-form").onsubmit = async (e) => {
        e.preventDefault();
        const inp = menu.querySelector("#v101-pl-new-input");
        const name = inp.value.trim();
        if (!name) return;
        const created = await safeInvoke("lib_create_playlist", { name }, () => {
          const l = getLibrary();
          const newPl = { id: `pl_${Date.now().toString(36)}`, name, songs: [], covers: [] };
          l.playlists = l.playlists || [];
          l.playlists.push(newPl);
          saveLibraryFallback(l);
          return l;
        });
        const newList = created?.playlists || getLibrary().playlists || [];
        const target = newList.find((p) => p.name === name) || newList[newList.length - 1];
        if (target && song) {
          await addToPlaylistById(target.id, target.name);
        } else {
          showToast(`Created "${name}"`);
          renderPlaylistPicker();
        }
      };
    }

    renderMainTier();
  }

  // Upgrade native #context-menu-layer when app.js opens a song context menu
  function interceptNativeSongContextMenu() {
    const layer = document.getElementById("context-menu-layer");
    if (!layer || layer.classList.contains("hidden")) return;
    const inner = layer.querySelector("#ctx-inner");
    if (!inner || inner.dataset.v101Upgraded) return;
    const playNextBtn = inner.querySelector("#ctx-play-next");
    const addQueueBtn = inner.querySelector("#ctx-add-queue");
    if (!playNextBtn || !addQueueBtn) return;

    inner.dataset.v101Upgraded = "1";
    const rect = inner.getBoundingClientRect();
    const addToPl = {};
    inner.querySelectorAll("[data-ctx-add-pl]").forEach((b) => {
      addToPl[b.dataset.ctxAddPl] = b.onclick;
    });

    const nativeHandlers = {
      playNow: inner.querySelector("#ctx-play-now")?.onclick,
      playNext: playNextBtn.onclick,
      addQueue: addQueueBtn.onclick,
      download: inner.querySelector("#ctx-download-song")?.onclick,
      viewArtist: inner.querySelector("#ctx-goto-artist")?.onclick,
      viewAlbum: inner.querySelector("#ctx-goto-album")?.onclick,
      addToPl
    };

    layer.classList.add("hidden");
    const song = bridge.lastCtxSong || getCurrentSong() || { id: "", title: "Track" };
    openSongContextMenuV101(rect.left, rect.top, song, nativeHandlers);
  }

  // ==========================================================================
  // 4. In-App Auto-Updater UI
  // ==========================================================================
  let latestUpdateInfo = null;

  async function checkForUpdates(quiet = false) {
    const res = await safeInvoke(
      "updater_check",
      { includePreviews: !!v101Prefs.updates.includePreviews },
      () => ({ available: false, version: "1.0.1", currentVersion: "1.0.1", notes: "" })
    );
    latestUpdateInfo = res;
    if (res && (res.available || res.hasUpdate || res.updateAvailable)) {
      openUpdateModal(res);
      return res;
    }
    if (!quiet) showToast("Mochy Desktop is up to date");
    return res;
  }

  function openUpdateModal(info) {
    document.getElementById("v101-update-modal")?.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "v101-update-modal";
    backdrop.className = "v101-backdrop";
    document.body.appendChild(backdrop);

    const version = info?.version || "1.0.2";
    const notes = info?.notes || info?.body || "Bug fixes, audio engine refinements, and UI polish.";

    backdrop.innerHTML = `
      <div class="v101-modal" role="dialog" aria-modal="true">
        <div class="v101-modal-head">
          <div>
            <span class="v101-pill-tag green" style="margin-bottom:6px;display:inline-block;">Update available</span>
            <h2 class="v101-modal-title">Mochy Desktop v${esc(version)}</h2>
          </div>
          <button class="v101-icon-btn" id="v101-upd-close">${SVG.close}</button>
        </div>
        <div class="v101-update-notes">${esc(notes)}</div>
        <div class="v101-progress-wrap hidden" id="v101-upd-prog-wrap">
          <div class="v101-progress-track"><div class="v101-progress-fill" id="v101-upd-prog-fill"></div></div>
          <div class="v101-progress-label">
            <span id="v101-upd-prog-status">Downloading update...</span>
            <span id="v101-upd-prog-pct">0%</span>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;" id="v101-upd-actions">
          <button class="v101-btn" id="v101-upd-later">Update later</button>
          <button class="v101-btn primary" id="v101-upd-install">Install update</button>
        </div>
      </div>
    `;

    const close = () => backdrop.remove();
    backdrop.querySelector("#v101-upd-close").onclick = close;
    backdrop.querySelector("#v101-upd-later").onclick = close;
    backdrop.onclick = (e) => {
      if (e.target === backdrop) close();
    };

    backdrop.querySelector("#v101-upd-install").onclick = async () => {
      const wrap = backdrop.querySelector("#v101-upd-prog-wrap");
      const fill = backdrop.querySelector("#v101-upd-prog-fill");
      const pctEl = backdrop.querySelector("#v101-upd-prog-pct");
      const statusEl = backdrop.querySelector("#v101-upd-prog-status");
      const installBtn = backdrop.querySelector("#v101-upd-install");
      wrap.classList.remove("hidden");
      installBtn.disabled = true;

      let pct = 8;
      fill.style.width = `${pct}%`;
      pctEl.textContent = `${pct}%`;

      let unlisten = null;
      if (window.__TAURI__?.event?.listen) {
        try {
          unlisten = await window.__TAURI__.event.listen("updater://progress", (ev) => {
            const p = Number(ev?.payload?.percent ?? ev?.payload?.progress ?? 0);
            if (isFinite(p)) {
              pct = Math.max(pct, Math.min(100, Math.round(p)));
              fill.style.width = `${pct}%`;
              pctEl.textContent = `${pct}%`;
            }
          });
        } catch (_) {}
      }

      const sim = setInterval(() => {
        if (pct < 92) {
          pct += 7;
          fill.style.width = `${pct}%`;
          pctEl.textContent = `${pct}%`;
        }
      }, 320);

      try {
        await safeInvoke("updater_download_and_install", { version }, async () => {
          await new Promise((r) => setTimeout(r, 900));
          return { ok: true };
        });
        clearInterval(sim);
        fill.style.width = "100%";
        pctEl.textContent = "100%";
        statusEl.textContent = "Update ready — restarting...";
        setTimeout(close, 1200);
      } catch (err) {
        clearInterval(sim);
        statusEl.textContent = `Update failed: ${err}`;
        installBtn.disabled = false;
      } finally {
        if (typeof unlisten === "function") unlisten();
      }
    };
  }

  // ==========================================================================
  // 5. Custom Window Controls Polish + Pin (Always on Top) & Mini Player
  // ==========================================================================
  let isAlwaysOnTop = false;
  let isMiniPlayer = false;
  let miniSyncTimer = null;

  function formatMiniTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function ensureMiniPlayerStrip() {
    let strip = document.getElementById("v101-mini-strip");
    if (strip) return strip;
    strip = document.createElement("div");
    strip.id = "v101-mini-strip";
    strip.innerHTML = `
      <div class="v101-mini-row" data-tauri-drag-region>
        <div class="v101-mini-cover" id="v101-mini-cover" data-tauri-drag-region>♪</div>
        <div class="v101-mini-meta" data-tauri-drag-region>
          <div class="v101-mini-title" id="v101-mini-title" data-tauri-drag-region>Not Playing</div>
          <div class="v101-mini-artist" id="v101-mini-artist" data-tauri-drag-region>Mochy Desktop</div>
        </div>
        <div class="v101-mini-controls">
          <button class="v101-mini-btn" id="v101-mini-prev" title="Previous">${SVG.prev}</button>
          <button class="v101-mini-btn play" id="v101-mini-play" title="Play / Pause">${SVG.play}</button>
          <button class="v101-mini-btn" id="v101-mini-next" title="Next">${SVG.next}</button>
          <button class="v101-mini-btn" id="v101-mini-pin" title="Always on Top">${SVG.pin}</button>
          <button class="v101-mini-btn" id="v101-mini-exit" title="Exit Mini Player">${SVG.exitMini}</button>
        </div>
      </div>
      <div class="v101-mini-seek-wrap">
        <span class="v101-mini-time" id="v101-mini-cur">0:00</span>
        <div class="v101-mini-seek" id="v101-mini-seek"><div class="v101-mini-seek-fill" id="v101-mini-seek-fill"></div></div>
        <span class="v101-mini-time end" id="v101-mini-dur">0:00</span>
      </div>
    `;
    document.body.appendChild(strip);

    strip.querySelector("#v101-mini-prev").onclick = () => bridge.remotePlayer?.previous?.();
    strip.querySelector("#v101-mini-play").onclick = () => {
      bridge.remotePlayer?.toggle?.();
      setTimeout(syncMiniPlayerStrip, 80);
    };
    strip.querySelector("#v101-mini-next").onclick = () => bridge.remotePlayer?.next?.();
    strip.querySelector("#v101-mini-pin").onclick = () => toggleAlwaysOnTop();
    strip.querySelector("#v101-mini-exit").onclick = () => toggleMiniPlayer(false);
    strip.querySelector("#v101-mini-seek").onclick = (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const snap = bridge.remotePlayer?.snapshot?.() || {};
      const dur = Number(snap.duration || getCurrentSong()?.duration || 0);
      if (dur > 0) {
        bridge.remotePlayer?.seek?.(frac * dur);
        syncMiniPlayerStrip();
      }
    };
    return strip;
  }

  function syncMiniPlayerStrip() {
    if (!isMiniPlayer) return;
    const strip = ensureMiniPlayerStrip();
    const snap = bridge.remotePlayer?.snapshot?.() || {};
    const song = snap.song || getCurrentSong();
    const playing = !!(snap.playing ?? bridge.remotePlayer?.isPlaying?.());
    const pos = Number(snap.position ?? 0);
    const dur = Number(snap.duration ?? song?.duration ?? 0);

    const covEl = strip.querySelector("#v101-mini-cover");
    const cov = coverUrl(song);
    if (covEl && covEl.dataset.cov !== cov) {
      covEl.dataset.cov = cov || "";
      covEl.innerHTML = cov ? `<img src="${esc(cov)}" alt="" />` : "♪";
    }
    const tEl = strip.querySelector("#v101-mini-title");
    const aEl = strip.querySelector("#v101-mini-artist");
    if (tEl) tEl.textContent = song?.title || "Not Playing";
    if (aEl) aEl.textContent = artistLabel(song) || "Mochy Desktop";

    const playBtn = strip.querySelector("#v101-mini-play");
    if (playBtn) playBtn.innerHTML = playing ? SVG.pause : SVG.play;

    const pinBtn = strip.querySelector("#v101-mini-pin");
    if (pinBtn) pinBtn.classList.toggle("active", isAlwaysOnTop);

    const curEl = strip.querySelector("#v101-mini-cur");
    const durEl = strip.querySelector("#v101-mini-dur");
    const fillEl = strip.querySelector("#v101-mini-seek-fill");
    if (curEl) curEl.textContent = formatMiniTime(pos);
    if (durEl) durEl.textContent = formatMiniTime(dur);
    if (fillEl) fillEl.style.width = `${dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)).toFixed(2) : 0}%`;
  }

  async function toggleAlwaysOnTop(forceVal = null) {
    const next = typeof forceVal === "boolean" ? forceVal : !isAlwaysOnTop;
    isAlwaysOnTop = next;
    await safeInvoke("window_set_always_on_top", { alwaysOnTop: next }, () => null);
    document.getElementById("v101-win-pin")?.classList.toggle("active", next);
    document.getElementById("v101-mini-pin")?.classList.toggle("active", next);
    showToast(next ? "Pinned always on top" : "Unpinned window");
  }

  async function toggleMiniPlayer(forceVal = null) {
    const next = typeof forceVal === "boolean" ? forceVal : !isMiniPlayer;
    isMiniPlayer = next;
    await safeInvoke("window_set_mini_mode", { mini: next }, () => null);
    document.body.classList.toggle("v101-mini-player", next);
    document.getElementById("v101-win-mini")?.classList.toggle("active", next);
    if (next) {
      ensureMiniPlayerStrip();
      syncMiniPlayerStrip();
      clearInterval(miniSyncTimer);
      miniSyncTimer = setInterval(syncMiniPlayerStrip, 500);
    } else {
      clearInterval(miniSyncTimer);
      miniSyncTimer = null;
    }
  }

  function initWindowControlsPolish() {
    const minBtn = document.getElementById("win-min");
    const maxBtn = document.getElementById("win-max");
    const winControls = document.getElementById("win-linux-controls");

    if (winControls && minBtn && !document.getElementById("v101-win-pin")) {
      const pinBtn = document.createElement("button");
      pinBtn.id = "v101-win-pin";
      pinBtn.className = "v101-win-extra";
      pinBtn.title = "Always on Top";
      pinBtn.innerHTML = SVG.pin;
      pinBtn.onclick = () => toggleAlwaysOnTop();

      const miniBtn = document.createElement("button");
      miniBtn.id = "v101-win-mini";
      miniBtn.className = "v101-win-extra";
      miniBtn.title = "Mini Player";
      miniBtn.innerHTML = SVG.miniPlayer;
      miniBtn.onclick = () => toggleMiniPlayer();

      winControls.insertBefore(pinBtn, minBtn);
      winControls.insertBefore(miniBtn, minBtn);
    }

    if (!maxBtn) return;

    const appWin = window.__TAURI__?.window?.getCurrentWindow?.();

    async function syncMaxIcon() {
      let maximized = false;
      try {
        if (appWin?.isMaximized) maximized = await appWin.isMaximized();
        else maximized = window.outerWidth >= screen.availWidth - 4 && window.outerHeight >= screen.availHeight - 4;
      } catch (_) {}
      maxBtn.innerHTML = maximized ? SVG.winRestore : SVG.winMax;
      maxBtn.title = maximized ? "Restore" : "Maximize";
      maxBtn.dataset.maximized = maximized ? "1" : "0";
    }

    syncMaxIcon();
    window.addEventListener("resize", () => syncMaxIcon());
    maxBtn.addEventListener("click", () => setTimeout(syncMaxIcon, 80));
    if (window.__TAURI__?.event?.listen) {
      window.__TAURI__.event.listen("tauri://resize", () => syncMaxIcon()).catch(() => {});
    }
  }

  // ==========================================================================
  // 5B. SponsorBlock Auto-Skipper
  // ==========================================================================
  const sponsorBlockState = {
    videoId: null,
    segments: [],
    skippedKeys: new Set(),
    fetchingFor: null,
    boundAudios: new WeakSet()
  };

  async function loadSponsorBlockForSong(song) {
    if (!v101Prefs.playback.sponsorBlock || !song?.id || song.source === "local") {
      sponsorBlockState.videoId = song?.id || null;
      sponsorBlockState.segments = [];
      sponsorBlockState.skippedKeys = new Set();
      return;
    }
    if (sponsorBlockState.videoId === song.id && (sponsorBlockState.segments.length > 0 || sponsorBlockState.fetchingFor === song.id)) {
      return;
    }
    sponsorBlockState.videoId = song.id;
    sponsorBlockState.segments = [];
    sponsorBlockState.skippedKeys = new Set();
    sponsorBlockState.fetchingFor = song.id;
    try {
      const segs = await safeInvoke("sponsorblock_segments", { videoId: song.id }, () => []);
      if (sponsorBlockState.videoId === song.id && Array.isArray(segs)) {
        sponsorBlockState.segments = segs.filter(
          (s) => s && typeof s.start === "number" && typeof s.end === "number" && s.end > s.start
        );
      }
    } catch (_) {
    } finally {
      if (sponsorBlockState.fetchingFor === song.id) sponsorBlockState.fetchingFor = null;
    }
  }

  function checkSponsorBlockAtTime(currentTime, audioEl = null) {
    if (!v101Prefs.playback.sponsorBlock || !sponsorBlockState.segments.length) return;
    if (!Number.isFinite(currentTime)) return;
    for (const seg of sponsorBlockState.segments) {
      const key = seg.uuid || `${seg.start.toFixed(2)}-${seg.end.toFixed(2)}`;
      if (sponsorBlockState.skippedKeys.has(key)) continue;
      if (currentTime >= seg.start && currentTime < seg.end - 0.35) {
        sponsorBlockState.skippedKeys.add(key);
        if (audioEl && typeof audioEl.currentTime === "number") {
          audioEl.currentTime = seg.end;
        } else if (bridge.remotePlayer?.seek) {
          bridge.remotePlayer.seek(seg.end);
        } else if (bridge.settingsCtx?.audio) {
          bridge.settingsCtx.audio.currentTime = seg.end;
        }
        showToast("Skipped non-music segment (SponsorBlock)");
        break;
      }
    }
  }

  function bindDomAudiosForSponsorBlock() {
    document.querySelectorAll("audio").forEach((a) => {
      if (sponsorBlockState.boundAudios.has(a)) return;
      sponsorBlockState.boundAudios.add(a);
      a.addEventListener("loadedmetadata", () => loadSponsorBlockForSong(getCurrentSong()));
      a.addEventListener("timeupdate", () => checkSponsorBlockAtTime(a.currentTime, a));
    });
  }

  // ==========================================================================
  // 5C. Listen Together (Synced Room UI)
  // ==========================================================================
  const listenTogether = {
    mode: "idle", // "idle" | "host" | "peer"
    roomName: "",
    hostName: "",
    shareUrl: "",
    listenerCount: 0,
    hostUrl: "",
    listenerName: "",
    lastSyncedSongId: null,
    timer: null
  };

  function buildLocalRoomState() {
    const snap = bridge.remotePlayer?.snapshot?.() || {};
    const song = snap.song || getCurrentSong();
    const audioDom = document.querySelector("audio");
    const pos = Number(snap.position ?? audioDom?.currentTime ?? 0);
    const dur = Number(snap.duration ?? song?.duration ?? audioDom?.duration ?? 0);
    const playing = !!(snap.playing ?? bridge.remotePlayer?.isPlaying?.() ?? (audioDom ? !audioDom.paused : false));
    return {
      roomName: listenTogether.roomName || "Mochy Room",
      hostName: listenTogether.hostName || "Host",
      songId: song?.id || null,
      songTitle: song?.title || "",
      songArtist: artistLabel(song) || "",
      songThumbnail: coverUrl(song) || "",
      song: song || null,
      position: pos,
      duration: dur,
      isPlaying: playing,
      updatedAtMs: Date.now()
    };
  }

  function syncListenTogetherPill() {
    let pill = document.getElementById("v101-lt-live-pill");
    if (listenTogether.mode === "idle") {
      pill?.remove();
      return;
    }
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "v101-lt-live-pill";
      pill.className = "v101-lt-live-pill";
      pill.onclick = () => openListenTogetherModal();
      document.body.appendChild(pill);
    }
    if (listenTogether.mode === "host") {
      const cnt = listenTogether.listenerCount || 0;
      pill.innerHTML = `<span class="v101-status-dot online"></span><span>Hosting "${esc(listenTogether.roomName)}" • ${cnt} ${cnt === 1 ? "listener" : "listeners"}</span>`;
    } else {
      pill.innerHTML = `<span class="v101-status-dot online"></span><span>Synced Room • Live</span>`;
    }
  }

  async function stopListenTogether() {
    clearInterval(listenTogether.timer);
    listenTogether.timer = null;
    if (listenTogether.mode === "host") {
      await safeInvoke("listen_together_stop", {}, () => null);
    }
    listenTogether.mode = "idle";
    listenTogether.shareUrl = "";
    listenTogether.listenerCount = 0;
    listenTogether.lastSyncedSongId = null;
    syncListenTogetherPill();
    showToast("Disconnected from Listen Together");
  }

  async function startHostingRoom(roomName, hostName) {
    clearInterval(listenTogether.timer);
    const cleanRoom = String(roomName || "Mochy Room").trim() || "Mochy Room";
    const cleanHost = String(hostName || "Host").trim() || undefined;
    const status = await safeInvoke(
      "listen_together_start_host",
      { roomName: cleanRoom, hostName: cleanHost },
      () => ({
        hosting: true,
        roomName: cleanRoom,
        shareUrl: `http://127.0.0.1:47892`,
        listenerCount: 1
      })
    );
    listenTogether.mode = "host";
    listenTogether.roomName = status?.roomName || status?.room_name || cleanRoom;
    listenTogether.hostName = cleanHost || "Host";
    listenTogether.shareUrl =
      status?.shareUrl || status?.share_url || status?.url || status?.hostUrl || (status?.port ? `http://127.0.0.1:${status.port}` : "http://127.0.0.1:47892");
    listenTogether.listenerCount = Number(status?.listenerCount ?? status?.listener_count ?? status?.listeners?.length ?? 0);
    syncListenTogetherPill();

    const broadcast = async () => {
      if (listenTogether.mode !== "host") return;
      await safeInvoke("listen_together_update", { roomState: buildLocalRoomState() }, () => null);
      const st = await safeInvoke("listen_together_status", {}, () => null);
      if (st) {
        listenTogether.listenerCount = Number(st.listenerCount ?? st.listener_count ?? st.listeners?.length ?? listenTogether.listenerCount);
        syncListenTogetherPill();
        const cntEl = document.getElementById("v101-lt-listener-count");
        if (cntEl) cntEl.textContent = `${listenTogether.listenerCount} ${listenTogether.listenerCount === 1 ? "listener" : "listeners"}`;
      }
    };
    broadcast();
    listenTogether.timer = setInterval(broadcast, 2000);
    showToast(`Hosting "${listenTogether.roomName}"`);
  }

  async function applyPeerRoomState(remote) {
    if (!remote) return;
    const remoteSong = remote.song || (remote.songId || remote.song_id
      ? {
          id: remote.songId || remote.song_id,
          title: remote.songTitle || remote.song_title || "Synced Track",
          artists: remote.songArtist || remote.song_artist ? [{ name: remote.songArtist || remote.song_artist }] : [],
          thumbnail: remote.songThumbnail || remote.song_thumbnail || ""
        }
      : null);
    const remoteSongId = remoteSong?.id || null;
    const remotePos = Number(remote.position ?? remote.positionSecs ?? remote.position_secs ?? 0);
    const remotePlaying = !!(remote.isPlaying ?? remote.is_playing ?? remote.playing);

    const snap = bridge.remotePlayer?.snapshot?.() || {};
    const localSongId = snap.song?.id || getCurrentSong()?.id || null;
    const localPos = Number(snap.position ?? 0);
    const localPlaying = !!(snap.playing ?? bridge.remotePlayer?.isPlaying?.());

    if (remoteSongId && remoteSongId !== localSongId && remoteSongId !== listenTogether.lastSyncedSongId) {
      listenTogether.lastSyncedSongId = remoteSongId;
      if (bridge.remotePlayer?.playQueue) {
        await bridge.remotePlayer.playQueue([remoteSong], 0, remotePos);
      }
    } else if (remoteSongId && Math.abs(localPos - remotePos) > 2.0) {
      bridge.remotePlayer?.seek?.(remotePos);
    }

    if (remoteSongId) {
      if (!remotePlaying && localPlaying) {
        bridge.remotePlayer?.pause?.();
      } else if (remotePlaying && !localPlaying) {
        bridge.remotePlayer?.toggle?.();
      }
    }
  }

  async function joinPeerRoom(hostUrl, listenerName) {
    clearInterval(listenTogether.timer);
    const cleanUrl = String(hostUrl || "").trim();
    if (!cleanUrl) {
      showToast("Enter a host room URL first");
      return false;
    }
    const cleanName = String(listenerName || "Listener").trim() || undefined;
    listenTogether.mode = "peer";
    listenTogether.hostUrl = cleanUrl;
    listenTogether.listenerName = cleanName || "Listener";
    listenTogether.lastSyncedSongId = null;
    syncListenTogetherPill();

    const poll = async () => {
      if (listenTogether.mode !== "peer") return;
      try {
        const remote = await safeInvoke(
          "listen_together_poll_peer",
          { hostUrl: cleanUrl, listenerName: cleanName },
          () => null
        );
        if (remote) await applyPeerRoomState(remote);
      } catch (_) {}
    };
    await poll();
    listenTogether.timer = setInterval(poll, 1800);
    showToast("Joined Listen Together room");
    return true;
  }

  function openListenTogetherModal() {
    document.getElementById("v101-lt-modal")?.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "v101-lt-modal";
    backdrop.className = "v101-backdrop";
    document.body.appendChild(backdrop);

    let activeTab = listenTogether.mode === "peer" ? "join" : "host";

    const close = () => backdrop.remove();
    backdrop.onclick = (e) => {
      if (e.target === backdrop) close();
    };

    function render() {
      const isHosting = listenTogether.mode === "host";
      const isPeer = listenTogether.mode === "peer";
      backdrop.innerHTML = `
        <div class="v101-modal" role="dialog" aria-modal="true">
          <div class="v101-modal-head">
            <div style="display:flex;align-items:center;gap:8px;">
              ${SVG.headphones}
              <h2 class="v101-modal-title">Listen Together</h2>
              ${isHosting || isPeer ? `<span class="v101-pill-tag green">Live</span>` : ""}
            </div>
            <button class="v101-icon-btn" id="v101-lt-close">${SVG.close}</button>
          </div>
          <div class="v101-lt-tabs">
            <button class="v101-lt-tab ${activeTab === "host" ? "active" : ""}" data-lt-tab="host">Host a Room</button>
            <button class="v101-lt-tab ${activeTab === "join" ? "active" : ""}" data-lt-tab="join">Join a Room</button>
          </div>
          ${
            activeTab === "host"
              ? isHosting
                ? `
                  <div class="v101-lt-panel">
                    <div class="v101-lt-status-card">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="v101-status-dot online"></span>
                        <div>
                          <div style="font-size:13.5px;font-weight:700;">${esc(listenTogether.roomName)}</div>
                          <div style="font-size:12px;color:var(--v101-text-2);" id="v101-lt-listener-count">${listenTogether.listenerCount} ${listenTogether.listenerCount === 1 ? "listener" : "listeners"}</div>
                        </div>
                      </div>
                      <span class="v101-pill-tag green">Broadcasting</span>
                    </div>
                    <div>
                      <label class="v101-field-label">Shareable LAN URL</label>
                      <div class="v101-lt-url-box">
                        <span class="v101-lt-url-code" id="v101-lt-share-url">${esc(listenTogether.shareUrl)}</span>
                        <button class="v101-btn sm" id="v101-lt-copy-url">${SVG.copy}<span>Copy</span></button>
                      </div>
                    </div>
                    <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                      <button class="v101-btn danger" id="v101-lt-stop-host">Stop Hosting</button>
                    </div>
                  </div>
                `
                : `
                  <form class="v101-lt-panel" id="v101-lt-host-form">
                    <div>
                      <label class="v101-field-label">Room name</label>
                      <input class="v101-input" id="v101-lt-room-name" type="text" placeholder="Late Night Vibes" value="${esc(listenTogether.roomName || "Mochy Listening Room")}" maxlength="48" />
                    </div>
                    <div>
                      <label class="v101-field-label">Host display name (optional)</label>
                      <input class="v101-input" id="v101-lt-host-name" type="text" placeholder="Your name" value="${esc(listenTogether.hostName)}" maxlength="32" />
                    </div>
                    <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                      <button class="v101-btn primary" type="submit">Start Hosting</button>
                    </div>
                  </form>
                `
              : isPeer
              ? `
                <div class="v101-lt-panel">
                  <div class="v101-lt-status-card">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="v101-status-dot online"></span>
                      <div>
                        <div style="font-size:13.5px;font-weight:700;">Connected to Host</div>
                        <div style="font-size:12px;color:var(--v101-text-2);">${esc(listenTogether.hostUrl)}</div>
                      </div>
                    </div>
                    <span class="v101-pill-tag green">Synced</span>
                  </div>
                  <div style="font-size:12px;color:var(--v101-text-2);">Automatically syncing track, play/pause, and seek position every 1.8s.</div>
                  <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                    <button class="v101-btn danger" id="v101-lt-leave">Leave Room</button>
                  </div>
                </div>
              `
              : `
                <form class="v101-lt-panel" id="v101-lt-join-form">
                  <div>
                    <label class="v101-field-label">Host URL</label>
                    <input class="v101-input" id="v101-lt-peer-url" type="url" placeholder="http://192.168.1.42:47892" value="${esc(listenTogether.hostUrl)}" required />
                  </div>
                  <div>
                    <label class="v101-field-label">Display name</label>
                    <input class="v101-input" id="v101-lt-peer-name" type="text" placeholder="Your name" value="${esc(listenTogether.listenerName)}" maxlength="32" />
                  </div>
                  <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                    <button class="v101-btn primary" type="submit">Join Room</button>
                  </div>
                </form>
              `
          }
        </div>
      `;

      backdrop.querySelector("#v101-lt-close").onclick = close;
      backdrop.querySelectorAll("[data-lt-tab]").forEach((btn) => {
        btn.onclick = () => {
          activeTab = btn.dataset.ltTab;
          render();
        };
      });

      const hostForm = backdrop.querySelector("#v101-lt-host-form");
      if (hostForm) {
        hostForm.onsubmit = async (e) => {
          e.preventDefault();
          const rName = backdrop.querySelector("#v101-lt-room-name").value;
          const hName = backdrop.querySelector("#v101-lt-host-name").value;
          await startHostingRoom(rName, hName);
          render();
        };
      }

      const copyBtn = backdrop.querySelector("#v101-lt-copy-url");
      if (copyBtn) {
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(listenTogether.shareUrl);
            showToast("Room URL copied to clipboard");
          } catch (_) {
            showToast(listenTogether.shareUrl);
          }
        };
      }

      const stopBtn = backdrop.querySelector("#v101-lt-stop-host");
      if (stopBtn) {
        stopBtn.onclick = async () => {
          await stopListenTogether();
          render();
        };
      }

      const joinForm = backdrop.querySelector("#v101-lt-join-form");
      if (joinForm) {
        joinForm.onsubmit = async (e) => {
          e.preventDefault();
          const url = backdrop.querySelector("#v101-lt-peer-url").value;
          const name = backdrop.querySelector("#v101-lt-peer-name").value;
          const ok = await joinPeerRoom(url, name);
          if (ok) render();
        };
      }

      const leaveBtn = backdrop.querySelector("#v101-lt-leave");
      if (leaveBtn) {
        leaveBtn.onclick = async () => {
          await stopListenTogether();
          render();
        };
      }
    }

    render();
  }

  // ==========================================================================
  // 6. Settings Enhancements (Playback, Now Playing, Experimental,
  //    Integrations Hub, Web Modules, Updates & Profiles)
  // ==========================================================================
  function renderTransitionFallback(el, mode) {
    if (!el) return;
    if (mode === "crossfade") {
      el.innerHTML = `<svg viewBox="0 0 120 44" width="120" height="44"><path d="M8 34 L52 34 L76 10" fill="none" stroke="#ff375f" stroke-width="3" stroke-linecap="round"/><path d="M44 10 L68 34 L112 34" fill="none" stroke="#0a84ff" stroke-width="3" stroke-linecap="round"/></svg>`;
    } else {
      el.innerHTML = `<svg viewBox="0 0 120 44" width="120" height="44"><path d="M8 22 L58 22" fill="none" stroke="#30d158" stroke-width="3" stroke-linecap="round"/><path d="M62 22 L112 22" fill="none" stroke="#64d2ff" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="22" r="3.5" fill="#fff"/></svg>`;
    }
  }

  function applyDiscordTemplate(tpl, song) {
    const name = song?.title || "Midnight City";
    const artist = artistLabel(song) || "M83";
    const album = song?.album?.name || song?.album || "Hurry Up, We're Dreaming";
    return String(tpl || "")
      .replace(/\{name\}/g, name)
      .replace(/\{artist\}/g, artist)
      .replace(/\{album\}/g, album)
      .replace(/\{app\}/g, "Mochy");
  }

  async function syncDiscordActivity() {
    const d = v101Prefs.integrations.discord;
    const song = getCurrentSong();
    await safeInvoke(
      "discord_set_custom_activity",
      {
        enabled: !!d.enabled,
        hideWhenPaused: !!d.hideWhenPaused,
        showButtons: !!d.showButtons,
        activityType: d.activityType,
        details: applyDiscordTemplate(d.detailsTemplate, song),
        state: applyDiscordTemplate(d.stateTemplate, song),
        largeText: applyDiscordTemplate(d.largeTextTemplate, song)
      },
      () => null
    );
  }

  function readLocalWebModules() {
    try {
      const raw = localStorage.getItem(LS_WEB_MODULES);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalWebModules(list) {
    try {
      localStorage.setItem(LS_WEB_MODULES, JSON.stringify(list));
    } catch (_) {}
  }

  function injectPlaybackSettings(pane) {
    if (pane.querySelector("#v101-playback-block")) return;
    const pb = v101Prefs.playback;

    // Upgrade existing skip timeout max to 30s if present
    const existingSkip = pane.querySelector("#pb-skip-timeout");
    if (existingSkip) {
      existingSkip.max = "30";
      existingSkip.min = "5";
    }

    const block = document.createElement("div");
    block.id = "v101-playback-block";
    block.className = "v101-settings-block";
    block.innerHTML = `
      <div class="ms-section-title">Transitions &amp; Autoplay</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Autoplay</div>
            <div class="ms-row-desc">Keep playing similar songs when your queue ends</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-pb-autoplay" ${pb.autoplay ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">SponsorBlock auto-skip</div>
            <div class="ms-row-desc">Automatically skip non-music intros, outros, and sponsor segments</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-pb-sponsorblock" ${pb.sponsorBlock !== false ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="v101-transition-grid">
          <button class="v101-transition-card ${pb.transitionMode === "gapless" ? "active" : ""}" data-v101-trans="gapless">
            <div class="v101-transition-viz" id="v101-viz-gapless"></div>
            <span style="font-size:13px;font-weight:600;">Gapless</span>
          </button>
          <button class="v101-transition-card ${pb.transitionMode === "crossfade" ? "active" : ""}" data-v101-trans="crossfade">
            <div class="v101-transition-viz" id="v101-viz-crossfade"></div>
            <span style="font-size:13px;font-weight:600;">Crossfade</span>
          </button>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Crossfade duration</div>
            <div class="ms-row-desc">Smooth overlap between consecutive songs (1–12 s)</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="range" id="v101-pb-crossfade" min="1" max="12" step="1" value="${pb.crossfadeSec}" />
            <span id="v101-pb-crossfade-val" style="min-width:34px;text-align:right;font-size:12.5px;">${pb.crossfadeSec} s</span>
          </div>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Skip timeout</div>
            <div class="ms-row-desc">Seconds before skipping a stalled stream (5–30 s)</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="range" id="v101-pb-skiptimeout" min="5" max="30" step="1" value="${pb.skipTimeoutSec}" />
            <span id="v101-pb-skiptimeout-val" style="min-width:34px;text-align:right;font-size:12.5px;">${pb.skipTimeoutSec} s</span>
          </div>
        </div>
      </div>
    `;
    pane.appendChild(block);

    const gViz = block.querySelector("#v101-viz-gapless");
    const cViz = block.querySelector("#v101-viz-crossfade");
    if (typeof window.MochyV101Anim?.renderTransitionPicture === "function") {
      try {
        window.MochyV101Anim.renderTransitionPicture(gViz, "gapless");
        window.MochyV101Anim.renderTransitionPicture(cViz, "crossfade");
      } catch (_) {
        renderTransitionFallback(gViz, "gapless");
        renderTransitionFallback(cViz, "crossfade");
      }
    } else {
      renderTransitionFallback(gViz, "gapless");
      renderTransitionFallback(cViz, "crossfade");
    }

    block.querySelector("#v101-pb-autoplay").onchange = (e) => {
      v101Prefs.playback.autoplay = e.target.checked;
      savePrefs();
    };
    block.querySelector("#v101-pb-sponsorblock").onchange = (e) => {
      v101Prefs.playback.sponsorBlock = e.target.checked;
      savePrefs();
      if (e.target.checked) loadSponsorBlockForSong(getCurrentSong());
    };
    block.querySelectorAll("[data-v101-trans]").forEach((btn) => {
      btn.onclick = () => {
        v101Prefs.playback.transitionMode = btn.dataset.v101Trans;
        savePrefs();
        block.querySelectorAll("[data-v101-trans]").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    block.querySelector("#v101-pb-crossfade").oninput = (e) => {
      v101Prefs.playback.crossfadeSec = Number(e.target.value);
      block.querySelector("#v101-pb-crossfade-val").textContent = `${v101Prefs.playback.crossfadeSec} s`;
      savePrefs();
    };
    block.querySelector("#v101-pb-skiptimeout").oninput = (e) => {
      v101Prefs.playback.skipTimeoutSec = Number(e.target.value);
      block.querySelector("#v101-pb-skiptimeout-val").textContent = `${v101Prefs.playback.skipTimeoutSec} s`;
      savePrefs();
    };
  }

  function injectNowPlayingSettings(pane) {
    if (pane.querySelector("#v101-np-block")) return;
    const np = v101Prefs.nowPlaying;
    const block = document.createElement("div");
    block.id = "v101-np-block";
    block.className = "v101-settings-block";
    block.innerHTML = `
      <div class="ms-section-title">Canvas &amp; Lyrics Source</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Show animated cover behind player too</div>
            <div class="ms-row-desc">Extend looping canvas artwork into the full-player backdrop</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-np-canvas-bg" ${np.canvasBackground ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Use my source order</div>
            <div class="ms-row-desc">Prefer your custom lyrics provider priority over automatic sync ranking</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-np-lyrics-order" ${np.lyricsOrderOverride ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    `;
    pane.appendChild(block);

    block.querySelector("#v101-np-canvas-bg").onchange = (e) => {
      v101Prefs.nowPlaying.canvasBackground = e.target.checked;
      savePrefs();
    };
    block.querySelector("#v101-np-lyrics-order").onchange = (e) => {
      v101Prefs.nowPlaying.lyricsOrderOverride = e.target.checked;
      savePrefs();
    };
  }

  function injectBehaviourUpdatesCard(pane) {
    if (pane.querySelector("#v101-updates-block")) return;
    const u = v101Prefs.updates;
    const block = document.createElement("div");
    block.id = "v101-updates-block";
    block.className = "v101-settings-block";
    block.innerHTML = `
      <div class="ms-section-title">Profiles</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Listener Profiles &amp; Passcodes</div>
            <div class="ms-row-desc">Switch listeners, add people, or protect profiles with a 6-digit PIN</div>
          </div>
          <button class="ms-action-btn" id="v101-set-manage-profiles">Manage Profiles</button>
        </div>
      </div>
      <div class="ms-section-title" style="margin-top:16px;">Updates</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Mochy Desktop Updates</div>
            <div class="ms-row-desc" id="v101-upd-status-desc">Check for new releases and changelog notes</div>
          </div>
          <button class="ms-action-btn" id="v101-upd-check-now">Check now</button>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Check automatically</div>
            <div class="ms-row-desc">Quietly check for updates when Mochy starts</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-upd-auto" ${u.autoCheck ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Include previews</div>
            <div class="ms-row-desc">Receive early pre-release builds</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-upd-previews" ${u.includePreviews ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    `;
    pane.appendChild(block);

    block.querySelector("#v101-set-manage-profiles").onclick = () => openProfilesModal();
    block.querySelector("#v101-upd-check-now").onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "Checking...";
      const res = await checkForUpdates(false);
      btn.disabled = false;
      btn.textContent = "Check now";
      const desc = block.querySelector("#v101-upd-status-desc");
      if (desc) {
        desc.textContent = res?.available ? `Version ${res.version} available` : "You're on the latest version";
      }
    };
    block.querySelector("#v101-upd-auto").onchange = (e) => {
      v101Prefs.updates.autoCheck = e.target.checked;
      savePrefs();
    };
    block.querySelector("#v101-upd-previews").onchange = (e) => {
      v101Prefs.updates.includePreviews = e.target.checked;
      savePrefs();
    };
  }

  async function injectIntegrationsAndModules(pane) {
    if (pane.querySelector("#v101-integrations-hub")) return;
    const ig = v101Prefs.integrations;
    const d = ig.discord;
    const lfm = ig.lastfm;
    const lb = ig.listenbrainz;
    const song = getCurrentSong();

    const block = document.createElement("div");
    block.id = "v101-integrations-hub";
    block.className = "v101-settings-block";
    block.innerHTML = `
      <div class="ms-section-title">Integrations Hub</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title" style="display:flex;align-items:center;gap:8px;">
              <span class="v101-status-dot" id="v101-dot-discord"></span>
              <span>Discord Rich Presence</span>
            </div>
            <div class="ms-row-desc" id="v101-discord-status-text">Checking Discord IPC connection...</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="v101-dc-enabled" ${d.enabled ? "checked" : ""} />
            <span class="toggle-slider"></span>
          </label>
        </div>

        <div class="v101-discord-card" id="v101-dc-preview">
          <div class="v101-discord-kicker">
            <span id="v101-dc-kicker-text">${d.activityType === "playing" ? "Playing" : "Listening to"} Mochy</span>
            <span style="font-size:10px;opacity:0.65;">Live Preview</span>
          </div>
          <div class="v101-discord-body">
            <div class="v101-discord-art">
              ${coverUrl(song) ? `<img src="${esc(coverUrl(song))}" alt="" />` : "M"}
              <span class="v101-discord-small-badge">♪</span>
            </div>
            <div class="v101-discord-lines">
              <div class="v101-discord-l1" id="v101-dc-l1">${esc(applyDiscordTemplate(d.detailsTemplate, song))}</div>
              <div class="v101-discord-l2" id="v101-dc-l2">${esc(applyDiscordTemplate(d.stateTemplate, song))}</div>
              <div class="v101-discord-l3" id="v101-dc-l3">${esc(applyDiscordTemplate(d.largeTextTemplate, song))}</div>
            </div>
          </div>
          <div class="v101-discord-btns ${d.showButtons ? "" : "hidden"}" id="v101-dc-btns-row">
            <div class="v101-discord-btn">Listen on Mochy</div>
            <div class="v101-discord-btn">YouTube Music</div>
          </div>
        </div>

        <div class="ms-row">
          <div class="ms-row-text"><div class="ms-row-title">Hide while paused</div></div>
          <label class="toggle-switch"><input type="checkbox" id="v101-dc-hide-paused" ${d.hideWhenPaused ? "checked" : ""} /><span class="toggle-slider"></span></label>
        </div>
        <div class="ms-row">
          <div class="ms-row-text"><div class="ms-row-title">Show action buttons</div></div>
          <label class="toggle-switch"><input type="checkbox" id="v101-dc-buttons" ${d.showButtons ? "checked" : ""} /><span class="toggle-slider"></span></label>
        </div>
        <div class="ms-row">
          <div class="ms-row-text"><div class="ms-row-title">Activity type</div></div>
          <select class="ms-select" id="v101-dc-type">
            <option value="listening" ${d.activityType === "listening" ? "selected" : ""}>Listening</option>
            <option value="playing" ${d.activityType === "playing" ? "selected" : ""}>Playing</option>
          </select>
        </div>
        <div class="v101-field-grid">
          <div>
            <label class="v101-field-label">Line 1 (Details)</label>
            <input class="v101-input" id="v101-dc-tpl1" value="${esc(d.detailsTemplate)}" />
          </div>
          <div>
            <label class="v101-field-label">Line 2 (State)</label>
            <input class="v101-input" id="v101-dc-tpl2" value="${esc(d.stateTemplate)}" />
          </div>
        </div>
        <div class="v101-template-hint">Tokens: <code>{name}</code>, <code>{artist}</code>, <code>{album}</code>, <code>{app}</code></div>
      </div>

      <div class="ms-card-group" style="margin-top:12px;">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title" style="display:flex;align-items:center;gap:8px;">
              <span class="v101-status-dot ${lfm.connected ? "online" : ""}" id="v101-dot-lastfm"></span>
              <span>Last.fm Scrobbling</span>
            </div>
            <div class="ms-row-desc" id="v101-lfm-desc">${lfm.connected ? `Connected as ${esc(lfm.username || "Last.fm user")}` : "Connect via browser OAuth"}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="ms-action-btn" id="v101-lfm-connect">${lfm.connected ? "Reconnect" : "Connect Last.fm"}</button>
            <button class="ms-action-btn ${lfm.pendingToken ? "" : "hidden"}" id="v101-lfm-complete">Complete Sign-in</button>
          </div>
        </div>

        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title" style="display:flex;align-items:center;gap:8px;">
              <span class="v101-status-dot ${lb.valid ? "online" : ""}" id="v101-dot-lb"></span>
              <span>ListenBrainz</span>
            </div>
            <div class="ms-row-desc" id="v101-lb-desc">${lb.valid ? `Validated (${esc(lb.username || "active")})` : "Paste your ListenBrainz user token"}</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;min-width:220px;">
            <input class="v101-input" id="v101-lb-token" type="password" placeholder="User token..." value="${esc(lb.token)}" style="padding:6px 9px;font-size:12px;" />
            <button class="ms-action-btn" id="v101-lb-validate">Validate</button>
          </div>
        </div>

        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">Scrobble after</div>
            <div class="ms-row-desc">Percentage of track played before scrobbling (30%–100%)</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="range" id="v101-scrobble-pct" min="30" max="100" step="5" value="${lb.scrobbleAfterPct}" />
            <span id="v101-scrobble-pct-val" style="min-width:38px;text-align:right;font-size:12.5px;">${lb.scrobbleAfterPct}%</span>
          </div>
        </div>

        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title" style="display:flex;align-items:center;gap:8px;">
              <span class="v101-status-dot ${listenTogether.mode !== "idle" ? "online" : ""}" id="v101-dot-lt"></span>
              <span>Listen Together</span>
            </div>
            <div class="ms-row-desc">Host or join a synced LAN listening room with friends</div>
          </div>
          <button class="ms-action-btn" id="v101-open-listen-together">${listenTogether.mode !== "idle" ? "Manage Room" : "Open Room"}</button>
        </div>
      </div>

      <div class="ms-section-title" style="margin-top:18px;">Web Modules (URL Install)</div>
      <div class="ms-card-group">
        <form class="v101-wm-install-row" id="v101-wm-form">
          <input class="v101-input" id="v101-wm-url" type="url" placeholder="Paste module manifest URL (https://.../manifest.json)" />
          <button class="v101-btn primary" type="submit">Install</button>
        </form>
        <div class="v101-wm-list" id="v101-wm-list"></div>
      </div>

      <div class="ms-section-title" style="margin-top:18px;">Experimental</div>
      <div class="ms-card-group">
        <div class="ms-row">
          <div class="ms-row-text">
            <div class="ms-row-title">First-User Onboarding</div>
            <div class="ms-row-desc">Replay the v1.0.1 interactive welcome and setup walkthrough</div>
          </div>
          <button class="ms-action-btn" id="v101-launch-onboarding">Launch First-User Onboarding</button>
        </div>
      </div>
    `;
    pane.appendChild(block);

    // Discord status check
    safeInvoke("discord_get_status", {}, () => ({ connected: false })).then((st) => {
      const dot = block.querySelector("#v101-dot-discord");
      const txt = block.querySelector("#v101-discord-status-text");
      if (dot) dot.classList.toggle("online", !!(st?.connected || st?.active));
      if (txt) txt.textContent = st?.connected || st?.active ? "Connected to Discord" : "Discord not detected (ready when opened)";
    });

    const refreshDiscordPreview = () => {
      const cur = getCurrentSong();
      block.querySelector("#v101-dc-kicker-text").textContent = `${d.activityType === "playing" ? "Playing" : "Listening to"} Mochy`;
      block.querySelector("#v101-dc-l1").textContent = applyDiscordTemplate(d.detailsTemplate, cur);
      block.querySelector("#v101-dc-l2").textContent = applyDiscordTemplate(d.stateTemplate, cur);
      block.querySelector("#v101-dc-l3").textContent = applyDiscordTemplate(d.largeTextTemplate, cur);
      block.querySelector("#v101-dc-btns-row").classList.toggle("hidden", !d.showButtons);
      savePrefs();
      syncDiscordActivity();
    };

    block.querySelector("#v101-dc-enabled").onchange = (e) => { d.enabled = e.target.checked; refreshDiscordPreview(); };
    block.querySelector("#v101-dc-hide-paused").onchange = (e) => { d.hideWhenPaused = e.target.checked; refreshDiscordPreview(); };
    block.querySelector("#v101-dc-buttons").onchange = (e) => { d.showButtons = e.target.checked; refreshDiscordPreview(); };
    block.querySelector("#v101-dc-type").onchange = (e) => { d.activityType = e.target.value; refreshDiscordPreview(); };
    block.querySelector("#v101-dc-tpl1").oninput = (e) => { d.detailsTemplate = e.target.value; refreshDiscordPreview(); };
    block.querySelector("#v101-dc-tpl2").oninput = (e) => { d.stateTemplate = e.target.value; refreshDiscordPreview(); };

    // Last.fm OAuth
    block.querySelector("#v101-lfm-connect").onclick = async () => {
      const res = await safeInvoke("lastfm_begin_auth", {}, () => ({
        authUrl: "https://www.last.fm/api/auth/",
        token: `demo_${Date.now().toString(36)}`
      }));
      const authUrl = res?.authUrl || res?.auth_url || res?.url;
      lfm.pendingToken = res?.token || "pending";
      savePrefs();
      block.querySelector("#v101-lfm-complete").classList.remove("hidden");
      block.querySelector("#v101-dot-lastfm").className = "v101-status-dot pending";
      block.querySelector("#v101-lfm-desc").textContent = "Approve in browser, then click Complete Sign-in";
      if (authUrl) {
        await safeInvoke("open_external_url", { url: authUrl }, () => {
          window.open(authUrl, "_blank", "noopener");
        });
      }
    };

    block.querySelector("#v101-lfm-complete").onclick = async () => {
      const res = await safeInvoke("lastfm_complete_auth", { token: lfm.pendingToken }, () => ({
        ok: true,
        username: "Last.fm Listener"
      }));
      if (res?.ok !== false) {
        lfm.connected = true;
        lfm.username = res?.username || res?.name || "Last.fm Listener";
        lfm.pendingToken = "";
        savePrefs();
        block.querySelector("#v101-dot-lastfm").className = "v101-status-dot online";
        block.querySelector("#v101-lfm-desc").textContent = `Connected as ${lfm.username}`;
        block.querySelector("#v101-lfm-complete").classList.add("hidden");
        showToast("Last.fm connected");
      } else {
        showToast("Last.fm authorization not completed yet");
      }
    };

    // ListenBrainz validator + scrobble-after slider
    block.querySelector("#v101-lb-validate").onclick = async () => {
      const tok = block.querySelector("#v101-lb-token").value.trim();
      lb.token = tok;
      if (!tok) return showToast("Enter a ListenBrainz token first");
      const res = await safeInvoke("listenbrainz_validate_token", { token: tok }, () => ({
        valid: tok.length >= 16,
        username: "ListenBrainz User"
      }));
      lb.valid = !!(res?.valid ?? res?.ok);
      lb.username = res?.username || res?.user_name || "";
      savePrefs();
      block.querySelector("#v101-dot-lb").className = `v101-status-dot ${lb.valid ? "online" : ""}`;
      block.querySelector("#v101-lb-desc").textContent = lb.valid
        ? `Validated (${lb.username || "active"})`
        : "Invalid token — check your ListenBrainz settings";
      showToast(lb.valid ? "ListenBrainz token valid" : "Invalid ListenBrainz token");
    };

    block.querySelector("#v101-scrobble-pct").oninput = (e) => {
      lb.scrobbleAfterPct = Number(e.target.value);
      block.querySelector("#v101-scrobble-pct-val").textContent = `${lb.scrobbleAfterPct}%`;
      savePrefs();
    };

    // Listen Together trigger in Integrations Hub
    const ltBtn = block.querySelector("#v101-open-listen-together");
    if (ltBtn) {
      ltBtn.onclick = () => {
        window.MochySettingsUI?.close?.();
        openListenTogetherModal();
      };
    }

    // Experimental onboarding trigger
    block.querySelector("#v101-launch-onboarding").onclick = () => {
      window.MochySettingsUI?.close?.();
      if (typeof window.MochyV101Anim?.openOnboarding === "function") {
        window.MochyV101Anim.openOnboarding();
      } else {
        showToast("First-user onboarding module not loaded");
      }
    };

    // Web Modules list + URL install
    async function renderWebModules() {
      const listEl = block.querySelector("#v101-wm-list");
      const mods = await safeInvoke("web_modules_list", {}, () => readLocalWebModules());
      const arr = Array.isArray(mods) ? mods : mods?.modules || [];
      if (!arr.length) {
        listEl.innerHTML = `<div style="font-size:12.5px;color:var(--v101-text-3);padding:4px 2px;">No web modules installed yet.</div>`;
        return;
      }
      listEl.innerHTML = arr
        .map((m) => {
          const caps = m.capabilities || ["Songs"];
          const settingsSchema = m.settingsSchema || m.settings_schema || [];
          const vals = m.settings || {};
          return `
            <div class="v101-wm-item" data-wm-id="${esc(m.id)}">
              <div class="v101-wm-top">
                <div style="flex:1;min-width:0;">
                  <div style="font-size:13.5px;font-weight:600;">${esc(m.name || m.id)}</div>
                  <div style="font-size:11.5px;color:var(--v101-text-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.url || m.manifestUrl || "")}</div>
                </div>
                ${settingsSchema.length ? `<button class="v101-btn sm" data-wm-expand="${esc(m.id)}">Settings</button>` : ""}
                <label class="toggle-switch">
                  <input type="checkbox" data-wm-toggle="${esc(m.id)}" ${m.enabled !== false ? "checked" : ""} />
                  <span class="toggle-slider"></span>
                </label>
                <button class="v101-btn sm danger" data-wm-remove="${esc(m.id)}">Remove</button>
              </div>
              <div class="v101-wm-caps">
                ${caps
                  .map((c) => {
                    const label = /lyric/i.test(c) ? "Lyrics" : /info/i.test(c) ? "Song info" : "Songs";
                    const cls = label === "Lyrics" ? "purple" : label === "Song info" ? "blue" : "green";
                    return `<span class="v101-pill-tag ${cls}">${esc(label)}</span>`;
                  })
                  .join("")}
              </div>
              ${
                settingsSchema.length
                  ? `<div class="v101-wm-settings hidden" data-wm-panel="${esc(m.id)}">
                      ${settingsSchema
                        .map((f) => {
                          const cur = vals[f.key] ?? f.default ?? "";
                          if (f.type === "toggle") {
                            return `<div class="v101-wm-set-row">
                              <span>${esc(f.label || f.key)}</span>
                              <label class="toggle-switch"><input type="checkbox" data-wm-set-mod="${esc(m.id)}" data-wm-set-key="${esc(f.key)}" data-wm-set-type="toggle" ${cur ? "checked" : ""} /><span class="toggle-slider"></span></label>
                            </div>`;
                          }
                          if (f.type === "select") {
                            return `<div class="v101-wm-set-row">
                              <span>${esc(f.label || f.key)}</span>
                              <select class="ms-select" data-wm-set-mod="${esc(m.id)}" data-wm-set-key="${esc(f.key)}" data-wm-set-type="select">
                                ${(f.options || []).map((o) => `<option value="${esc(o.value ?? o)}" ${String(cur) === String(o.value ?? o) ? "selected" : ""}>${esc(o.label ?? o)}</option>`).join("")}
                              </select>
                            </div>`;
                          }
                          return `<div class="v101-wm-set-row">
                            <span>${esc(f.label || f.key)}</span>
                            <input class="v101-input" style="max-width:200px;padding:6px 9px;font-size:12px;" data-wm-set-mod="${esc(m.id)}" data-wm-set-key="${esc(f.key)}" data-wm-set-type="text" value="${esc(cur)}" />
                          </div>`;
                        })
                        .join("")}
                    </div>`
                  : ""
              }
            </div>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-wm-expand]").forEach((btn) => {
        btn.onclick = () => {
          const panel = listEl.querySelector(`[data-wm-panel="${CSS.escape(btn.dataset.wmExpand)}"]`);
          panel?.classList.toggle("hidden");
        };
      });

      listEl.querySelectorAll("[data-wm-toggle]").forEach((cb) => {
        cb.onchange = async () => {
          const id = cb.dataset.wmToggle;
          await safeInvoke("web_modules_toggle", { id, moduleId: id, enabled: cb.checked }, () => {
            const l = readLocalWebModules();
            const m = l.find((x) => x.id === id);
            if (m) m.enabled = cb.checked;
            writeLocalWebModules(l);
          });
        };
      });

      listEl.querySelectorAll("[data-wm-remove]").forEach((btn) => {
        btn.onclick = async () => {
          const id = btn.dataset.wmRemove;
          await safeInvoke("web_modules_remove", { id, moduleId: id }, () => {
            writeLocalWebModules(readLocalWebModules().filter((x) => x.id !== id));
          });
          showToast("Module removed");
          renderWebModules();
        };
      });

      listEl.querySelectorAll("[data-wm-set-mod]").forEach((inp) => {
        const handler = async () => {
          const id = inp.dataset.wmSetMod;
          const key = inp.dataset.wmSetKey;
          const type = inp.dataset.wmSetType;
          const value = type === "toggle" ? inp.checked : inp.value;
          await safeInvoke("web_modules_set_setting", { id, moduleId: id, key, value }, () => {
            const l = readLocalWebModules();
            const m = l.find((x) => x.id === id);
            if (m) {
              m.settings = m.settings || {};
              m.settings[key] = value;
              writeLocalWebModules(l);
            }
          });
        };
        inp.onchange = handler;
      });
    }

    block.querySelector("#v101-wm-form").onsubmit = async (e) => {
      e.preventDefault();
      const inp = block.querySelector("#v101-wm-url");
      const url = inp.value.trim();
      if (!url) return;
      await safeInvoke("web_modules_install", { url, manifestUrl: url }, () => {
        const l = readLocalWebModules();
        const host = (() => {
          try { return new URL(url).hostname; } catch (_) { return "Web Module"; }
        })();
        l.push({
          id: `wm_${Date.now().toString(36)}`,
          name: host,
          url,
          enabled: true,
          capabilities: ["Songs", "Lyrics", "Song info"],
          settingsSchema: [
            { key: "quality", label: "Quality", type: "select", options: ["Auto", "High", "Lossless"], default: "Auto" },
            { key: "preferSynced", label: "Prefer synced lyrics", type: "toggle", default: true },
            { key: "endpoint", label: "Custom mirror", type: "text", default: "" }
          ],
          settings: { quality: "Auto", preferSynced: true, endpoint: "" }
        });
        writeLocalWebModules(l);
      });
      inp.value = "";
      showToast("Web module installed");
      renderWebModules();
    };

    renderWebModules();
  }

  function enhanceSettingsModal() {
    const pane = document.getElementById("ms-right-pane");
    if (!pane) return;
    const title = (pane.querySelector(".ms-pane-title")?.textContent || "").trim().toLowerCase();
    if (title === "playback") injectPlaybackSettings(pane);
    else if (title === "now playing") injectNowPlayingSettings(pane);
    else if (title === "app behaviour" || title === "app behavior") injectBehaviourUpdatesCard(pane);
    else if (title === "advanced" || title === "integrations") injectIntegrationsAndModules(pane);
  }

  // ==========================================================================
  // 7. Home Feed & Live Playlist Cover Engine
  // ==========================================================================
  const COVER_STYLES = ["AutoMosaic", "GradientTop", "GradientBottom", "Bloom", "Backdrop"];

  function readCoverPrefs() {
    try {
      return JSON.parse(localStorage.getItem(LS_PL_COVERS) || "{}");
    } catch (_) {
      return {};
    }
  }

  function writeCoverPref(playlistId, config) {
    try {
      const map = readCoverPrefs();
      map[playlistId] = config;
      localStorage.setItem(LS_PL_COVERS, JSON.stringify(map));
    } catch (_) {}
  }

  function deterministicPalette(seed) {
    const h = hashStr(seed);
    const h1 = h % 360;
    const h2 = (h1 + 48 + (h % 55)) % 360;
    const h3 = (h1 + 190) % 360;
    return [
      `hsl(${h1}, 78%, 54%)`,
      `hsl(${h2}, 74%, 42%)`,
      `hsl(${h3}, 68%, 22%)`
    ];
  }

  function drawMusicNote(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.11);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.22, cy + size * 0.26, size * 0.19, size * 0.14, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.05, cy + size * 0.22);
    ctx.lineTo(cx - size * 0.05, cy - size * 0.34);
    ctx.lineTo(cx + size * 0.34, cy - size * 0.22);
    ctx.stroke();
    ctx.restore();
  }

  function renderLikedCoverCanvas(canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 4-corner vibrant gradient
    ctx.fillStyle = "#161224";
    ctx.fillRect(0, 0, w, h);
    const corners = [
      [0, 0, "rgba(255, 55, 95, 0.95)"],
      [w, 0, "rgba(191, 90, 242, 0.9)"],
      [0, h, "rgba(10, 132, 255, 0.85)"],
      [w, h, "rgba(255, 159, 10, 0.85)"]
    ];
    corners.forEach(([x, y, col]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, w * 0.95);
      g.addColorStop(0, col);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    // Crisp heart glyph
    ctx.save();
    ctx.translate(w / 2, h / 2 + h * 0.04);
    const s = w * 0.26;
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = w * 0.08;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.35, s * 0.05, -s * 1.15, -s * 1.05, 0, -s * 0.32);
    ctx.bezierCurveTo(s * 1.15, -s * 1.05, s * 1.35, s * 0.05, 0, s * 0.85);
    ctx.fill();
    ctx.restore();
  }

  function renderPlaylistCoverCanvas(canvas, playlist, overrideStyle = null) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const saved = readCoverPrefs()[playlist?.id] || {};
    const style = overrideStyle || playlist?.coverStyle || saved.style || "AutoMosaic";
    const [c1, c2, c3] = deterministicPalette((playlist?.id || "") + (playlist?.name || "") + (saved.seed || ""));
    const covers = (playlist?.covers || []).filter(Boolean).slice(0, 4);

    ctx.clearRect(0, 0, w, h);

    if (style === "AutoMosaic" && covers.length > 0) {
      const half = w / 2;
      // Draw base quarters with empty-quarter music-note placeholders
      for (let i = 0; i < 4; i++) {
        const qx = (i % 2) * half;
        const qy = Math.floor(i / 2) * half;
        ctx.fillStyle = i % 2 === 0 ? "#18181d" : "#1f1f26";
        ctx.fillRect(qx, qy, half, half);
        if (!covers[i]) {
          drawMusicNote(ctx, qx + half / 2, qy + half / 2, half * 0.44, "rgba(255,255,255,0.22)");
        } else {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            ctx.drawImage(img, qx, qy, half, half);
          };
          img.src = bridge.shelvesDeps?.proxyImg ? bridge.shelvesDeps.proxyImg(covers[i]) : covers[i];
        }
      }
      return;
    }

    if (style === "GradientTop") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, c1);
      g.addColorStop(0.6, c2);
      g.addColorStop(1, "#0e0e12");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else if (style === "GradientBottom") {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#101016");
      g.addColorStop(0.45, c2);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else if (style === "Bloom") {
      ctx.fillStyle = c3;
      ctx.fillRect(0, 0, w, h);
      const r1 = ctx.createRadialGradient(w * 0.35, h * 0.35, 0, w * 0.35, h * 0.35, w * 0.78);
      r1.addColorStop(0, c1);
      r1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = r1;
      ctx.fillRect(0, 0, w, h);
      const r2 = ctx.createRadialGradient(w * 0.78, h * 0.78, 0, w * 0.78, h * 0.78, w * 0.65);
      r2.addColorStop(0, c2);
      r2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = r2;
      ctx.fillRect(0, 0, w, h);
    } else {
      // Backdrop (layered diagonal + soft orb)
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, c3);
      g.addColorStop(0.55, c2);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.09)";
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.22, w * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle playlist title watermark
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `700 ${Math.round(w * 0.115)}px Inter, sans-serif`;
    ctx.textBaseline = "bottom";
    const label = String(playlist?.name || "Playlist").slice(0, 16);
    ctx.fillText(label, w * 0.08, h * 0.9);
  }

  function openCoverPickerModal(playlist) {
    document.getElementById("v101-cover-modal")?.remove();
    const saved = readCoverPrefs()[playlist.id] || {};
    let selectedStyle = saved.style || "GradientTop";

    const backdrop = document.createElement("div");
    backdrop.id = "v101-cover-modal";
    backdrop.className = "v101-backdrop";
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.onclick = (e) => {
      if (e.target === backdrop) close();
    };

    function render() {
      backdrop.innerHTML = `
        <div class="v101-modal" role="dialog" aria-modal="true">
          <div class="v101-modal-head">
            <h2 class="v101-modal-title">Cover for "${esc(playlist.name)}"</h2>
            <button class="v101-icon-btn" id="v101-cov-close">${SVG.close}</button>
          </div>
          <div class="v101-cover-styles-grid">
            ${COVER_STYLES.map(
              (st) => `
              <button class="v101-cover-style-btn ${selectedStyle === st ? "active" : ""}" data-cov-style="${esc(st)}">
                <canvas width="184" height="184" data-cov-preview="${esc(st)}"></canvas>
                <span>${esc(st === "AutoMosaic" ? "2×2 Mosaic" : st)}</span>
              </button>`
            ).join("")}
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button class="v101-btn" id="v101-cov-cancel">Cancel</button>
            <button class="v101-btn primary" id="v101-cov-save">Save cover</button>
          </div>
        </div>
      `;

      COVER_STYLES.forEach((st) => {
        const cv = backdrop.querySelector(`canvas[data-cov-preview="${st}"]`);
        if (cv) renderPlaylistCoverCanvas(cv, playlist, st);
      });

      backdrop.querySelector("#v101-cov-close").onclick = close;
      backdrop.querySelector("#v101-cov-cancel").onclick = close;
      backdrop.querySelectorAll("[data-cov-style]").forEach((btn) => {
        btn.onclick = () => {
          selectedStyle = btn.dataset.covStyle;
          backdrop.querySelectorAll("[data-cov-style]").forEach((b) => b.classList.toggle("active", b === btn));
        };
      });

      backdrop.querySelector("#v101-cov-save").onclick = async () => {
        const cfg = { style: selectedStyle, seed: saved.seed || "" };
        writeCoverPref(playlist.id, cfg);
        await safeInvoke("library_set_playlist_cover", { playlistId: playlist.id, style: selectedStyle, cover: cfg }, () => null);
        close();
        showToast(`Updated cover for "${playlist.name}"`);
        injectHomeShelves(true);
      };
    }

    render();
  }

  let listenedMinutesCache = null;
  async function fetchListenedMinutes() {
    if (listenedMinutesCache !== null) return listenedMinutesCache;
    const res = await safeInvoke("library_listened_minutes", {}, () => {
      try {
        return { minutes: Number(localStorage.getItem(LS_LISTEN_MINS) || 0) };
      } catch (_) {
        return { minutes: 0 };
      }
    });
    listenedMinutesCache = typeof res === "number" ? res : Number(res?.minutes ?? res?.totalMinutes ?? 0);
    return listenedMinutesCache;
  }

  let _injectingHomeShelves = false;
  async function injectHomeShelves(force = false) {
    if (_injectingHomeShelves) return;
    const homeBody = document.querySelector("#tab-home .home-body");
    if (!homeBody) return;
    if (!force && homeBody.querySelector("#v101-home-shelves")) return;
    _injectingHomeShelves = true;
    try {
    homeBody.querySelector("#v101-home-shelves")?.remove();

    const lib = getLibrary();
    const playlists = lib.playlists || [];
    const liked = lib.likedSongs || [];
    const recent = lib.recentSongs || [];
    const pinned = playlists.filter((p) => p.isPinned);

    // Don't Forget: older liked/recent tracks outside the top 6 recent plays
    const topRecentIds = new Set(recent.slice(0, 6).map((s) => s.id));
    const dontForget = [...liked, ...recent.slice(6)]
      .filter((s, idx, arr) => s && !topRecentIds.has(s.id) && arr.findIndex((x) => x.id === s.id) === idx)
      .slice(0, 12);

    if (!pinned.length && !playlists.length && !liked.length && !dontForget.length) return;

    const mins = await fetchListenedMinutes();
    const wrap = document.createElement("div");
    wrap.id = "v101-home-shelves";

    const shelfHtml = (id, title, sub, cardsHtml) => `
      <section class="v101-home-shelf" id="${id}">
        <div class="v101-home-shelf-head">
          <h2 class="v101-home-shelf-title">${esc(title)}</h2>
          ${sub ? `<span class="v101-home-shelf-sub">${esc(sub)}</span>` : ""}
        </div>
        <div class="v101-home-row">${cardsHtml}</div>
      </section>
    `;

    let html = "";

    // 1) Pinned row
    if (pinned.length) {
      html += shelfHtml(
        "v101-shelf-pinned",
        "Pinned",
        `${pinned.length} pinned`,
        pinned
          .map(
            (pl) => `
            <div class="v101-home-card" data-v101-open-pl="${esc(pl.id)}">
              <div class="v101-home-card-art">
                <canvas width="316" height="316" data-v101-pl-cv="${esc(pl.id)}"></canvas>
                <button class="v101-home-card-edit" data-v101-edit-cov="${esc(pl.id)}" title="Customize cover">${SVG.edit}</button>
              </div>
              <div class="v101-home-card-title">${esc(pl.name)}</div>
              <div class="v101-home-card-sub">${(pl.songs || pl.tracks || []).length} songs</div>
            </div>`
          )
          .join("")
      );
    }

    // 2) Your Playlists row (Liked Songs + local playlists)
    if (playlists.length || liked.length) {
      const likedCard = liked.length
        ? `
          <div class="v101-home-card" data-v101-open-liked="1">
            <div class="v101-home-card-art"><canvas width="316" height="316" id="v101-liked-home-cv"></canvas></div>
            <div class="v101-home-card-title">Liked Songs</div>
            <div class="v101-home-card-sub">${liked.length} liked</div>
          </div>`
        : "";
      const plCards = playlists
        .map(
          (pl) => `
          <div class="v101-home-card" data-v101-open-pl="${esc(pl.id)}">
            <div class="v101-home-card-art">
              <canvas width="316" height="316" data-v101-pl-cv="${esc(pl.id)}"></canvas>
              <button class="v101-home-card-edit" data-v101-edit-cov="${esc(pl.id)}" title="Customize cover">${SVG.edit}</button>
            </div>
            <div class="v101-home-card-title">${esc(pl.name)}</div>
            <div class="v101-home-card-sub">${(pl.songs || pl.tracks || []).length} songs</div>
          </div>`
        )
        .join("");

      html += shelfHtml(
        "v101-shelf-playlists",
        "Your Playlists",
        mins > 0 ? `${mins} min listened` : "",
        likedCard + plCards
      );
    }

    // 3) Don't Forget row
    if (dontForget.length) {
      html += shelfHtml(
        "v101-shelf-dont-forget",
        "Don't Forget",
        "Rediscover your favorites",
        dontForget
          .map(
            (s, i) => `
            <div class="v101-home-card" data-v101-play-df="${i}">
              <div class="v101-home-card-art">
                ${coverUrl(s) ? `<img src="${esc(coverUrl(s))}" alt="" />` : `<canvas width="316" height="316" data-v101-df-cv="${i}"></canvas>`}
              </div>
              <div class="v101-home-card-title">${esc(s.title)}</div>
              <div class="v101-home-card-sub">${esc(artistLabel(s))}</div>
            </div>`
          )
          .join("")
      );
    }

    wrap.innerHTML = html;
    const shelvesWrap = homeBody.querySelector("#home-shelves-wrap");
    if (shelvesWrap) homeBody.insertBefore(wrap, shelvesWrap);
    else homeBody.appendChild(wrap);

    // Paint live generated covers
    const likedCv = wrap.querySelector("#v101-liked-home-cv");
    if (likedCv) renderLikedCoverCanvas(likedCv);

    playlists.forEach((pl) => {
      wrap.querySelectorAll(`canvas[data-v101-pl-cv="${CSS.escape(pl.id)}"]`).forEach((cv) => {
        renderPlaylistCoverCanvas(cv, pl);
      });
    });

    // Bind clicks
    wrap.querySelectorAll("[data-v101-edit-cov]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pl = playlists.find((p) => p.id === btn.dataset.v101EditCov);
        if (pl) openCoverPickerModal(pl);
      };
    });

    wrap.querySelectorAll("[data-v101-open-pl]").forEach((card) => {
      card.onclick = () => {
        const sid = card.dataset.v101OpenPl;
        document.querySelector(`#sidebar [data-local-playlist="${CSS.escape(sid)}"]`)?.click();
      };
    });

    const likedCardEl = wrap.querySelector("[data-v101-open-liked]");
    if (likedCardEl) {
      likedCardEl.onclick = () => {
        document.querySelector('#sidebar [data-route="liked"]')?.click();
      };
    }

    wrap.querySelectorAll("[data-v101-play-df]").forEach((card) => {
      card.onclick = () => {
        const idx = Number(card.dataset.v101PlayDf);
        const song = dontForget[idx];
        if (!song) return;
        if (bridge.settingsCtx?.playSong) bridge.settingsCtx.playSong(song, dontForget, idx);
        else if (bridge.remotePlayer?.playQueue) bridge.remotePlayer.playQueue(dontForget, idx, 0);
      };
    });
    } finally { _injectingHomeShelves = false; }
  }

  // Inject "Switch / Manage Profiles" into sidebar profile popover
  function enhanceProfilePopover() {
    const pop = document.querySelector("#popover-layer:not(.hidden) .pop-rows");
    if (!pop || pop.querySelector("#v101-pop-profiles")) return;
    if (!pop.querySelector('[data-pr="settings"]')) return;
    const btn = document.createElement("button");
    btn.id = "v101-pop-profiles";
    btn.innerHTML = `${SVG.users}<span>Profiles &amp; Passcode…</span>`;
    btn.onclick = () => {
      document.getElementById("popover-layer")?.classList.add("hidden");
      openProfilesModal();
    };
    pop.prepend(btn);
    if (!pop.querySelector("#v101-pop-listen-together")) {
      const ltBtn = document.createElement("button");
      ltBtn.id = "v101-pop-listen-together";
      ltBtn.innerHTML = `${SVG.headphones}<span>Listen Together</span>`;
      ltBtn.onclick = () => {
        document.getElementById("popover-layer")?.classList.add("hidden");
        openListenTogetherModal();
      };
      btn.insertAdjacentElement("afterend", ltBtn);

      const miniBtn = document.createElement("button");
      miniBtn.id = "v101-pop-mini-player";
      miniBtn.innerHTML = `${SVG.miniPlayer}<span>${isMiniPlayer ? "Exit Mini Player" : "Mini Player"}</span>`;
      miniBtn.onclick = () => {
        document.getElementById("popover-layer")?.classList.add("hidden");
        toggleMiniPlayer();
      };
      ltBtn.insertAdjacentElement("afterend", miniBtn);

      const pinBtn = document.createElement("button");
      pinBtn.id = "v101-pop-always-on-top";
      pinBtn.innerHTML = `${SVG.pin}<span>${isAlwaysOnTop ? "Unpin Window" : "Always on Top"}</span>`;
      pinBtn.onclick = () => {
        document.getElementById("popover-layer")?.classList.add("hidden");
        toggleAlwaysOnTop();
      };
      miniBtn.insertAdjacentElement("afterend", pinBtn);
    }
    if (!pop.querySelector(".v101-welcome-pop-btn")) {
      const wBtn = document.createElement("button");
      wBtn.className = "v101-profile-pop-btn v101-welcome-pop-btn";
      wBtn.innerHTML = `${SVG.sparkle}<span>Welcome Tour</span>`;
      wBtn.onclick = () => {
        document.getElementById("popover-layer")?.classList.add("hidden");
        window.MochyV101Anim?.openOnboarding?.();
      };
      const anchor = pop.querySelector("#v101-pop-always-on-top") || btn;
      anchor.insertAdjacentElement("afterend", wBtn);
    }
  }

  // ==========================================================================
  // Wiring Hooks & MutationObservers
  // ==========================================================================
  function installHooks() {
    if (window.MochyRemote && typeof window.MochyRemote.init === "function") {
      const origInit = window.MochyRemote.init;
      window.MochyRemote.init = function (appCtx) {
        bridge.remotePlayer = appCtx?.player || null;
        return origInit.apply(this, arguments);
      };
    }

    if (window.MochyShelves && typeof window.MochyShelves.init === "function") {
      const origShelves = window.MochyShelves.init;
      window.MochyShelves.init = function (deps) {
        bridge.shelvesDeps = deps;
        return origShelves.apply(this, arguments);
      };
    }

    if (window.MochySettingsUI && typeof window.MochySettingsUI.open === "function") {
      const origOpen = window.MochySettingsUI.open;
      window.MochySettingsUI.open = function (ctx, initialCat, initialSub) {
        bridge.settingsCtx = ctx;
        const ret = origOpen.apply(this, arguments);
        setTimeout(enhanceSettingsModal, 20);
        return ret;
      };
    }

    if (window.MochyParity && typeof window.MochyParity.onTrackStart === "function") {
      const origTrack = window.MochyParity.onTrackStart;
      window.MochyParity.onTrackStart = function (song, prefs, invokeFn) {
        bridge.currentSong = song;
        bridge.currentLyrics = null;
        updateLyricsChipsLabel();
        syncDiscordActivity();
        loadSponsorBlockForSong(song);
        if (isMiniPlayer) syncMiniPlayerStrip();
        if (song?.id) {
          safeInvoke("library_record_listen", { songId: song.id, song }, () => {
            try {
              const cur = Number(localStorage.getItem(LS_LISTEN_MINS) || 0);
              localStorage.setItem(LS_LISTEN_MINS, String(cur + Math.max(1, Math.round((song.duration || 180) / 60))));
            } catch (_) {}
          });
        }
        return origTrack.apply(this, arguments);
      };
    }

    if (window.MochyParity && typeof window.MochyParity.onPlaybackState === "function") {
      const origPb = window.MochyParity.onPlaybackState;
      window.MochyParity.onPlaybackState = function (song, isPlaying, currentTime, duration, prefs, invokeFn) {
        if (song?.id && song.id !== sponsorBlockState.videoId) {
          bridge.currentSong = song;
          loadSponsorBlockForSong(song);
        }
        if (isPlaying) {
          checkSponsorBlockAtTime(Number(currentTime));
        }
        if (isMiniPlayer) syncMiniPlayerStrip();
        return origPb.apply(this, arguments);
      };
    }
  }

  function installObservers() {
    const debounce = (fn, ms = 120) => {
      let timer = null;
      return () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          try { fn(); } catch (_) {}
        }, ms);
      };
    };

    const observe = (id, cb, ms = 120) => {
      const el = document.getElementById(id);
      if (!el) return;
      const run = debounce(cb, ms);
      const mo = new MutationObserver(run);
      mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    };

    observe("right-pane", injectLyricsSourceChips, 150);
    observe("full-player", injectLyricsSourceChips, 150);
    observe("tab-home", () => injectHomeShelves(false), 250);
    observe("popover-layer", enhanceProfilePopover, 60);
    observe("context-menu-layer", interceptNativeSongContextMenu, 30);

    // Debounced watch for #ms-right-pane inside #app (no tight microtask loop)
    const appEl = document.getElementById("app") || document.body;
    const runSettings = debounce(() => {
      if (document.getElementById("ms-right-pane")) enhanceSettingsModal();
    }, 100);
    const settingsMo = new MutationObserver(runSettings);
    settingsMo.observe(appEl, { childList: true, subtree: true });
  }

  installHooks();

  document.addEventListener("DOMContentLoaded", () => {
    applyV101PrefEffects();
    initWindowControlsPolish();
    installObservers();
    injectLyricsSourceChips();
    bindDomAudiosForSponsorBlock();

    // Startup Profile Gate + First-Run Welcome / Onboarding screen
    setTimeout(async () => {
      try {
        await openProfileGate(false);
      } catch (_) {}
      const gateOpen = !!document.getElementById("v101-profile-gate");
      const onboarded = (() => {
        try { return localStorage.getItem("mochy.onboarding.completed") === "true"; } catch (_) { return false; }
      })();
      if (!onboarded && typeof window.MochyV101Anim?.openOnboarding === "function") {
        if (!gateOpen) {
          window.MochyV101Anim.openOnboarding();
        } else {
          // Wait for gate to close, then launch Welcome / Onboarding
          const checkGate = setInterval(() => {
            if (!document.getElementById("v101-profile-gate")) {
              clearInterval(checkGate);
              window.MochyV101Anim?.openOnboarding?.();
            }
          }, 300);
        }
      }
    }, 220);

    // Quiet startup auto-update check
    if (v101Prefs.updates.autoCheck !== false) {
      setTimeout(() => checkForUpdates(true), 2500);
    }
  });

  window.MochyV101UI = {
    openProfileGate,
    openProfilesModal,
    openLyricsSourcePopover,
    openSongMenu: openSongContextMenuV101,
    checkForUpdates,
    openUpdateModal,
    openCoverPickerModal,
    renderPlaylistCoverCanvas,
    renderLikedCoverCanvas,
    injectHomeShelves,
    openListenTogetherModal,
    toggleMiniPlayer,
    toggleAlwaysOnTop,
    getPrefs: () => v101Prefs,
    showToast
  };
})();
