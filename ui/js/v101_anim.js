/* ==========================================================================
   Mochy Desktop v1.0.1 — Shaders, Physics, Lyrics Polish, Crossfade Visualizer,
   Transport/Toast/Full-Player/Hero FX & Animated Onboarding + 7-Layer Girl Rig
   Self-contained progressive enhancement module (window.MochyV101Anim)
   ========================================================================== */

(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const PI = Math.PI;

  // --------------------------------------------------------------------------
  // Helpers & Preferences
  // --------------------------------------------------------------------------
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function smoothstep(edge0, edge1, x) {
    if (arguments.length === 1) {
      const t = clamp01(edge0);
      return t * t * (3 - 2 * t);
    }
    const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function animationsEnabled() {
    try {
      if (document.querySelector(".app-root.no-anim")) return false;
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      if (window.MochyAppSettings && window.MochyAppSettings.animations === false) return false;
    } catch (_) {}
    return true;
  }

  function animatedBackgroundsEnabled() {
    if (!animationsEnabled()) return false;
    try {
      if (window.MochyAppSettings && window.MochyAppSettings.animatedBackgrounds === false) return false;
      if (window.MochyAppSettings && window.MochyAppSettings.animated_backgrounds === false) return false;
      const saved = localStorage.getItem("mochy.animated_backgrounds");
      if (saved === "false" || saved === "0") return false;
    } catch (_) {}
    return true;
  }

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==========================================================================
  // 1. Exact Curves & Physics Primitives (ported from native/src/ui/anim.rs)
  // ==========================================================================

  function cubicBezier(x1, y1, x2, y2, x) {
    const cx = clamp01(x);
    if (cx <= 0) return 0;
    if (cx >= 1) return 1;
    const bez = (a, b, t) => {
      const u = 1 - t;
      return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
    };
    const slope = (a, b, t) => {
      const u = 1 - t;
      return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
    };
    let t = cx;
    for (let i = 0; i < 8; i++) {
      const err = bez(x1, x2, t) - cx;
      const d = slope(x1, x2, t);
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break;
      t = clamp01(t - err / d);
    }
    return bez(y1, y2, t);
  }

  const Curve = {
    Ios: (t) => cubicBezier(0.32, 0.72, 0.0, 1.0, t),
    Ease: (t) => cubicBezier(0.25, 0.1, 0.25, 1.0, t),
    Linear: (t) => clamp01(t),
    FastOutSlowIn: (t) => cubicBezier(0.4, 0.0, 0.2, 1.0, t),
    Recenter: (t) => cubicBezier(0.42, 0.0, 0.16, 1.0, t),
    at(name, t) {
      const fn = Curve[name];
      return typeof fn === "function" ? fn(t) : clamp01(t);
    },
    POINTS: {
      Ios: [0.32, 0.72, 0, 1],
      Ease: [0.25, 0.1, 0.25, 1],
      FastOutSlowIn: [0.4, 0, 0.2, 1],
      Recenter: [0.42, 0, 0.16, 1]
    }
  };

  // Exact analytical critically damped spring step (returns iterable { x, v })
  function dampedStep(x, v, target, tau, dt) {
    if (tau <= 0 || dt <= 0) {
      return {
        x: target,
        v: 0,
        [Symbol.iterator]: function* () {
          yield this.x;
          yield this.v;
        }
      };
    }
    const omega = 1.0 / tau;
    const e = Math.exp(-omega * dt);
    const diff = x - target;
    const tmp = (v + omega * diff) * dt;
    const next = target + (diff + tmp) * e;
    const nextV = (v - omega * tmp) * e;
    return {
      x: next,
      v: nextV,
      [Symbol.iterator]: function* () {
        yield this.x;
        yield this.v;
      }
    };
  }

  // Mass-1 damped spring sub-stepped at 1/240s (matches native/src/ui/anim.rs)
  class Spring {
    constructor(x = 0, v = 0) {
      this.x = x;
      this.v = v;
    }

    static at(x) {
      return new Spring(x, 0);
    }

    step(target, stiffness, ratio, dt) {
      const damping = 2.0 * ratio * Math.sqrt(stiffness);
      let left = Math.min(Math.max(dt, 0), 0.05);
      const subStep = 1.0 / 240.0;
      while (left > 0) {
        const h = Math.min(left, subStep);
        this.v += (-stiffness * (this.x - target) - damping * this.v) * h;
        this.x += this.v * h;
        left -= h;
      }
      if (this.settled(target)) {
        this.x = target;
        this.v = 0;
      }
      return this.x;
    }

    settled(target) {
      return Math.abs(this.x - target) < 0.0008 && Math.abs(this.v) < 0.01;
    }
  }

  // Retargetable tween registry (Anims equivalent)
  class TweenMap {
    constructor() {
      this._map = new Map();
    }
    get(id, target, duration, curve, now) {
      let tw = this._map.get(id);
      if (!tw) {
        tw = { from: target, to: target, start: now, duration, curve, seen: true };
        this._map.set(id, tw);
      }
      const evalTween = (tObj, tNow) => {
        if (tObj.duration <= 0) return tObj.to;
        const u = (tNow - tObj.start) / tObj.duration;
        const fn = typeof tObj.curve === "function" ? tObj.curve : Curve[tObj.curve] || Curve.Ios;
        return tObj.from + (tObj.to - tObj.from) * fn(u);
      };
      if (tw.to !== target) {
        const cur = evalTween(tw, now);
        tw.from = cur;
        tw.to = target;
        tw.start = now;
        tw.duration = duration;
        tw.curve = curve;
      }
      tw.seen = true;
      return { value: evalTween(tw, now), moving: now < tw.start + tw.duration };
    }
    endFrame() {
      for (const [k, tw] of this._map.entries()) {
        if (!tw.seen) this._map.delete(k);
        else tw.seen = false;
      }
    }
  }

  // ==========================================================================
  // 2. WebGL2 Shaders (Faithful GLSL ES 3.00 translations of v1.0.1 AGSL)
  // ==========================================================================

  const FULLSCREEN_VS_300 = `#version 300 es
in vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  function compileProgram300(gl, vsSrc, fsSrc) {
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("[v101_anim] WebGL2 shader compile error:", gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("[v101_anim] WebGL2 program link error:", gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function setupQuad300(gl, prog) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    return { vao, buf };
  }

  // --------------------------------------------------------------------------
  // 2A. AmbientWash — faithful GLSL ES 3.00 port of ambient.agsl (4x4 RBF @ 0.25x)
  // --------------------------------------------------------------------------
  const AMBIENT_WASH_FS = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec4 u_grid[16];
out vec4 fragColor;

const float TAU = 6.2831853;

void main() {
  vec2 fragCoord = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
  vec2 uv = fragCoord / max(u_resolution, vec2(1.0));
  float t = u_time * TAU / 100.0;

  vec2 c = uv - 0.5;
  c.x *= u_resolution.x / max(u_resolution.y, 1.0);
  float a = 0.32 * sin(t) + 0.12 * sin(t * 3.0 + 1.1);
  float s = 1.0 + 0.07 * sin(t * 2.0 + 0.6);
  c = vec2(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a)) / s;

  c += 0.06 * vec2(sin(c.y * 4.5 + t * 2.0), cos(c.x * 4.0 - t * 3.0));
  c += 0.035 * vec2(sin((c.x + c.y) * 7.0 - t * 4.0), cos((c.x - c.y) * 6.0 + t * 5.0));

  vec2 g = (c + 0.5) * 4.0 - 0.5;
  vec3 col = vec3(0.0);
  float sum = 0.0001;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float row = floor(fi / 4.0);
    vec2 d = g - vec2(fi - row * 4.0, row);
    float w = exp(-dot(d, d) * 1.25);
    col += u_grid[i].rgb * w;
    sum += w;
  }
  col /= sum;

  col *= 1.0 - 0.16 * smoothstep(0.6, 1.0, uv.y);
  float grain = fract(sin(dot(fragCoord, vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) / 255.0;
  fragColor = vec4(col, 1.0);
}`;

  // Exact resting plum/rose palette from native/src/pages/home.rs
  const RESTING_GRID_4 = [
    [0.18, 0.08, 0.22],
    [0.32, 0.1, 0.2],
    [0.12, 0.06, 0.16],
    [0.24, 0.12, 0.1]
  ];

  function buildRestingGrid16() {
    const out = new Float32Array(16 * 4);
    for (let i = 0; i < 16; i++) {
      const c = RESTING_GRID_4[i % 4];
      out[i * 4] = c[0];
      out[i * 4 + 1] = c[1];
      out[i * 4 + 2] = c[2];
      out[i * 4 + 3] = 1.0;
    }
    return out;
  }

  class AmbientWash {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.scale = opts.scale || 0.25;
      this.animated = opts.animated !== undefined ? !!opts.animated : animatedBackgroundsEnabled();
      this.gl = null;
      this.prog = null;
      this.quad = null;
      this.u = null;
      this.currentGrid = buildRestingGrid16();
      this.targetGrid = new Float32Array(this.currentGrid);
      this.started = performance.now();
      this.lastFrame = 0;
      this.raf = 0;
      this.disposed = false;

      this._onLost = (e) => {
        e.preventDefault();
        this.gl = null;
      };
      this._onRestored = () => {
        if (this.disposed) return;
        this._initGL();
        this.render(performance.now(), true);
      };
      canvas.addEventListener("webglcontextlost", this._onLost);
      canvas.addEventListener("webglcontextrestored", this._onRestored);

      this._initGL();
    }

    _initGL() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power"
      });
      if (!gl) {
        this.gl = null;
        return false;
      }
      const prog = compileProgram300(gl, FULLSCREEN_VS_300, AMBIENT_WASH_FS);
      if (!prog) {
        this.gl = null;
        return false;
      }
      this.gl = gl;
      this.prog = prog;
      gl.useProgram(prog);
      this.quad = setupQuad300(gl, prog);
      this.u = {
        resolution: gl.getUniformLocation(prog, "u_resolution"),
        time: gl.getUniformLocation(prog, "u_time"),
        grid: gl.getUniformLocation(prog, "u_grid")
      };
      return true;
    }

    setGrid(grid) {
      if (!grid) return;
      if (grid.length === 64) {
        this.targetGrid.set(grid);
        return;
      }
      if (Array.isArray(grid) && grid.length >= 4) {
        for (let i = 0; i < 16; i++) {
          const c = grid[i % grid.length];
          this.targetGrid[i * 4] = c[0] ?? 0.18;
          this.targetGrid[i * 4 + 1] = c[1] ?? 0.08;
          this.targetGrid[i * 4 + 2] = c[2] ?? 0.22;
          this.targetGrid[i * 4 + 3] = 1.0;
        }
      }
    }

    setAnimated(v) {
      this.animated = !!v;
    }

    render(now = performance.now(), force = false) {
      const gl = this.gl;
      if (!gl || this.disposed) return;
      if (!force && (document.hidden || now - this.lastFrame < 32)) return;
      const dt = Math.min(200, now - (this.lastFrame || now));
      this.lastFrame = now;

      const w = Math.max(1, Math.round((this.canvas.clientWidth || 320) * this.scale));
      const h = Math.max(1, Math.round((this.canvas.clientHeight || 180) * this.scale));
      const resized = this.canvas.width !== w || this.canvas.height !== h;
      if (resized) {
        this.canvas.width = w;
        this.canvas.height = h;
        gl.viewport(0, 0, w, h);
      }

      const k = 1 - Math.exp(-dt / 380);
      let drift = 0;
      for (let i = 0; i < 64; i++) {
        const gap = this.targetGrid[i] - this.currentGrid[i];
        this.currentGrid[i] += gap * k;
        drift = Math.max(drift, Math.abs(gap));
      }
      if (!force && !this.animated && !resized && drift < 0.0006) return;

      const t = this.animated ? (now - this.started) * 0.001 : 0.0;
      gl.useProgram(this.prog);
      gl.bindVertexArray(this.quad.vao);
      gl.uniform2f(this.u.resolution, w, h);
      gl.uniform1f(this.u.time, t);
      gl.uniform4fv(this.u.grid, this.currentGrid);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    start() {
      if (this.raf || this.disposed) return;
      const tick = (now) => {
        if (this.disposed) return;
        this.render(now, false);
        this.raf = requestAnimationFrame(tick);
      };
      this.render(performance.now(), true);
      this.raf = requestAnimationFrame(tick);
    }

    stop() {
      if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    dispose() {
      this.disposed = true;
      this.stop();
      this.canvas.removeEventListener("webglcontextlost", this._onLost);
      this.canvas.removeEventListener("webglcontextrestored", this._onRestored);
      const gl = this.gl;
      this.gl = null;
      if (gl) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  // --------------------------------------------------------------------------
  // 2B. WarpBackdrop — faithful GLSL ES 3.00 port of warp.agsl (0.25x, zoom=1.6)
  // --------------------------------------------------------------------------
  const WARP_BACKDROP_FS = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_zoom;
uniform sampler2D u_image;
out vec4 fragColor;

void main() {
  vec2 fragCoord = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
  vec2 centre = u_resolution * 0.5;
  vec2 p = centre + (fragCoord - centre) / max(u_zoom, 0.001);
  vec2 uv = p / max(u_resolution, vec2(1.0));
  float t = u_time * 0.5;

  vec2 warpOffset = vec2(
    sin(uv.y * 3.0 + t) * 0.05 + cos(uv.x * 2.0 - t * 0.6) * 0.04,
    cos(uv.x * 3.0 + t * 0.7) * 0.05 + sin(uv.y * 2.5 + t * 0.9) * 0.04
  );

  vec2 sampleUv = clamp((p + warpOffset * u_resolution) / max(u_resolution, vec2(1.0)), 0.0, 1.0);
  vec4 col = texture(u_image, sampleUv);
  // 22% shade matching player.rs WARP_SHADE
  fragColor = vec4(col.rgb * 0.78, 1.0);
}`;

  class WarpBackdrop {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.scale = opts.scale || 0.25;
      this.zoom = opts.zoom || 1.6;
      this.animated = opts.animated !== undefined ? !!opts.animated : animatedBackgroundsEnabled();
      this.gl = null;
      this.prog = null;
      this.quad = null;
      this.tex = null;
      this.u = null;
      this.hasImage = false;
      this.started = performance.now();
      this.lastFrame = 0;
      this.raf = 0;
      this.disposed = false;
      this._softCanvas = document.createElement("canvas");
      this._softCanvas.width = 160;
      this._softCanvas.height = 160;

      this._onLost = (e) => {
        e.preventDefault();
        this.gl = null;
      };
      this._onRestored = () => {
        if (this.disposed) return;
        this._initGL();
        this._uploadSoftCanvas();
        this.render(performance.now(), true);
      };
      canvas.addEventListener("webglcontextlost", this._onLost);
      canvas.addEventListener("webglcontextrestored", this._onRestored);

      this._initGL();
      this._paintFallbackGradient();
    }

    _initGL() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power"
      });
      if (!gl) {
        this.gl = null;
        return false;
      }
      const prog = compileProgram300(gl, FULLSCREEN_VS_300, WARP_BACKDROP_FS);
      if (!prog) {
        this.gl = null;
        return false;
      }
      this.gl = gl;
      this.prog = prog;
      gl.useProgram(prog);
      this.quad = setupQuad300(gl, prog);
      this.u = {
        resolution: gl.getUniformLocation(prog, "u_resolution"),
        time: gl.getUniformLocation(prog, "u_time"),
        zoom: gl.getUniformLocation(prog, "u_zoom"),
        image: gl.getUniformLocation(prog, "u_image")
      };
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.u.image, 0);
      this.tex = tex;
      return true;
    }

    _paintFallbackGradient() {
      const ctx = this._softCanvas.getContext("2d");
      if (!ctx) return;
      const g = ctx.createLinearGradient(0, 0, 160, 160);
      g.addColorStop(0, "#2e1438");
      g.addColorStop(0.5, "#521a33");
      g.addColorStop(1, "#1e0f29");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 160, 160);
      this._uploadSoftCanvas();
    }

    _uploadSoftCanvas() {
      const gl = this.gl;
      if (!gl || !this.tex) return;
      try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this._softCanvas);
        this.hasImage = true;
      } catch (_) {
        // Cross-origin tainted canvas fallback
        this._paintFallbackGradient();
      }
    }

    setImage(imgOrUrl) {
      if (!imgOrUrl) return;
      const drawSoft = (img) => {
        if (this.disposed) return;
        const ctx = this._softCanvas.getContext("2d");
        if (!ctx) return;
        try {
          ctx.clearRect(0, 0, 160, 160);
          ctx.filter = "blur(18px) saturate(1.25)";
          ctx.drawImage(img, -16, -16, 192, 192);
          ctx.filter = "none";
          this._uploadSoftCanvas();
          this.render(performance.now(), true);
        } catch (_) {
          this._paintFallbackGradient();
        }
      };

      if (typeof imgOrUrl === "string") {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => drawSoft(img);
        img.onerror = () => this._paintFallbackGradient();
        img.src = imgOrUrl;
      } else if (imgOrUrl instanceof HTMLImageElement || imgOrUrl instanceof HTMLCanvasElement) {
        if (imgOrUrl instanceof HTMLImageElement && !imgOrUrl.complete) {
          imgOrUrl.addEventListener("load", () => drawSoft(imgOrUrl), { once: true });
        } else {
          drawSoft(imgOrUrl);
        }
      }
    }

    setAnimated(v) {
      this.animated = !!v;
      this.render(performance.now(), true);
    }

    render(now = performance.now(), force = false) {
      const gl = this.gl;
      if (!gl || this.disposed) return;
      const allowAnim = this.animated && animatedBackgroundsEnabled();
      if (!force && (document.hidden || now - this.lastFrame < 32)) return;

      const w = Math.max(1, Math.round((this.canvas.clientWidth || 320) * this.scale));
      const h = Math.max(1, Math.round((this.canvas.clientHeight || 180) * this.scale));
      const resized = this.canvas.width !== w || this.canvas.height !== h;
      if (resized) {
        this.canvas.width = w;
        this.canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      if (!force && !allowAnim && !resized) return;
      this.lastFrame = now;

      // Exact v1.0.1 behavior: warp_t = animated_backgrounds ? time : 0.0
      const t = allowAnim ? (now - this.started) * 0.001 : 0.0;
      gl.useProgram(this.prog);
      gl.bindVertexArray(this.quad.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.uniform2f(this.u.resolution, w, h);
      gl.uniform1f(this.u.time, t);
      gl.uniform1f(this.u.zoom, this.zoom);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    start() {
      if (this.raf || this.disposed) return;
      const tick = (now) => {
        if (this.disposed) return;
        this.render(now, false);
        this.raf = requestAnimationFrame(tick);
      };
      this.render(performance.now(), true);
      this.raf = requestAnimationFrame(tick);
    }

    stop() {
      if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    dispose() {
      this.disposed = true;
      this.stop();
      this.canvas.removeEventListener("webglcontextlost", this._onLost);
      this.canvas.removeEventListener("webglcontextrestored", this._onRestored);
      const gl = this.gl;
      this.gl = null;
      if (gl) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  // --------------------------------------------------------------------------
  // 2C. RippleEffect — faithful GLSL ES 3.00 port of ripple.agsl
  // --------------------------------------------------------------------------
  const RIPPLE_FS = `#version 300 es
precision highp float;
uniform sampler2D u_content;
uniform vec2 u_size;
uniform float u_time;
uniform float u_strength;
uniform float u_hasContent;
out vec4 fragColor;

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_size.y - gl_FragCoord.y);
  vec2 c = p / max(u_size, vec2(1.0)) - 0.5;
  float d = length(c);
  float wave = sin(d * 28.0 - u_time * 3.0) * exp(-d * 3.0);
  vec2 dir = d > 0.0001 ? c / d : vec2(0.0);
  vec2 off = dir * wave * u_strength;

  if (u_hasContent > 0.5) {
    vec2 inv = 1.0 / max(u_size, vec2(1.0));
    vec4 g = texture(u_content, clamp((p + off) * inv, 0.0, 1.0));
    vec4 r = texture(u_content, clamp((p + off * 1.6) * inv, 0.0, 1.0));
    vec4 b = texture(u_content, clamp((p + off * 0.4) * inv, 0.0, 1.0));
    fragColor = vec4(r.r, g.g, b.b, g.a);
  } else {
    // Chromatic radial shimmer overlay when source image is cross-origin
    float wr = max(0.0, sin((d - 0.012) * 28.0 - u_time * 3.0)) * exp(-d * 3.0);
    float wg = max(0.0, sin(d * 28.0 - u_time * 3.0)) * exp(-d * 3.0);
    float wb = max(0.0, sin((d + 0.012) * 28.0 - u_time * 3.0)) * exp(-d * 3.0);
    float amp = clamp(u_strength * 0.032, 0.0, 0.65);
    vec3 rgb = vec3(wr, wg, wb) * amp;
    fragColor = vec4(rgb, max(max(rgb.r, rgb.g), rgb.b));
  }
}`;

  class RippleEffect {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.gl = null;
      this.prog = null;
      this.quad = null;
      this.tex = null;
      this.u = null;
      this.hasContent = false;
      this.raf = 0;
      this.disposed = false;
      this.duration = opts.duration || 1.05;
      this.peakStrength = opts.strength || 14.0;
      this._initGL();
    }

    _initGL() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: false,
        antialias: false,
        depth: false,
        stencil: false
      });
      if (!gl) return false;
      const prog = compileProgram300(gl, FULLSCREEN_VS_300, RIPPLE_FS);
      if (!prog) return false;
      this.gl = gl;
      this.prog = prog;
      gl.useProgram(prog);
      this.quad = setupQuad300(gl, prog);
      this.u = {
        content: gl.getUniformLocation(prog, "u_content"),
        size: gl.getUniformLocation(prog, "u_size"),
        time: gl.getUniformLocation(prog, "u_time"),
        strength: gl.getUniformLocation(prog, "u_strength"),
        hasContent: gl.getUniformLocation(prog, "u_hasContent")
      };
      this.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.u.content, 0);
      return true;
    }

    setContent(source) {
      const gl = this.gl;
      if (!gl || !source) return;
      try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        this.hasContent = true;
      } catch (_) {
        this.hasContent = false;
      }
    }

    trigger(opts = {}) {
      if (!this.gl || this.disposed || !animationsEnabled()) return;
      const duration = opts.duration || this.duration;
      const peak = opts.strength || this.peakStrength;
      const started = performance.now();
      cancelAnimationFrame(this.raf);

      const frame = (now) => {
        if (this.disposed || !this.gl) return;
        const elapsed = (now - started) * 0.001;
        const u = clamp01(elapsed / duration);
        const w = Math.max(2, Math.round((this.canvas.clientWidth || 240) * 0.5));
        const h = Math.max(2, Math.round((this.canvas.clientHeight || 240) * 0.5));
        if (this.canvas.width !== w || this.canvas.height !== h) {
          this.canvas.width = w;
          this.canvas.height = h;
          this.gl.viewport(0, 0, w, h);
        }
        const env = Math.sin(u * PI) * (1 - u * 0.35);
        const strength = peak * env;

        const gl = this.gl;
        gl.useProgram(this.prog);
        gl.bindVertexArray(this.quad.vao);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(this.u.size, w, h);
        gl.uniform1f(this.u.time, elapsed * 3.2);
        gl.uniform1f(this.u.strength, strength);
        gl.uniform1f(this.u.hasContent, this.hasContent ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        if (u < 1) {
          this.raf = requestAnimationFrame(frame);
        } else {
          gl.clear(gl.COLOR_BUFFER_BIT);
          this.raf = 0;
          if (opts.onDone) opts.onDone();
        }
      };
      this.raf = requestAnimationFrame(frame);
    }

    dispose() {
      this.disposed = true;
      cancelAnimationFrame(this.raf);
      const gl = this.gl;
      this.gl = null;
      if (gl) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  function triggerRipple(targetEl, opts = {}) {
    if (!targetEl || !animationsEnabled()) return null;
    const cs = getComputedStyle(targetEl);
    if (cs.position === "static") targetEl.style.position = "relative";

    let canvas = targetEl.querySelector(":scope > canvas.v101-ripple-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "v101-ripple-canvas";
      targetEl.appendChild(canvas);
    }
    const fx = new RippleEffect(canvas, opts);
    const img = targetEl.tagName === "IMG" ? targetEl : targetEl.querySelector("img");
    if (img && img.complete && img.naturalWidth > 0) {
      fx.setContent(img);
    }
    fx.trigger({
      ...opts,
      onDone: () => {
        fx.dispose();
        if (canvas.isConnected) canvas.remove();
        if (opts.onDone) opts.onDone();
      }
    });
    return fx;
  }

  // --------------------------------------------------------------------------
  // 2D. LyricsBloom — faithful GLSL ES 3.00 port of lyrics_bloom.agsl + CSS/Canvas
  // --------------------------------------------------------------------------
  const LYRICS_BLOOM_FS = `#version 300 es
precision highp float;
uniform sampler2D u_content;
uniform vec2 u_layerSize;
uniform float u_headX;
uniform float u_lineTop;
uniform float u_lineBottom;
uniform float u_lineStart;
uniform float u_prevTop;
uniform float u_prevBottom;
uniform float u_prevEnd;
uniform float u_hasPrev;
uniform float u_flowDir;
uniform float u_bloom;
uniform float u_bloomR;
uniform float u_bloomLag;
uniform float u_bloomSpan;
uniform float u_highQuality;
uniform float u_rest;
uniform float u_sweepX;
uniform float u_sweepMid;
uniform float u_soft;
uniform float u_pitch;
uniform float u_allLit;
out vec4 fragColor;

vec4 sampleIn(vec2 p) {
  if (p.x < 0.0 || p.y < 0.0 || p.x > u_layerSize.x || p.y > u_layerSize.y) return vec4(0.0);
  return texture(u_content, p / max(u_layerSize, vec2(1.0)));
}

float sungAt(vec2 coord) {
  if (u_allLit > 0.5) return 1.0;
  if (coord.y < u_sweepMid - u_pitch * 0.5) return 1.0;
  if (coord.y > u_sweepMid + u_pitch * 0.5) return 0.0;
  return 1.0 - smoothstep(-u_soft, 0.0, (coord.x - u_sweepX) * u_flowDir);
}

float bellAt(vec2 coord) {
  float onCur  = (coord.y < u_lineTop || coord.y > u_lineBottom) ? 0.0 : 1.0;
  float onPrev = (u_hasPrev < 0.5 || coord.y < u_prevTop || coord.y > u_prevBottom) ? 0.0 : 1.0;
  if (max(onCur, onPrev) <= 0.0) return 0.0;

  float dxCur  = (coord.x - u_headX) * u_flowDir;
  float dxPrev = -((u_prevEnd - coord.x) + (u_headX - u_lineStart)) * u_flowDir;
  float dx = onPrev > 0.5 ? dxPrev : dxCur;

  float ba = min(1.0, abs(dx + u_bloomLag) / max(u_bloomSpan, 1.0));
  float bw = 1.0 - ba;
  return bw * bw * (3.0 - 2.0 * bw);
}

void main() {
  vec2 coord = vec2(gl_FragCoord.x, u_layerSize.y - gl_FragCoord.y);
  vec4 c = sampleIn(coord);

  float gain = 0.0;
  if (u_rest > 0.0) gain += u_rest * sungAt(coord);
  if (u_bloom > 0.0) gain += u_bloom * bellAt(coord);
  if (gain <= 0.0) {
    fragColor = c;
    return;
  }

  vec4 b = sampleIn(coord + vec2(u_bloomR, u_bloomR))
         + sampleIn(coord + vec2(u_bloomR, -u_bloomR))
         + sampleIn(coord + vec2(-u_bloomR, u_bloomR))
         + sampleIn(coord + vec2(-u_bloomR, -u_bloomR));
  float weight = 0.25;
  if (u_highQuality > 0.5) {
    b += sampleIn(coord + vec2(u_bloomR, 0.0))
       + sampleIn(coord - vec2(u_bloomR, 0.0))
       + sampleIn(coord + vec2(0.0, u_bloomR))
       + sampleIn(coord - vec2(0.0, u_bloomR));
    weight = 0.125;
  }
  fragColor = c + b * (gain * weight);
}`;

  class LyricsBloom {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.prog = null;
      this.quad = null;
      this.tex = null;
      this.u = null;
      this._initGL();
    }

    _initGL() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false
      });
      if (!gl) return false;
      const prog = compileProgram300(gl, FULLSCREEN_VS_300, LYRICS_BLOOM_FS);
      if (!prog) return false;
      this.gl = gl;
      this.prog = prog;
      gl.useProgram(prog);
      this.quad = setupQuad300(gl, prog);
      const names = [
        "content", "layerSize", "headX", "lineTop", "lineBottom", "lineStart",
        "prevTop", "prevBottom", "prevEnd", "hasPrev", "flowDir",
        "bloom", "bloomR", "bloomLag", "bloomSpan", "highQuality",
        "rest", "sweepX", "sweepMid", "soft", "pitch", "allLit"
      ];
      this.u = {};
      for (const n of names) this.u[n] = gl.getUniformLocation(prog, `u_${n}`);
      this.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.u.content, 0);
      return true;
    }

    render(sourceCanvas, params = {}) {
      const gl = this.gl;
      if (!gl || !sourceCanvas) return;
      const w = sourceCanvas.width || 1;
      const h = sourceCanvas.height || 1;
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.useProgram(this.prog);
      gl.bindVertexArray(this.quad.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

      gl.uniform2f(this.u.layerSize, w, h);
      gl.uniform1f(this.u.headX, params.headX ?? w * 0.5);
      gl.uniform1f(this.u.lineTop, params.lineTop ?? 0);
      gl.uniform1f(this.u.lineBottom, params.lineBottom ?? h);
      gl.uniform1f(this.u.lineStart, params.lineStart ?? 0);
      gl.uniform1f(this.u.prevTop, params.prevTop ?? 0);
      gl.uniform1f(this.u.prevBottom, params.prevBottom ?? 0);
      gl.uniform1f(this.u.prevEnd, params.prevEnd ?? 0);
      gl.uniform1f(this.u.hasPrev, params.hasPrev ? 1.0 : 0.0);
      gl.uniform1f(this.u.flowDir, params.flowDir ?? 1.0);
      gl.uniform1f(this.u.bloom, params.bloom ?? 1.6);
      gl.uniform1f(this.u.bloomR, params.bloomR ?? 2.6);
      gl.uniform1f(this.u.bloomLag, params.bloomLag ?? 28.0);
      gl.uniform1f(this.u.bloomSpan, params.bloomSpan ?? 64.0);
      gl.uniform1f(this.u.highQuality, params.highQuality ? 1.0 : 0.0);
      gl.uniform1f(this.u.rest, params.rest ?? 0.45);
      gl.uniform1f(this.u.sweepX, params.sweepX ?? params.headX ?? w * 0.5);
      gl.uniform1f(this.u.sweepMid, params.sweepMid ?? h * 0.5);
      gl.uniform1f(this.u.soft, params.soft ?? 18.0);
      gl.uniform1f(this.u.pitch, params.pitch ?? h);
      gl.uniform1f(this.u.allLit, params.allLit ? 1.0 : 0.0);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    static applyCssGlow(lineEl, glowStrength = 0, restGlow = 0.45) {
      if (!lineEl) return;
      lineEl.classList.add("v101-lyric-bloom-active");
      lineEl.style.setProperty("--v101-held-bloom", clamp01(glowStrength).toFixed(3));
      lineEl.style.setProperty("--v101-rest-glow", clamp01(restGlow).toFixed(3));
    }

    dispose() {
      const gl = this.gl;
      this.gl = null;
      if (gl) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  // ==========================================================================
  // 3. Lyrics Animation Polish (ported from lyrics_anim.rs & lyrics.rs)
  // ==========================================================================

  const LYRICS_CONST = {
    ACTIVE_SCALE: 1.06,
    UPCOMING_SCALE: 0.98,
    PAST_SCALE: 0.93,
    DEFAULT_SCALE: 0.95,
    UPCOMING_ALPHA: 0.5,
    PAST_ALPHA: 0.24,
    RESTING_ALPHA: 0.38,
    UNSUNG_ALPHA: 0.58,
    LOOK_SECS: 0.6,
    BLUR_SECS: 0.35,
    RECENTER_SECS: 0.95,
    DROP_EM: 0.094,
    RISE_DONE_AT: 0.85,
    LETTER_SHARE: 0.55,
    LETTER_LEAD: 0.5,
    LETTER_SPAN: 2.5,
    SOFT: 0.6,
    RISE_FOLLOW_SEC: 0.08,
    SWELL_FOLLOW_SEC: 0.2,
    SPACE_TIME_WEIGHT: 0.4,
    NO_GAP_SEC: 0.03,
    SYLLABLE_GLYPH_WEIGHT: 3,
    FAST_SEC_PER_CHAR: 0.1,
    SLOW_SEC_PER_CHAR: 0.34,
    GLOW_ATTACK: 0.35,
    GLOW_RELEASE: 0.3,
    SWELL_ATTACK: 0.2,
    SWELL_RELEASE: 0.12,
    SWELL_LEAD: 0.35,
    SWELL_SPAN: 1.4,
    HELD_ZOOM: 0.075,
    HELD_LIFT_EM: 0.08,
    BLOOM_STRENGTH: 1.6,
    BLOOM_RADIUS_PX: 2.6,
    BLOOM_LAG_CHARS: 1.6,
    BLOOM_SPAN_CHARS: 3.5,
    REST_GLOW: 0.45,
    BACKING_SCALE: 21.0 / 32.0,
    BACKING_LEAD_IN: 0.35,
    BACKING_TAIL: 0.6,
    WHOLE_LINE_STIFFNESS: 50.0,
    WHOLE_LINE_DAMPING: 1.0,
    INTERLUDE_SECS: 4.0,
    INTERLUDE_OPEN_STIFFNESS: 200.0,
    DOT_STAGGER_SECS: 0.07,
    DOT_POP_STIFFNESS: 260.0,
    DOT_POP_DAMPING: 0.55,
    DOT_FADE_FRAC: 0.55,
    DOT_BOB_PERIOD: 2.6,
    DOT_BOB_PHASE: 0.9,
    DOT_FLARE_DECAY: 0.9,
    DOT_FINALE_FRAC: 0.88,
    HANDS_OFF: 3.5,
    STAGGER_PER_ROW: 0.055,
    STAGGER_ROWS: 9
  };

  function isSyllableGlyph(ch) {
    const u = ch.codePointAt(0) || 0;
    return (
      (u >= 0x3040 && u <= 0x30ff) ||
      (u >= 0x4e00 && u <= 0x9fff) ||
      (u >= 0x3400 && u <= 0x4dbf) ||
      (u >= 0xac00 && u <= 0xd7af)
    );
  }

  function weightedCharLen(str) {
    let total = 0;
    for (const ch of str || "") {
      total += isSyllableGlyph(ch) ? LYRICS_CONST.SYLLABLE_GLYPH_WEIGHT : 1;
    }
    return total;
  }

  function heldWeight(start, end, weightedLen) {
    const span = Math.max(0, end - start);
    const len = Math.max(1, weightedLen);
    const secPerChar = span / len;
    return smoothstep(
      (secPerChar - LYRICS_CONST.FAST_SEC_PER_CHAR) /
        (LYRICS_CONST.SLOW_SEC_PER_CHAR - LYRICS_CONST.FAST_SEC_PER_CHAR)
    );
  }

  function noteEnvelope(start, end, now, attack, release) {
    if (end <= start || now < start || now > end) return 0;
    const p = (now - start) / (end - start);
    const a = attack > 0 ? p / attack : 1;
    const r = release > 0 ? (1 - p) / release : 1;
    return smoothstep(clamp01(Math.min(a, r)));
  }

  function backingPresence(start, end, now) {
    const { BACKING_LEAD_IN, BACKING_TAIL } = LYRICS_CONST;
    if (now < start - BACKING_LEAD_IN || now > end + BACKING_TAIL) return 0;
    if (now < start) return smoothstep((now - (start - BACKING_LEAD_IN)) / BACKING_LEAD_IN);
    if (now > end) return 1 - smoothstep((now - end) / BACKING_TAIL);
    return 1;
  }

  function splitBackingVocal(text) {
    const src = String(text || "");
    if (!/[(\[（]/.test(src)) return { lead: src, backing: null };
    let depth = 0;
    let lead = "";
    let backing = "";
    for (const ch of src) {
      if (ch === "(" || ch === "[" || ch === "（") {
        depth++;
      } else if ((ch === ")" || ch === "]" || ch === "）") && depth > 0) {
        depth--;
        if (depth === 0) backing += " ";
      } else if (depth > 0) {
        backing += ch;
      } else {
        lead += ch;
      }
    }
    const cleanBacking = backing.replace(/\s+/g, " ").trim();
    const cleanLead = lead.replace(/\s+/g, " ").trim();
    if (depth !== 0 || !cleanBacking) return { lead: src, backing: null };
    return { lead: cleanLead, backing: cleanBacking };
  }

  class LyricsAnimator {
    constructor() {
      this._lines = new Map();
    }

    reset() {
      this._lines.clear();
    }

    stepLine(lineId, words, now, opts = {}) {
      const active = !!opts.active;
      const waveAmplitude = opts.waveAmplitude ?? 1.0;
      const dt = clamp(opts.dt ?? 1 / 60, 0, 0.064);
      const animate = opts.animate !== undefined ? !!opts.animate : animationsEnabled();

      const spans = [];
      let cellOffset = 0;
      const list = Array.isArray(words) ? words : [];
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        const t = String(w.text || "").trim();
        const chars = Array.from(t);
        const letters = Math.max(1, chars.length);
        const next = list[i + 1];
        const glideSpace = !!(next && Math.abs((next.start || 0) - (w.end || 0)) <= LYRICS_CONST.NO_GAP_SEC);
        spans.push({
          letters,
          weightedLen: Math.max(1, weightedCharLen(t)),
          cellOffset,
          start: w.start || 0,
          end: w.end || 0,
          glideSpace
        });
        cellOffset += letters;
      }

      let mem = this._lines.get(lineId);
      if (!mem || mem.cells.length !== cellOffset) {
        mem = {
          cells: Array.from({ length: cellOffset }, () => ({ rise: 0, riseV: 0, swell: 0, swellV: 0 })),
          glowNow: 0,
          wholeRise: Spring.at(active ? 1 : 0),
          initialized: false
        };
        this._lines.set(lineId, mem);
      }

      const wholeTarget = active ? 1 : 0;
      if (!animate || !mem.initialized) {
        mem.wholeRise = Spring.at(wholeTarget);
      } else {
        mem.wholeRise.step(wholeTarget, LYRICS_CONST.WHOLE_LINE_STIFFNESS, LYRICS_CONST.WHOLE_LINE_DAMPING, dt);
      }

      let busy = !mem.wholeRise.settled(wholeTarget);
      let headWord = 0;
      let headChar = 0;
      let nextGlow = 0;

      for (let wi = 0; wi < spans.length; wi++) {
        const s = spans[wi];
        const spanDur = Math.max(0.01, s.end - s.start);
        let p = 0;
        if (now > s.start) {
          if (now >= s.end) p = 1;
          else {
            const raw = (now - s.start) / spanDur;
            p = s.glideSpace
              ? clamp01((raw * (s.letters + LYRICS_CONST.SPACE_TIME_WEIGHT)) / s.letters)
              : clamp01(raw);
          }
        }
        const head = -LYRICS_CONST.SOFT + p * (s.letters + 2 * LYRICS_CONST.SOFT);
        if (now >= s.start) {
          headWord = wi;
          headChar = clamp(head, 0, s.letters);
        }

        const hold = heldWeight(s.start, s.end, s.weightedLen);
        const glowEnv = hold > 0 ? hold * noteEnvelope(s.start, s.end, now, LYRICS_CONST.GLOW_ATTACK, LYRICS_CONST.GLOW_RELEASE) : 0;
        nextGlow = Math.max(nextGlow, glowEnv);

        const swellEnv =
          hold > 0
            ? hold * noteEnvelope(s.start, s.end, now, LYRICS_CONST.SWELL_ATTACK, LYRICS_CONST.SWELL_RELEASE) * waveAmplitude
            : 0;
        const wordRise = clamp01(p / LYRICS_CONST.RISE_DONE_AT);

        for (let ci = 0; ci < s.letters; ci++) {
          const letterRise = clamp01((head - ci + LYRICS_CONST.LETTER_LEAD) / LYRICS_CONST.LETTER_SPAN);
          const targetRise = smoothstep(wordRise * (1 - LYRICS_CONST.LETTER_SHARE) + letterRise * LYRICS_CONST.LETTER_SHARE);
          const targetSwell = swellEnv * smoothstep((head - ci + LYRICS_CONST.SWELL_LEAD) / LYRICS_CONST.SWELL_SPAN);
          const cell = mem.cells[s.cellOffset + ci];
          if (!animate || !mem.initialized) {
            cell.rise = targetRise;
            cell.riseV = 0;
            cell.swell = targetSwell;
            cell.swellV = 0;
          } else {
            const nr = dampedStep(cell.rise, cell.riseV, targetRise, LYRICS_CONST.RISE_FOLLOW_SEC, dt);
            const ns = dampedStep(cell.swell, cell.swellV, targetSwell, LYRICS_CONST.SWELL_FOLLOW_SEC, dt);
            cell.rise = Math.abs(nr.x - targetRise) < 0.0005 && Math.abs(nr.v) < 0.005 ? targetRise : nr.x;
            cell.riseV = cell.rise === targetRise ? 0 : nr.v;
            cell.swell = Math.abs(ns.x - targetSwell) < 0.0005 && Math.abs(ns.v) < 0.005 ? targetSwell : ns.x;
            cell.swellV = cell.swell === targetSwell ? 0 : ns.v;
            if (cell.rise !== targetRise || cell.swell !== targetSwell) busy = true;
          }
        }
      }

      if (!animate || nextGlow >= mem.glowNow) {
        mem.glowNow = nextGlow;
      } else {
        const k = 1 - Math.pow(1 - 0.12, clamp(dt * 60, 0.1, 4.0));
        mem.glowNow += (nextGlow - mem.glowNow) * k;
        if (mem.glowNow < 0.002) mem.glowNow = 0;
        else busy = true;
      }

      mem.initialized = true;
      return {
        spans,
        glow: mem.glowNow,
        headWord,
        headChar,
        wholeRise: mem.wholeRise.x,
        busy,
        cells: mem.cells.map((c) => {
          const sw = c.swell < 0.002 ? 0 : c.swell;
          return {
            rise: c.rise,
            swell: sw,
            scale: 1 + LYRICS_CONST.HELD_ZOOM * sw,
            yEm: LYRICS_CONST.DROP_EM * (1 - c.rise) - LYRICS_CONST.HELD_LIFT_EM * sw
          };
        })
      };
    }
  }

  // 3-dot animated interlude indicator for gaps >= 4.0s (LyricsInterludeDots.kt / lyrics_anim.rs)
  class InterludeDots {
    constructor() {
      this.wasActive = false;
      this.activeSince = 0;
      this.closedSince = 0;
      this.closeStartHeight = 0;
      this.heightSpring = Spring.at(0);
      this.height = 0;
      this.dotPops = [Spring.at(0), Spring.at(0), Spring.at(0)];
      this.dotLitAt = [null, null, null];
      this.lastProgress = 0;
    }

    static shouldShow(gapSeconds) {
      return Number(gapSeconds) >= LYRICS_CONST.INTERLUDE_SECS;
    }

    step(active, progress, uiTime, dt, animate = animationsEnabled()) {
      if (active && !this.wasActive) {
        this.activeSince = uiTime;
        this.dotLitAt = [null, null, null];
      } else if (!active && this.wasActive) {
        this.closedSince = uiTime;
        this.closeStartHeight = this.height;
      }
      this.wasActive = active;
      if (active) this.lastProgress = progress;

      let busy = active;
      if (!animate) {
        this.height = active ? 1 : 0;
        this.heightSpring = Spring.at(this.height);
      } else if (active) {
        this.heightSpring.step(1, LYRICS_CONST.INTERLUDE_OPEN_STIFFNESS, 1.0, dt);
        this.height = clamp01(this.heightSpring.x);
        if (!this.heightSpring.settled(1)) busy = true;
      } else if (this.closeStartHeight > 0.001) {
        const u = clamp01((uiTime - this.closedSince) / LYRICS_CONST.RECENTER_SECS);
        this.height = this.closeStartHeight * (1 - Curve.Recenter(u));
        this.heightSpring = Spring.at(this.height);
        if (u < 1) busy = true;
        else {
          this.closeStartHeight = 0;
          this.height = 0;
        }
      } else {
        this.height = 0;
      }

      const p = active ? progress : this.lastProgress;
      const closeDotU = active ? 0 : clamp01((uiTime - this.closedSince) / (LYRICS_CONST.RECENTER_SECS * 0.5));
      const finale =
        active && p > LYRICS_CONST.DOT_FINALE_FRAC
          ? Math.sin(PI * clamp01((p - LYRICS_CONST.DOT_FINALE_FRAC) / (1 - LYRICS_CONST.DOT_FINALE_FRAC))) * 0.7
          : 0;

      const scales = [0, 0, 0];
      const alphas = [0, 0, 0];
      const bobY = [0, 0, 0];
      const glows = [0, 0, 0];

      for (let k = 0; k < 3; k++) {
        let pop;
        if (!animate) {
          pop = active ? 1 : 0;
        } else if (active) {
          const elapsed = uiTime - this.activeSince;
          const target = elapsed >= k * LYRICS_CONST.DOT_STAGGER_SECS ? 1 : 0;
          this.dotPops[k].step(target, LYRICS_CONST.DOT_POP_STIFFNESS, LYRICS_CONST.DOT_POP_DAMPING, dt);
          if (!this.dotPops[k].settled(target)) busy = true;
          pop = Math.max(0, this.dotPops[k].x);
        } else {
          const shrink = 1 - Curve.FastOutSlowIn(closeDotU);
          this.dotPops[k] = Spring.at(shrink);
          if (closeDotU < 1) busy = true;
          pop = shrink;
        }

        const segStart = k / 3;
        const segLen = 1 / 3;
        const fill = smoothstep(clamp01((p - segStart) / (segLen * LYRICS_CONST.DOT_FADE_FRAC)));
        if (active && fill > 0.85 && this.dotLitAt[k] === null) {
          this.dotLitAt[k] = uiTime;
        }
        const flare =
          this.dotLitAt[k] !== null ? Math.exp(-Math.max(0, uiTime - this.dotLitAt[k]) / LYRICS_CONST.DOT_FLARE_DECAY) : 0;
        const glow = Math.min(1, flare * 0.55 + finale) * pop;

        scales[k] = pop * (0.82 + 0.18 * fill);
        alphas[k] = (0.3 + 0.7 * fill) * Math.min(1, pop);
        bobY[k] = animate ? Math.sin((uiTime * TAU) / LYRICS_CONST.DOT_BOB_PERIOD + k * LYRICS_CONST.DOT_BOB_PHASE) * Math.min(1, pop) : 0;
        glows[k] = glow;
      }

      return { heightFrac: this.height, scales, alphas, bobY, glows, busy };
    }

    applyToDom(el, frame) {
      if (!el || !frame) return;
      el.style.setProperty("--v101-interlude-height", frame.heightFrac.toFixed(4));
      const dots = el.querySelectorAll(".v101-interlude-dot, i");
      for (let k = 0; k < Math.min(3, dots.length); k++) {
        const d = dots[k];
        d.style.setProperty("--v101-dot-scale", frame.scales[k].toFixed(4));
        d.style.setProperty("--v101-dot-alpha", frame.alphas[k].toFixed(4));
        d.style.setProperty("--v101-dot-bob", `${(frame.bobY[k] * 2.5).toFixed(2)}px`);
        d.style.setProperty("--v101-dot-glow", frame.glows[k].toFixed(4));
      }
    }
  }

  // 3.5s manual-scroll hands_off unblur + row-stagger catchup (lyrics.rs)
  function attachLyricsHandsOff(hostEl) {
    if (!hostEl || hostEl.__v101HandsOffBound) return null;
    hostEl.__v101HandsOffBound = true;

    let timer = 0;
    let lastAnchorIdx = -1;
    let lastScrollTop = hostEl.scrollTop;
    let lags = [];
    let raf = 0;
    let lastTime = performance.now();

    const triggerHandsOff = () => {
      hostEl.classList.add("v101-hands-off");
      hostEl.setAttribute("data-v101-hands-off", "1");
      clearTimeout(timer);
      timer = setTimeout(() => {
        hostEl.classList.remove("v101-hands-off");
        hostEl.removeAttribute("data-v101-hands-off");
      }, LYRICS_CONST.HANDS_OFF * 1000);
    };

    const onWheel = () => triggerHandsOff();
    const onTouch = () => triggerHandsOff();
    const onPointerDown = (e) => {
      if (e.target && e.target.closest(".lyr-host")) triggerHandsOff();
    };

    const stepStagger = (now) => {
      const dt = clamp((now - lastTime) * 0.001, 0, 0.064);
      lastTime = now;
      const rows = hostEl.querySelectorAll(".lyr-row");
      let busy = false;
      for (let i = 0; i < Math.min(rows.length, lags.length); i++) {
        const st = lags[i];
        if (!st || (st.x === 0 && st.v === 0)) continue;
        const k = clamp(i - Math.max(0, lastAnchorIdx), 1, LYRICS_CONST.STAGGER_ROWS);
        const next = dampedStep(st.x, st.v, 0, LYRICS_CONST.STAGGER_PER_ROW * k, dt);
        if (Math.abs(next.x) < 0.3 && Math.abs(next.v) < 4.0) {
          st.x = 0;
          st.v = 0;
          rows[i].classList.remove("v101-row-stagger");
          rows[i].style.removeProperty("--v101-row-lag");
        } else {
          st.x = next.x;
          st.v = next.v;
          rows[i].classList.add("v101-row-stagger");
          rows[i].style.setProperty("--v101-row-lag", `${next.x.toFixed(2)}px`);
          busy = true;
        }
      }
      if (busy) raf = requestAnimationFrame(stepStagger);
      else raf = 0;
    };

    const notifyScrollCatchup = (anchorIdx, deltaY) => {
      if (!animationsEnabled() || Math.abs(deltaY) < 0.5) return;
      const rows = hostEl.querySelectorAll(".lyr-row");
      while (lags.length < rows.length) lags.push({ x: 0, v: 0 });
      lastAnchorIdx = anchorIdx;
      const start = Math.max(0, anchorIdx + 1);
      const end = Math.min(rows.length, start + LYRICS_CONST.STAGGER_ROWS * 2);
      for (let i = start; i < end; i++) {
        lags[i].x += clamp(deltaY, -48, 48);
      }
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(stepStagger);
      }
    };

    const onScroll = () => {
      const delta = hostEl.scrollTop - lastScrollTop;
      lastScrollTop = hostEl.scrollTop;
      if (!hostEl.classList.contains("v101-hands-off") && Math.abs(delta) > 1.5) {
        const activeRow = hostEl.querySelector('.lyr-row[data-state="active"], .lyr-row.active');
        const idx = activeRow ? parseInt(activeRow.dataset.i || "0", 10) : 0;
        notifyScrollCatchup(isNaN(idx) ? 0 : idx, delta * 0.45);
      }
    };

    hostEl.addEventListener("wheel", onWheel, { passive: true });
    hostEl.addEventListener("touchmove", onTouch, { passive: true });
    hostEl.addEventListener("pointerdown", onPointerDown, { passive: true });
    hostEl.addEventListener("scroll", onScroll, { passive: true });

    return {
      triggerHandsOff,
      notifyScrollCatchup,
      dispose() {
        clearTimeout(timer);
        cancelAnimationFrame(raf);
        hostEl.removeEventListener("wheel", onWheel);
        hostEl.removeEventListener("touchmove", onTouch);
        hostEl.removeEventListener("pointerdown", onPointerDown);
        hostEl.removeEventListener("scroll", onScroll);
        hostEl.__v101HandsOffBound = false;
      }
    };
  }

  // <ruby><rt> Furigana / Pinyin display helper
  function renderRubyLine(text, rubyList) {
    const src = String(text || "");
    if (!Array.isArray(rubyList) || rubyList.length === 0) {
      // Support inline [kanji|reading] syntax as well
      return escapeHtml(src).replace(
        /\[([^\[\]|]+)\|([^\[\]|]+)\]/g,
        '<ruby class="v101-ruby">$1<rt>$2</rt></ruby>'
      );
    }
    const sorted = rubyList
      .filter((r) => r && typeof r.start === "number" && typeof r.end === "number" && r.end > r.start && r.text)
      .slice()
      .sort((a, b) => a.start - b.start);

    let out = "";
    let cursor = 0;
    for (const r of sorted) {
      if (r.start < cursor || r.start >= src.length) continue;
      if (r.start > cursor) out += escapeHtml(src.slice(cursor, r.start));
      const base = src.slice(r.start, Math.min(src.length, r.end));
      out += `<ruby class="v101-ruby">${escapeHtml(base)}<rt>${escapeHtml(r.text)}</rt></ruby>`;
      cursor = Math.min(src.length, r.end);
    }
    if (cursor < src.length) out += escapeHtml(src.slice(cursor));
    return out;
  }

  function enhanceRuby(el, text, rubyList) {
    if (!el) return;
    el.innerHTML = renderRubyLine(text ?? el.textContent, rubyList);
  }

  // ==========================================================================
  // 4. Audio Crossfade Bow-Tie Visualizer (native/src/shell/transition_picture.rs)
  // ==========================================================================

  function tpGrain(index) {
    let h = Math.imul(index | 0, 374761393) + 668265263;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) & 0xffff) / 65535.0;
  }

  function tpBarLevel(index, seed) {
    const swell = 0.5 + 0.5 * Math.sin(index * 0.31 + seed);
    const ripple = 0.5 + 0.5 * Math.sin(index * 0.83 + seed * 1.7);
    return 0.38 + 0.36 * swell + 0.16 * ripple + 0.1 * tpGrain(index + Math.trunc(seed * 100));
  }

  function renderTransitionPicture(canvas, opts = {}) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    let targetOverlap = clamp(opts.overlap ?? 0.45, 0.02, 0.9);
    let targetActive = opts.active !== undefined ? !!opts.active : true;
    let spanFrom = targetOverlap;
    let spanTo = targetOverlap;
    let spanStart = performance.now() * 0.001;
    let onFrom = targetActive ? 1 : 0;
    let onTo = onFrom;
    let onStart = spanStart;
    let raf = 0;
    let disposed = false;

    const evalSpan = (tNow) => {
      const u = clamp01((tNow - spanStart) / 0.55);
      return spanFrom + (spanTo - spanFrom) * Curve.Ios(u);
    };
    const evalOn = (tNow) => {
      const u = clamp01((tNow - onStart) / 0.5);
      return onFrom + (onTo - onFrom) * Curve.Ease(u);
    };

    const draw = (nowMs) => {
      if (disposed) return;
      const time = nowMs * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || opts.width || 360;
      const cssH = canvas.clientHeight || opts.height || 92;
      const bw = Math.max(1, Math.round(cssW * dpr));
      const bh = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const span = evalSpan(time);
      const on = evalOn(time);

      const pad = clamp(cssW * 0.06, 10, 22);
      const left = pad;
      const right = cssW - pad;
      const wide = Math.max(1, right - left);
      const cy = cssH * 0.5;
      const half = cssH * 0.3;
      const fadeStart = left + wide * (1 - span) * 0.5;
      const fade = Math.max(1, wide * span);
      const mid = left + wide * 0.5;

      // Quintic smootherstep envelope: 1 -> -1 across the crossing
      const opening = (x) => {
        const t = clamp01((x - fadeStart) / fade);
        return 1 - 2 * (t * t * t * (t * (t * 6 - 15) + 10));
      };

      const anim = animationsEnabled();
      const sweep = left + (((anim ? (time * 0.16) % 1 : 0.35) * 1.3) - 0.15) * wide;
      const sweepW = wide * 0.08;

      const step = 4.5;
      const barW = 1.8;
      const count = Math.max(1, Math.floor((wide - step) / step));
      const start = left + (wide - count * step) * 0.5;

      for (let i = 0; i <= count; i++) {
        const x = start + i * step;
        const u = (x - left) / wide;
        const open = Math.abs(opening(x));
        const loud = tpBarLevel(i, x < mid ? 0.0 : 2.9);
        const near = on > 0.01 ? Math.exp(-Math.pow((x - sweep) / sweepW, 2)) * on : 0;
        const edge = smoothstep(clamp01(u / 0.08)) * smoothstep(clamp01((1 - u) / 0.08));
        const reach = Math.max(0.8, half * open * loud * (1 + 0.14 * near));
        const alpha = Math.min(1, (0.22 + 0.5 * open) * edge + 0.35 * near);

        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        const bx = x - barW * 0.5;
        const by = cy - reach;
        const r = barW * 0.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, barW, reach * 2, r);
        else ctx.rect(bx, by, barW, reach * 2);
        ctx.fill();
      }

      // Crossing dotted volume curves
      const dotAlpha = 0.5 + 0.3 * on;
      ctx.fillStyle = `rgba(255,255,255,${dotAlpha.toFixed(3)})`;
      for (let x = left; x <= right; x += 1.2) {
        const o = opening(x);
        const y1 = cy - half * o;
        const y2 = cy + half * o;
        ctx.beginPath();
        ctx.arc(x, y1, 0.9, 0, TAU);
        ctx.arc(x, y2, 0.9, 0, TAU);
        ctx.fill();
      }

      const tweening = time < spanStart + 0.56 || time < onStart + 0.52;
      if (!disposed && ((on > 0.01 && anim) || tweening)) {
        raf = requestAnimationFrame(draw);
      } else {
        raf = 0;
      }
    };

    const kick = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(draw);
    };

    kick();

    return {
      setOptions(next = {}) {
        const now = performance.now() * 0.001;
        if (next.overlap !== undefined) {
          const clamped = clamp(next.overlap, 0.02, 0.9);
          if (clamped !== spanTo) {
            spanFrom = evalSpan(now);
            spanTo = clamped;
            spanStart = now;
            targetOverlap = clamped;
          }
        }
        if (next.active !== undefined) {
          const nextOn = next.active ? 1 : 0;
          if (nextOn !== onTo) {
            onFrom = evalOn(now);
            onTo = nextOn;
            onStart = now;
            targetActive = !!next.active;
          }
        }
        kick();
      },
      resize() {
        kick();
      },
      dispose() {
        disposed = true;
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
  }

  // ==========================================================================
  // 5. Transport Squash-Spring, Glass Toast, Full-Player & Hero/Gacha Polish
  // ==========================================================================

  // 5A. Play/Pause squash-and-spring micro-animation (0.11s squash + Spring(420, 0.34))
  function animatePlaySquash(el, onSwap) {
    if (!el) return;
    if (!animationsEnabled()) {
      if (typeof onSwap === "function") onSwap();
      return;
    }
    if (el.__v101SquashRaf) cancelAnimationFrame(el.__v101SquashRaf);

    const SQUASH_LOW = 0.5;
    const SQUASH_MS = 110;
    const squashCurve = (t) => {
      const x = clamp01(t);
      return x * x * (1.2 - 0.2 * x);
    };

    const started = performance.now();
    let last = started;
    let squashing = true;
    const spring = Spring.at(1.0);
    let swapped = false;

    const frame = (now) => {
      if (squashing) {
        const t = (now - started) / SQUASH_MS;
        const sc = 1.0 + (SQUASH_LOW - 1.0) * squashCurve(t);
        el.style.transform = `scale(${sc.toFixed(4)})`;
        if (t >= 1) {
          squashing = false;
          spring.x = SQUASH_LOW;
          spring.v = 0;
          if (!swapped && typeof onSwap === "function") {
            swapped = true;
            onSwap();
          }
        }
      } else {
        const dt = Math.min(0.05, (now - last) * 0.001);
        spring.step(1.0, 420.0, 0.34, dt);
        el.style.transform = spring.settled(1.0) ? "" : `scale(${spring.x.toFixed(4)})`;
        if (spring.settled(1.0)) {
          el.__v101SquashRaf = 0;
          return;
        }
      }
      last = now;
      el.__v101SquashRaf = requestAnimationFrame(frame);
    };
    el.__v101SquashRaf = requestAnimationFrame(frame);
  }

  // 5B. Floating Glass Toast (bottom-centered pill, #ff453a badge, 6.0s auto-dismiss, 0.40s iOS spring)
  let _toastHost = null;
  let _toastTimer = 0;
  let _toastPill = null;

  function showV101Toast(msg, type = "error") {
    if (!msg) return null;
    if (!_toastHost || !_toastHost.isConnected) {
      _toastHost = document.createElement("div");
      _toastHost.className = "v101-toast-host";
      document.body.appendChild(_toastHost);
    }

    clearTimeout(_toastTimer);
    if (_toastPill && _toastPill.isConnected) {
      _toastPill.remove();
    }

    const badgeChar = type === "success" ? "✓" : type === "info" ? "i" : "!";
    const pill = document.createElement("div");
    pill.className = "v101-toast-pill";
    pill.dataset.type = type;
    pill.innerHTML = `
      <span class="v101-toast-badge">${badgeChar}</span>
      <span class="v101-toast-msg">${escapeHtml(msg)}</span>
      <button class="v101-toast-close" type="button" aria-label="Dismiss">✕</button>
    `;

    const dismiss = () => {
      clearTimeout(_toastTimer);
      pill.classList.remove("v101-visible");
      setTimeout(() => {
        if (pill.isConnected) pill.remove();
      }, 420);
    };

    const closeBtn = pill.querySelector(".v101-toast-close");
    if (closeBtn) closeBtn.addEventListener("click", dismiss);

    _toastHost.appendChild(pill);
    _toastPill = pill;

    // Trigger 0.40s iOS spring entrance on next frame
    requestAnimationFrame(() => {
      pill.classList.add("v101-visible");
    });

    // Exact v1.0.1 SHOWN_FOR = 6.0s
    _toastTimer = setTimeout(dismiss, 6000);
    return { dismiss, el: pill };
  }

  // 5C. Full-Player Shared-Element Morph, Reflection/Dissolve & 1.6s Idle Controls Auto-Hide
  function morphFullPlayer(fpEl, fromRect, opening = true) {
    if (!fpEl || !animationsEnabled()) return;
    if (fromRect && fromRect.width > 0 && fromRect.height > 0) {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const dx = fromRect.left + fromRect.width * 0.5 - vw * 0.5;
      const dy = fromRect.top + fromRect.height * 0.5 - vh * 0.5;
      const sx = clamp(Math.max(fromRect.width / vw, fromRect.height / vh), 0.25, 0.96);
      fpEl.style.setProperty("--v101-fp-dx", `${dx.toFixed(1)}px`);
      fpEl.style.setProperty("--v101-fp-dy", `${dy.toFixed(1)}px`);
      fpEl.style.setProperty("--v101-fp-sx", sx.toFixed(3));
    }
    fpEl.classList.remove("v101-fp-morph-open", "v101-fp-morph-close");
    void fpEl.offsetWidth;
    fpEl.classList.add(opening ? "v101-fp-morph-open" : "v101-fp-morph-close");
  }

  function enhanceFullPlayerReflection(fpEl) {
    if (!fpEl) return;
    const deck = fpEl.querySelector(".fp-cover-deck, .fp-left-column");
    const img = deck ? deck.querySelector("img") : null;
    if (!deck || !img) return;
    deck.classList.add("v101-fp-reflection-wrap");
    let ref = deck.querySelector(":scope > img.v101-fp-reflection-img");
    if (!ref) {
      ref = document.createElement("img");
      ref.className = "v101-fp-reflection-img";
      ref.alt = "";
      deck.insertBefore(ref, deck.firstChild);
    }
    if (img.src && ref.src !== img.src) ref.src = img.src;
  }

  function attachFullPlayerIdle(fpEl, opts = {}) {
    if (!fpEl || fpEl.__v101IdleBound) return null;
    fpEl.__v101IdleBound = true;

    const idleMs = (opts.idleSeconds ?? 1.6) * 1000;
    let timer = 0;

    const isPaused = () => {
      if (typeof opts.isPlaying === "function") return !opts.isPlaying();
      return !!fpEl.querySelector(".fp-cover-deck.paused");
    };

    const wake = () => {
      fpEl.classList.remove("v101-controls-idle");
      clearTimeout(timer);
      if (fpEl.classList.contains("hidden") || isPaused()) return;
      timer = setTimeout(() => {
        if (!fpEl.classList.contains("hidden") && !isPaused()) {
          fpEl.classList.add("v101-controls-idle");
        }
      }, idleMs);
    };

    fpEl.addEventListener("pointermove", wake, { passive: true });
    fpEl.addEventListener("pointerdown", wake, { passive: true });
    fpEl.addEventListener("keydown", wake, { passive: true });

    return {
      wake,
      dispose() {
        clearTimeout(timer);
        fpEl.removeEventListener("pointermove", wake);
        fpEl.removeEventListener("pointerdown", wake);
        fpEl.removeEventListener("keydown", wake);
        fpEl.classList.remove("v101-controls-idle");
        fpEl.__v101IdleBound = false;
      }
    };
  }

  // 5D. Hero 2-Finger Horizontal Trackpad Swipe + Gacha Reel Color Glow & Win-Burst Ring
  function attachHeroSwipe(stageEl, callbacks = {}) {
    if (!stageEl || stageEl.__v101SwipeBound) return null;
    stageEl.__v101SwipeBound = true;

    let travel = 0;
    let lastWheel = 0;
    let lastFire = 0;

    const fireDirection = (dir) => {
      if (dir > 0) {
        if (typeof callbacks.onNext === "function") callbacks.onNext();
        else {
          const nextBtn = stageEl.parentElement?.querySelector(".hero-next, [data-hero-next]") || document.querySelector("#hero-dots .active + button");
          if (nextBtn) nextBtn.click();
        }
      } else {
        if (typeof callbacks.onPrev === "function") callbacks.onPrev();
        else {
          const prevBtn = stageEl.parentElement?.querySelector(".hero-prev, [data-hero-prev]");
          if (prevBtn) prevBtn.click();
          else {
            const dots = document.querySelectorAll("#hero-dots button");
            const activeIdx = Array.from(dots).findIndex((b) => b.classList.contains("active"));
            if (activeIdx > 0) dots[activeIdx - 1].click();
          }
        }
      }
    };

    const onWheel = (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.15 || Math.abs(e.deltaX) < 1.5) return;
      const now = performance.now();
      if (now - lastWheel > 180) travel = 0;
      lastWheel = now;
      travel += e.deltaX;
      if (now - lastFire > 420 && Math.abs(travel) >= 64) {
        e.preventDefault();
        lastFire = now;
        const dir = travel > 0 ? 1 : -1;
        travel = 0;
        fireDirection(dir);
      }
    };

    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return {
      dispose() {
        stageEl.removeEventListener("wheel", onWheel);
        stageEl.__v101SwipeBound = false;
      }
    };
  }

  function enhanceGachaReel(wrapEl, color = "rgba(240, 144, 141, 0.36)", alpha = 0.55) {
    if (!wrapEl) return;
    wrapEl.classList.add("v101-gacha-enhanced");
    wrapEl.style.setProperty("--v101-gacha-glow", color);
    wrapEl.style.setProperty("--v101-gacha-glow-alpha", String(clamp01(alpha)));
  }

  function triggerGachaWinBurst(containerEl, accentColor = "#f0908d") {
    if (!containerEl || !animationsEnabled()) return;
    const cs = getComputedStyle(containerEl);
    if (cs.position === "static") containerEl.style.position = "relative";

    const ring = document.createElement("div");
    ring.className = "v101-gacha-burst-ring";
    ring.style.setProperty("--v101-gacha-burst-color", accentColor);
    containerEl.appendChild(ring);
    setTimeout(() => {
      if (ring.isConnected) ring.remove();
    }, 1150);

    // Damped cosine win pop matching hero.rs GachaPhase::Landed
    const target = containerEl.querySelector(".gacha-reel-wrap, .gacha-pointer") || containerEl;
    const started = performance.now();
    const popFrame = (now) => {
      const bt = clamp01((now - started) / 1100);
      if (bt >= 1) {
        target.style.transform = "";
        return;
      }
      const pop =
        bt < 0.14
          ? 1.0 + (bt / 0.14) * 0.1
          : 1.0 + 0.1 * Math.exp(-(bt - 0.14) * 6.0) * Math.cos((bt - 0.14) * 18.0);
      target.style.transform = `scale(${pop.toFixed(4)})`;
      requestAnimationFrame(popFrame);
    };
    requestAnimationFrame(popFrame);
  }

  // ==========================================================================
  // 6. Animated First-User Onboarding & 7-Layer Mochy Girl Sprite Rig
  //    (Exact port of native/src/shell/onboarding_girl.rs & onboarding.rs)
  // ==========================================================================

  const GIRL_RIG = {
    FRAME_LEFT: 225.0,
    FRAME_TOP: 178.0,
    FRAME_WIDTH: 1149.0,
    FRAME_HEIGHT: 1858.0,
    BASE: { x: 255.0, y: 208.0, w: 1079.0, h: 1828.0 },
    HAIR: { x: 421.0, y: 210.0, w: 631.0, h: 637.0 },
    EYE_L: { x: 563.0, y: 507.0, w: 127.0, h: 70.0 },
    EYE_R: { x: 769.0, y: 543.0, w: 126.0, h: 73.0 },
    EYE_L_SHUT: { x: 562.0, y: 528.0, w: 122.0, h: 37.0 },
    EYE_R_SHUT: { x: 778.0, y: 571.0, w: 125.0, h: 32.0 },
    MOUTH: { x: 663.0, y: 636.0, w: 98.0, h: 107.0 },
    HAND: { x: 978.0, y: 762.0, w: 356.0, h: 282.0 },
    MOTION: { x: 938.0, y: 763.0, w: 79.0, h: 217.0 },
    PHONE_CX: 1141.9,
    PHONE_CY: 845.4,
    PHONE_BOX_W: 340.0,
    PHONE_BOX_H: 590.0,
    LOOP_SECS: 8.0
  };
  GIRL_RIG.EYE_L_LID = GIRL_RIG.EYE_L_SHUT.y + GIRL_RIG.EYE_L_SHUT.h * 0.8;
  GIRL_RIG.EYE_R_LID = GIRL_RIG.EYE_R_SHUT.y + GIRL_RIG.EYE_R_SHUT.h * 0.8;
  GIRL_RIG.MOUTH_TOP = GIRL_RIG.MOUTH.y + 10.0;

  const PHONE_SVG_STRING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 590" width="340" height="590">
  <defs>
    <linearGradient id="scr" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#5C5C5C"/>
      <stop offset="100%" stop-color="#3B3B3B"/>
    </linearGradient>
  </defs>
  <g transform="translate(170 295) rotate(6.31) translate(-124.85 -268.9)">
    <rect x="0" y="0" width="249.7" height="537.8" rx="26" fill="#FFFFFF"/>
    <rect x="2.6" y="2.6" width="244.5" height="532.6" rx="23.4" fill="#000000"/>
    <rect x="6.0" y="6.0" width="237.7" height="525.8" rx="20.0" fill="url(#scr)"/>
    <g transform="translate(72 214) scale(0.78)">
      <path d="M107.83 45.93C124.5 55.55 124.5 79.61 107.83 89.23L52.33 121.27C35.66 130.9 14.83 118.87 14.83 99.62V35.54C14.83 16.29 35.66 4.26 52.33 13.89L107.83 45.93Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.92" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M41.33 61.58L52.83 47.58L64.33 61.58" fill="none" stroke="#FFFFFF" stroke-opacity="0.92" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M54.65 74.58C56.2 83.02 66.2 98.28 87.27 99.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.92" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>
</svg>`;

  function girlBlinkCurve(s) {
    if (s < 0.0) return 1.0;
    if (s < 0.12) return 1.0 - smoothstep(0.0, 0.12, s);
    if (s < 0.18) return 0.0;
    if (s < 0.4) return smoothstep(0.18, 0.4, s);
    return 1.0;
  }

  class MochyGirlRig {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.assetBase = opts.assetBase || "assets/onboarding/";
      this.animated = opts.animated !== undefined ? !!opts.animated : animationsEnabled();
      this.images = {};
      this.loaded = false;
      this.raf = 0;
      this.disposed = false;
      this.started = performance.now();

      // Stochastic blink state (matches onboarding_girl.rs: 22% double-blink chance)
      this.blinkAt = 1.6;
      this.blinkTwice = false;
      this._seed = 0x243f6a88;

      this._loadAssets();
    }

    _nextRand() {
      // Deterministic xorshift32 PRNG in [0, 1)
      let x = this._seed | 0;
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      this._seed = x;
      return ((x >>> 0) % 16777216) / 16777216;
    }

    _blinkOpen(t) {
      if (t < this.blinkAt - 6.0) {
        this.blinkAt = t + 1.6;
      }
      while (t > this.blinkAt + 1.0) {
        this.blinkAt += 2.4 + this._nextRand() * 3.4;
        this.blinkTwice = this._nextRand() < 0.22;
      }
      const s = t - this.blinkAt;
      const second = this.blinkTwice ? girlBlinkCurve(s - 0.42) : 1.0;
      return Math.min(girlBlinkCurve(s), second);
    }

    _loadAssets() {
      const files = {
        base: "onboarding_girl_base.webp",
        hair: "onboarding_girl_hair.webp",
        eye_l: "onboarding_girl_eye_l.webp",
        eye_r: "onboarding_girl_eye_r.webp",
        eye_l_shut: "onboarding_girl_eye_l_closed.webp",
        eye_r_shut: "onboarding_girl_eye_r_closed.webp",
        mouth: "onboarding_girl_mouth.webp",
        hand: "onboarding_girl_phone_hand.webp",
        motion: "onboarding_girl_motion.webp"
      };
      const keys = Object.keys(files);
      let remaining = keys.length + 1;
      const doneOne = () => {
        remaining--;
        if (remaining <= 0) {
          this.loaded = true;
          this.render((performance.now() - this.started) * 0.001, 1.0);
        }
      };

      for (const k of keys) {
        const img = new Image();
        img.onload = doneOne;
        img.onerror = doneOne;
        img.src = this.assetBase + files[k];
        this.images[k] = img;
      }

      // Procedural tilted Mochy phone SVG -> Image
      const phoneImg = new Image();
      phoneImg.onload = doneOne;
      phoneImg.onerror = doneOne;
      phoneImg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(PHONE_SVG_STRING);
      this.images.phone = phoneImg;
    }

    _drawEye(openImg, openL, shutImg, shutL, lidY, amount, ox, oy, scale, dx, dy, opacity) {
      const ctx = this.ctx;
      const t = clamp01((amount - 0.12) / 0.33);
      const shown = t * t * (3 - 2 * t);
      if (shown > 0.001 && openImg && openImg.complete && openImg.naturalWidth > 0) {
        const sy = 0.15 + 0.85 * amount;
        const eh = openL.h * sy;
        const ey = lidY + (openL.y - lidY) * sy + dy;
        ctx.globalAlpha = opacity * shown;
        ctx.drawImage(
          openImg,
          ox + (openL.x + dx - GIRL_RIG.FRAME_LEFT) * scale,
          oy + (ey - GIRL_RIG.FRAME_TOP) * scale,
          openL.w * scale,
          eh * scale
        );
      }
      if (shown < 0.999 && shutImg && shutImg.complete && shutImg.naturalWidth > 0) {
        ctx.globalAlpha = opacity * (1 - shown);
        ctx.drawImage(
          shutImg,
          ox + (shutL.x + dx - GIRL_RIG.FRAME_LEFT) * scale,
          oy + (shutL.y + dy - GIRL_RIG.FRAME_TOP) * scale,
          shutL.w * scale,
          shutL.h * scale
        );
      }
      ctx.globalAlpha = opacity;
    }

    render(t, opacity = 1.0) {
      const ctx = this.ctx;
      if (!ctx || this.disposed || opacity <= 0.001) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = this.canvas.clientWidth || 420;
      const cssH = this.canvas.clientHeight || 680;
      const bw = Math.max(1, Math.round(cssW * dpr));
      const bh = Math.max(1, Math.round(cssH * dpr));
      if (this.canvas.width !== bw || this.canvas.height !== bh) {
        this.canvas.width = bw;
        this.canvas.height = bh;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const scale = Math.min(cssW / GIRL_RIG.FRAME_WIDTH, cssH / GIRL_RIG.FRAME_HEIGHT);
      const drawW = GIRL_RIG.FRAME_WIDTH * scale;
      const drawH = GIRL_RIG.FRAME_HEIGHT * scale;
      const ox = (cssW - drawW) * 0.5;
      const oy = cssH - drawH;

      let breath = 0,
        headDx = 0,
        headDy = 0,
        hairDx = 0,
        hairDy = 0,
        phoneX = 0,
        phoneY = 0,
        eyesOpen = 1,
        mouthOpen = 1;

      if (this.animated) {
        const turn = TAU * (t / GIRL_RIG.LOOP_SECS);
        breath = Math.sin(turn * 2.0);
        const headSway = 0.75 * Math.sin(turn) + 0.2 * Math.sin(turn * 2.0 + 0.8);
        headDx = headSway * 2.2;
        headDy = -breath * 2.0;
        const swell = 1.0 + 0.22 * Math.sin(turn);
        hairDx = headDx + 4.4 * swell * Math.sin(turn * 2.0 - 0.6);
        hairDy = headDy - 1.1 * Math.abs(Math.sin(turn * 2.0));
        phoneX = 1.8 * Math.sin(turn + 2.4);
        phoneY = 2.6 * Math.sin(turn * 2.0 + 0.5);
        eyesOpen = this._blinkOpen(t);
        mouthOpen = 1.0 - 0.07 * (0.5 - 0.5 * Math.cos(turn * 2.0));
      }

      const drawLayer = (img, box, dx = 0, dy = 0) => {
        if (!img || !img.complete || img.naturalWidth === 0) return;
        ctx.drawImage(
          img,
          ox + (box.x - GIRL_RIG.FRAME_LEFT + dx) * scale,
          oy + (box.y - GIRL_RIG.FRAME_TOP + dy) * scale,
          box.w * scale,
          box.h * scale
        );
      };

      const breathScale = 1.0 + 0.0045 * breath;
      const pivotX = ox + drawW * 0.5;
      const pivotY = oy + drawH;

      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.translate(pivotX, pivotY);
      ctx.scale(breathScale, breathScale);
      ctx.translate(-pivotX, -pivotY);

      // Layer 1: Base body & green hoodie
      drawLayer(this.images.base, GIRL_RIG.BASE, 0, 0);

      // Layer 2: Open/closed eyes with squash-toward-lid crossfade
      this._drawEye(
        this.images.eye_l,
        GIRL_RIG.EYE_L,
        this.images.eye_l_shut,
        GIRL_RIG.EYE_L_SHUT,
        GIRL_RIG.EYE_L_LID,
        eyesOpen,
        ox,
        oy,
        scale,
        headDx,
        headDy,
        opacity
      );
      this._drawEye(
        this.images.eye_r,
        GIRL_RIG.EYE_R,
        this.images.eye_r_shut,
        GIRL_RIG.EYE_R_SHUT,
        GIRL_RIG.EYE_R_LID,
        eyesOpen,
        ox,
        oy,
        scale,
        headDx,
        headDy,
        opacity
      );

      // Layer 3: Mouth breathing from top lip
      if (this.images.mouth && this.images.mouth.complete && this.images.mouth.naturalWidth > 0) {
        const mw = GIRL_RIG.MOUTH.w * (1.0 + 0.05 * (1.0 - mouthOpen));
        const mh = GIRL_RIG.MOUTH.h * mouthOpen;
        const mx = GIRL_RIG.MOUTH.x + (GIRL_RIG.MOUTH.w - mw) * 0.5 + headDx;
        const my = GIRL_RIG.MOUTH_TOP + (GIRL_RIG.MOUTH.y - GIRL_RIG.MOUTH_TOP) * mouthOpen + headDy;
        ctx.drawImage(
          this.images.mouth,
          ox + (mx - GIRL_RIG.FRAME_LEFT) * scale,
          oy + (my - GIRL_RIG.FRAME_TOP) * scale,
          mw * scale,
          mh * scale
        );
      }

      // Layer 4: Flowing blue hair
      drawLayer(this.images.hair, GIRL_RIG.HAIR, hairDx, hairDy);

      // Layer 5: Tilted Mochy phone
      const phoneBox = {
        x: GIRL_RIG.PHONE_CX - GIRL_RIG.PHONE_BOX_W * 0.5,
        y: GIRL_RIG.PHONE_CY - GIRL_RIG.PHONE_BOX_H * 0.5,
        w: GIRL_RIG.PHONE_BOX_W,
        h: GIRL_RIG.PHONE_BOX_H
      };
      drawLayer(this.images.phone, phoneBox, phoneX, phoneY);

      // Layer 6: Sleeve motion lines (half follow)
      drawLayer(this.images.motion, GIRL_RIG.MOTION, phoneX * 0.5, phoneY * 0.5);

      // Layer 7: Foreground phone hand wrapping the phone
      drawLayer(this.images.hand, GIRL_RIG.HAND, phoneX, phoneY);

      ctx.restore();
    }

    start() {
      if (this.raf || this.disposed) return;
      const tick = (now) => {
        if (this.disposed) return;
        const t = (now - this.started) * 0.001;
        this.render(t, 1.0);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }

    stop() {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }

    dispose() {
      this.disposed = true;
      this.stop();
    }
  }

  // Dot-matrix shimmer canvas renderer (24px spacing on Splash, 22px on Welcome panel)
  function startDotMatrix(canvas, opts = {}) {
    if (!canvas) return { dispose() {} };
    const ctx = canvas.getContext("2d");
    if (!ctx) return { dispose() {} };
    const spacing = opts.spacing || 24.0;
    const dotSize = opts.dotSize || 2.2;
    const baseAlpha = opts.alpha || 0.13;
    const animated = opts.animated !== undefined ? !!opts.animated : animationsEnabled();
    const started = performance.now();
    let raf = 0;
    let disposed = false;

    const frame = (now) => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || window.innerWidth || 800;
      const h = canvas.clientHeight || window.innerHeight || 600;
      const bw = Math.max(1, Math.round(w * dpr));
      const bh = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const time = (now - started) * 0.001;
      const r = dotSize * 0.5;
      for (let y = spacing * 0.5; y < h; y += spacing) {
        for (let x = spacing * 0.5; x < w; x += spacing) {
          const shimmer = animated
            ? 0.68 + 0.32 * (Math.sin(x * 0.007 + y * 0.005 - time * 1.1) * 0.5 + 0.5)
            : 0.85;
          ctx.fillStyle = `rgba(255,255,255,${(baseAlpha * shimmer).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
        }
      }
      if (animated) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return {
      dispose() {
        disposed = true;
        cancelAnimationFrame(raf);
      }
    };
  }

  const OB_ICONS = {
    mochy: `<svg viewBox="55.67 50.42 135.16 135.16" width="100%" height="100%" fill="none"><path d="M163.5 96.3493C180.167 105.972 180.167 130.028 163.5 139.651L108 171.694C91.3333 181.316 70.5 169.288 70.5 150.043V85.9569C70.5 66.7119 91.3333 54.6838 108 64.3063L163.5 96.3493Z" stroke="currentColor" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/><path d="M97 112L108.5 98L120 112" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M110.325 125C111.871 133.439 121.868 148.704 142.944 149.92" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    phone: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><line x1="11" y1="18" x2="13" y2="18"/></svg>`,
    sparkles: `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 2L14.4 8.6L21 11L14.4 13.4L12 20L9.6 13.4L3 11L9.6 8.6L12 2Z"/></svg>`,
    chevron: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9.5 6 15.5 12 9.5 18"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    profile: `<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>`,
    chevronsArt: `<svg class="v101-ob-chevrons" viewBox="0 0 480 220" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="M138 22 L42 96 C26 108 26 112 42 124 L138 198 C154 210 174 198 164 180 L88 110 L164 40 C174 22 154 10 138 22 Z"/><path d="M292 22 L196 96 C180 108 180 112 196 124 L292 198 C308 210 328 198 318 180 L242 110 L318 40 C328 22 308 10 292 22 Z"/><path d="M446 22 L350 96 C334 108 334 112 350 124 L446 198 C462 210 482 198 472 180 L396 110 L472 40 C482 22 462 10 446 22 Z"/></g></svg>`,
    letArt: `<svg class="v101-ob-let" viewBox="0 0 480 180" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="3.2" stroke-linejoin="miter"><path d="M22 18 H64 V126 H134 V162 H22 Z"/><path d="M162 18 H280 V52 H204 V72 H270 V106 H204 V128 H284 V162 H162 Z"/><path d="M306 18 H446 V54 H397 V162 H355 V54 H306 Z"/></g></svg>`
  };

  let _activeOnboarding = null;

  function openOnboarding(opts = {}) {
    if (_activeOnboarding) _activeOnboarding.close(true);

    const overlay = document.createElement("div");
    overlay.className = "v101-ob-overlay";
    overlay.innerHTML = `<div class="v101-ob-stage"></div>`;
    const stage = overlay.querySelector(".v101-ob-stage");
    document.body.appendChild(overlay);

    const state = {
      step: opts.step || "splash", // "splash" | "first" | "importer" | "profile" | "welcome"
      username: opts.username || "",
      avatarUrl: opts.avatarUrl || "",
      shareLocal: true,
      completing: false,
      exitProgress: 0,
      cleanup: []
    };

    const runCleanup = () => {
      while (state.cleanup.length) {
        try {
          state.cleanup.pop()();
        } catch (_) {}
      }
    };

    const close = (immediate = false) => {
      if (immediate) {
        runCleanup();
        if (overlay.isConnected) overlay.remove();
        if (_activeOnboarding && _activeOnboarding.overlay === overlay) _activeOnboarding = null;
        return;
      }
      if (state.completing) return;
      state.completing = true;
      const anim = animationsEnabled();
      const started = performance.now();
      const exitFrame = (now) => {
        const dt = (now - started) * 0.001;
        state.exitProgress = anim ? clamp01(dt * 2.8) : 1;
        const e = Curve.Ios(state.exitProgress);
        overlay.style.opacity = String(1 - e);
        overlay.style.transform = `scale(${(1 + 0.03 * e).toFixed(4)})`;
        if (state.exitProgress >= 0.999) {
          runCleanup();
          if (overlay.isConnected) overlay.remove();
          if (_activeOnboarding && _activeOnboarding.overlay === overlay) _activeOnboarding = null;
          try {
            localStorage.setItem("mochy.onboarding.completed", "true");
            if (state.username.trim()) localStorage.setItem("mochy.profile.name", state.username.trim());
          } catch (_) {}
          if (typeof opts.onComplete === "function") {
            opts.onComplete({ username: state.username.trim(), avatarUrl: state.avatarUrl });
          }
          return;
        }
        requestAnimationFrame(exitFrame);
      };
      requestAnimationFrame(exitFrame);
    };

    const openPhoneModal = () => {
      const scrim = document.createElement("div");
      scrim.className = "v101-ob-modal-scrim";
      let modalMode = "connect"; // "connect" | "syncing" | "allset"
      let pairingCode = opts.pairingCode || String(Math.floor(100000 + Math.random() * 900000));
      let modalTimer = 0;

      const closeModal = () => {
        clearTimeout(modalTimer);
        if (scrim.isConnected) scrim.remove();
      };

      const renderModal = () => {
        if (modalMode === "connect") {
          const spaced = pairingCode.split("").join("  ");
          scrim.innerHTML = `
            <div class="v101-ob-modal-card">
              <button class="v101-ob-modal-close" type="button" aria-label="Close">✕</button>
              <div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;min-width:0;">
                <div style="display:flex;flex-direction:column;gap:14px;">
                  <div class="v101-ob-phone-sil"><div style="width:22px;height:22px;">${OB_ICONS.mochy}</div></div>
                  <div style="font-size:32px;font-weight:800;letter-spacing:-0.025em;line-height:1.12;">Lets connect to<br/>your phone</div>
                  <div style="font-size:14.5px;color:rgba(255,255,255,0.64);">open Settings → Device integration → Add device</div>
                </div>
                <div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start;">
                  <div style="font-size:15px;font-weight:700;color:rgba(255,255,255,0.64);">Options</div>
                  <button class="v101-ob-opt-pill" type="button" data-ob-toggle-local>
                    <span>Sync local &amp; downloaded too</span>
                    <span style="opacity:${state.shareLocal ? "1" : "0.45"};">${state.shareLocal ? "ON" : "OFF"}</span>
                  </button>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;justify-content:flex-end;gap:14px;padding:0 12px 6px 28px;">
                <div style="font-size:34px;font-weight:800;color:rgba(255,255,255,0.76);letter-spacing:-0.02em;">Code</div>
                <div class="v101-ob-code-digits">${escapeHtml(spaced)}</div>
                <button class="v101-ob-opt-pill" type="button" data-ob-sim-sync style="margin-top:8px;justify-content:center;">Continue after pairing →</button>
              </div>
            </div>
          `;
          scrim.querySelector("[data-ob-toggle-local]")?.addEventListener("click", () => {
            state.shareLocal = !state.shareLocal;
            renderModal();
          });
          scrim.querySelector("[data-ob-sim-sync]")?.addEventListener("click", () => {
            modalMode = "syncing";
            renderModal();
          });
        } else if (modalMode === "syncing") {
          scrim.innerHTML = `
            <div class="v101-ob-modal-card" style="flex-direction:column;justify-content:space-between;padding:88px 64px 68px;">
              <button class="v101-ob-modal-close" type="button" aria-label="Close">✕</button>
              <div style="display:flex;flex-direction:column;gap:22px;">
                <div class="v101-ob-phone-sil"><div style="width:22px;height:22px;">${OB_ICONS.mochy}</div></div>
                <div style="font-size:32px;font-weight:800;letter-spacing:-0.02em;">syncing...</div>
              </div>
              <div class="v101-ob-sync-bar"><div class="v101-ob-sync-fill" id="v101-ob-sync-fill"></div></div>
            </div>
          `;
          requestAnimationFrame(() => {
            const fill = scrim.querySelector("#v101-ob-sync-fill");
            if (fill) fill.style.width = "92%";
          });
          modalTimer = setTimeout(() => {
            modalMode = "allset";
            renderModal();
          }, 1500);
        } else {
          const display = state.username.trim() || "friend";
          scrim.innerHTML = `
            <div class="v101-ob-modal-card" style="flex-direction:column;align-items:center;justify-content:center;gap:28px;cursor:pointer;" data-ob-allset>
              <button class="v101-ob-modal-close" type="button" aria-label="Close">✕</button>
              <div class="v101-ob-ticket-avatar" style="width:144px;height:144px;border-radius:72px;">
                ${state.avatarUrl ? `<img src="${escapeHtml(state.avatarUrl)}" alt="" />` : OB_ICONS.profile}
              </div>
              <div style="font-size:28px;font-weight:800;letter-spacing:-0.02em;">all set, ${escapeHtml(display)}!</div>
            </div>
          `;
          const advance = () => {
            closeModal();
            go("welcome");
          };
          scrim.querySelector("[data-ob-allset]")?.addEventListener("click", advance);
          modalTimer = setTimeout(advance, 1800);
        }

        scrim.querySelector(".v101-ob-modal-close")?.addEventListener("click", (e) => {
          e.stopPropagation();
          closeModal();
        });
      };

      scrim.addEventListener("click", (e) => {
        if (e.target === scrim) closeModal();
      });

      // Ask Tauri backend to open pairing if available
      if (window.__TAURI__?.core?.invoke) {
        window.__TAURI__.core
          .invoke("link_pairing_open")
          .then((res) => {
            if (res && res.code) {
              pairingCode = String(res.code);
              if (modalMode === "connect") renderModal();
            }
          })
          .catch(() => {});
      }

      renderModal();
      overlay.appendChild(scrim);
      state.cleanup.push(closeModal);
    };

    const go = (nextStep) => {
      runCleanup();
      state.step = nextStep;
      renderStep();
    };

    const renderStep = () => {
      if (state.step === "splash") {
        stage.innerHTML = `
          <canvas class="v101-ob-dot-canvas" id="v101-ob-dots"></canvas>
          <div class="v101-ob-splash" id="v101-ob-splash-hit">
            <div class="v101-ob-splash-left">
              <div class="v101-ob-logo v101-ob-stagger" style="--v101-delay:40ms;">${OB_ICONS.mochy}</div>
              <div class="v101-ob-title v101-ob-stagger" style="--v101-delay:160ms;">Hello, Stranger!</div>
              <div class="v101-ob-sub v101-ob-stagger" id="v101-ob-sub" style="--v101-delay:280ms;">loading mochy-desktop</div>
              <div class="v101-ob-loader-track v101-ob-stagger" style="--v101-delay:280ms;">
                <div class="v101-ob-loader-fill" id="v101-ob-loader-fill"></div>
              </div>
            </div>
            <canvas class="v101-ob-girl-canvas" id="v101-ob-girl"></canvas>
          </div>
        `;

        const dotCanvas = stage.querySelector("#v101-ob-dots");
        const dotCtrl = startDotMatrix(dotCanvas, { spacing: 24.0, dotSize: 2.2, alpha: 0.13 });
        state.cleanup.push(() => dotCtrl.dispose());

        const girlCanvas = stage.querySelector("#v101-ob-girl");
        const rig = new MochyGirlRig(girlCanvas, { assetBase: opts.assetBase || "assets/onboarding/" });
        rig.start();
        state.cleanup.push(() => rig.dispose());

        const hit = stage.querySelector("#v101-ob-splash-hit");
        const fill = stage.querySelector("#v101-ob-loader-fill");
        const sub = stage.querySelector("#v101-ob-sub");
        const splashSecs = opts.splashSecs || 2.6;
        const started = performance.now();
        let splashRaf = 0;

        const tickSplash = (now) => {
          const age = (now - started) * 0.001;
          const frac = Curve.Ios(clamp01(age / splashSecs));
          if (fill) fill.style.width = `${(frac * 100).toFixed(2)}%`;
          if (sub) {
            const dotsN = Math.floor(age * 2.4) % 4;
            sub.textContent = "loading mochy-desktop" + ".".repeat(dotsN);
          }
          if (!opts.pinned && age >= splashSecs) {
            go("first");
            return;
          }
          splashRaf = requestAnimationFrame(tickSplash);
        };
        splashRaf = requestAnimationFrame(tickSplash);
        state.cleanup.push(() => cancelAnimationFrame(splashRaf));

        if (hit && !opts.pinned) {
          const onClick = () => go("first");
          hit.addEventListener("click", onClick);
          state.cleanup.push(() => hit.removeEventListener("click", onClick));
        }
        return;
      }

      if (state.step === "first") {
        stage.innerHTML = `
          <div class="v101-ob-screen">
            <div class="v101-ob-logo v101-ob-stagger" style="width:76px;height:76px;margin-bottom:26px;--v101-delay:0ms;">${OB_ICONS.mochy}</div>
            <div class="v101-ob-h1 v101-ob-stagger" style="--v101-delay:100ms;">Looks like it's the first time you are here!</div>
            <div class="v101-ob-h2 v101-ob-stagger" style="--v101-delay:180ms;">have you ever used mochy on android phone?</div>
            <div class="v101-ob-cards">
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:280ms;" type="button" data-ob-yes>
                <span class="v101-ob-card-badge">${OB_ICONS.phone}</span>
                <span>
                  <div class="v101-ob-card-title">Yes</div>
                  <div class="v101-ob-card-sub">let's sync it</div>
                </span>
              </button>
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:360ms;" type="button" data-ob-no>
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span>
                  <div class="v101-ob-card-title">No</div>
                  <div class="v101-ob-card-sub">start from scratch</div>
                </span>
              </button>
            </div>
          </div>
        `;
        stage.querySelector("[data-ob-yes]")?.addEventListener("click", openPhoneModal);
        stage.querySelector("[data-ob-no]")?.addEventListener("click", () => go("importer"));
        return;
      }

      if (state.step === "importer") {
        stage.innerHTML = `
          <div class="v101-ob-screen top-aligned">
            <div class="v101-ob-crumb">
              <span style="width:22px;height:22px;display:inline-flex;opacity:0.55;">${OB_ICONS.mochy}</span>
              <button type="button" data-ob-crumb="first">mochy onboarding</button>
              <span>&gt;</span>
              <span class="current">Importer</span>
            </div>
            <div class="v101-ob-h1 v101-ob-stagger" style="--v101-delay:40ms;margin-bottom:28px;">Lets Import from your fav music app</div>
            <div class="v101-ob-cards">
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:120ms;" type="button" data-ob-imp="spotify">
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span><div class="v101-ob-card-title">Spotify</div><div class="v101-ob-card-sub">Import playlists</div></span>
              </button>
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:180ms;" type="button" data-ob-imp="apple">
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span><div class="v101-ob-card-title">Apple Music</div><div class="v101-ob-card-sub">Import library</div></span>
              </button>
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:240ms;" type="button" data-ob-imp="ytm">
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span><div class="v101-ob-card-title">YouTube Music</div><div class="v101-ob-card-sub">Built into Mochy</div></span>
              </button>
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:300ms;" type="button" data-ob-imp="local">
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span><div class="v101-ob-card-title">Local music</div><div class="v101-ob-card-sub">Add a folder</div></span>
              </button>
            </div>
            <div class="v101-ob-or">or</div>
            <div class="v101-ob-cards">
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:380ms;" type="button" data-ob-imp="backup">
                <span class="v101-ob-card-badge">${OB_ICONS.sparkles}</span>
                <span><div class="v101-ob-card-title">Mochy Backup</div><div class="v101-ob-card-sub">Import .json file</div></span>
              </button>
              <button class="v101-ob-card v101-ob-stagger" style="--v101-delay:440ms;" type="button" data-ob-imp="phone">
                <span class="v101-ob-card-badge">${OB_ICONS.phone}</span>
                <span><div class="v101-ob-card-title">Android Phone</div><div class="v101-ob-card-sub">Sync over Wi-Fi</div></span>
              </button>
            </div>
            <button class="v101-ob-skip-btn" type="button" data-ob-skip>SKIP ${OB_ICONS.chevron}</button>
          </div>
        `;
        stage.querySelector("[data-ob-crumb='first']")?.addEventListener("click", () => go("first"));
        stage.querySelector("[data-ob-skip]")?.addEventListener("click", () => go("profile"));
        stage.querySelectorAll("[data-ob-imp]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const kind = btn.dataset.obImp;
            if (kind === "phone") openPhoneModal();
            else if (kind === "ytm") showV101Toast("YouTube Music is already built into Mochy.", "info");
            else if (kind === "local") showV101Toast("You can index local music folders in Settings → Library.", "info");
            else showV101Toast("Importer ready — you can also import a Mochy backup JSON anytime.", "info");
          });
        });
        return;
      }

      if (state.step === "profile") {
        stage.innerHTML = `
          <div class="v101-ob-screen top-aligned">
            <div class="v101-ob-crumb">
              <span style="width:22px;height:22px;display:inline-flex;opacity:0.55;">${OB_ICONS.mochy}</span>
              <button type="button" data-ob-crumb="first">mochy onboarding</button>
              <span>&gt;</span>
              <button type="button" data-ob-crumb="importer">Importer</button>
              <span>&gt;</span>
              <span class="current">Profile Creator</span>
            </div>
            <div class="v101-ob-h1 v101-ob-stagger" style="--v101-delay:40ms;">Lets create your profile</div>
            <div style="font-size:22px;font-weight:700;margin-top:4px;" class="v101-ob-stagger" style="--v101-delay:120ms;">make it cool</div>
            <div class="v101-ob-profile-card v101-ob-stagger" style="--v101-delay:220ms;">
              <input type="file" accept="image/png,image/jpeg,image/webp" id="v101-ob-avatar-file" hidden />
              <button class="v101-ob-avatar-btn" type="button" id="v101-ob-avatar-btn" title="Choose profile picture">
                ${state.avatarUrl ? `<img src="${escapeHtml(state.avatarUrl)}" alt="" />` : OB_ICONS.plus}
              </button>
              <div>
                <label class="v101-ob-field-label" for="v101-ob-name-input">Username</label>
                <input class="v101-ob-input" id="v101-ob-name-input" type="text" maxlength="32" placeholder="Your name" value="${escapeHtml(state.username)}" />
              </div>
            </div>
            <button class="v101-ob-next-circle" type="button" id="v101-ob-prof-next" aria-label="Continue">${OB_ICONS.chevron}</button>
          </div>
        `;
        stage.querySelector("[data-ob-crumb='first']")?.addEventListener("click", () => go("first"));
        stage.querySelector("[data-ob-crumb='importer']")?.addEventListener("click", () => go("importer"));
        const fileInput = stage.querySelector("#v101-ob-avatar-file");
        const avBtn = stage.querySelector("#v101-ob-avatar-btn");
        const nameInput = stage.querySelector("#v101-ob-name-input");
        const nextBtn = stage.querySelector("#v101-ob-prof-next");

        avBtn?.addEventListener("click", () => fileInput?.click());
        fileInput?.addEventListener("change", () => {
          const f = fileInput.files && fileInput.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            state.avatarUrl = String(reader.result || "");
            if (avBtn) avBtn.innerHTML = `<img src="${escapeHtml(state.avatarUrl)}" alt="" />`;
          };
          reader.readAsDataURL(f);
        });
        nameInput?.addEventListener("input", () => {
          state.username = nameInput.value;
        });
        nameInput?.addEventListener("keydown", (e) => {
          if (e.key === "Enter") go("welcome");
        });
        nextBtn?.addEventListener("click", () => go("welcome"));
        return;
      }

      // Step 4: Welcome Swipe-Left Panel with spring-back (tau = 0.14s) and exit fade (scale 1.0 -> 1.03)
      const displayName = state.username.trim() || "Stranger";
      stage.innerHTML = `
        <div class="v101-ob-welcome">
          <div class="v101-ob-welcome-left">
            <div class="v101-ob-crumb" style="margin-bottom:0;">
              <span style="width:22px;height:22px;display:inline-flex;opacity:0.55;">${OB_ICONS.mochy}</span>
              <span>welcome to mochy</span>
            </div>
            <div class="v101-ob-welcome-center">
              <div class="v101-ob-h1 v101-ob-stagger" id="v101-ob-w-head" style="--v101-delay:40ms;">Welcome ${escapeHtml(displayName)}</div>
              <div class="v101-ob-ticket v101-ob-stagger" id="v101-ob-ticket" style="--v101-delay:160ms;">
                <div class="v101-ob-ticket-body">
                  <div class="v101-ob-ticket-avatar">
                    ${state.avatarUrl ? `<img src="${escapeHtml(state.avatarUrl)}" alt="" />` : OB_ICONS.profile}
                  </div>
                  <div style="min-width:0;">
                    <div style="font-size:24px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(displayName)}</div>
                    <div style="font-size:14.5px;color:rgba(255,255,255,0.64);margin-top:6px;">Mochy Desktop</div>
                  </div>
                </div>
                <div class="v101-ob-ticket-stub"></div>
              </div>
              <div class="v101-ob-swipe-hint v101-ob-stagger" id="v101-ob-w-hint" style="--v101-delay:280ms;">swipe to continue</div>
            </div>
          </div>

          <div class="v101-ob-swipe-panel" id="v101-ob-swipe-panel">
            <canvas class="v101-ob-dot-canvas" id="v101-ob-panel-dots"></canvas>
            <div class="v101-ob-swipe-art">
              ${OB_ICONS.chevronsArt}
              ${OB_ICONS.letArt}
            </div>
          </div>
        </div>
      `;

      const panel = stage.querySelector("#v101-ob-swipe-panel");
      const panelDots = stage.querySelector("#v101-ob-panel-dots");
      const chevs = stage.querySelector(".v101-ob-chevrons");
      const ticket = stage.querySelector("#v101-ob-ticket");
      const head = stage.querySelector("#v101-ob-w-head");
      const hint = stage.querySelector("#v101-ob-w-hint");

      const dotCtrl = startDotMatrix(panelDots, { spacing: 22.0, dotSize: 2.2, alpha: 0.15 });
      state.cleanup.push(() => dotCtrl.dispose());

      let dragStartX = null;
      let swipeProgress = 0;
      let swipeVel = 0;
      let lastNow = performance.now();
      let welcomeRaf = 0;
      const anim = animationsEnabled();

      const applySwipeTransforms = (timeSec) => {
        const panelW = panel ? panel.clientWidth : 440;
        if (panel) panel.style.transform = `translate3d(${(-swipeProgress * panelW * 0.55).toFixed(2)}px, 0, 0)`;
        if (ticket) ticket.style.transform = `translate3d(${(-swipeProgress * 26).toFixed(2)}px, 0, 0)`;
        if (head) head.style.transform = `translate3d(${(-swipeProgress * 18).toFixed(2)}px, 0, 0)`;
        if (hint) hint.style.transform = `translate3d(${(-swipeProgress * 12).toFixed(2)}px, 0, 0)`;
        if (chevs && anim) {
          const wave = Math.sin(timeSec * 2.2) * 7.0;
          chevs.style.transform = `translate3d(${wave.toFixed(2)}px, 0, 0)`;
          chevs.style.opacity = String((0.85 + 0.15 * swipeProgress).toFixed(3));
        }
      };

      const welcomeFrame = (now) => {
        const dt = clamp((now - lastNow) * 0.001, 0, 0.05);
        lastNow = now;
        // Spring-back with exact tau = 0.14s when released short of threshold
        if (dragStartX === null && !state.completing && swipeProgress > 0.001) {
          const next = dampedStep(swipeProgress, swipeVel, 0.0, 0.14, dt);
          swipeProgress = Math.max(0, next.x);
          swipeVel = next.v;
          if (swipeProgress < 0.001) {
            swipeProgress = 0;
            swipeVel = 0;
          }
        }
        applySwipeTransforms(now * 0.001);
        if (!state.completing) welcomeRaf = requestAnimationFrame(welcomeFrame);
      };
      welcomeRaf = requestAnimationFrame(welcomeFrame);
      state.cleanup.push(() => cancelAnimationFrame(welcomeRaf));

      const onDown = (e) => {
        if (state.completing) return;
        dragStartX = e.clientX;
        panel.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e) => {
        if (dragStartX === null || state.completing) return;
        const dx = Math.max(0, dragStartX - e.clientX);
        swipeProgress = clamp01(dx / 240.0);
      };
      const onUp = () => {
        if (dragStartX === null || state.completing) return;
        const dragged = swipeProgress;
        dragStartX = null;
        if (dragged >= 0.3 || dragged < 0.03) {
          close(false);
        }
      };
      const onWheel = (e) => {
        if (state.completing) return;
        if (Math.abs(e.deltaX) > 0.5) {
          e.preventDefault();
          swipeProgress = clamp01(swipeProgress + Math.abs(e.deltaX) / 320.0);
          if (swipeProgress >= 0.36) close(false);
        }
      };

      panel?.addEventListener("pointerdown", onDown);
      panel?.addEventListener("pointermove", onMove);
      panel?.addEventListener("pointerup", onUp);
      panel?.addEventListener("pointercancel", onUp);
      overlay.addEventListener("wheel", onWheel, { passive: false });
      state.cleanup.push(() => {
        panel?.removeEventListener("pointerdown", onDown);
        panel?.removeEventListener("pointermove", onMove);
        panel?.removeEventListener("pointerup", onUp);
        panel?.removeEventListener("pointercancel", onUp);
        overlay.removeEventListener("wheel", onWheel);
      });
    };

    renderStep();
    _activeOnboarding = { overlay, go, close, openPhoneModal };
    return _activeOnboarding;
  }

  // ==========================================================================
  // 7. Safe Progressive DOM Enhancement (Null-Checked Auto-Hooks)
  // ==========================================================================


  // ==========================================================================
  // 3B. Live Lyrics Animation Engine (LyricsAnimator + InterludeDots + LyricsBloom + Ruby)
  // ==========================================================================
  const _liveLyricsAnimator = new LyricsAnimator();
  const _interludeDotsMap = new WeakMap();
  const _livePlayback = {
    isPlaying: false,
    currentTime: 0,
    lastSyncMs: 0,
    audioEl: null,
    rafId: 0,
    lastFrameMs: 0,
    boundAudios: new WeakSet(),
    parityHooked: false
  };

  function getLiveAudioTime() {
    const a = _livePlayback.audioEl;
    if (a && !a.paused && Number.isFinite(a.currentTime)) {
      return a.currentTime;
    }
    if (_livePlayback.isPlaying && _livePlayback.lastSyncMs > 0) {
      return _livePlayback.currentTime + Math.max(0, (performance.now() - _livePlayback.lastSyncMs) * 0.001);
    }
    return _livePlayback.currentTime;
  }

  function hasCJKChars(text) {
    return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(String(text || ""));
  }

  function enhanceLineRubyIfNeeded(lineEl) {
    if (!lineEl || lineEl.dataset.v101RubyDone === "1") return;
    lineEl.dataset.v101RubyDone = "1";

    // 1. Explicit ruby metadata via data-ruby JSON or __ruby property
    let rubyList = Array.isArray(lineEl.__ruby) ? lineEl.__ruby : null;
    if (!rubyList && lineEl.dataset.ruby) {
      try {
        const parsed = JSON.parse(lineEl.dataset.ruby);
        if (Array.isArray(parsed)) rubyList = parsed;
      } catch (_) {}
    }

    const mainEl =
      lineEl.querySelector(".lyr-main") ||
      lineEl.querySelector(":scope > div:not(.lyr-romanized):not(.lyric-translation):not(.lyric-bg-vocal):not(.lyric-words-wrap)");

    if (rubyList && rubyList.length && mainEl && !mainEl.querySelector("ruby")) {
      enhanceRuby(mainEl, mainEl.textContent || "", rubyList);
      return;
    }

    // 2. Inline [kanji|reading] syntax
    if (mainEl && !mainEl.querySelector("ruby") && /\[[^\[\]|]+\|[^\[\]|]+\]/.test(mainEl.textContent || "")) {
      enhanceRuby(mainEl, mainEl.textContent || "", null);
      return;
    }

    // 3. Romanized sub-line alongside CJK/Kana main text -> render <ruby><rt>
    const romEl = lineEl.querySelector(".lyr-romanized, .lyr-sub");
    if (romEl && mainEl && !mainEl.querySelector("ruby")) {
      const baseText = (mainEl.textContent || "").trim();
      const rtText = (romEl.textContent || "").trim();
      if (baseText && rtText && hasCJKChars(baseText)) {
        mainEl.innerHTML = `<ruby class="v101-ruby">${escapeHtml(baseText)}<rt>${escapeHtml(rtText)}</rt></ruby>`;
        romEl.classList.add("v101-ruby-promoted");
      }
    }
  }

  function ensureLineCharSpans(lineEl) {
    if (!lineEl) return null;
    if (lineEl.__v101CharCache) return lineEl.__v101CharCache;

    // Skip wrapping if WebGL Karaoke canvas is actively rendering this .lyr-row
    if (lineEl.classList.contains("gl") || lineEl.querySelector("canvas.lyr-gl")) {
      return null;
    }

    const wordEls = Array.from(lineEl.querySelectorAll(".lyric-word, .lyr-main .w"));
    const chars = [];
    const wordMeta = [];

    const wrapElementChars = (el, wordIdx) => {
      if (el.querySelector("ruby")) {
        // Keep <ruby> intact as a single animated unit so furigana stays aligned
        el.classList.add("v101-lyric-char");
        chars.push(el);
        return 1;
      }
      const raw = el.textContent || "";
      if (!raw.trim()) return 0;
      const frag = document.createDocumentFragment();
      let count = 0;
      for (const ch of Array.from(raw)) {
        if (/\s/.test(ch)) {
          frag.appendChild(document.createTextNode(ch));
        } else {
          const sp = document.createElement("span");
          sp.className = "v101-lyric-char";
          sp.textContent = ch;
          frag.appendChild(sp);
          chars.push(sp);
          count++;
        }
      }
      el.textContent = "";
      el.appendChild(frag);
      return count;
    };

    if (wordEls.length > 0) {
      wordEls.forEach((wEl, wi) => {
        const text = (wEl.textContent || "").trim();
        const startAttr = parseFloat(wEl.dataset.start);
        const endAttr = parseFloat(wEl.dataset.end);
        const cnt = wrapElementChars(wEl, wi);
        if (cnt > 0) {
          wordMeta.push({
            text,
            start: Number.isFinite(startAttr) ? startAttr : null,
            end: Number.isFinite(endAttr) ? endAttr : null,
            charCount: cnt
          });
        }
      });
    } else {
      const target =
        lineEl.querySelector(".lyr-main") ||
        lineEl.querySelector(":scope > div:not(.lyr-romanized):not(.lyric-translation):not(.lyric-bg-vocal)");
      if (target) {
        const raw = (target.textContent || "").trim();
        if (raw) {
          const tokens = raw.split(/(\s+)/);
          if (target.querySelector("ruby")) {
            target.classList.add("v101-lyric-char");
            chars.push(target);
            wordMeta.push({ text: raw, start: null, end: null, charCount: 1 });
          } else {
            const frag = document.createDocumentFragment();
            tokens.forEach((tok) => {
              if (!tok) return;
              if (/^\s+$/.test(tok)) {
                frag.appendChild(document.createTextNode(tok));
                return;
              }
              let cnt = 0;
              for (const ch of Array.from(tok)) {
                const sp = document.createElement("span");
                sp.className = "v101-lyric-char";
                sp.textContent = ch;
                frag.appendChild(sp);
                chars.push(sp);
                cnt++;
              }
              if (cnt > 0) {
                wordMeta.push({ text: tok, start: null, end: null, charCount: cnt });
              }
            });
            target.textContent = "";
            target.appendChild(frag);
          }
        }
      }
    }

    const cache = { chars, wordMeta };
    lineEl.__v101CharCache = cache;
    return cache;
  }

  function buildTimingWordsForLine(cache, lineStart, lineEnd) {
    const meta = cache.wordMeta;
    if (!meta.length) return [];
    const span = Math.max(0.6, lineEnd - lineStart);
    const totalWeight = meta.reduce((acc, w) => acc + Math.max(1, w.charCount), 0) || 1;
    let cursor = lineStart;
    return meta.map((w) => {
      const dur = (Math.max(1, w.charCount) / totalWeight) * span;
      const start = w.start != null ? w.start : cursor;
      const end = w.end != null ? w.end : start + Math.max(0.12, dur);
      cursor = end;
      return { text: w.text, start, end };
    });
  }

  function getOrCreateInterludeEl(container, afterLineEl) {
    let el = container.querySelector(":scope > .v101-interlude[data-v101-live-interlude]");
    if (!el) {
      el = document.createElement("div");
      el.className = "v101-interlude";
      el.setAttribute("data-v101-live-interlude", "1");
      el.innerHTML =
        '<span class="v101-interlude-dot"></span>' +
        '<span class="v101-interlude-dot"></span>' +
        '<span class="v101-interlude-dot"></span>';
    }
    if (afterLineEl && afterLineEl.parentNode === container) {
      if (el.previousElementSibling !== afterLineEl) {
        afterLineEl.insertAdjacentElement("afterend", el);
      }
    } else if (container.firstChild && el !== container.firstChild) {
      container.insertBefore(el, container.firstChild);
    }
    return el;
  }

  function stepLiveLyricsContainer(container, nowSec, uiTimeSec, dt) {
    if (!container || !container.isConnected) return;
    const isLyrHost = container.classList.contains("lyr-host");
    const lineSelector = isLyrHost ? ".lyr-row.lyr-line" : ".lyric-line";
    const lines = Array.from(container.querySelectorAll(lineSelector));
    if (!lines.length) return;

    // Apply ruby/furigana enhancement lazily on mounted lines
    for (let i = 0; i < lines.length; i++) {
      enhanceLineRubyIfNeeded(lines[i]);
    }

    // Locate active line
    let activeIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.classList.contains("active") || l.dataset.d === "0" || l.dataset.state === "active") {
        activeIdx = i;
        break;
      }
    }

    // Clear bloom on non-active lines
    for (let i = 0; i < lines.length; i++) {
      if (i !== activeIdx && lines[i].classList.contains("v101-lyric-bloom-active")) {
        lines[i].classList.remove("v101-lyric-bloom-active");
        lines[i].style.removeProperty("--v101-held-bloom");
      }
    }

    let gapActive = false;
    let gapProgress = 0;
    let gapAnchorLine = null;

    if (activeIdx >= 0) {
      const activeEl = lines[activeIdx];
      const nextEl = lines[activeIdx + 1] || null;
      const lineStart = parseFloat(activeEl.dataset.lyricSeek);
      const nextStart = nextEl ? parseFloat(nextEl.dataset.lyricSeek) : NaN;
      const safeStart = Number.isFinite(lineStart) ? lineStart : Math.max(0, nowSec - 0.5);
      const safeEnd = Number.isFinite(nextStart) && nextStart > safeStart ? nextStart : safeStart + 3.5;

      // Mark line animated and run LyricsAnimator per-letter rise + held-note swell
      activeEl.setAttribute("data-v101-animated", "1");
      const cache = ensureLineCharSpans(activeEl);
      let glow = 0.28;
      if (cache && cache.chars.length > 0) {
        const lineKey = `${container.id || "lyr"}:${activeEl.dataset.lyricIdx || activeIdx}:${safeStart.toFixed(2)}`;
        const words = buildTimingWordsForLine(cache, safeStart, Math.min(safeEnd, safeStart + 8.0));
        const frame = _liveLyricsAnimator.stepLine(lineKey, words, nowSec, {
          active: true,
          dt,
          animate: animationsEnabled()
        });
        glow = Math.max(0.22, frame.glow || 0);
        const count = Math.min(cache.chars.length, frame.cells.length);
        for (let ci = 0; ci < count; ci++) {
          const c = frame.cells[ci];
          const sp = cache.chars[ci];
          sp.style.setProperty("--v101-char-y", `${(c.yEm * 16).toFixed(2)}px`);
          sp.style.setProperty("--v101-char-scale", c.scale.toFixed(4));
        }
      }

      // Attach LyricsBloom soft glow to active line
      LyricsBloom.applyCssGlow(activeEl, glow, LYRICS_CONST.REST_GLOW);

      // InterludeDots check: gap >= 4.0s between current active line and next line
      if (Number.isFinite(lineStart) && Number.isFinite(nextStart)) {
        const totalGap = nextStart - lineStart;
        if (InterludeDots.shouldShow(totalGap)) {
          const vocalTail = Math.min(2.2, totalGap * 0.25);
          const interludeStart = lineStart + vocalTail;
          const interludeDur = nextStart - interludeStart;
          if (interludeDur >= 2.0 && nowSec >= interludeStart && nowSec < nextStart) {
            gapActive = true;
            gapProgress = clamp01((nowSec - interludeStart) / Math.max(0.1, interludeDur));
            gapAnchorLine = activeEl;
          }
        }
      }
    } else {
      // Intro interlude before first line if first line starts >= 4.0s
      const firstStart = parseFloat(lines[0].dataset.lyricSeek);
      if (Number.isFinite(firstStart) && InterludeDots.shouldShow(firstStart) && nowSec >= 0.4 && nowSec < firstStart) {
        gapActive = true;
        gapProgress = clamp01((nowSec - 0.4) / Math.max(0.1, firstStart - 0.4));
        gapAnchorLine = null;
      }
    }

    // Step & apply InterludeDots
    let dotsCtrl = _interludeDotsMap.get(container);
    if (!dotsCtrl) {
      dotsCtrl = new InterludeDots();
      _interludeDotsMap.set(container, dotsCtrl);
    }
    const existingInterlude = container.querySelector(":scope > .v101-interlude[data-v101-live-interlude]");
    if (gapActive || existingInterlude) {
      const el = gapActive ? getOrCreateInterludeEl(container, gapAnchorLine) : existingInterlude;
      const dFrame = dotsCtrl.step(gapActive, gapProgress, uiTimeSec, dt, animationsEnabled());
      dotsCtrl.applyToDom(el, dFrame);
      if (!gapActive && !dFrame.busy && el && el.isConnected) {
        el.remove();
      }
    }

    // Also enhance any native .lyr-gap inside .lyr-host with InterludeDots
    if (isLyrHost) {
      const activeGap = container.querySelector('.lyr-row.lyr-gap[data-d="0"]');
      if (activeGap) {
        let gCtrl = _interludeDotsMap.get(activeGap);
        if (!gCtrl) {
          gCtrl = new InterludeDots();
          _interludeDotsMap.set(activeGap, gCtrl);
        }
        const gFrame = gCtrl.step(true, 0.5, uiTimeSec, dt, animationsEnabled());
        gCtrl.applyToDom(activeGap, gFrame);
      }
    }
  }

  function stopLiveLyricsLoop() {
    if (_livePlayback.rafId) {
      cancelAnimationFrame(_livePlayback.rafId);
      _livePlayback.rafId = 0;
    }
  }

  function tickLiveLyrics(nowMs) {
    _livePlayback.rafId = 0;
    if (document.hidden || !_livePlayback.isPlaying || !animationsEnabled()) {
      return;
    }
    const dt = clamp((nowMs - (_livePlayback.lastFrameMs || nowMs)) * 0.001, 0.001, 0.064);
    _livePlayback.lastFrameMs = nowMs;

    const containers = document.querySelectorAll(".synced-lyrics-scroll, .lyr-host");
    if (containers.length > 0) {
      const nowSec = getLiveAudioTime();
      const uiTimeSec = nowMs * 0.001;
      containers.forEach((c) => {
        // Skip hidden containers (e.g. hidden full-player)
        if (c.offsetParent === null) return;
        stepLiveLyricsContainer(c, nowSec, uiTimeSec, dt);
      });
    }

    if (!document.hidden && _livePlayback.isPlaying) {
      _livePlayback.rafId = requestAnimationFrame(tickLiveLyrics);
    }
  }

  function ensureLiveLyricsLoop() {
    if (document.hidden || !_livePlayback.isPlaying || !animationsEnabled()) {
      stopLiveLyricsLoop();
      return;
    }
    if (!_livePlayback.rafId) {
      _livePlayback.lastFrameMs = performance.now();
      _livePlayback.rafId = requestAnimationFrame(tickLiveLyrics);
    }
  }

  function bindAudioElementForLyrics(audioEl) {
    if (!audioEl || _livePlayback.boundAudios.has(audioEl)) return;
    _livePlayback.boundAudios.add(audioEl);
    _livePlayback.audioEl = audioEl;

    const syncFromAudio = () => {
      _livePlayback.currentTime = Number(audioEl.currentTime) || 0;
      _livePlayback.lastSyncMs = performance.now();
      _livePlayback.isPlaying = !audioEl.paused && !audioEl.ended;
      if (_livePlayback.isPlaying) ensureLiveLyricsLoop();
      else stopLiveLyricsLoop();
    };

    audioEl.addEventListener("play", syncFromAudio);
    audioEl.addEventListener("playing", syncFromAudio);
    audioEl.addEventListener("pause", () => {
      _livePlayback.isPlaying = false;
      stopLiveLyricsLoop();
    });
    audioEl.addEventListener("ended", () => {
      _livePlayback.isPlaying = false;
      stopLiveLyricsLoop();
    });
    audioEl.addEventListener("timeupdate", () => {
      _livePlayback.currentTime = Number(audioEl.currentTime) || 0;
      _livePlayback.lastSyncMs = performance.now();
      if (!audioEl.paused && !_livePlayback.isPlaying) {
        _livePlayback.isPlaying = true;
        ensureLiveLyricsLoop();
      }
    });
    audioEl.addEventListener("seeked", () => {
      _livePlayback.currentTime = Number(audioEl.currentTime) || 0;
      _livePlayback.lastSyncMs = performance.now();
      _liveLyricsAnimator.reset();
    });
    syncFromAudio();
  }

  function hookLiveLyricsSources() {
    // 1. Bind any DOM <audio> elements
    document.querySelectorAll("audio").forEach((a) => bindAudioElementForLyrics(a));

    // 2. Hook window.MochyParity.onPlaybackState so app.js's detached MochyAudioFX engine feeds us
    if (!_livePlayback.parityHooked && window.MochyParity && typeof window.MochyParity.onPlaybackState === "function") {
      _livePlayback.parityHooked = true;
      const origOnPlayback = window.MochyParity.onPlaybackState;
      window.MochyParity.onPlaybackState = function (song, isPlaying, currentTime, duration, prefs, invokeFn) {
        _livePlayback.currentTime = Number(currentTime) || 0;
        _livePlayback.lastSyncMs = performance.now();
        const playingNow = !!isPlaying;
        if (playingNow !== _livePlayback.isPlaying) {
          _livePlayback.isPlaying = playingNow;
          if (playingNow) ensureLiveLyricsLoop();
          else stopLiveLyricsLoop();
        } else if (playingNow && !_livePlayback.rafId && !document.hidden) {
          ensureLiveLyricsLoop();
        }
        return origOnPlayback.apply(this, arguments);
      };
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopLiveLyricsLoop();
      else if (_livePlayback.isPlaying) ensureLiveLyricsLoop();
    });
  }

  let _homeWash = null;
  let _fpWarp = null;

  function mountHomeAmbientWash() {
    const tabHome = document.getElementById("tab-home");
    if (!tabHome) return;
    const isLoading = !tabHome.querySelector(".hero-page, .shelf-row");
    let canvas = tabHome.querySelector(":scope > canvas.v101-ambient-wash-canvas");
    let fade = tabHome.querySelector(":scope > div.v101-ambient-wash-fade");

    if (isLoading) {
      if (!canvas) {
        if (getComputedStyle(tabHome).position === "static") tabHome.style.position = "relative";
        canvas = document.createElement("canvas");
        canvas.className = "v101-ambient-wash-canvas";
        fade = document.createElement("div");
        fade.className = "v101-ambient-wash-fade";
        tabHome.insertBefore(fade, tabHome.firstChild);
        tabHome.insertBefore(canvas, tabHome.firstChild);
        _homeWash = new AmbientWash(canvas, { scale: 0.25 });
        _homeWash.start();
      }
    } else if (canvas) {
      canvas.classList.add("v101-hidden");
      if (fade) fade.style.opacity = "0";
      setTimeout(() => {
        if (_homeWash) {
          _homeWash.dispose();
          _homeWash = null;
        }
        if (canvas.isConnected) canvas.remove();
        if (fade && fade.isConnected) fade.remove();
      }, 560);
    }
  }

  function enhanceMountedDom() {
    // 1. Home loading AmbientWash
    mountHomeAmbientWash();

    // 2. Full player idle auto-hide, reflection, and WarpBackdrop
    const fp = document.getElementById("full-player");
    if (fp) {
      attachFullPlayerIdle(fp);
      if (!fp.classList.contains("hidden")) {
        enhanceFullPlayerReflection(fp);
        if (!fp.querySelector(":scope > canvas.v101-warp-backdrop") && !fp.querySelector("canvas.fp-ambient-canvas")) {
          const warpCanvas = document.createElement("canvas");
          warpCanvas.className = "v101-warp-backdrop";
          fp.insertBefore(warpCanvas, fp.firstChild);
          _fpWarp = new WarpBackdrop(warpCanvas, { scale: 0.25, zoom: 1.6 });
          const coverImg = fp.querySelector(".fp-cover-deck img");
          if (coverImg && coverImg.src) _fpWarp.setImage(coverImg.src);
          _fpWarp.start();
        }
      } else if (_fpWarp) {
        _fpWarp.stop();
      }
    }

    // 3. Hero 2-finger trackpad swipe & Gacha glow
    const heroStage = document.getElementById("hero-stage");
    if (heroStage) attachHeroSwipe(heroStage);
    document.querySelectorAll(".gacha-media-wrap").forEach((el) => {
      if (!el.classList.contains("v101-gacha-enhanced")) enhanceGachaReel(el);
    });

    // 4. Lyrics hands-off unblur, row-stagger, ruby & live playback animation hook
    document.querySelectorAll(".lyr-host, .synced-lyrics-scroll").forEach((host) => {
      attachLyricsHandsOff(host);
      host.querySelectorAll(".lyric-line, .lyr-row.lyr-line").forEach((l) => enhanceLineRubyIfNeeded(l));
    });
    hookLiveLyricsSources();
    if (_livePlayback.isPlaying && !document.hidden) ensureLiveLyricsLoop();

    // 5. Declarative Crossfade Bow-Tie Canvases
    document.querySelectorAll("canvas[data-v101-transition-picture]").forEach((canvas) => {
      if (canvas.__v101TpCtrl) return;
      const overlap = parseFloat(canvas.dataset.overlap || "0.45");
      const active = canvas.dataset.active !== "false";
      canvas.__v101TpCtrl = renderTransitionPicture(canvas, { overlap, active });
    });
  }

  function initProgressiveEnhancement() {
    if (typeof document === "undefined") return;
    enhanceMountedDom();

    // Delegated ripple on artwork/hero interactions when opted-in via data-v101-ripple
    document.addEventListener("click", (e) => {
      const target = e.target && e.target.closest ? e.target.closest("[data-v101-ripple]") : null;
      if (target) triggerRipple(target);
    });

    // Strictly debounced MutationObserver for lazily mounted panels (Full Player, Lyrics, Settings, Hero)
    const appRoot = document.getElementById("app") || document.body;
    if (appRoot && typeof MutationObserver !== "undefined") {
      let debounceTimer = null;
      const obs = new MutationObserver(() => {
        if (debounceTimer) return;
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          enhanceMountedDom();
        }, 120);
      });
      obs.observe(appRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initProgressiveEnhancement, { once: true });
    } else {
      initProgressiveEnhancement();
    }
  }

  // ==========================================================================
  // Public API: window.MochyV101Anim
  // ==========================================================================
  const MochyV101Anim = {
    version: "1.0.1",

    // 1. Curves & Physics
    Curve,
    cubicBezier,
    smoothstep,
    dampedStep,
    Spring,
    TweenMap,

    // 2. WebGL2 Shaders
    AmbientWash,
    WarpBackdrop,
    RippleEffect,
    LyricsBloom,
    triggerRipple,
    RESTING_GRID: RESTING_GRID_4,

    // 3. Lyrics Animation Polish
    LYRICS_CONST,
    LyricsAnimator,
    InterludeDots,
    attachLyricsHandsOff,
    renderRubyLine,
    enhanceRuby,
    splitBackingVocal,
    backingPresence,
    heldWeight,
    weightedCharLen,

    // 4. Audio Crossfade Bow-Tie Visualizer
    renderTransitionPicture,

    // 5. Transport, Toast, Full-Player & Hero/Gacha Polish
    animatePlaySquash,
    showV101Toast,
    morphFullPlayer,
    enhanceFullPlayerReflection,
    attachFullPlayerIdle,
    attachHeroSwipe,
    enhanceGachaReel,
    triggerGachaWinBurst,

    // 6. Animated Onboarding & 7-Layer Mochy Girl Rig
    GIRL_RIG,
    MochyGirlRig,
    startDotMatrix,
    openOnboarding,

    // 7. Utility
    animationsEnabled,
    animatedBackgroundsEnabled,
    enhanceMountedDom,
    hookLiveLyricsSources,
    ensureLiveLyricsLoop,
    stopLiveLyricsLoop
  };

  if (typeof window !== "undefined") {
    window.MochyV101Anim = MochyV101Anim;
  }
})();
