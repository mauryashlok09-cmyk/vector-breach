/* VECTOR BREACH — Additive neon glow cache, reactive spring grid, particles, arcs */
(function (VB) {
  "use strict";

  const glowCache = new Map();

  function getGlowSprite(hex, radius) {
    const r = Math.max(8, Math.round(radius / 6) * 6);
    const key = `${hex}_${r}`;
    let c = glowCache.get(key);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = r * 2;
    c.height = r * 2;
    const gctx = c.getContext("2d");
    const [cr, cg, cb] = VB.hexToRgb(hex);
    const grad = gctx.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0.0, `rgba(${cr},${cg},${cb},0.85)`);
    grad.addColorStop(0.24, `rgba(${cr},${cg},${cb},0.36)`);
    grad.addColorStop(0.58, `rgba(${cr},${cg},${cb},0.10)`);
    grad.addColorStop(1.0, `rgba(${cr},${cg},${cb},0.0)`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, r * 2, r * 2);
    glowCache.set(key, c);
    return c;
  }

  VB.drawGlow = function (ctx, hex, x, y, radius, alpha = 0.8) {
    if (alpha <= 0.01) return;
    const sprite = getGlowSprite(hex, radius);
    const r = sprite.width * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = VB.clamp(alpha, 0, 1);
    ctx.drawImage(sprite, x - r, y - r);
    ctx.restore();
  };

  class ReactiveGrid {
    constructor(spacing = 48) {
      const A = VB.ARENA;
      this.spacing = spacing;
      this.cols = Math.floor(A.w / spacing) + 1;
      this.rows = Math.floor(A.h / spacing) + 1;
      this.stepX = A.w / (this.cols - 1);
      this.stepY = A.h / (this.rows - 1);
      const n = this.cols * this.rows;
      this.baseX = new Float32Array(n);
      this.baseY = new Float32Array(n);
      this.px = new Float32Array(n);
      this.py = new Float32Array(n);
      this.vx = new Float32Array(n);
      this.vy = new Float32Array(n);
      this.energy = new Float32Array(n);

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const i = r * this.cols + c;
          const bx = A.left + c * this.stepX;
          const by = A.top + r * this.stepY;
          this.baseX[i] = bx;
          this.baseY[i] = by;
          this.px[i] = bx;
          this.py[i] = by;
        }
      }

      // Ambient drifting dust motes
      this.motes = [];
      for (let i = 0; i < 48; i++) {
        this.motes.push({
          x: VB.rand(A.left, A.right),
          y: VB.rand(A.top, A.bottom),
          vx: VB.rand(-15, 15),
          vy: VB.rand(-15, 15),
          r: VB.rand(0.9, 2.4),
          a: VB.rand(0.18, 0.58),
          phase: VB.rand(0, Math.PI * 2),
        });
      }

      // Pre-rendered vignette & subtle scanline overlay
      this.overlay = document.createElement("canvas");
      this.overlay.width = VB.SCREEN_W;
      this.overlay.height = VB.SCREEN_H;
      const octx = this.overlay.getContext("2d");
      const vig = octx.createRadialGradient(
        VB.SCREEN_W * 0.5,
        VB.SCREEN_H * 0.5,
        VB.SCREEN_H * 0.34,
        VB.SCREEN_W * 0.5,
        VB.SCREEN_H * 0.5,
        VB.SCREEN_W * 0.62
      );
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(2,4,10,0.56)");
      octx.fillStyle = vig;
      octx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);
      octx.fillStyle = "rgba(0,0,0,0.09)";
      for (let y = 0; y < VB.SCREEN_H; y += 4) {
        octx.fillRect(0, y, VB.SCREEN_W, 1);
      }
    }

    impulse(x, y, radius, strength, energy = 0.85) {
      const r2 = radius * radius;
      const invR = 1 / Math.max(1, radius);
      for (let i = 0; i < this.baseX.length; i++) {
        const dx = this.baseX[i] - x;
        const dy = this.baseY[i] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = 1 - d * invR;
          const force = strength * f * f;
          const invD = 1 / d;
          this.vx[i] += dx * invD * force;
          this.vy[i] += dy * invD * force;
          const ne = this.energy[i] + energy * f;
          this.energy[i] = ne > 1 ? 1 : ne;
        }
      }
    }

    update(dt) {
      const stiff = 95;
      const damp = Math.exp(-7.5 * dt);
      const eDecay = Math.exp(-2.6 * dt);
      const n = this.baseX.length;
      for (let i = 0; i < n; i++) {
        let vx = (this.vx[i] + (this.baseX[i] - this.px[i]) * stiff * dt) * damp;
        let vy = (this.vy[i] + (this.baseY[i] - this.py[i]) * stiff * dt) * damp;
        this.px[i] += vx * dt;
        this.py[i] += vy * dt;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.energy[i] *= eDecay;
      }

      const A = VB.ARENA;
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < A.left) m.x = A.right;
        else if (m.x > A.right) m.x = A.left;
        if (m.y < A.top) m.y = A.bottom;
        else if (m.y > A.bottom) m.y = A.top;
      }
    }

    draw(ctx, timeSec, accentHex, borderPulse = 0) {
      const A = VB.ARENA;
      ctx.fillStyle = VB.COLORS.bg;
      ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

      // Subtle arena ambient floor gradient
      const bgGrad = ctx.createRadialGradient(A.cx, A.cy, 60, A.cx, A.cy, A.w * 0.62);
      bgGrad.addColorStop(0, "#0b1124");
      bgGrad.addColorStop(1, "#060914");
      VB.traceChamfer(ctx, A.x, A.y, A.w, A.h, 18);
      ctx.fillStyle = bgGrad;
      ctx.fill();

      // Clip warped grid strictly inside chamfered arena
      ctx.save();
      VB.traceChamfer(ctx, A.x, A.y, A.w, A.h, 18);
      ctx.clip();

      const cols = this.cols;
      const rows = this.rows;
      ctx.lineWidth = 1;

      // Batch dim grid lines into one fast path
      ctx.strokeStyle = VB.COLORS.grid;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        const base = r * cols;
        for (let c = 0; c < cols - 1; c++) {
          const i0 = base + c;
          const i1 = i0 + 1;
          if ((this.energy[i0] + this.energy[i1]) * 0.5 <= 0.08) {
            ctx.moveTo(this.px[i0], this.py[i0]);
            ctx.lineTo(this.px[i1], this.py[i1]);
          }
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          const i0 = r * cols + c;
          const i1 = i0 + cols;
          if ((this.energy[i0] + this.energy[i1]) * 0.5 <= 0.08) {
            ctx.moveTo(this.px[i0], this.py[i0]);
            ctx.lineTo(this.px[i1], this.py[i1]);
          }
        }
      }
      ctx.stroke();

      // Lit reactive deformed grid segments
      for (let r = 0; r < rows; r++) {
        const base = r * cols;
        for (let c = 0; c < cols - 1; c++) {
          const i0 = base + c;
          const i1 = i0 + 1;
          const en = (this.energy[i0] + this.energy[i1]) * 0.5;
          if (en > 0.08) {
            ctx.strokeStyle = VB.mixHex(VB.COLORS.gridAccent, accentHex, Math.min(1, en * 1.05));
            ctx.beginPath();
            ctx.moveTo(this.px[i0], this.py[i0]);
            ctx.lineTo(this.px[i1], this.py[i1]);
            ctx.stroke();
          }
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          const i0 = r * cols + c;
          const i1 = i0 + cols;
          const en = (this.energy[i0] + this.energy[i1]) * 0.5;
          if (en > 0.08) {
            ctx.strokeStyle = VB.mixHex(VB.COLORS.gridAccent, accentHex, Math.min(1, en * 1.05));
            ctx.beginPath();
            ctx.moveTo(this.px[i0], this.py[i0]);
            ctx.lineTo(this.px[i1], this.py[i1]);
            ctx.stroke();
          }
        }
      }

      // Subtle glowing intersection dots
      for (let r = 1; r < rows - 1; r += 2) {
        for (let c = 1; c < cols - 1; c += 2) {
          const i = r * cols + c;
          const en = this.energy[i];
          ctx.fillStyle = VB.mixHex("#263d6b", accentHex, Math.min(1, en));
          ctx.fillRect(this.px[i] - 1, this.py[i] - 1, 2 + (en > 0.3 ? 1 : 0), 2 + (en > 0.3 ? 1 : 0));
        }
      }

      // Ambient motes
      for (const m of this.motes) {
        const tw = 0.65 + 0.35 * Math.sin(timeSec * 2.4 + m.phase);
        ctx.fillStyle = VB.rgba(accentHex, m.a * tw * 0.72);
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Glowing chamfered arena perimeter
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.8);
      VB.traceChamfer(ctx, A.x, A.y, A.w, A.h, 18);
      ctx.strokeStyle = VB.rgba(accentHex, 0.22 + 0.14 * pulse + borderPulse * 0.45);
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = VB.mixHex(accentHex, "#ffffff", borderPulse * 0.55);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Corner sci-fi brackets
      const b = 28;
      ctx.strokeStyle = VB.rgba(accentHex, 0.75 + borderPulse * 0.25);
      ctx.lineWidth = 2.2;
      const drawBracket = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      };
      drawBracket([[A.x - 6, A.y + b], [A.x - 6, A.y + 12], [A.x + 12, A.y - 6], [A.x + b, A.y - 6]]);
      drawBracket([[A.right - b, A.y - 6], [A.right - 12, A.y - 6], [A.right + 6, A.y + 12], [A.right + 6, A.y + b]]);
      drawBracket([[A.right + 6, A.bottom - b], [A.right + 6, A.bottom - 12], [A.right - 12, A.bottom + 6], [A.right - b, A.bottom + 6]]);
      drawBracket([[A.x + b, A.bottom + 6], [A.x + 12, A.bottom + 6], [A.x - 6, A.bottom - 12], [A.x - 6, A.bottom - b]]);
    }

    drawOverlay(ctx) {
      ctx.drawImage(this.overlay, 0, 0);
    }
  }

  class VFXManager {
    constructor() {
      this.particles = [];
      this.shockwaves = [];
      this.afterimages = [];
      this.arcs = [];
      this.texts = [];
      this.maxParticles = 540;
    }

    clear() {
      this.particles.length = 0;
      this.shockwaves.length = 0;
      this.afterimages.length = 0;
      this.arcs.length = 0;
      this.texts.length = 0;
    }

    burst(x, y, color, count = 14, speedMin = 70, speedMax = 300, size = 3.5, kind = "spark") {
      const room = this.maxParticles - this.particles.length;
      const n = Math.min(count, room);
      for (let i = 0; i < n; i++) {
        const ang = VB.rand(0, Math.PI * 2);
        const spd = VB.rand(speedMin, speedMax);
        const life = VB.rand(0.22, 0.56);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life,
          maxLife: life,
          size: VB.rand(size * 0.65, size * 1.3),
          color: Math.random() < 0.22 ? VB.COLORS.white : color,
          kind,
          drag: VB.rand(3.0, 6.2),
        });
      }
    }

    directionalSparks(x, y, angle, color, count = 6, spread = 0.6, sMin = 110, sMax = 320) {
      const n = Math.min(count, this.maxParticles - this.particles.length);
      for (let i = 0; i < n; i++) {
        const a = angle + VB.rand(-spread, spread);
        const spd = VB.rand(sMin, sMax);
        const life = VB.rand(0.14, 0.34);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life,
          maxLife: life,
          size: VB.rand(2.2, 4.0),
          color,
          kind: "spark",
          drag: 5.5,
        });
      }
    }

    thruster(x, y, angle, color, speed = 135) {
      if (this.particles.length >= this.maxParticles) return;
      const a = angle + VB.rand(-0.34, 0.34);
      const life = VB.rand(0.12, 0.24);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: VB.rand(2.6, 4.6),
        color,
        kind: "dot",
        drag: 4.8,
      });
    }

    shockwave(x, y, maxRadius, color, duration = 0.36, width = 4) {
      this.shockwaves.push({ x, y, radius: 6, maxRadius, life: duration, maxLife: duration, color, width });
    }

    afterimage(points, color, duration = 0.22) {
      this.afterimages.push({ points, color, life: duration, maxLife: duration });
    }

    arc(x1, y1, x2, y2, color) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(3, Math.min(10, Math.floor(dist / 22)));
      const nx = dist > 0.01 ? -dy / dist : 0;
      const ny = dist > 0.01 ? dx / dist : 0;
      const pts = [[x1, y1]];
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const jitter = VB.rand(-18, 18);
        pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
      }
      pts.push([x2, y2]);
      this.arcs.push({ pts, color, life: 0.17, maxLife: 0.17 });
    }

    text(x, y, text, color, size = 16, duration = 0.65) {
      if (this.texts.length > 36) this.texts.shift();
      this.texts.push({ x, y, vy: -56, text, color, size, life: duration, maxLife: duration });
    }

    update(dt) {
      let w = 0;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life > 0) {
          const damp = Math.exp(-p.drag * dt);
          p.vx *= damp;
          p.vy *= damp;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          this.particles[w++] = p;
        }
      }
      this.particles.length = w;

      w = 0;
      for (let i = 0; i < this.shockwaves.length; i++) {
        const s = this.shockwaves[i];
        s.life -= dt;
        if (s.life > 0) {
          const prog = 1 - s.life / s.maxLife;
          s.radius = s.maxRadius * (1 - Math.pow(1 - prog, 3));
          this.shockwaves[w++] = s;
        }
      }
      this.shockwaves.length = w;

      this.afterimages = this.afterimages.filter((a) => (a.life -= dt) > 0);
      this.arcs = this.arcs.filter((a) => (a.life -= dt) > 0);

      w = 0;
      for (let i = 0; i < this.texts.length; i++) {
        const t = this.texts[i];
        t.life -= dt;
        if (t.life > 0) {
          t.y += t.vy * dt;
          t.vy *= Math.exp(-2.8 * dt);
          this.texts[w++] = t;
        }
      }
      this.texts.length = w;
    }

    draw(ctx) {
      // Afterimages
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const a of this.afterimages) {
        const f = a.life / a.maxLife;
        ctx.strokeStyle = VB.rgba(a.color, f * 0.65);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.points[0][0], a.points[0][1]);
        for (let i = 1; i < a.points.length; i++) ctx.lineTo(a.points[i][0], a.points[i][1]);
        ctx.closePath();
        ctx.stroke();
      }

      // Shockwaves with crisp dual glow rim
      for (const s of this.shockwaves) {
        const f = s.life / s.maxLife;
        ctx.strokeStyle = VB.rgba(s.color, f * 0.35);
        ctx.lineWidth = Math.max(2, s.width * 2.4 * f);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = VB.rgba(s.color, f * 0.95);
        ctx.lineWidth = Math.max(1, s.width * f);
        ctx.stroke();
      }

      // Lightning arcs
      for (const arc of this.arcs) {
        const f = arc.life / arc.maxLife;
        ctx.beginPath();
        ctx.moveTo(arc.pts[0][0], arc.pts[0][1]);
        for (let i = 1; i < arc.pts.length; i++) ctx.lineTo(arc.pts[i][0], arc.pts[i][1]);
        ctx.strokeStyle = VB.rgba(arc.color, f * 0.8);
        ctx.lineWidth = Math.max(1.5, 5.5 * f);
        ctx.stroke();
        ctx.strokeStyle = VB.rgba(VB.COLORS.white, f);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Particles
      for (const p of this.particles) {
        const f = p.life / p.maxLife;
        ctx.globalAlpha = f;
        if (p.kind === "spark") {
          const spd = Math.hypot(p.vx, p.vy);
          const len = VB.clamp(spd * 0.042, 4, 22);
          const nx = spd > 1 ? p.vx / spd : 1;
          const ny = spd > 1 ? p.vy / spd : 0;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, p.size * 0.72 * f);
          ctx.beginPath();
          ctx.moveTo(p.x - nx * len, p.y - ny * len);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else if (p.kind === "shard") {
          const r = Math.max(2, p.size * f * 1.4);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - r);
          ctx.lineTo(p.x + r, p.y);
          ctx.lineTo(p.x, p.y + r);
          ctx.lineTo(p.x - r, p.y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, p.size * f), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Floating combat popups
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const t of this.texts) {
        const f = Math.min(1, (t.life / t.maxLife) * 1.4);
        ctx.globalAlpha = f;
        ctx.font = `700 ${t.size}px ${VB.FONT_MONO}`;
        ctx.fillStyle = "#040812";
        ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
  }

  VB.ReactiveGrid = ReactiveGrid;
  VB.VFXManager = VFXManager;
})(window.VB);
