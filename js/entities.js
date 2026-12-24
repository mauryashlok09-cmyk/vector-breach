/* VECTOR BREACH — Player, Bullet, Enemy archetypes + Boss, XPOrb, HealthDrop */
(function (VB) {
  "use strict";

  const C = VB.COLORS;
  let nextEnemyId = 1;

  class Bullet {
    constructor(x, y, vx, vy, damage, color, opts = {}) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.damage = damage;
      this.color = color;
      this.friendly = opts.friendly !== false;
      this.radius = opts.radius ?? (this.friendly ? 4.5 : 6.0);
      this.life = opts.life ?? 2.0;
      this.pierce = opts.pierce ?? 0;
      this.bounces = opts.bounces ?? 0;
      this.homing = opts.homing ?? 0;
      this.crit = !!opts.crit;
      this.hitIds = new Set();
      this.trail = [[x, y]];
    }

    update(dt, enemies) {
      this.life -= dt;
      if (this.life <= 0) return { alive: false, bounced: null };

      if (this.friendly && this.homing > 0 && enemies && enemies.length) {
        const spd = Math.hypot(this.vx, this.vy);
        if (spd > 1) {
          let best = null;
          let bestD2 = 350 * 350;
          for (const e of enemies) {
            if (e.spawnTimer > 0 || this.hitIds.has(e.id)) continue;
            const dx = e.x - this.x;
            const dy = e.y - this.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              best = e;
            }
          }
          if (best) {
            const curA = Math.atan2(this.vy, this.vx);
            const tgtA = Math.atan2(best.y - this.y, best.x - this.x);
            let diff = ((tgtA - curA + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            const maxT = this.homing * dt;
            const na = curA + VB.clamp(diff, -maxT, maxT);
            this.vx = Math.cos(na) * spd;
            this.vy = Math.sin(na) * spd;
          }
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const A = VB.ARENA;
      let bounced = null;
      if (this.x < A.left + this.radius) {
        if (this.bounces > 0) { this.x = A.left + this.radius; this.vx = Math.abs(this.vx); this.bounces--; bounced = [this.x, this.y]; }
        else return { alive: false, bounced: null };
      } else if (this.x > A.right - this.radius) {
        if (this.bounces > 0) { this.x = A.right - this.radius; this.vx = -Math.abs(this.vx); this.bounces--; bounced = [this.x, this.y]; }
        else return { alive: false, bounced: null };
      }
      if (this.y < A.top + this.radius) {
        if (this.bounces > 0) { this.y = A.top + this.radius; this.vy = Math.abs(this.vy); this.bounces--; bounced = [this.x, this.y]; }
        else return { alive: false, bounced: null };
      } else if (this.y > A.bottom - this.radius) {
        if (this.bounces > 0) { this.y = A.bottom - this.radius; this.vy = -Math.abs(this.vy); this.bounces--; bounced = [this.x, this.y]; }
        else return { alive: false, bounced: null };
      }

      this.trail.push([this.x, this.y]);
      if (this.trail.length > (this.friendly ? 6 : 4)) this.trail.shift();
      return { alive: true, bounced };
    }

    draw(ctx) {
      if (this.trail.length >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < this.trail.length - 1; i++) {
          const t = (i + 1) / this.trail.length;
          ctx.strokeStyle = VB.rgba(this.color, t * 0.65);
          ctx.lineWidth = Math.max(1, this.radius * 1.25 * t);
          ctx.beginPath();
          ctx.moveTo(this.trail[i][0], this.trail[i][1]);
          ctx.lineTo(this.trail[i + 1][0], this.trail[i + 1][1]);
          ctx.stroke();
        }
        ctx.restore();
      }
      VB.drawGlow(ctx, this.color, this.x, this.y, this.radius * 4.2, this.crit ? 0.95 : 0.65);
      if (this.friendly) {
        const ang = Math.atan2(this.vy, this.vx);
        const ln = this.radius * 2.4;
        const p0x = this.x + Math.cos(ang) * ln;
        const p0y = this.y + Math.sin(ang) * ln;
        const p1x = this.x - Math.cos(ang) * ln * 0.7;
        const p1y = this.y - Math.sin(ang) * ln * 0.7;
        ctx.lineCap = "round";
        ctx.strokeStyle = this.color;
        ctx.lineWidth = Math.max(3, this.radius * 1.1);
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(p0x, p0y);
        ctx.stroke();
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(p0x, p0y);
        ctx.stroke();
      } else {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(2, this.radius * 0.48), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  class XPOrb {
    constructor(x, y, value, tier = 0) {
      this.x = x;
      this.y = y;
      const a = VB.rand(0, Math.PI * 2);
      const s = VB.rand(45, 130);
      this.vx = Math.cos(a) * s;
      this.vy = Math.sin(a) * s;
      this.value = value;
      this.color = tier === 0 ? C.teal : tier === 1 ? C.amber : C.magenta;
      this.radius = tier === 0 ? 5.2 : tier === 1 ? 7.0 : 8.8;
      this.life = 16;
      this.magneted = false;
    }

    update(dt, px, py, magR) {
      this.life -= dt;
      if (this.life <= 0) return { alive: false, collected: false };
      const dx = px - this.x;
      const dy = py - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 20) return { alive: false, collected: true };
      if (d < magR) this.magneted = true;
      if (this.magneted && d > 0.01) {
        const pull = 580 + (1 - VB.clamp(d / Math.max(1, magR), 0, 1)) * 440;
        this.vx = (dx / d) * pull;
        this.vy = (dy / d) * pull;
      } else {
        const damp = Math.exp(-5 * dt);
        this.vx *= damp;
        this.vy *= damp;
      }
      const A = VB.ARENA;
      this.x = VB.clamp(this.x + this.vx * dt, A.left + 8, A.right - 8);
      this.y = VB.clamp(this.y + this.vy * dt, A.top + 8, A.bottom - 8);
      return { alive: true, collected: false };
    }

    draw(ctx, timeSec) {
      const r = this.radius * (1 + 0.14 * Math.sin(timeSec * 8 + this.x * 0.1));
      VB.drawGlow(ctx, this.color, this.x, this.y, r * 3.0, 0.5);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y - r);
      ctx.lineTo(this.x + r * 0.85, this.y);
      ctx.lineTo(this.x, this.y + r);
      ctx.lineTo(this.x - r * 0.85, this.y);
      ctx.closePath();
      ctx.fillStyle = this.color;
      ctx.fill();
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  class HealthDrop {
    constructor(x, y, amount = 1) {
      this.x = x;
      this.y = y;
      const a = VB.rand(0, Math.PI * 2);
      const s = VB.rand(40, 90);
      this.vx = Math.cos(a) * s;
      this.vy = Math.sin(a) * s;
      this.amount = amount;
      this.life = 22;
    }

    update(dt, px, py, needHeal) {
      this.life -= dt;
      if (this.life <= 0) return { alive: false, collected: false };
      const dx = px - this.x;
      const dy = py - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 24) return { alive: false, collected: true };
      if (needHeal && d < 140 && d > 0.01) {
        this.vx = (dx / d) * 320;
        this.vy = (dy / d) * 320;
      } else {
        const damp = Math.exp(-4.5 * dt);
        this.vx *= damp;
        this.vy *= damp;
      }
      const A = VB.ARENA;
      this.x = VB.clamp(this.x + this.vx * dt, A.left + 12, A.right - 12);
      this.y = VB.clamp(this.y + this.vy * dt, A.top + 12, A.bottom - 12);
      return { alive: true, collected: false };
    }

    draw(ctx, timeSec) {
      const r = 10.5 * (1 + 0.16 * Math.sin(timeSec * 6.5));
      VB.drawGlow(ctx, C.lime, this.x, this.y, r * 3.4, 0.7);
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#102818";
      ctx.fill();
      ctx.strokeStyle = C.lime;
      ctx.lineWidth = 2;
      ctx.stroke();
      const w = r * 0.55;
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(this.x - w, this.y);
      ctx.lineTo(this.x + w, this.y);
      ctx.moveTo(this.x, this.y - w);
      ctx.lineTo(this.x, this.y + w);
      ctx.stroke();
    }
  }

  class Player {
    constructor() {
      this.upgrades = Object.create(null);
      this.reset();
    }

    reset() {
      const A = VB.ARENA;
      this.x = A.cx;
      this.y = A.cy;
      this.vx = 0;
      this.vy = 0;
      this.angle = -Math.PI / 2;
      this.radius = VB.PLAYER.radius;
      this.maxHp = VB.PLAYER.maxHp;
      this.hp = VB.PLAYER.maxHp;
      this.xp = 0;
      this.xpNext = 28;
      this.level = 1;
      this.dashTimer = 0;
      this.dashCd = 0;
      this.dashDx = 1;
      this.dashDy = 0;
      this.dashHitIds = new Set();
      this.invulnTimer = 0;
      this.hitFlash = 0;
      this.fireTimer = 0;
      this.rearFireTimer = 0;
      this.muzzleFlash = 0;
      this.empCharge = 100;
      this.shieldActive = false;
      this.shieldRechargeTimer = 0;
      this.orbitAngle = 0;
      this.upgrades = Object.create(null);
    }

    get moveSpeed() { return VB.PLAYER.baseSpeed * (1 + 0.14 * (this.upgrades.thrusters || 0)); }
    get dashCooldown() { return Math.max(0.55, VB.PLAYER.dashCooldown * Math.pow(0.84, this.upgrades.thrusters || 0)); }
    get fireRate() { return 5.5 * (1 + 0.22 * (this.upgrades.rapid_cap || 0)); }
    get bulletDamage() { return 14 * (1 + 0.34 * (this.upgrades.rail_rounds || 0)); }
    get bulletSpeed() { return 840 * (1 + 0.10 * (this.upgrades.rail_rounds || 0)); }
    get bulletCount() { return 1 + (this.upgrades.split_shot || 0); }
    get pierce() { return this.upgrades.piercing || 0; }
    get bounces() { return this.upgrades.ricochet || 0; }
    get homing() { const l = this.upgrades.homing || 0; return l ? 2.8 + (l - 1) * 2.2 : 0; }
    get critChance() { return Math.min(0.75, 0.06 + 0.12 * (this.upgrades.crit || 0)); }
    get orbitalCount() { return this.upgrades.orbitals || 0; }
    get dashDamage() { const l = this.upgrades.phase_lance || 0; return l ? 38 + (l - 1) * 24 : 0; }
    get blastLevel() { return this.upgrades.blast || 0; }
    get chainLevel() { return this.upgrades.chain_arc || 0; }
    get magnetRadius() { return 116 * (1 + 0.55 * (this.upgrades.magnet || 0)); }
    get xpMult() { return 1 + 0.18 * (this.upgrades.magnet || 0); }
    get aegisLevel() { return this.upgrades.aegis || 0; }
    get aegisCooldown() { return Math.max(6, 18 - (this.aegisLevel - 1) * 5); }
    get rearLevel() { return this.upgrades.rear_turret || 0; }
    get novaLevel() { return this.upgrades.nova || 0; }
    get empGainMult() { return 1 + 0.35 * this.novaLevel; }
    get isDashing() { return this.dashTimer > 0; }

    addXp(amount) {
      this.xp += Math.max(1, Math.round(amount * this.xpMult));
      let levels = 0;
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext;
        this.level += 1;
        levels += 1;
        this.xpNext = Math.floor(this.xpNext * 1.28 + 18);
      }
      return levels;
    }

    tryDash(mx, my) {
      if (this.dashCd > 0 || this.dashTimer > 0) return false;
      const mag = Math.hypot(mx, my);
      if (mag > 0.1) { this.dashDx = mx / mag; this.dashDy = my / mag; }
      else { this.dashDx = Math.cos(this.angle); this.dashDy = Math.sin(this.angle); }
      this.dashTimer = VB.PLAYER.dashDuration;
      this.dashCd = this.dashCooldown;
      this.dashHitIds.clear();
      return true;
    }

    takeDamage(amount = 1) {
      if (this.invulnTimer > 0 || this.dashTimer > 0) return "ignored";
      if (this.shieldActive) {
        this.shieldActive = false;
        this.shieldRechargeTimer = this.aegisCooldown;
        this.invulnTimer = 0.85;
        this.hitFlash = 0.25;
        return "shield";
      }
      this.hp = Math.max(0, this.hp - amount);
      this.invulnTimer = VB.PLAYER.invulnTime;
      this.hitFlash = 0.32;
      return this.hp <= 0 ? "dead" : "hit";
    }

    heal(amount = 1) {
      if (this.hp >= this.maxHp) return false;
      this.hp = Math.min(this.maxHp, this.hp + amount);
      return true;
    }

    update(dt, mx, my, aimX, aimY) {
      this.dashCd = Math.max(0, this.dashCd - dt);
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.fireTimer = Math.max(0, this.fireTimer - dt);
      this.rearFireTimer = Math.max(0, this.rearFireTimer - dt);
      this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);

      if (this.aegisLevel > 0 && !this.shieldActive) {
        this.shieldRechargeTimer -= dt;
        if (this.shieldRechargeTimer <= 0) this.shieldActive = true;
      }

      this.angle = Math.atan2(aimY - this.y, aimX - this.x);
      this.orbitAngle = (this.orbitAngle + (3.2 + 0.45 * this.orbitalCount) * dt) % (Math.PI * 2);

      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.vx = this.dashDx * VB.PLAYER.dashSpeed;
        this.vy = this.dashDy * VB.PLAYER.dashSpeed;
      } else {
        const mag = Math.hypot(mx, my);
        if (mag > 1) { mx /= mag; my /= mag; }
        this.vx += mx * VB.PLAYER.accel * dt;
        this.vy += my * VB.PLAYER.accel * dt;
        const damp = Math.exp(-VB.PLAYER.friction * dt);
        this.vx *= damp;
        this.vy *= damp;
        const spd = Math.hypot(this.vx, this.vy);
        if (spd > this.moveSpeed) {
          const s = this.moveSpeed / spd;
          this.vx *= s;
          this.vy *= s;
        }
      }

      const A = VB.ARENA;
      this.x = VB.clamp(this.x + this.vx * dt, A.left + this.radius + 6, A.right - this.radius - 6);
      this.y = VB.clamp(this.y + this.vy * dt, A.top + this.radius + 6, A.bottom - this.radius - 6);
    }

    spawnVolley() {
      const count = this.bulletCount;
      const step = count <= 3 ? 0.115 : 0.095;
      const dmg = this.bulletDamage;
      const spd = this.bulletSpeed;
      const nx = this.x + Math.cos(this.angle) * 19;
      const ny = this.y + Math.sin(this.angle) * 19;
      const list = [];
      let anyCrit = false;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) * 0.5) * step;
        const ang = this.angle + off;
        const crit = Math.random() < this.critChance;
        if (crit) anyCrit = true;
        list.push(
          new Bullet(nx, ny, Math.cos(ang) * spd, Math.sin(ang) * spd, dmg * (crit ? 2.2 : 1), crit ? C.gold : this.pierce > 0 ? C.violet : C.cyan, {
            friendly: true,
            radius: crit ? 5.6 : 4.4,
            life: 1.9,
            pierce: this.pierce,
            bounces: this.bounces,
            homing: this.homing,
            crit,
          })
        );
      }
      this.muzzleFlash = 0.08;
      return { bullets: list, anyCrit };
    }

    spawnRearVolley() {
      const l = this.rearLevel;
      if (l <= 0) return [];
      const back = this.angle + Math.PI;
      const angles = l === 1 ? [back] : l === 2 ? [back - 0.18, back + 0.18] : [back - 0.35, back, back + 0.35];
      return angles.map(
        (a) =>
          new Bullet(
            this.x + Math.cos(a) * 12,
            this.y + Math.sin(a) * 12,
            Math.cos(a) * this.bulletSpeed * 0.88,
            Math.sin(a) * this.bulletSpeed * 0.88,
            this.bulletDamage * 0.8,
            C.teal,
            { friendly: true, radius: 4.0, life: 1.5, pierce: Math.max(0, this.pierce - 1), bounces: this.bounces, homing: this.homing }
          )
      );
    }

    shipPoints(scale = 1) {
      const ca = Math.cos(this.angle);
      const sa = Math.sin(this.angle);
      return [[20, 0], [-12, -13], [-6, 0], [-12, 13]].map(([lx, ly]) => [
        this.x + (lx * ca - ly * sa) * scale,
        this.y + (lx * sa + ly * ca) * scale,
      ]);
    }

    orbitalPositions() {
      const n = this.orbitalCount;
      if (n <= 0) return [];
      const out = [];
      for (let i = 0; i < n; i++) {
        const a = this.orbitAngle + (i * Math.PI * 2) / n;
        out.push([this.x + Math.cos(a) * 58, this.y + Math.sin(a) * 58]);
      }
      return out;
    }

    draw(ctx, timeSec) {
      const blink = this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0 && !this.isDashing;
      const alpha = blink ? 0.48 : 1;

      // Diegetic dash cooldown arc
      if (this.dashCd > 0) {
        const frac = 1 - this.dashCd / this.dashCooldown;
        ctx.strokeStyle = VB.rgba(C.cyan, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
      }

      // Diegetic EMP ready pulse ring
      if (this.empCharge >= 100) {
        ctx.strokeStyle = VB.rgba(C.amber, 0.36);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 28 + Math.sin(timeSec * 6) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Aegis shield
      if (this.shieldActive) {
        VB.drawGlow(ctx, C.blue, this.x, this.y, 46, 0.42);
        ctx.strokeStyle = VB.mixHex(C.cyan, C.blue, 0.45);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 24 + Math.sin(timeSec * 5) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (this.aegisLevel > 0) {
        const frac = 1 - this.shieldRechargeTimer / this.aegisCooldown;
        ctx.strokeStyle = VB.rgba(C.blue, 0.4);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 22, Math.PI / 2, Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
      }

      // Plasma orbitals
      for (const [ox, oy] of this.orbitalPositions()) {
        VB.drawGlow(ctx, C.violet, ox, oy, 24, 0.7);
        const oa = this.orbitAngle * 2.5;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = oa + (i * Math.PI) / 2;
          const px = ox + Math.cos(a) * 9.5;
          const py = oy + Math.sin(a) * 9.5;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = C.violet;
        ctx.fill();
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Ship hull
      const glowCol = this.hitFlash > 0.08 ? C.white : this.isDashing ? C.cyanSoft : C.cyan;
      VB.drawGlow(ctx, glowCol, this.x, this.y, 44, 0.7 * alpha);

      ctx.save();
      ctx.globalAlpha = alpha;
      const pts = this.shipPoints(1);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = this.hitFlash > 0 ? "#ffe5ee" : "#0b2438";
      ctx.fill();
      ctx.strokeStyle = glowCol;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Inner cockpit chevron
      const inner = this.shipPoints(0.48);
      ctx.beginPath();
      ctx.moveTo(inner[0][0], inner[0][1]);
      for (let i = 1; i < inner.length; i++) ctx.lineTo(inner[i][0], inner[i][1]);
      ctx.closePath();
      ctx.fillStyle = C.white;
      ctx.fill();
      ctx.restore();

      if (this.muzzleFlash > 0) {
        VB.drawGlow(ctx, C.cyanSoft, this.x + Math.cos(this.angle) * 22, this.y + Math.sin(this.angle) * 22, 22, 0.9);
      }
    }
  }

  const BOSS_NAMES = ["ARCHON-01", "PRISM-02", "OBELISK-03", "NEBULA-04", "AEON-05"];

  class Enemy {
    constructor(kind, x, y, wave = 1) {
      this.id = nextEnemyId++;
      this.kind = kind;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.spin = VB.rand(0, Math.PI * 2);
      this.spawnTimer = kind === "boss" ? 1.1 : 0.65;
      this.hitFlash = 0;
      this.stunTimer = 0;
      this.aiTimer = VB.rand(0.6, 1.8);
      this.aiState = "idle";
      this.bossName = "";
      this.bossPattern = 0;
      this.wave = wave;

      const hpScale = 1 + (wave - 1) * 0.2;
      if (kind === "drone") {
        this.radius = 13; this.maxHp = 20 * hpScale; this.speed = 148 + Math.min(85, wave * 7.5);
        this.color = C.coral; this.xpValue = 7; this.scoreValue = 100;
      } else if (kind === "swarmer") {
        this.radius = 10.5; this.maxHp = 13 * hpScale; this.speed = 195 + Math.min(95, wave * 8);
        this.color = C.lime; this.xpValue = 6; this.scoreValue = 110;
      } else if (kind === "brute") {
        this.radius = 22; this.maxHp = 72 * hpScale; this.speed = 88 + Math.min(42, wave * 4.5);
        this.color = C.magenta; this.xpValue = 18; this.scoreValue = 260;
      } else if (kind === "shard") {
        this.radius = 10; this.maxHp = 16 * hpScale; this.speed = 215 + Math.min(80, wave * 7);
        this.color = VB.mixHex(C.magenta, C.white, 0.3); this.xpValue = 5; this.scoreValue = 75;
        this.spawnTimer = 0;
      } else if (kind === "lancer") {
        this.radius = 14; this.maxHp = 34 * hpScale; this.speed = 128 + Math.min(55, wave * 5);
        this.color = C.amber; this.xpValue = 14; this.scoreValue = 220;
        this.aiTimer = VB.rand(1.1, 2.0);
      } else if (kind === "sentinel") {
        this.radius = 17.5; this.maxHp = 46 * hpScale; this.speed = 78 + Math.min(30, wave * 3);
        this.color = C.violet; this.xpValue = 16; this.scoreValue = 250;
        this.aiTimer = VB.rand(1.2, 2.2);
      } else if (kind === "boss") {
        const tier = Math.max(0, Math.floor(wave / 3) - 1);
        this.bossName = BOSS_NAMES[tier % BOSS_NAMES.length];
        this.radius = 44; this.maxHp = (480 + tier * 360) * (1 + wave * 0.06);
        this.speed = 84 + Math.min(40, tier * 10);
        this.color = tier % 2 === 0 ? C.red : C.magenta;
        this.xpValue = 95; this.scoreValue = 2500 + tier * 1000;
        this.aiTimer = 1.6;
      }
      this.hp = this.maxHp;
    }

    update(dt, px, py, timeSec, neighbors) {
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.spin += dt * (this.kind === "boss" ? 1.15 : 2.0);
      if (this.spawnTimer > 0) { this.spawnTimer = Math.max(0, this.spawnTimer - dt); return { bullets: [], summons: 0 }; }

      const A = VB.ARENA;
      if (this.stunTimer > 0) {
        this.stunTimer = Math.max(0, this.stunTimer - dt);
        const damp = Math.exp(-7 * dt);
        this.vx *= damp; this.vy *= damp;
        this.x = VB.clamp(this.x + this.vx * dt, A.left + this.radius, A.right - this.radius);
        this.y = VB.clamp(this.y + this.vy * dt, A.top + this.radius, A.bottom - this.radius);
        return { bullets: [], summons: 0 };
      }

      const dx = px - this.x;
      const dy = py - this.y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const dirX = dx / dist;
      const dirY = dy / dist;
      const tgtA = Math.atan2(dy, dx);
      const bullets = [];
      let summons = 0;

      // Soft separation
      let sepX = 0, sepY = 0;
      if (this.kind !== "boss") {
        const minG = this.radius * 2.15;
        const minG2 = minG * minG;
        for (const o of neighbors) {
          if (o === this || o.spawnTimer > 0) continue;
          const ox = this.x - o.x;
          const oy = this.y - o.y;
          const d2 = ox * ox + oy * oy;
          if (d2 > 0.01 && d2 < minG2) {
            const d = Math.sqrt(d2);
            const push = (minG - d) / minG;
            sepX += (ox / d) * push;
            sepY += (oy / d) * push;
          }
        }
      }

      if (this.kind === "drone" || this.kind === "brute" || this.kind === "shard") {
        this.angle = tgtA;
        const tx = dirX * this.speed + sepX * 165;
        const ty = dirY * this.speed + sepY * 165;
        const k = Math.min(1, 5.5 * dt);
        this.vx += (tx - this.vx) * k;
        this.vy += (ty - this.vy) * k;
      } else if (this.kind === "swarmer") {
        const a = tgtA + Math.sin(timeSec * 6.5 + this.id * 1.7) * 0.72;
        this.angle = a;
        const tx = Math.cos(a) * this.speed + sepX * 135;
        const ty = Math.sin(a) * this.speed + sepY * 135;
        const k = Math.min(1, 6.5 * dt);
        this.vx += (tx - this.vx) * k;
        this.vy += (ty - this.vy) * k;
      } else if (this.kind === "lancer") {
        this.aiTimer -= dt;
        if (this.aiState === "idle") {
          this.angle = tgtA;
          const k = Math.min(1, 4.5 * dt);
          this.vx += (dirX * this.speed + sepX * 120 - this.vx) * k;
          this.vy += (dirY * this.speed + sepY * 120 - this.vy) * k;
          if (this.aiTimer <= 0 && dist < 570) {
            this.aiState = "aim";
            this.aiTimer = 0.7;
            this.vx *= 0.2; this.vy *= 0.2;
          }
        } else if (this.aiState === "aim") {
          if (this.aiTimer > 0.28) this.angle = tgtA;
          const damp = Math.exp(-8 * dt);
          this.vx *= damp; this.vy *= damp;
          if (this.aiTimer <= 0) {
            this.aiState = "charge";
            this.aiTimer = 0.42;
            const cs = 620 + Math.min(140, this.wave * 10);
            this.vx = Math.cos(this.angle) * cs;
            this.vy = Math.sin(this.angle) * cs;
          }
        } else {
          if (this.aiTimer <= 0) { this.aiState = "idle"; this.aiTimer = VB.rand(1.5, 2.3); }
        }
      } else if (this.kind === "sentinel") {
        this.angle = tgtA;
        let tx = 0, ty = 0;
        if (dist < 230) { tx = -dirX * this.speed; ty = -dirY * this.speed; }
        else if (dist > 330) { tx = dirX * this.speed; ty = dirY * this.speed; }
        else { const s = this.id % 2 === 0 ? 1 : -1; tx = -dirY * this.speed * 0.9 * s; ty = dirX * this.speed * 0.9 * s; }
        const k = Math.min(1, 4 * dt);
        this.vx += (tx + sepX * 130 - this.vx) * k;
        this.vy += (ty + sepY * 130 - this.vy) * k;
        this.aiTimer -= dt;
        if (this.aiTimer <= 0) {
          this.aiTimer = Math.max(1.55, 2.5 - this.wave * 0.06);
          const bs = 250 + Math.min(110, this.wave * 8);
          const offs = this.wave >= 5 ? [-0.24, 0, 0.24] : [0];
          for (const off of offs) {
            const a = tgtA + off;
            bullets.push(new Bullet(this.x, this.y, Math.cos(a) * bs, Math.sin(a) * bs, 1, C.violet, { friendly: false, radius: 6.2, life: 4.2 }));
          }
        }
      } else if (this.kind === "boss") {
        this.angle = tgtA;
        const enraged = this.hp < this.maxHp * 0.45;
        let tx = 0, ty = 0;
        if (dist > 320) { tx = dirX * this.speed; ty = dirY * this.speed; }
        else if (dist < 190) { tx = -dirX * this.speed * 0.85; ty = -dirY * this.speed * 0.85; }
        else { tx = -dirY * this.speed * 0.95; ty = dirX * this.speed * 0.95; }
        const k = Math.min(1, 3 * dt);
        this.vx += (tx - this.vx) * k;
        this.vy += (ty - this.vy) * k;
        this.aiTimer -= dt;
        if (this.aiTimer <= 0) {
          const pat = this.bossPattern % 3;
          this.bossPattern++;
          if (pat === 0) {
            const cnt = enraged ? 14 : 10;
            const bs = enraged ? 245 : 210;
            for (let i = 0; i < cnt; i++) {
              const a = this.spin + (i * Math.PI * 2) / cnt;
              bullets.push(new Bullet(this.x, this.y, Math.cos(a) * bs, Math.sin(a) * bs, 1, this.color, { friendly: false, radius: 6.5, life: 5.0 }));
            }
            this.aiTimer = enraged ? 1.15 : 1.55;
          } else if (pat === 1) {
            const cnt = enraged ? 5 : 3;
            const bs = enraged ? 315 : 275;
            for (let i = 0; i < cnt; i++) {
              const a = tgtA + (i - (cnt - 1) * 0.5) * 0.22;
              bullets.push(new Bullet(this.x, this.y, Math.cos(a) * bs, Math.sin(a) * bs, 1, C.amber, { friendly: false, radius: 7.2, life: 4.4 }));
            }
            this.aiTimer = enraged ? 1.1 : 1.5;
          } else {
            summons = enraged ? 3 : 2;
            for (let i = 0; i < 8; i++) {
              const a = tgtA + (i * Math.PI * 2) / 8;
              bullets.push(new Bullet(this.x, this.y, Math.cos(a) * 190, Math.sin(a) * 190, 1, C.magenta, { friendly: false, radius: 6.0, life: 5.0 }));
            }
            this.aiTimer = enraged ? 2.0 : 2.5;
          }
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const pad = this.radius + 4;
      if (this.x < A.left + pad) { this.x = A.left + pad; this.vx = Math.abs(this.vx) * (this.kind === "lancer" ? 0.6 : 0); }
      else if (this.x > A.right - pad) { this.x = A.right - pad; this.vx = -Math.abs(this.vx) * (this.kind === "lancer" ? 0.6 : 0); }
      if (this.y < A.top + pad) { this.y = A.top + pad; this.vy = Math.abs(this.vy) * (this.kind === "lancer" ? 0.6 : 0); }
      else if (this.y > A.bottom - pad) { this.y = A.bottom - pad; this.vy = -Math.abs(this.vy) * (this.kind === "lancer" ? 0.6 : 0); }
      return { bullets, summons };
    }

    draw(ctx, timeSec) {
      // Spawn teleport telegraph
      if (this.spawnTimer > 0) {
        const dur = this.kind === "boss" ? 1.1 : 0.65;
        const p = 1 - this.spawnTimer / dur;
        const r = this.radius * (2.6 - 1.6 * p);
        ctx.strokeStyle = VB.rgba(this.color, 0.35 + 0.65 * p);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = VB.rgba(C.white, p * 0.8);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(2, this.radius * p * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        return;
      }

      // Lancer telegraph laser
      if (this.kind === "lancer" && this.aiState === "aim") {
        const blink = 0.55 + 0.45 * Math.sin(timeSec * 38);
        ctx.save();
        ctx.setLineDash(this.aiTimer < 0.28 ? [] : [8, 6]);
        ctx.strokeStyle = VB.rgba(C.amber, blink * 0.9);
        ctx.lineWidth = this.aiTimer < 0.28 ? 2.5 : 1.4;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + Math.cos(this.angle) * 650, this.y + Math.sin(this.angle) * 650);
        ctx.stroke();
        ctx.restore();
      }

      const col = this.hitFlash > 0 ? C.white : this.color;
      const fill = this.hitFlash > 0 ? "#fff2f6" : VB.rgba(this.color, 0.18);
      VB.drawGlow(ctx, col, this.x, this.y, this.radius * (this.kind === "boss" ? 2.3 : 2.8), this.kind === "boss" ? 0.75 : 0.52);

      const drawPoly = (pts, strokeW = 2) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = strokeW;
        ctx.stroke();
      };

      const r = this.radius;
      if (this.kind === "drone") {
        drawPoly([
          [this.x + Math.cos(this.angle) * r * 1.25, this.y + Math.sin(this.angle) * r * 1.25],
          [this.x + Math.cos(this.angle + 2.35) * r, this.y + Math.sin(this.angle + 2.35) * r],
          [this.x + Math.cos(this.angle - 2.35) * r, this.y + Math.sin(this.angle - 2.35) * r],
        ], 2);
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "swarmer") {
        drawPoly([
          [this.x + Math.cos(this.angle) * r * 1.4, this.y + Math.sin(this.angle) * r * 1.4],
          [this.x + Math.cos(this.angle + 1.9) * r * 0.85, this.y + Math.sin(this.angle + 1.9) * r * 0.85],
          [this.x - Math.cos(this.angle) * r * 0.55, this.y - Math.sin(this.angle) * r * 0.55],
          [this.x + Math.cos(this.angle - 1.9) * r * 0.85, this.y + Math.sin(this.angle - 1.9) * r * 0.85],
        ], 2);
      } else if (this.kind === "brute") {
        const outer = Array.from({ length: 6 }, (_, i) => [
          this.x + Math.cos(this.spin + (i * Math.PI * 2) / 6) * r,
          this.y + Math.sin(this.spin + (i * Math.PI * 2) / 6) * r,
        ]);
        drawPoly(outer, 2.8);
        const inner = Array.from({ length: 3 }, (_, i) => [
          this.x + Math.cos(-this.spin + (i * Math.PI * 2) / 3) * r * 0.52,
          this.y + Math.sin(-this.spin + (i * Math.PI * 2) / 3) * r * 0.52,
        ]);
        ctx.strokeStyle = VB.mixHex(col, C.white, 0.4);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(inner[0][0], inner[0][1]);
        ctx.lineTo(inner[1][0], inner[1][1]);
        ctx.lineTo(inner[2][0], inner[2][1]);
        ctx.closePath();
        ctx.stroke();
      } else if (this.kind === "shard") {
        const pts = Array.from({ length: 4 }, (_, i) => [
          this.x + Math.cos(this.spin * 2 + (i * Math.PI) / 2) * r,
          this.y + Math.sin(this.spin * 2 + (i * Math.PI) / 2) * r,
        ]);
        drawPoly(pts, 2);
      } else if (this.kind === "lancer") {
        drawPoly([
          [this.x + Math.cos(this.angle) * r * 1.65, this.y + Math.sin(this.angle) * r * 1.65],
          [this.x + Math.cos(this.angle + Math.PI / 2) * r * 0.72, this.y + Math.sin(this.angle + Math.PI / 2) * r * 0.72],
          [this.x - Math.cos(this.angle) * r * 1.15, this.y - Math.sin(this.angle) * r * 1.15],
          [this.x + Math.cos(this.angle - Math.PI / 2) * r * 0.72, this.y + Math.sin(this.angle - Math.PI / 2) * r * 0.72],
        ], 2.2);
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "sentinel") {
        [[1, 1], [-1, 0.78]].forEach(([s, mul]) => {
          const pts = Array.from({ length: 4 }, (_, i) => [
            this.x + Math.cos(this.spin * s + (i * Math.PI) / 2) * r * mul,
            this.y + Math.sin(this.spin * s + (i * Math.PI) / 2) * r * mul,
          ]);
          drawPoly(pts, 2);
        });
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "boss") {
        const enraged = this.hp < this.maxHp * 0.45;
        const outer = Array.from({ length: 8 }, (_, i) => [
          this.x + Math.cos(this.spin * 0.6 + (i * Math.PI * 2) / 8) * r,
          this.y + Math.sin(this.spin * 0.6 + (i * Math.PI * 2) / 8) * r,
        ]);
        drawPoly(outer, 3.2);
        for (let i = 0; i < 4; i++) {
          const a = -this.spin * 1.1 + (i * Math.PI) / 2;
          const nx = this.x + Math.cos(a) * (r + 11);
          const ny = this.y + Math.sin(a) * (r + 11);
          ctx.fillStyle = enraged ? C.amber : col;
          ctx.beginPath();
          ctx.arc(nx, ny, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = C.white;
          ctx.beginPath();
          ctx.arc(nx, ny, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        const inner = Array.from({ length: 6 }, (_, i) => [
          this.x + Math.cos(-this.spin * 1.25 + (i * Math.PI * 2) / 6) * r * 0.64,
          this.y + Math.sin(-this.spin * 1.25 + (i * Math.PI * 2) / 6) * r * 0.64,
        ]);
        ctx.strokeStyle = VB.mixHex(col, C.white, 0.35);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        inner.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.stroke();

        const cr = 12 + Math.sin(timeSec * (enraged ? 11 : 5)) * 3;
        ctx.fillStyle = enraged ? C.amber : col;
        ctx.beginPath();
        ctx.arc(this.x, this.y, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.white;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(4, cr * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      // Micro HP bar on injured heavies
      if ((this.kind === "brute" || this.kind === "sentinel" || this.kind === "lancer") && this.hp < this.maxHp) {
        const bw = r * 1.85;
        const bx = this.x - bw * 0.5;
        const by = this.y - r - 11;
        ctx.fillStyle = "#101628";
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = this.color;
        ctx.fillRect(bx, by, bw * VB.clamp(this.hp / this.maxHp, 0, 1), 4);
      }
    }
  }

  VB.Bullet = Bullet;
  VB.XPOrb = XPOrb;
  VB.HealthDrop = HealthDrop;
  VB.Player = Player;
  VB.Enemy = Enemy;
})(window.VB);
