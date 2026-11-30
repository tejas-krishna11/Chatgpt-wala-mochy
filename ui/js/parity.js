// ============================================================================
// Mochy Music 8.5.2 Feature Parity Module (window.MochyParity)
// Custom modals, Sleep Timer, About Song, Song Editor, Lyrics Tools,
// Canvas Video Layer, Full Player Styles, Auto-Scrobbler, Discord RPC, Profiles
// ============================================================================
(function () {
  "use strict";

  const PLAYER_STYLES = [
    { id: "flagship", label: "Flagship" },
    { id: "turntable", label: "Turntable" },
    { id: "poster", label: "Poster" },
    { id: "timeline", label: "Timeline" },
    { id: "bedside", label: "Bedside" }
  ];

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function artistText(song) {
    if (!song) return "";
    if (Array.isArray(song.artists) && song.artists.length) {
      return song.artists.map((a) => (typeof a === "string" ? a : a?.name || "")).filter(Boolean).join(", ");
    }
    return song.artist || "";
  }

  function albumText(song) {
    if (!song) return "";
    if (typeof song.album === "string") return song.album;
    return song.album?.name || "";
  }

  function coverUrlOf(song) {
    return song?.thumbnail || song?.thumbnailURL || "";
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function formatLrcTimestamp(sec) {
    const t = Math.max(0, Number(sec || 0));
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const cs = Math.floor((t - Math.floor(t)) * 100);
    return `[${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}]`;
  }

  function parseLrcText(raw) {
    const rows = String(raw || "").split(/\r?\n/);
    const lines = [];
    let hasTimestamps = false;
    const tagRe = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    for (const row of rows) {
      const matches = [...row.matchAll(tagRe)];
      const text = row.replace(tagRe, "").trim();
      if (matches.length) {
        hasTimestamps = true;
        for (const m of matches) {
          const min = parseInt(m[1], 10) || 0;
          const sec = parseInt(m[2], 10) || 0;
          const fracStr = m[3] || "0";
          const frac = parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
          const time = min * 60 + sec + frac;
          if (text) lines.push({ time, text });
        }
      } else if (text) {
        lines.push({ time: lines.length ? lines[lines.length - 1].time + 3 : 0, text });
      }
    }

    if (hasTimestamps) {
      lines.sort((a, b) => a.time - b.time);
    }

    return {
      providerName: "Custom",
      isSynced: hasTimestamps,
      lines
    };
  }

  // --------------------------------------------------------------------------
  // Scoped Parity Styles (keeps styles.css untouched while styling parity UI)
  // --------------------------------------------------------------------------
  function ensureParityStyles() {
    if (document.getElementById("mochy-parity-styles")) return;
    const style = document.createElement("style");
    style.id = "mochy-parity-styles";
    style.textContent = `
      .parity-modal { width: 460px; max-width: calc(100vw - 32px); max-height: calc(100vh - 48px); display: flex; flex-direction: column; overflow: hidden; }
      .parity-modal.wide { width: 560px; }
      .parity-modal .settings-body { overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
      .parity-field { display: flex; flex-direction: column; gap: 5px; }
      .parity-label { font-size: 11.5px; font-weight: 600; color: var(--text-secondary, rgba(255,255,255,0.68)); letter-spacing: 0.02em; }
      .parity-textarea { width: 100%; min-height: 220px; resize: vertical; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; color: #fff; padding: 10px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; line-height: 1.5; outline: none; }
      .parity-textarea:focus { border-color: rgba(255,255,255,0.34); }
      .parity-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; flex-wrap: wrap; }
      .parity-grid-presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
      .parity-preset-btn { padding: 11px 10px; border-radius: 11px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.06); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
      .parity-preset-btn:hover { background: rgba(255,255,255,0.13); border-color: rgba(255,255,255,0.24); }
      .parity-preset-btn.active { background: rgba(255,255,255,0.2); border-color: rgba(255,255,255,0.45); }
      .parity-credit-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .parity-credit-box { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 9px 11px; }
      .parity-credit-k { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: rgba(255,255,255,0.52); margin-bottom: 3px; }
      .parity-credit-v { font-size: 12.5px; color: #fff; line-height: 1.35; word-break: break-word; }
      .parity-prose { font-size: 13px; line-height: 1.55; color: rgba(255,255,255,0.84); background: rgba(255,255,255,0.04); border-radius: 10px; padding: 11px 13px; white-space: pre-wrap; }
      .fp-canvas-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; z-index: 1; pointer-events: none; }
      .fp-stream-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; background: rgba(255,255,255,0.14); color: #fff; vertical-align: middle; margin-left: 6px; }
      .fp-stream-badge.hires { background: linear-gradient(135deg, rgba(255,214,102,0.32), rgba(255,159,67,0.28)); color: #ffe49e; border: 1px solid rgba(255,214,102,0.4); }
      .fp-sleep-badge { font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: rgba(255,255,255,0.14); color: #fff; cursor: pointer; border: none; }
      .fp-parity-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 4px; flex-wrap: wrap; }
      .fp-parity-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.07); color: rgba(255,255,255,0.88); font-size: 11.5px; font-weight: 600; cursor: pointer; transition: background 0.15s; }
      .fp-parity-pill:hover { background: rgba(255,255,255,0.15); }
      .fp-parity-pill.active { background: rgba(255,255,255,0.24); border-color: rgba(255,255,255,0.45); color: #fff; }
      .lyr-tools-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 2px 10px; border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 8px; }
      .lyr-romanized { font-size: 0.72em; opacity: 0.68; margin-top: 2px; font-weight: 500; }

      /* Full Player Styles: turntable, poster, timeline, bedside */
      @keyframes mochy-vinyl-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      #full-player.fp-style-turntable .fp-cover-deck { border-radius: 50% !important; overflow: hidden; box-shadow: 0 22px 60px rgba(0,0,0,0.58), 0 0 0 12px rgba(18,18,22,0.85), 0 0 0 14px rgba(255,255,255,0.12); animation: mochy-vinyl-spin 18s linear infinite; position: relative; }
      #full-player.fp-style-turntable .fp-cover-deck.paused { animation-play-state: paused; }
      #full-player.fp-style-turntable .fp-cover-deck::after { content: ""; position: absolute; left: 50%; top: 50%; width: 16%; height: 16%; transform: translate(-50%,-50%); border-radius: 50%; background: radial-gradient(circle, #111 38%, rgba(255,255,255,0.22) 40%, #18181c 70%); z-index: 3; pointer-events: none; }
      .fp-tonearm { position: absolute; top: 14%; right: -22px; width: 6px; height: 118px; border-radius: 4px; background: linear-gradient(180deg, #d8d8df, #777784); transform-origin: top center; transform: rotate(24deg); transition: transform 0.55s cubic-bezier(0.32,0.72,0,1); z-index: 4; pointer-events: none; box-shadow: 0 4px 14px rgba(0,0,0,0.45); }
      #full-player.fp-style-turntable .fp-cover-deck.paused + .fp-tonearm { transform: rotate(4deg); }
      #full-player.fp-style-poster .fp-cover-deck { transform: scale(1.05); border-radius: 22px; box-shadow: 0 30px 90px rgba(0,0,0,0.65); }
      #full-player.fp-style-poster .fp-song-title { font-size: 28px; font-weight: 800; letter-spacing: -0.02em; }
      #full-player.fp-style-timeline .full-player-body { max-width: 1180px; }
      #full-player.fp-style-timeline .fp-left-column { max-width: 340px; }
      #full-player.fp-style-bedside .fp-right-column { display: none !important; }
      #full-player.fp-style-bedside .full-player-body { justify-content: center; align-items: center; }
      #full-player.fp-style-bedside .fp-cover-deck { width: 220px; height: 220px; margin: 0 auto; opacity: 0.88; }
      .fp-bedside-clock { text-align: center; font-size: 64px; font-weight: 200; letter-spacing: -0.03em; color: rgba(255,255,255,0.92); line-height: 1; margin-bottom: 14px; font-variant-numeric: tabular-nums; }
      .fp-bedside-date { text-align: center; font-size: 13px; color: rgba(255,255,255,0.58); margin-bottom: 18px; letter-spacing: 0.04em; text-transform: uppercase; }
    `;
    document.head.appendChild(style);
  }

  // --------------------------------------------------------------------------
  // 1. Custom Dark Prompt/Input Modal (replaces window.prompt across app)
  // --------------------------------------------------------------------------
  function promptModal(title, initialValue = "", placeholder = "") {
    ensureParityStyles();
    return new Promise((resolve) => {
      const layer = document.getElementById("modal-layer");
      if (!layer) {
        resolve(null);
        return;
      }

      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("keydown", onKey, true);
        layer.classList.add("hidden");
        layer.innerHTML = "";
        resolve(val);
      };

      const onKey = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          finish(null);
        }
      };

      layer.classList.remove("hidden");
      layer.innerHTML = `
        <div class="settings-modal parity-modal" style="width:390px;" id="parity-prompt-inner" role="dialog" aria-modal="true">
          <div class="settings-header">
            <h2>${esc(title || "Input")}</h2>
            <button id="parity-prompt-close" title="Close">✕</button>
          </div>
          <div class="settings-body">
            <input class="ms-input" id="parity-prompt-input" type="text" value="${esc(initialValue)}" placeholder="${esc(placeholder)}" autocomplete="off" />
            <div class="parity-actions">
              <button class="pill-action-btn secondary" id="parity-prompt-cancel">Cancel</button>
              <button class="pill-action-btn primary" id="parity-prompt-ok">OK</button>
            </div>
          </div>
        </div>
      `;

      const input = document.getElementById("parity-prompt-input");
      const okBtn = document.getElementById("parity-prompt-ok");
      const cancelBtn = document.getElementById("parity-prompt-cancel");
      const closeBtn = document.getElementById("parity-prompt-close");

      layer.onclick = (e) => {
        if (!e.target.closest("#parity-prompt-inner")) finish(null);
      };
      if (closeBtn) closeBtn.onclick = () => finish(null);
      if (cancelBtn) cancelBtn.onclick = () => finish(null);
      if (okBtn) okBtn.onclick = () => finish(input ? input.value : "");
      if (input) {
        input.onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            finish(input.value);
          }
        };
        setTimeout(() => {
          input.focus();
          input.select();
        }, 10);
      }
      window.addEventListener("keydown", onKey, true);
    });
  }

  // --------------------------------------------------------------------------
  // 2. Sleep Timer (presets + End of Track + live countdown + smooth fade-out)
  // --------------------------------------------------------------------------
  const sleepState = {
    mode: null, // null | "timed" | "end_of_track"
    endsAt: 0,
    intervalId: null,
    fadeIntervalId: null,
    ctx: null,
    listeners: new Set()
  };

  function notifySleepListeners() {
    const label = getSleepTimerLabel();
    document.querySelectorAll("[data-sleep-badge]").forEach((el) => {
      if (label) {
        el.textContent = `⏱ ${label}`;
        el.classList.remove("hidden");
      } else {
        el.textContent = "";
        el.classList.add("hidden");
      }
    });
    sleepState.listeners.forEach((fn) => {
      try {
        fn(getSleepTimerState());
      } catch (_) {}
    });
  }

  function getSleepTimerState() {
    if (!sleepState.mode) return { active: false, mode: null, remainingSec: 0, label: "" };
    if (sleepState.mode === "end_of_track") {
      return { active: true, mode: "end_of_track", remainingSec: 0, label: "End of track" };
    }
    const rem = Math.max(0, Math.ceil((sleepState.endsAt - Date.now()) / 1000));
    return { active: rem > 0, mode: "timed", remainingSec: rem, label: formatMmSs(rem) };
  }

  function getSleepTimerLabel() {
    return getSleepTimerState().label;
  }

  function cancelSleepTimer() {
    clearInterval(sleepState.intervalId);
    clearInterval(sleepState.fadeIntervalId);
    sleepState.intervalId = null;
    sleepState.fadeIntervalId = null;
    sleepState.mode = null;
    sleepState.endsAt = 0;
    notifySleepListeners();
  }

  function triggerSmoothSleepPause(ctx) {
    cancelSleepTimer();
    const audio = ctx?.audio;
    if (!audio || audio.paused) {
      ctx?.showError?.("Sleep timer finished");
      return;
    }
    const origVol = typeof ctx.getVolume === "function" ? ctx.getVolume() : audio.volume ?? 0.85;
    const origMuted = typeof ctx.isMuted === "function" ? ctx.isMuted() : false;
    const steps = 25;
    let step = 0;
    sleepState.fadeIntervalId = setInterval(() => {
      step++;
      const frac = Math.max(0, 1 - step / steps);
      try {
        audio.setVolume(origVol * frac, origMuted);
      } catch (_) {}
      if (step >= steps) {
        clearInterval(sleepState.fadeIntervalId);
        sleepState.fadeIntervalId = null;
        try {
          audio.pause();
          audio.setVolume(origVol, origMuted);
        } catch (_) {}
        ctx?.showError?.("Sleep timer finished — playback paused");
      }
    }, 100);
  }

  function startTimedSleep(minutes, ctx) {
    cancelSleepTimer();
    sleepState.mode = "timed";
    sleepState.endsAt = Date.now() + minutes * 60 * 1000;
    sleepState.ctx = ctx;
    sleepState.intervalId = setInterval(() => {
      if (Date.now() >= sleepState.endsAt) {
        triggerSmoothSleepPause(sleepState.ctx);
      } else {
        notifySleepListeners();
      }
    }, 1000);
    notifySleepListeners();
  }

  function startEndOfTrackSleep(ctx) {
    cancelSleepTimer();
    sleepState.mode = "end_of_track";
    sleepState.ctx = ctx;
    notifySleepListeners();
  }

  // Returns true if sleep timer consumed the track-end event (paused instead of advancing)
  function onTrackEndCheck(ctx) {
    if (sleepState.mode === "end_of_track") {
      cancelSleepTimer();
      try {
        ctx?.audio?.pause();
      } catch (_) {}
      ctx?.showError?.("Sleep timer: stopped at end of track");
      return true;
    }
    return false;
  }

  function openSleepTimerModal(ctx) {
    ensureParityStyles();
    const layer = document.getElementById("modal-layer");
    if (!layer) return;

    const presets = [5, 10, 15, 30, 45, 60];
    const st = getSleepTimerState();

    layer.classList.remove("hidden");
    layer.innerHTML = `
      <div class="settings-modal parity-modal" style="width:400px;" id="parity-sleep-inner" role="dialog" aria-modal="true">
        <div class="settings-header">
          <h2>Sleep Timer</h2>
          <button id="parity-sleep-close">✕</button>
        </div>
        <div class="settings-body">
          ${
            st.active
              ? `<div class="parity-prose" style="display:flex;align-items:center;justify-content:space-between;">
                   <span>Active: <strong id="parity-sleep-live">${esc(st.label)}</strong></span>
                   <button class="ms-mini-btn danger" id="parity-sleep-cancel">Cancel timer</button>
                 </div>`
              : `<div class="ms-row-desc">Pause playback smoothly after a set duration or when the current track ends.</div>`
          }
          <div class="parity-grid-presets">
            ${presets.map((m) => `<button class="parity-preset-btn" data-sleep-min="${m}">${m} min</button>`).join("")}
          </div>
          <button class="parity-preset-btn ${st.mode === "end_of_track" ? "active" : ""}" id="parity-sleep-eot" style="width:100%;">End of current track</button>
        </div>
      </div>
    `;

    const close = () => {
      sleepState.listeners.delete(onTick);
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };
    const onTick = (next) => {
      const el = document.getElementById("parity-sleep-live");
      if (el) el.textContent = next.active ? next.label : "Off";
    };
    sleepState.listeners.add(onTick);

    layer.onclick = (e) => {
      if (!e.target.closest("#parity-sleep-inner")) close();
    };
    document.getElementById("parity-sleep-close").onclick = close;
    const cancelBtn = document.getElementById("parity-sleep-cancel");
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        cancelSleepTimer();
        close();
      };
    }
    layer.querySelectorAll("[data-sleep-min]").forEach((btn) => {
      btn.onclick = () => {
        const mins = Number(btn.dataset.sleepMin);
        startTimedSleep(mins, ctx);
        ctx?.showError?.(`Sleep timer set for ${mins} min`);
        close();
      };
    });
    document.getElementById("parity-sleep-eot").onclick = () => {
      startEndOfTrackSleep(ctx);
      ctx?.showError?.("Sleep timer set for end of track");
      close();
    };
  }

  // --------------------------------------------------------------------------
  // 3. About Song Sheet (Musixmatch / Genius / Wikipedia)
  // --------------------------------------------------------------------------
  function openAboutSongModal(song, ctx) {
    if (!song) return;
    ensureParityStyles();
    const layer = document.getElementById("modal-layer");
    if (!layer) return;

    const providers = [
      { id: "auto", label: "Auto" },
      { id: "musixmatch", label: "Musixmatch" },
      { id: "genius", label: "Genius" },
      { id: "wikipedia", label: "Wikipedia" }
    ];
    let selected = "auto";
    let requestSeq = 0;

    const close = () => {
      requestSeq++;
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };

    const renderShell = (loading, info, errText) => {
      const thumb = coverUrlOf(song);
      const artUrl = thumb && ctx?.proxyImg ? ctx.proxyImg(thumb) : thumb;
      const writers = Array.isArray(info?.writers) ? info.writers.join(", ") : info?.writers || "";
      const producers = Array.isArray(info?.producers) ? info.producers.join(", ") : info?.producers || "";
      const genres = Array.isArray(info?.genres) ? info.genres.join(", ") : info?.genres || "";
      const label = info?.label || info?.recordLabel || "";
      const releaseDate = info?.releaseDate || info?.release_date || "";
      const summary = info?.summary || info?.description || "";
      const meaning = info?.meaning || info?.about || "";
      const sourceName = info?.provider || info?.source || "";

      const credits = [
        ["Release Date", releaseDate],
        ["Label", label],
        ["Genres", genres],
        ["Writers", writers],
        ["Producers", producers]
      ].filter(([, v]) => v);

      layer.innerHTML = `
        <div class="settings-modal parity-modal wide" id="parity-about-inner" role="dialog" aria-modal="true">
          <div class="settings-header">
            <h2>About Song</h2>
            <button id="parity-about-close">✕</button>
          </div>
          <div class="settings-body">
            <div style="display:flex;align-items:center;gap:12px;">
              ${artUrl ? `<img src="${esc(artUrl)}" alt="" style="width:54px;height:54px;border-radius:10px;object-fit:cover;flex-shrink:0;" />` : ""}
              <div style="min-width:0;flex:1;">
                <div style="font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(song.title)}</div>
                <div style="font-size:12.5px;color:rgba(255,255,255,0.65);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(artistText(song))}${albumText(song) ? ` · ${esc(albumText(song))}` : ""}</div>
              </div>
            </div>

            <div class="ms-chip-scroll" style="margin:2px 0;">
              ${providers
                .map((p) => `<button class="ms-chip ${selected === p.id ? "active" : ""}" data-about-prov="${esc(p.id)}">${esc(p.label)}</button>`)
                .join("")}
            </div>

            ${
              loading
                ? `<div class="parity-prose" style="text-align:center;opacity:0.7;">Fetching song credits & info...</div>`
                : errText
                ? `<div class="parity-prose" style="color:#ff9e9e;">${esc(errText)}</div>`
                : `
                  ${
                    credits.length
                      ? `<div class="parity-credit-grid">
                           ${credits
                             .map(
                               ([k, v]) => `
                             <div class="parity-credit-box">
                               <div class="parity-credit-k">${esc(k)}</div>
                               <div class="parity-credit-v">${esc(v)}</div>
                             </div>`
                             )
                             .join("")}
                         </div>`
                      : ""
                  }
                  ${
                    summary
                      ? `<div class="parity-field"><div class="parity-label">Summary</div><div class="parity-prose">${esc(summary)}</div></div>`
                      : ""
                  }
                  ${
                    meaning && meaning !== summary
                      ? `<div class="parity-field"><div class="parity-label">Meaning & Background</div><div class="parity-prose">${esc(meaning)}</div></div>`
                      : ""
                  }
                  ${
                    !credits.length && !summary && !meaning
                      ? `<div class="parity-prose" style="text-align:center;opacity:0.7;">No info found from this provider. Try switching provider above.</div>`
                      : ""
                  }
                  ${
                    sourceName
                      ? `<div style="font-size:11px;color:rgba(255,255,255,0.48);text-align:right;">Source: ${esc(sourceName)}</div>`
                      : ""
                  }
                `
            }
          </div>
        </div>
      `;

      layer.onclick = (e) => {
        if (!e.target.closest("#parity-about-inner")) close();
      };
      document.getElementById("parity-about-close").onclick = close;
      layer.querySelectorAll("[data-about-prov]").forEach((btn) => {
        btn.onclick = () => {
          selected = btn.dataset.aboutProv;
          loadInfo();
        };
      });
    };

    const loadInfo = async () => {
      const seq = ++requestSeq;
      renderShell(true, null, "");
      try {
        const res = await ctx.invoke("meta_about_song", {
          title: song.title || "",
          artist: artistText(song),
          album: albumText(song),
          duration: Math.round(song.duration || 0),
          preferred: selected === "auto" ? null : selected
        });
        if (seq !== requestSeq) return;
        renderShell(false, res || {}, "");
      } catch (e) {
        if (seq !== requestSeq) return;
        renderShell(false, null, `Could not fetch song info: ${e}`);
      }
    };

    layer.classList.remove("hidden");
    loadInfo();
  }

  // --------------------------------------------------------------------------
  // 4. Song Metadata & Cover Editor
  // --------------------------------------------------------------------------
  function openSongEditModal(song, ctx) {
    if (!song) return;
    ensureParityStyles();
    const layer = document.getElementById("modal-layer");
    if (!layer) return;

    const close = () => {
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };

    const curCover = coverUrlOf(song);
    layer.classList.remove("hidden");
    layer.innerHTML = `
      <div class="settings-modal parity-modal" id="parity-edit-inner" role="dialog" aria-modal="true">
        <div class="settings-header">
          <h2>Edit Song Metadata</h2>
          <button id="parity-edit-close">✕</button>
        </div>
        <div class="settings-body">
          <div style="display:flex;align-items:center;gap:12px;">
            <img id="parity-edit-preview" src="${esc(curCover && ctx?.proxyImg ? ctx.proxyImg(curCover) : curCover)}" alt="" style="width:60px;height:60px;border-radius:10px;object-fit:cover;background:rgba(255,255,255,0.06);" />
            <div style="font-size:12px;color:rgba(255,255,255,0.62);">Custom edits are stored locally and override the displayed track info and artwork.</div>
          </div>
          <div class="parity-field">
            <label class="parity-label" for="pe-title">Title</label>
            <input class="ms-input" id="pe-title" type="text" value="${esc(song.title || "")}" />
          </div>
          <div class="parity-field">
            <label class="parity-label" for="pe-artist">Artist</label>
            <input class="ms-input" id="pe-artist" type="text" value="${esc(artistText(song))}" />
          </div>
          <div class="parity-field">
            <label class="parity-label" for="pe-album">Album</label>
            <input class="ms-input" id="pe-album" type="text" value="${esc(albumText(song))}" />
          </div>
          <div class="parity-field">
            <label class="parity-label" for="pe-cover">Cover URL</label>
            <input class="ms-input" id="pe-cover" type="text" value="${esc(curCover)}" placeholder="https://..." />
          </div>
          <div class="parity-actions" style="justify-content:space-between;">
            <button class="ms-mini-btn danger" id="pe-reset">Reset to Original</button>
            <div style="display:flex;gap:8px;">
              <button class="pill-action-btn secondary" id="pe-cancel">Cancel</button>
              <button class="pill-action-btn primary" id="pe-save">Save Changes</button>
            </div>
          </div>
        </div>
      </div>
    `;

    layer.onclick = (e) => {
      if (!e.target.closest("#parity-edit-inner")) close();
    };
    document.getElementById("parity-edit-close").onclick = close;
    document.getElementById("pe-cancel").onclick = close;

    const coverInp = document.getElementById("pe-cover");
    const preview = document.getElementById("parity-edit-preview");
    if (coverInp && preview) {
      coverInp.oninput = () => {
        const u = coverInp.value.trim();
        preview.src = u && ctx?.proxyImg ? ctx.proxyImg(u) : u;
      };
    }

    document.getElementById("pe-save").onclick = async () => {
      const title = document.getElementById("pe-title").value.trim();
      const artist = document.getElementById("pe-artist").value.trim();
      const album = document.getElementById("pe-album").value.trim();
      const coverUrl = document.getElementById("pe-cover").value.trim();
      const edit = {
        title: title || null,
        artist: artist || null,
        album: album || null,
        coverUrl: coverUrl || null,
        thumbnail: coverUrl || null
      };
      try {
        await ctx.invoke("lib_set_song_edit", { songId: song.id, edit });
        ctx.onSongEdited?.(song, edit);
        close();
      } catch (e) {
        ctx.showError?.(`Could not save edit: ${e}`);
      }
    };

    document.getElementById("pe-reset").onclick = async () => {
      try {
        await ctx.invoke("lib_remove_song_edit", { songId: song.id });
        ctx.onSongEdited?.(song, null);
        close();
      } catch (e) {
        ctx.showError?.(`Could not reset edit: ${e}`);
      }
    };
  }

  // --------------------------------------------------------------------------
  // 5. Lyrics Tools (Offset, Romanize, Translate, Manual LRC Editor)
  // --------------------------------------------------------------------------
  const lyricsOffsetCache = new Map();

  function getLyricsOffsetMs(songId, settings) {
    if (!songId) return 0;
    if (lyricsOffsetCache.has(songId)) return lyricsOffsetCache.get(songId);
    const saved = settings?.prefs?.lyricsOffsets?.[songId];
    return typeof saved === "number" && isFinite(saved) ? saved : 0;
  }

  async function setLyricsOffsetMs(songId, offsetMs, ctx) {
    if (!songId) return 0;
    const clamped = Math.max(-5000, Math.min(5000, Math.round(offsetMs)));
    lyricsOffsetCache.set(songId, clamped);
    const settings = ctx?.getSettings?.();
    if (settings) {
      settings.prefs = settings.prefs || {};
      settings.prefs.lyricsOffsets = settings.prefs.lyricsOffsets || {};
      settings.prefs.lyricsOffsets[songId] = clamped;
    }
    try {
      await ctx?.invoke?.("lib_set_lyrics_offset", { songId, offsetMs: clamped });
    } catch (_) {}
    return clamped;
  }

  async function romanizeLyrics(lyrics, ctx) {
    if (!lyrics?.lines?.length) return lyrics;
    const rawLines = lyrics.lines.map((l) => l.text || "");
    const rom = await ctx.invoke("lyrics_romanize", { lines: rawLines });
    if (Array.isArray(rom)) {
      lyrics.lines.forEach((line, i) => {
        if (rom[i] && rom[i] !== line.text) {
          line._romanized = rom[i];
        }
      });
    }
    return lyrics;
  }

  async function translateLyrics(lyrics, prefs, ctx) {
    if (!lyrics?.lines?.length) return lyrics;
    const tr = prefs?.nowPlaying?.translation || {};
    const rawLines = lyrics.lines.map((l) => l.text || "");
    const translated = await ctx.invoke("lyrics_translate", {
      lines: rawLines,
      targetLang: tr.targetLang || "en",
      provider: tr.provider || "google",
      apiKey: tr.apiKey || null,
      model: tr.model || null
    });
    if (Array.isArray(translated)) {
      lyrics.lines.forEach((line, i) => {
        if (translated[i]) {
          line.subLine = translated[i];
        }
      });
    }
    return lyrics;
  }

  function openManualLyricsModal(song, currentLyrics, ctx) {
    if (!song) return;
    ensureParityStyles();
    const layer = document.getElementById("modal-layer");
    if (!layer) return;

    const initialText = currentLyrics?.lines?.length
      ? currentLyrics.lines
          .map((l) => (currentLyrics.isSynced ? `${formatLrcTimestamp(l.time)} ${l.text || ""}` : l.text || ""))
          .join("\n")
      : "";

    const close = () => {
      layer.classList.add("hidden");
      layer.innerHTML = "";
    };

    layer.classList.remove("hidden");
    layer.innerHTML = `
      <div class="settings-modal parity-modal wide" id="parity-lyr-edit-inner" role="dialog" aria-modal="true">
        <div class="settings-header">
          <h2>Edit Lyrics</h2>
          <button id="parity-lyr-edit-close">✕</button>
        </div>
        <div class="settings-body">
          <div class="ms-row-desc">Supports synced LRC timestamps like <code>[00:12.50] Line text</code> or plain lyrics.</div>
          <textarea class="parity-textarea" id="parity-lyr-textarea" placeholder="[00:00.00] Paste or edit lyrics here...">${esc(initialText)}</textarea>
          <div class="parity-actions">
            <button class="pill-action-btn secondary" id="parity-lyr-cancel">Cancel</button>
            <button class="pill-action-btn primary" id="parity-lyr-save">Save Lyrics</button>
          </div>
        </div>
      </div>
    `;

    layer.onclick = (e) => {
      if (!e.target.closest("#parity-lyr-edit-inner")) close();
    };
    document.getElementById("parity-lyr-edit-close").onclick = close;
    document.getElementById("parity-lyr-cancel").onclick = close;
    document.getElementById("parity-lyr-save").onclick = async () => {
      const text = document.getElementById("parity-lyr-textarea").value;
      const parsed = parseLrcText(text);
      try {
        await ctx.invoke("lyrics_choose", { videoId: song.id, lyrics: parsed });
        ctx.onLyricsUpdated?.(parsed);
        close();
      } catch (e) {
        ctx.showError?.(`Could not save lyrics: ${e}`);
      }
    };
  }

  // --------------------------------------------------------------------------
  // 6. Canvas Video Layer (Tidal / Apple Music animated covers)
  // --------------------------------------------------------------------------
  const canvasCache = new Map();

  async function fetchAndAttachCanvas(song, container, prefs, invoke) {
    if (!song || !container || !invoke) return;
    ensureParityStyles();
    const np = prefs?.nowPlaying || {};
    if (!np.canvasEnabled) {
      container.querySelector(".fp-canvas-video")?.remove();
      return;
    }

    const sourcePref = np.canvasSource || "auto";
    const cacheKey = `${song.id}::${sourcePref}`;
    let result = canvasCache.get(cacheKey);

    if (result === undefined) {
      try {
        result = await invoke("meta_find_canvas", {
          title: song.title || "",
          artist: artistText(song),
          album: albumText(song),
          duration: Math.round(song.duration || 0),
          preferred: sourcePref === "auto" ? null : sourcePref
        });
      } catch (_) {
        result = null;
      }
      canvasCache.set(cacheKey, result || null);
    }

    const url = result?.url || result?.videoUrl || result?.canvasUrl || "";
    if (!url || !container.isConnected) return;
    if (container.dataset.canvasSongId && container.dataset.canvasSongId !== song.id) return;

    let vid = container.querySelector(".fp-canvas-video");
    if (vid && vid.src === url) return;
    if (vid) vid.remove();

    vid = document.createElement("video");
    vid.className = "fp-canvas-video";
    vid.src = url;
    vid.autoplay = true;
    vid.loop = true;
    vid.muted = true;
    vid.playsInline = true;
    vid.onerror = () => vid.remove();
    container.appendChild(vid);
    vid.play().catch(() => {});
  }

  // --------------------------------------------------------------------------
  // 7. Full Player Style Switcher (flagship, turntable, poster, timeline, bedside)
  // --------------------------------------------------------------------------
  let bedsideClockTimer = null;

  function stopBedsideClock() {
    if (bedsideClockTimer) {
      clearInterval(bedsideClockTimer);
      bedsideClockTimer = null;
    }
  }

  function applyFullPlayerStyle(fpEl, styleId) {
    if (!fpEl) return;
    ensureParityStyles();
    const valid = PLAYER_STYLES.some((s) => s.id === styleId) ? styleId : "flagship";

    for (const s of PLAYER_STYLES) {
      fpEl.classList.toggle(`fp-style-${s.id}`, s.id === valid);
    }

    // Tonearm for turntable
    const deck = fpEl.querySelector(".fp-cover-deck");
    fpEl.querySelector(".fp-tonearm")?.remove();
    if (valid === "turntable" && deck && deck.parentElement) {
      const arm = document.createElement("div");
      arm.className = "fp-tonearm";
      deck.insertAdjacentElement("afterend", arm);
    }

    // Bedside live clock
    stopBedsideClock();
    fpEl.querySelector(".fp-bedside-wrap")?.remove();
    if (valid === "bedside") {
      const leftCol = fpEl.querySelector(".fp-left-column");
      if (leftCol) {
        const wrap = document.createElement("div");
        wrap.className = "fp-bedside-wrap";
        wrap.innerHTML = `<div class="fp-bedside-clock" id="fp-bedside-clock"></div><div class="fp-bedside-date" id="fp-bedside-date"></div>`;
        leftCol.prepend(wrap);
        const updateClock = () => {
          const clk = document.getElementById("fp-bedside-clock");
          const dt = document.getElementById("fp-bedside-date");
          if (!clk || !clk.isConnected) {
            stopBedsideClock();
            return;
          }
          const now = new Date();
          clk.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          if (dt) {
            dt.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
          }
        };
        updateClock();
        bedsideClockTimer = setInterval(updateClock, 1000);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8. Auto-Scrobbler & Discord Rich Presence Hooks
  // --------------------------------------------------------------------------
  const playbackTracker = {
    songId: null,
    startTs: 0,
    thresholdSec: 240,
    scrobbled: false,
    accumulatedSec: 0,
    lastTickMs: 0,
    lastDiscordKey: "",
    lastDiscordPos: 0
  };

  function getScrobbleCfg(prefs) {
    const sc = prefs?.integrations?.scrobble;
    if (!sc || !sc.enabled) return null;
    if (sc.service === "listenbrainz" && !sc.token) return null;
    if (sc.service !== "listenbrainz" && (!sc.sessionKey || !sc.apiKey)) return null;
    return sc;
  }

  function getDiscordCfg(prefs) {
    const dc = prefs?.integrations?.discord;
    if (!dc || !dc.enabled) return null;
    return dc;
  }

  function onTrackStart(song, prefs, invoke) {
    if (!song || !invoke) return;
    const nowSec = Math.floor(Date.now() / 1000);
    const dur = Math.max(0, Math.round(song.duration || 0));

    playbackTracker.songId = song.id;
    playbackTracker.startTs = nowSec;
    playbackTracker.thresholdSec = dur > 0 ? Math.min(dur / 2, 240) : 120;
    playbackTracker.scrobbled = false;
    playbackTracker.accumulatedSec = 0;
    playbackTracker.lastTickMs = performance.now();
    playbackTracker.lastDiscordKey = "";
    playbackTracker.lastDiscordPos = 0;

    const sc = getScrobbleCfg(prefs);
    if (sc) {
      invoke("scrobble_now_playing", {
        service: sc.service || "lastfm",
        apiKey: sc.apiKey || "",
        apiSecret: sc.apiSecret || "",
        sessionKey: sc.sessionKey || "",
        token: sc.token || "",
        title: song.title || "",
        artist: artistText(song),
        album: albumText(song),
        duration: dur
      }).catch(() => {});
    }

    const dc = getDiscordCfg(prefs);
    if (dc) {
      const startTs = nowSec;
      const endTs = dur > 0 ? startTs + dur : null;
      playbackTracker.lastDiscordKey = `${song.id}:1`;
      invoke("discord_update", {
        clientId: dc.clientId || null,
        title: song.title || "",
        artist: artistText(song),
        album: albumText(song),
        coverUrl: coverUrlOf(song) || null,
        isPlaying: true,
        startTs,
        endTs
      }).catch(() => {});
    }
  }

  function onPlaybackState(song, isPlaying, pos, dur, prefs, invoke) {
    if (!invoke) return;
    const dc = getDiscordCfg(prefs);

    if (!song) {
      if (playbackTracker.lastDiscordKey) {
        playbackTracker.lastDiscordKey = "";
        invoke("discord_clear").catch(() => {});
      }
      return;
    }

    const nowMs = performance.now();
    if (playbackTracker.songId !== song.id) {
      playbackTracker.songId = song.id;
      playbackTracker.startTs = Math.floor(Date.now() / 1000);
      playbackTracker.thresholdSec = dur > 0 ? Math.min(dur / 2, 240) : 120;
      playbackTracker.scrobbled = false;
      playbackTracker.accumulatedSec = 0;
      playbackTracker.lastTickMs = nowMs;
    }

    if (isPlaying && playbackTracker.lastTickMs) {
      const dt = (nowMs - playbackTracker.lastTickMs) / 1000;
      if (dt > 0 && dt < 5) playbackTracker.accumulatedSec += dt;
    }
    playbackTracker.lastTickMs = nowMs;

    // Scrobble once per play when threshold reached
    const sc = getScrobbleCfg(prefs);
    if (
      sc &&
      !playbackTracker.scrobbled &&
      (dur === 0 || dur >= 30) &&
      (pos >= playbackTracker.thresholdSec || playbackTracker.accumulatedSec >= playbackTracker.thresholdSec)
    ) {
      playbackTracker.scrobbled = true;
      invoke("scrobble_track", {
        service: sc.service || "lastfm",
        apiKey: sc.apiKey || "",
        apiSecret: sc.apiSecret || "",
        sessionKey: sc.sessionKey || "",
        token: sc.token || "",
        title: song.title || "",
        artist: artistText(song),
        album: albumText(song),
        duration: Math.round(dur || song.duration || 0),
        timestamp: playbackTracker.startTs
      }).catch(() => {});
    }

    // Discord RPC update on state change or seek jump
    if (dc) {
      const stateKey = `${song.id}:${isPlaying ? 1 : 0}`;
      const jumped = Math.abs((pos || 0) - playbackTracker.lastDiscordPos) > 3.5;
      if (stateKey !== playbackTracker.lastDiscordKey || (isPlaying && jumped)) {
        playbackTracker.lastDiscordKey = stateKey;
        const nowSec = Math.floor(Date.now() / 1000);
        const startTs = isPlaying ? Math.max(0, nowSec - Math.floor(pos || 0)) : null;
        const endTs = isPlaying && dur > 0 ? startTs + Math.floor(dur) : null;
        invoke("discord_update", {
          clientId: dc.clientId || null,
          title: song.title || "",
          artist: artistText(song),
          album: albumText(song),
          coverUrl: coverUrlOf(song) || null,
          isPlaying: !!isPlaying,
          startTs,
          endTs
        }).catch(() => {});
      }
      playbackTracker.lastDiscordPos = pos || 0;
    } else if (playbackTracker.lastDiscordKey) {
      playbackTracker.lastDiscordKey = "";
      invoke("discord_clear").catch(() => {});
    }
  }

  // --------------------------------------------------------------------------
  // 9. Multi-Profile Switcher
  // --------------------------------------------------------------------------
  function ensureProfiles(prefs) {
    if (!prefs.profiles || !Array.isArray(prefs.profiles.list) || !prefs.profiles.list.length) {
      prefs.profiles = {
        activeId: "default",
        list: [{ id: "default", name: "Default", accent: "#ffffff", playerStyle: "flagship" }]
      };
    }
    return prefs.profiles;
  }

  function applyProfileAccent(prefs) {
    const profs = ensureProfiles(prefs);
    const active = profs.list.find((p) => p.id === profs.activeId) || profs.list[0];
    if (active?.accent && active.accent !== "#ffffff") {
      document.documentElement.style.setProperty("--accent", active.accent);
    } else {
      document.documentElement.style.removeProperty("--accent");
    }
    return active;
  }

  function switchProfile(profileId, settings, ctx) {
    const prefs = settings.prefs || {};
    const profs = ensureProfiles(prefs);
    const target = profs.list.find((p) => p.id === profileId);
    if (!target) return null;
    profs.activeId = target.id;
    settings.profileName = target.name;
    prefs.nowPlaying = prefs.nowPlaying || {};
    if (target.playerStyle) prefs.nowPlaying.playerStyle = target.playerStyle;
    applyProfileAccent(prefs);
    ctx?.applyAllEffects?.();
    return target;
  }

  // --------------------------------------------------------------------------
  // Export
  // --------------------------------------------------------------------------
  window.MochyParity = {
    PLAYER_STYLES,
    promptModal,
    openSleepTimerModal,
    getSleepTimerState,
    getSleepTimerLabel,
    cancelSleepTimer,
    onTrackEndCheck,
    openAboutSongModal,
    openSongEditModal,
    getLyricsOffsetMs,
    setLyricsOffsetMs,
    romanizeLyrics,
    translateLyrics,
    openManualLyricsModal,
    fetchAndAttachCanvas,
    applyFullPlayerStyle,
    stopBedsideClock,
    onTrackStart,
    onPlaybackState,
    ensureProfiles,
    applyProfileAccent,
    switchProfile
  };
})();
