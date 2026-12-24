/* VECTOR BREACH — Core configuration, palette, geometry helpers */
window.VB = window.VB || {};

(function (VB) {
  "use strict";

  VB.SCREEN_W = 1280;
  VB.SCREEN_H = 720;

  VB.ARENA = {
    x: 56,
    y: 78,
    w: 1280 - 112,
    h: 720 - 78 - 40,
    get left() { return this.x; },
    get top() { return this.y; },
    get right() { return this.x + this.w; },
    get bottom() { return this.y + this.h; },
    get cx() { return this.x + this.w * 0.5; },
    get cy() { return this.y + this.h * 0.5; },
  };

  VB.STORAGE_KEY = "vector_breach_high_score_v1";

  VB.COLORS = {
    bg: "#060811",
    arenaBg: "#080b16",
    grid: "#16223e",
    gridAccent: "#24477b",
    white: "#f2f7ff",
    muted: "#89a0c7",
    dim: "#405173",
    cyan: "#28eeff",
    cyanSoft: "#7df7ff",
    blue: "#408cff",
    teal: "#30ffc6",
    violet: "#b25cff",
    magenta: "#ff3ec4",
    coral: "#ff4466",
    amber: "#ffbc30",
    gold: "#ffe05c",
    lime: "#76ff80",
    red: "#ff3a4c",
  };

  VB.RARITY_COLORS = {
    common: VB.COLORS.cyan,
    rare: VB.COLORS.violet,
    epic: VB.COLORS.gold,
  };

  VB.PLAYER = {
    radius: 13,
    baseSpeed: 330,
    accel: 2600,
    friction: 11.5,
    dashSpeed: 960,
    dashDuration: 0.16,
    dashCooldown: 1.6,
    invulnTime: 1.1,
    maxHp: 5,
  };

  VB.FONT_MONO = '"Cascadia Mono", "Consolas", "JetBrains Mono", ui-monospace, monospace';
  VB.FONT_DISPLAY = '"Bahnschrift", "Segoe UI", system-ui, sans-serif';

  VB.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  VB.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  VB.rand = function (lo, hi) {
    return lo + Math.random() * (hi - lo);
  };

  VB.randInt = function (lo, hi) {
    return Math.floor(lo + Math.random() * (hi - lo + 1));
  };

  VB.hexToRgb = function (color) {
    if (!color) return [255, 255, 255];
    if (color[0] === "#") {
      const h = color.slice(1);
      const n = parseInt(h, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = color.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
    return [255, 255, 255];
  };

  VB.rgba = function (hex, alpha) {
    const [r, g, b] = VB.hexToRgb(hex);
    return `rgba(${r},${g},${b},${VB.clamp(alpha, 0, 1).toFixed(3)})`;
  };

  VB.mixHex = function (h1, h2, t) {
    const a = VB.hexToRgb(h1);
    const b = VB.hexToRgb(h2);
    const k = VB.clamp(t, 0, 1);
    const toH = (v) => Math.round(VB.clamp(v, 0, 255)).toString(16).padStart(2, "0");
    return `#${toH(a[0] + (b[0] - a[0]) * k)}${toH(a[1] + (b[1] - a[1]) * k)}${toH(a[2] + (b[2] - a[2]) * k)}`;
  };

  VB.traceChamfer = function (ctx, x, y, w, h, c) {
    const ch = Math.min(c, w * 0.3, h * 0.3);
    ctx.beginPath();
    ctx.moveTo(x + ch, y);
    ctx.lineTo(x + w - ch, y);
    ctx.lineTo(x + w, y + ch);
    ctx.lineTo(x + w, y + h - ch);
    ctx.lineTo(x + w - ch, y + h);
    ctx.lineTo(x + ch, y + h);
    ctx.lineTo(x, y + h - ch);
    ctx.lineTo(x, y + ch);
    ctx.closePath();
  };

  VB.wrapLines = function (ctx, text, maxW) {
    const words = text.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  VB.pointInRect = function (px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  };
})(window.VB);
