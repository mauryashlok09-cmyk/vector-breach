/* VECTOR BREACH — Main game engine, state machine, wave director & render loop */
(function (VB) {
  "use strict";

  const C = VB.COLORS;

  const WAVE_SUBS = {
    1: "DRONE SCOUTS DETECTED",
    2: "SWARMERS & LANCERS INBOUND",
    3: "WARNING // SECTOR BOSS ARRIVING",
    4: "ARMORED BRUTES & SENTINELS",
    5: "HIGH-DENSITY ASSAULT",
    6: "WARNING // PRISM BOSS DETECTED",
  };

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.audio = new VB.AudioEngine();
      this.grid = new VB.ReactiveGrid(48);
      this.vfx = new VB.VFXManager();
      this.player = new VB.Player();

      this.state = "TITLE"; // TITLE | PLAYING | LEVEL_UP | PAUSED | GAME_OVER
      this.timeSec = 0;
      this.runTime = 0;
      this.hitstop = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.flashColor = C.white;
      this.borderPulse = 0;
      this.recoil = 0;
      this.autoFire = false;

      this.enemies = [];
      this.playerBullets = [];
      this.enemyBullets = [];
      this.xpOrbs = [];
      this.healthDrops = [];
      this.orbitalHitCd = new Map();

      this.wave = 1;
      this.waveKills = 0;
      this.waveQuota = 12;
      this.waveSpawned = 0;
      this.waveSpawnTimer = 0;
      this.waveIntermission = 0;
      this.bossSpawnedForWave = false;
      this.score = 0;
      this.highScore = this._loadHighScore();
      this.isNewRecord = false;
      this.kills = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.maxCombo = 1;

      this.bannerText = "";
      this.bannerSub = "";
      this.bannerTimer = 0;
      this.bannerDur = 2.0;
      this.bannerColor = C.cyan;

      this.pendingLevelUps = 0;
      this.upgradeChoices = [];
      this.upgradeGuard = 0;

      // Active clickable rects
      this.titlePlayRect = null;
      this.upgradeRects = [];
      this.pauseRects = {};
      this.gameoverRects = {};
      this.hudPills = {};

      // Touch & responsive mobile control state
      this.touchMode =
        (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        ("ontouchstart" in window && navigator.maxTouchPoints > 0);
      if (this.touchMode) this.autoFire = true;
      this.joyDx = 0;
      this.joyDy = 0;
      this.joyPointerId = null;
      this.joyOriginX = 0;
      this.joyOriginY = 0;
      this.aimPointerId = null;
      this.touchDom = {
        hud: document.getElementById("touchHud"),
        joyZone: document.getElementById("joyZone"),
        joyBase: document.getElementById("joyBase"),
        joyKnob: document.getElementById("joyKnob"),
        btnDash: document.getElementById("btnDash"),
        btnEmp: document.getElementById("btnEmp"),
        dashRing: document.getElementById("dashRing"),
        empRing: document.getElementById("empRing"),
        btnAuto: document.getElementById("btnAuto"),
        btnSfx: document.getElementById("btnSfx"),
        btnMusic: document.getElementById("btnMusic"),
        btnPause: document.getElementById("btnPause"),
      };

      // Input state
      this.keys = new Set();
      this.mouse = { x: VB.ARENA.cx, y: VB.ARENA.cy, down: false };
      this._afterimageTimer = 0;
      this._demoTimer = 0;
      this._lastFrame = performance.now();

      this._resizeCanvas();
      this._bindEvents();
      this._bindTouchControls();
      this._seedTitleScene();
      window.VB_GAME = this; // exposed cleanly for debugging/inspection
      requestAnimationFrame((t) => this._loop(t));
    }

    _resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(VB.SCREEN_W * dpr);
      this.canvas.height = Math.round(VB.SCREEN_H * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _loadHighScore() {
      try {
        return Math.max(0, parseInt(localStorage.getItem(VB.STORAGE_KEY) || "0", 10) || 0);
      } catch {
        return 0;
      }
    }

    _saveHighScore() {
      try {
        localStorage.setItem(VB.STORAGE_KEY, String(Math.floor(this.highScore)));
      } catch {
        /* ignore storage restrictions */
      }
    }

    _clientToCanvas(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: VB.clamp(((clientX - rect.left) / Math.max(1, rect.width)) * VB.SCREEN_W, 0, VB.SCREEN_W),
        y: VB.clamp(((clientY - rect.top) / Math.max(1, rect.height)) * VB.SCREEN_H, 0, VB.SCREEN_H),
      };
    }

    _bindEvents() {
      window.addEventListener("resize", () => this._resizeCanvas());
      window.addEventListener("blur", () => {
        this.keys.clear();
        this.mouse.down = false;
        if (this.state === "PLAYING") this.state = "PAUSED";
      });
      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      this.canvas.addEventListener("pointerdown", (e) => {
        this.audio.unlock();
        if (e.pointerType === "touch") {
          if (!this.touchMode) {
            this.touchMode = true;
            this.autoFire = true;
          }
        }
        const p = this._clientToCanvas(e.clientX, e.clientY);
        this.mouse.x = p.x;
        this.mouse.y = p.y;
        if (e.button === 2) {
          if (this.state === "PLAYING") this.triggerEMP();
          return;
        }
        if (e.button !== 0 && e.pointerType !== "touch") return;

        if (this.state === "PLAYING") {
          if (e.pointerType === "touch") {
            // Optional right-side canvas drag aims manually while held
            if (this.aimPointerId === null) {
              this.aimPointerId = e.pointerId;
              this.canvas.setPointerCapture?.(e.pointerId);
            }
          } else {
            // Check clickable desktop HUD pills first
            if (this.hudPills.pause && VB.pointInRect(p.x, p.y, this.hudPills.pause)) { this.state = "PAUSED"; return; }
            if (this.hudPills.auto && VB.pointInRect(p.x, p.y, this.hudPills.auto)) { this.autoFire = !this.autoFire; return; }
            if (this.hudPills.sfx && VB.pointInRect(p.x, p.y, this.hudPills.sfx)) { this.audio.toggleMute(); return; }
            if (this.hudPills.music && VB.pointInRect(p.x, p.y, this.hudPills.music)) { this.audio.toggleMusic(); return; }
            this.mouse.down = true;
          }
          return;
        }
        this._handleClick(p.x, p.y);
      });

      window.addEventListener("pointermove", (e) => {
        if (this.aimPointerId !== null && e.pointerId === this.aimPointerId) {
          const p = this._clientToCanvas(e.clientX, e.clientY);
          this.mouse.x = p.x;
          this.mouse.y = p.y;
        }
      });

      const releaseAim = (e) => {
        if (e.button === 0) this.mouse.down = false;
        if (this.aimPointerId !== null && e.pointerId === this.aimPointerId) {
          this.aimPointerId = null;
        }
      };
      window.addEventListener("pointerup", releaseAim);
      window.addEventListener("pointercancel", releaseAim);

      // Keep legacy mousemove tracking crisp on desktop
      window.addEventListener("mousemove", (e) => {
        if (this.aimPointerId !== null) return;
        const p = this._clientToCanvas(e.clientX, e.clientY);
        this.mouse.x = p.x;
        this.mouse.y = p.y;
      });

      window.addEventListener("keydown", (e) => {
        const code = e.code;
        if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
          e.preventDefault();
        }
        this.audio.unlock();
        const wasDown = this.keys.has(code);
        this.keys.add(code);
        if (wasDown) return;

        if (code === "KeyM") { this.audio.toggleMute(); return; }
        if (code === "KeyN") { this.audio.toggleMusic(); return; }
        if (code === "F11") {
          e.preventDefault();
          if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
          else document.exitFullscreen?.().catch(() => {});
          return;
        }

        if (code === "KeyF" && this.state === "PLAYING") {
          this.autoFire = !this.autoFire;
          this.vfx.text(this.player.x, this.player.y - 28, this.autoFire ? "AUTO-FIRE ON" : "AUTO-FIRE OFF", this.autoFire ? C.teal : C.muted, 13, 0.8);
          return;
        }

        if (this.state === "TITLE") {
          if (code === "Enter" || code === "Space") this.startRun();
        } else if (this.state === "PLAYING") {
          if (code === "Escape" || code === "KeyP") {
            this.state = "PAUSED";
          } else if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
            const { mx, my } = this._moveVec();
            if (this.player.tryDash(mx, my)) {
              this.audio.play("dash", 1, 0.08);
              this._addShake(4.2);
              this.grid.impulse(this.player.x, this.player.y, 180, 220, 0.6);
              this.vfx.shockwave(this.player.x, this.player.y, 58, C.cyanSoft, 0.22, 3);
            }
          } else if (code === "KeyE") {
            this.triggerEMP();
          }
        } else if (this.state === "LEVEL_UP") {
          if (this.upgradeGuard <= 0) {
            if (code === "Digit1") this._selectUpgrade(0);
            else if (code === "Digit2") this._selectUpgrade(1);
            else if (code === "Digit3") this._selectUpgrade(2);
          }
        } else if (this.state === "PAUSED") {
          if (code === "Escape" || code === "KeyP") this.state = "PLAYING";
          else if (code === "KeyR") this.startRun();
        } else if (this.state === "GAME_OVER") {
          if (code === "KeyR" || code === "Enter" || code === "Space") this.startRun();
          else if (code === "Escape") this._returnToTitle();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });
    }

    _handleClick(x, y) {
      if (this.state === "TITLE") {
        if (this.titlePlayRect && VB.pointInRect(x, y, this.titlePlayRect)) this.startRun();
      } else if (this.state === "LEVEL_UP" && this.upgradeGuard <= 0) {
        for (let i = 0; i < this.upgradeRects.length; i++) {
          if (VB.pointInRect(x, y, this.upgradeRects[i])) {
            this._selectUpgrade(i);
            break;
          }
        }
      } else if (this.state === "PAUSED") {
        if (this.pauseRects.resume && VB.pointInRect(x, y, this.pauseRects.resume)) this.state = "PLAYING";
        else if (this.pauseRects.restart && VB.pointInRect(x, y, this.pauseRects.restart)) this.startRun();
        else if (this.pauseRects.title && VB.pointInRect(x, y, this.pauseRects.title)) this._returnToTitle();
      } else if (this.state === "GAME_OVER") {
        if (this.gameoverRects.retry && VB.pointInRect(x, y, this.gameoverRects.retry)) this.startRun();
        else if (this.gameoverRects.title && VB.pointInRect(x, y, this.gameoverRects.title)) this._returnToTitle();
      }
    }

    _bindTouchControls() {
      const d = this.touchDom;
      if (!d.joyZone) return;
      const maxKnob = 38;

      const resetJoy = () => {
        this.joyPointerId = null;
        this.joyDx = 0;
        this.joyDy = 0;
        d.joyBase.classList.remove("active");
        d.joyBase.style.left = "";
        d.joyBase.style.bottom = "";
        d.joyBase.style.top = "";
        d.joyKnob.style.transform = "translate(0px, 0px)";
      };

      d.joyZone.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (!this.touchMode) { this.touchMode = true; this.autoFire = true; }
        if (this.joyPointerId !== null) return;
        this.joyPointerId = e.pointerId;
        d.joyZone.setPointerCapture?.(e.pointerId);
        const zRect = d.joyZone.getBoundingClientRect();
        const half = d.joyBase.offsetWidth * 0.5 || 58;
        const ox = VB.clamp(e.clientX - zRect.left, half + 8, Math.max(half + 8, zRect.width - half - 8));
        const oy = VB.clamp(e.clientY - zRect.top, half + 8, Math.max(half + 8, zRect.height - half - 8));
        this.joyOriginX = zRect.left + ox;
        this.joyOriginY = zRect.top + oy;
        d.joyBase.style.left = `${ox - half}px`;
        d.joyBase.style.top = `${oy - half}px`;
        d.joyBase.style.bottom = "auto";
        d.joyBase.classList.add("active");
        d.joyKnob.style.transform = "translate(0px, 0px)";
      });

      d.joyZone.addEventListener("pointermove", (e) => {
        if (this.joyPointerId !== e.pointerId) return;
        e.preventDefault();
        const dx = e.clientX - this.joyOriginX;
        const dy = e.clientY - this.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxKnob, dist);
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : 0;
        const mag = clamped / maxKnob;
        if (mag < 0.08) {
          this.joyDx = 0;
          this.joyDy = 0;
        } else {
          this.joyDx = nx * mag;
          this.joyDy = ny * mag;
        }
        d.joyKnob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      });

      d.joyZone.addEventListener("pointerup", (e) => {
        if (this.joyPointerId === e.pointerId) resetJoy();
      });
      d.joyZone.addEventListener("pointercancel", (e) => {
        if (this.joyPointerId === e.pointerId) resetJoy();
      });

      d.btnDash.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (this.state !== "PLAYING") return;
        d.btnDash.classList.add("pressed");
        setTimeout(() => d.btnDash.classList.remove("pressed"), 110);
        const { mx, my } = this._moveVec();
        if (this.player.tryDash(mx, my)) {
          navigator.vibrate?.(16);
          this.audio.play("dash", 1, 0.08);
          this._addShake(4.2);
          this.grid.impulse(this.player.x, this.player.y, 180, 220, 0.6);
          this.vfx.shockwave(this.player.x, this.player.y, 58, C.cyanSoft, 0.22, 3);
        }
      });

      d.btnEmp.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (this.state !== "PLAYING") return;
        d.btnEmp.classList.add("pressed");
        setTimeout(() => d.btnEmp.classList.remove("pressed"), 120);
        if (this.triggerEMP()) navigator.vibrate?.([24, 18, 32]);
      });

      d.btnAuto.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.autoFire = !this.autoFire;
      });
      d.btnSfx.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.audio.toggleMute();
      });
      d.btnMusic.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.audio.toggleMusic();
      });
      d.btnPause.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (this.state === "PLAYING") this.state = "PAUSED";
      });
    }

    _syncTouchHud() {
      const d = this.touchDom;
      if (!d.hud) return;
      const show = this.touchMode && this.state === "PLAYING";
      d.hud.classList.toggle("hidden", !show);
      if (!show) {
        if (this.joyPointerId !== null) {
          this.joyPointerId = null;
          this.joyDx = 0;
          this.joyDy = 0;
          d.joyBase.classList.remove("active");
          d.joyKnob.style.transform = "translate(0px, 0px)";
        }
        return;
      }

      const circ = 175.93;
      const dashFrac = this.player.dashCd > 0 ? 1 - this.player.dashCd / this.player.dashCooldown : 1;
      d.dashRing.style.strokeDashoffset = String(circ * (1 - VB.clamp(dashFrac, 0, 1)));
      d.btnDash.classList.toggle("ready", this.player.dashCd <= 0);

      const empFrac = VB.clamp(this.player.empCharge / 100, 0, 1);
      d.empRing.style.strokeDashoffset = String(circ * (1 - empFrac));
      d.btnEmp.classList.toggle("ready", empFrac >= 1);

      d.btnAuto.classList.toggle("active", this.autoFire);
      d.btnSfx.classList.toggle("muted", this.audio.muted);
      d.btnMusic.classList.toggle("muted", this.audio.muted || this.audio.musicMuted);
    }

    _updateTouchAim() {
      if (!this.touchMode || this.aimPointerId !== null) return;
      let best = null;
      let bestD2 = Infinity;
      for (const e of this.enemies) {
        if (e.spawnTimer > 0) continue;
        const d2 = (e.x - this.player.x) ** 2 + (e.y - this.player.y) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = e; }
      }
      if (best) {
        this.mouse.x = best.x;
        this.mouse.y = best.y;
      } else {
        const { mx, my } = this._moveVec();
        if (Math.hypot(mx, my) > 0.15) {
          this.mouse.x = this.player.x + mx * 160;
          this.mouse.y = this.player.y + my * 160;
        }
      }
    }

    _moveVec() {
      let mx = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
      let my = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
      if (Math.abs(this.joyDx) > 0.01 || Math.abs(this.joyDy) > 0.01) {
        mx = this.joyDx;
        my = this.joyDy;
      }
      return { mx, my };
    }

    _seedTitleScene() {
      this.enemies.length = 0;
      this.playerBullets.length = 0;
      this.enemyBullets.length = 0;
      this.xpOrbs.length = 0;
      this.healthDrops.length = 0;
      this.vfx.clear();
      this.audio.setBossMode(false);
      this.grid.impulse(VB.ARENA.cx, VB.ARENA.cy, 440, 220, 0.72);
      const specs = [
        ["drone", 0.2, 270],
        ["drone", 1.1, 320],
        ["sentinel", 2.3, 290],
        ["brute", 3.55, 330],
        ["swarmer", 4.5, 255],
        ["lancer", 5.5, 305],
      ];
      for (const [kind, ang, rad] of specs) {
        const e = new VB.Enemy(kind, VB.ARENA.cx + Math.cos(ang) * rad, VB.ARENA.cy + Math.sin(ang) * rad * 0.62, 2);
        e.spawnTimer = 0;
        this.enemies.push(e);
      }
    }

    _returnToTitle() {
      this.state = "TITLE";
      this._seedTitleScene();
    }

    startRun() {
      this.player.reset();
      this.enemies.length = 0;
      this.playerBullets.length = 0;
      this.enemyBullets.length = 0;
      this.xpOrbs.length = 0;
      this.healthDrops.length = 0;
      this.orbitalHitCd.clear();
      this.vfx.clear();

      this.wave = 1;
      this.waveKills = 0;
      this.waveQuota = 12;
      this.waveSpawned = 0;
      this.waveSpawnTimer = 0.35;
      this.waveIntermission = 0;
      this.bossSpawnedForWave = false;

      this.score = 0;
      this.isNewRecord = false;
      this.kills = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.maxCombo = 1;
      this.runTime = 0;
      this.hitstop = 0;
      this.shakeMag = 0;
      this.flashAlpha = 0;
      this.borderPulse = 0.8;
      this.pendingLevelUps = 0;
      this.upgradeChoices = [];
      this.state = "PLAYING";
      this.audio.setBossMode(false);
      this.audio.play("wave");

      this.grid.impulse(this.player.x, this.player.y, 480, 360, 0.92);
      this.vfx.shockwave(this.player.x, this.player.y, 260, C.cyan, 0.45, 4);
      this._showBanner("WAVE 01", WAVE_SUBS[1], C.cyan, 1.9);
    }

    _showBanner(text, sub, color, dur = 1.9) {
      this.bannerText = text;
      this.bannerSub = sub;
      this.bannerColor = color;
      this.bannerDur = dur;
      this.bannerTimer = dur;
    }

    _addScore(points) {
      this.score += Math.round(points);
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.isNewRecord = true;
      }
    }

    _addShake(mag) { this.shakeMag = Math.min(20, Math.max(this.shakeMag, mag)); }
    _flash(color, alpha) { this.flashColor = color; this.flashAlpha = Math.max(this.flashAlpha, alpha); }
    _activeBoss() { return this.enemies.find((e) => e.kind === "boss") || null; }

    triggerEMP() {
      if (this.player.empCharge < 100) return false;
      this.player.empCharge = 0;
      const nova = this.player.novaLevel;
      const radius = 370 + nova * 95;
      const dmg = 58 + nova * 36;
      const px = this.player.x;
      const py = this.player.y;

      this.audio.play("emp", 1, 0.1);
      this.hitstop = 0.045;
      this._addShake(15);
      this._flash(C.amber, 0.28);
      this.borderPulse = 1;
      this.grid.impulse(px, py, radius * 1.15, 620, 1);
      this.vfx.shockwave(px, py, radius, C.amber, 0.48, 7);
      this.vfx.shockwave(px, py, radius * 0.72, C.cyanSoft, 0.36, 4);
      this.vfx.burst(px, py, C.gold, 28, 140, 440, 4);

      const r2 = radius * radius;
      let wiped = 0;
      this.enemyBullets = this.enemyBullets.filter((b) => {
        const dx = b.x - px;
        const dy = b.y - py;
        if (dx * dx + dy * dy <= r2) {
          wiped++;
          this.vfx.burst(b.x, b.y, b.color, 4, 40, 140, 2.5);
          return false;
        }
        return true;
      });
      if (wiped > 0) {
        this._addScore(wiped * 25);
        this.vfx.text(px, py - 36, `CLEARED ${wiped}`, C.gold, 15, 0.85);
      }

      for (const e of [...this.enemies]) {
        const dx = e.x - px;
        const dy = e.y - py;
        const d = Math.hypot(dx, dy);
        if (d <= radius) {
          if (d > 0.01) {
            const push = e.kind === "boss" ? 110 : 480;
            e.vx += (dx / d) * push;
            e.vy += (dy / d) * push;
          }
          e.stunTimer = e.kind === "boss" ? 0.16 : 0.56;
          this._damageEnemy(e, dmg, false, false);
        }
      }
      return true;
    }

    _pickSpawnPos(minDist = 225) {
      const A = VB.ARENA;
      const m = 40;
      for (let i = 0; i < 20; i++) {
        const x = VB.rand(A.left + m, A.right - m);
        const y = VB.rand(A.top + m, A.bottom - m);
        if (Math.hypot(x - this.player.x, y - this.player.y) >= minDist) return [x, y];
      }
      return [
        this.player.x > A.cx ? A.left + 84 : A.right - 84,
        this.player.y > A.cy ? A.top + 84 : A.bottom - 84,
      ];
    }

    _chooseEnemyKind() {
      const w = this.wave;
      const r = Math.random();
      if (w === 1) return "drone";
      if (w === 2) return r < 0.45 ? "drone" : r < 0.78 ? "swarmer" : "lancer";
      if (w === 3) return r < 0.5 ? "drone" : r < 0.8 ? "swarmer" : "lancer";
      if (w === 4) return r < 0.30 ? "drone" : r < 0.52 ? "swarmer" : r < 0.72 ? "lancer" : r < 0.88 ? "brute" : "sentinel";
      return r < 0.22 ? "drone" : r < 0.40 ? "swarmer" : r < 0.58 ? "lancer" : r < 0.78 ? "brute" : "sentinel";
    }

    _updateWaves(dt) {
      const boss = this._activeBoss();
      if (this.waveIntermission > 0) {
        this.waveIntermission -= dt;
        if (this.waveIntermission <= 0) {
          this.wave++;
          this.waveKills = 0;
          this.waveSpawned = 0;
          this.bossSpawnedForWave = false;
          this.waveQuota = 10 + this.wave * 5;
          this.waveSpawnTimer = 0.5;
          const isBoss = this.wave % 3 === 0;
          if (isBoss) {
            this._showBanner(`WAVE ${String(this.wave).padStart(2, "0")}`, WAVE_SUBS[this.wave] || "WARNING // OVERLORD DETECTED", C.red, 2.3);
            this.audio.play("boss_warn");
            this.audio.setBossMode(true);
            this.borderPulse = 1;
          } else {
            this._showBanner(`WAVE ${String(this.wave).padStart(2, "0")}`, WAVE_SUBS[this.wave] || "HOSTILE ESCALATION", C.cyan, 1.8);
            this.audio.play("wave");
            this.audio.setBossMode(false);
            this.borderPulse = 0.7;
          }
        }
        return;
      }

      const isBossWave = this.wave % 3 === 0;
      if (isBossWave && !this.bossSpawnedForWave) {
        this.bossSpawnedForWave = true;
        const [bx, by] = this._pickSpawnPos(280);
        this.enemies.push(new VB.Enemy("boss", bx, by, this.wave));
        this.grid.impulse(bx, by, 350, 380, 0.92);
        this.audio.setBossMode(true);
        this.waveSpawnTimer = 2.0;
        return;
      }

      const maxAlive = isBossWave ? 9 : 16 + Math.min(26, this.wave * 3);
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0 && this.enemies.length < maxAlive) {
        if (isBossWave && boss) {
          const [x, y] = this._pickSpawnPos(250);
          this.enemies.push(new VB.Enemy(Math.random() < 0.7 ? "drone" : "swarmer", x, y, this.wave));
          this.waveSpawnTimer = 3.6;
        } else if (this.waveSpawned < this.waveQuota) {
          let pack = 1;
          if (this.wave >= 2 && Math.random() < 0.35) pack = 2;
          if (this.wave >= 4 && Math.random() < 0.25) pack = 3;
          const kind = this._chooseEnemyKind();
          if (kind === "swarmer") pack = Math.min(4, pack + 2);
          const count = Math.min(pack, this.waveQuota - this.waveSpawned);
          for (let i = 0; i < count; i++) {
            const [x, y] = this._pickSpawnPos(210);
            this.enemies.push(new VB.Enemy(kind, x, y, this.wave));
            this.waveSpawned++;
          }
          const baseGap = Math.max(0.32, 1.05 - this.wave * 0.065);
          this.waveSpawnTimer = baseGap * VB.rand(0.8, 1.15);
        }
      }

      if (isBossWave) {
        if (this.bossSpawnedForWave && !boss) {
          this.waveIntermission = 2.2;
          this._addScore(500 * this.wave);
          this.audio.setBossMode(false);
          this._showBanner("SECTOR CLEARED", `+${(500 * this.wave).toLocaleString()} BONUS`, C.gold, 1.85);
        }
      } else if (this.waveSpawned >= this.waveQuota && this.enemies.length === 0) {
        this.waveIntermission = 1.6;
        const bonus = 200 * this.wave;
        this._addScore(bonus);
        this.player.empCharge = Math.min(100, this.player.empCharge + 18);
        this._showBanner(`WAVE ${String(this.wave).padStart(2, "0")} CLEAR`, `+${bonus.toLocaleString()} BONUS`, C.teal, 1.35);
      }
    }

    _damageEnemy(enemy, amount, crit = false, allowChain = true, kx = 0, ky = 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx === -1) return false;
      enemy.hp -= amount;
      enemy.hitFlash = 0.09;
      if (enemy.kind !== "boss") { enemy.vx += kx; enemy.vy += ky; }

      if (crit || enemy.kind === "boss" || amount >= 28) {
        this.vfx.text(
          enemy.x + VB.rand(-10, 10),
          enemy.y - enemy.radius - 5,
          crit ? `${Math.round(amount)}!` : `${Math.round(amount)}`,
          crit ? C.gold : C.white,
          crit ? 18 : 14,
          0.5
        );
      }

      if (allowChain && this.player.chainLevel > 0) {
        const cl = this.player.chainLevel;
        const jumps = 1 + cl;
        const cDmg = amount * (0.42 + 0.12 * cl);
        let src = enemy;
        const visited = new Set([enemy.id]);
        const maxR2 = Math.pow(170 + cl * 32, 2);
        for (let j = 0; j < jumps; j++) {
          let nxt = null;
          let bestD2 = maxR2;
          for (const o of this.enemies) {
            if (visited.has(o.id) || o.spawnTimer > 0 || o.hp <= 0) continue;
            const d2 = (o.x - src.x) ** 2 + (o.y - src.y) ** 2;
            if (d2 < bestD2) { bestD2 = d2; nxt = o; }
          }
          if (!nxt) break;
          visited.add(nxt.id);
          this.vfx.arc(src.x, src.y, nxt.x, nxt.y, C.cyanSoft);
          this._damageEnemy(nxt, cDmg, false, false);
          src = nxt;
        }
      }

      if (enemy.hp <= 0) {
        this._killEnemy(enemy);
        return true;
      }
      this.audio.play("hit", 1, 0.04);
      return false;
    }

    _killEnemy(enemy) {
      const idx = this.enemies.indexOf(enemy);
      if (idx === -1) return;
      this.enemies.splice(idx, 1);
      this.kills++;
      this.waveKills++;

      this.comboTimer = 3.4;
      this.combo = Math.min(15, this.combo + 1);
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this._addScore(enemy.scoreValue * (1 + (this.combo - 1) * 0.25));

      const empGain = (enemy.kind === "boss" ? 28 : enemy.kind === "brute" ? 6.5 : 3.5) * (1 + (this.combo - 1) * 0.04) * this.player.empGainMult;
      this.player.empCharge = Math.min(100, this.player.empCharge + empGain);

      if (enemy.kind === "boss") {
        for (let i = 0; i < 10; i++) this.xpOrbs.push(new VB.XPOrb(enemy.x, enemy.y, Math.max(8, Math.floor(enemy.xpValue / 8)), 2));
        this.healthDrops.push(new VB.HealthDrop(enemy.x, enemy.y, 2));
        this.audio.play("boss_kill", 1, 0.1);
        this.hitstop = 0.095;
        this._addShake(19);
        this._flash(enemy.color, 0.36);
        this.borderPulse = 1;
        this.grid.impulse(enemy.x, enemy.y, 540, 640, 1);
        this.vfx.shockwave(enemy.x, enemy.y, 340, enemy.color, 0.65, 8);
        this.vfx.shockwave(enemy.x, enemy.y, 220, C.gold, 0.5, 5);
        this.vfx.burst(enemy.x, enemy.y, enemy.color, 68, 90, 500, 5, "shard");
        this.vfx.burst(enemy.x, enemy.y, C.white, 30, 160, 520, 3.6, "spark");
        for (const b of this.enemyBullets) this.vfx.burst(b.x, b.y, b.color, 3, 40, 110, 2.2);
        this.enemyBullets.length = 0;
        return;
      }

      const tier = ["brute", "sentinel", "lancer"].includes(enemy.kind) ? 1 : 0;
      const orbs = enemy.kind === "brute" ? 2 : 1;
      for (let i = 0; i < orbs; i++) this.xpOrbs.push(new VB.XPOrb(enemy.x, enemy.y, Math.max(3, Math.floor(enemy.xpValue / orbs)), tier));

      const dropChance = enemy.kind === "brute" ? 0.14 : this.player.hp < this.player.maxHp ? 0.045 : 0.01;
      if (Math.random() < dropChance) this.healthDrops.push(new VB.HealthDrop(enemy.x, enemy.y, 1));

      if (enemy.kind === "brute") {
        this.audio.play("explosion", 1, 0.05);
        this.hitstop = Math.max(this.hitstop, 0.028);
        this._addShake(8);
        this.grid.impulse(enemy.x, enemy.y, 210, 270, 0.72);
        this.vfx.shockwave(enemy.x, enemy.y, 82, C.magenta, 0.3, 4);
        for (const off of [-16, 16]) {
          const sh = new VB.Enemy("shard", enemy.x + off, enemy.y + VB.rand(-10, 10), this.wave);
          const a = VB.rand(0, Math.PI * 2);
          sh.vx = Math.cos(a) * 200;
          sh.vy = Math.sin(a) * 200;
          this.enemies.push(sh);
        }
      } else {
        this.audio.play("kill", this.combo, 0.03);
        this._addShake(3.6);
        this.grid.impulse(enemy.x, enemy.y, 130, 125, 0.44);
        this.vfx.shockwave(enemy.x, enemy.y, enemy.radius * 2.9, enemy.color, 0.24, 2.5);
      }

      this.vfx.burst(enemy.x, enemy.y, enemy.color, 16, 75, 310, 3.4, "spark");
      this.vfx.burst(enemy.x, enemy.y, enemy.color, 5, 55, 190, 4.0, "shard");

      const bl = this.player.blastLevel;
      if (bl > 0) {
        this.vfx.shockwave(enemy.x, enemy.y, 80 + bl * 24, C.amber, 0.28, 3);
        const n = 3 + bl * 2;
        for (let i = 0; i < n; i++) {
          const a = (i * Math.PI * 2) / n + VB.rand(-0.2, 0.2);
          this.playerBullets.push(new VB.Bullet(enemy.x, enemy.y, Math.cos(a) * 560, Math.sin(a) * 560, this.player.bulletDamage * (0.52 + 0.15 * bl), C.amber, { friendly: true, radius: 3.5, life: 0.36 + 0.08 * bl }));
        }
      }
    }

    _openLevelUp() {
      const choices = VB.rollUpgrades(this.player, 3);
      if (!choices.length) {
        this.pendingLevelUps = 0;
        this.player.heal(1);
        return;
      }
      this.upgradeChoices = choices;
      this.upgradeGuard = 0.28;
      this.state = "LEVEL_UP";
      this.audio.play("level_up", 1, 0.1);
      this.vfx.shockwave(this.player.x, this.player.y, 240, C.teal, 0.45, 4);
    }

    _selectUpgrade(idx) {
      if (idx < 0 || idx >= this.upgradeChoices.length) return;
      const chosen = this.upgradeChoices[idx];
      VB.applyUpgrade(this.player, chosen.id);
      this.audio.play("select");
      this.vfx.text(this.player.x, this.player.y - 30, `+ ${chosen.name}`, C.gold, 16, 1.0);
      this.vfx.shockwave(this.player.x, this.player.y, 180, C.gold, 0.36, 3);
      this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
      if (this.pendingLevelUps > 0) this._openLevelUp();
      else this.state = "PLAYING";
    }

    _damagePlayer(sx, sy) {
      const res = this.player.takeDamage(1);
      if (res === "ignored") return;
      if (res === "shield") {
        this.audio.play("shield_break");
        this.hitstop = 0.04;
        this._addShake(9);
        this._flash(C.cyan, 0.25);
        this.vfx.shockwave(this.player.x, this.player.y, 175, C.cyanSoft, 0.38, 5);
        this.vfx.burst(this.player.x, this.player.y, C.cyanSoft, 22, 110, 350, 3.5);
        this.enemyBullets = this.enemyBullets.filter((b) => Math.hypot(b.x - this.player.x, b.y - this.player.y) > 135);
        return;
      }

      this.audio.play("player_hit");
      this.hitstop = 0.065;
      this._addShake(14);
      this._flash(C.red, 0.40);
      this.borderPulse = 1;
      this.combo = 1;
      this.comboTimer = 0;
      this.grid.impulse(this.player.x, this.player.y, 300, 440, 0.92);
      this.vfx.burst(this.player.x, this.player.y, C.red, 28, 100, 380, 4.0);
      const dx = this.player.x - sx;
      const dy = this.player.y - sy;
      const d = Math.hypot(dx, dy);
      if (d > 0.01) { this.player.vx += (dx / d) * 320; this.player.vy += (dy / d) * 320; }

      if (res === "dead") {
        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.isNewRecord = true;
        }
        this._saveHighScore();
        this.state = "GAME_OVER";
        this.audio.setBossMode(false);
        this.vfx.shockwave(this.player.x, this.player.y, 330, C.red, 0.65, 7);
        this.vfx.burst(this.player.x, this.player.y, C.cyan, 36, 80, 440, 4.2, "shard");
      }
    }

    step(dt) {
      dt = VB.clamp(dt, 0, 0.05);
      this.timeSec += dt;

      if (this.state === "TITLE") {
        this._demoTimer -= dt;
        if (this._demoTimer <= 0) {
          this._demoTimer = 1.75;
          const A = VB.ARENA;
          const rx = VB.rand(A.left + 120, A.right - 120);
          const ry = VB.rand(A.top + 100, A.bottom - 100);
          const col = [C.cyan, C.magenta, C.violet, C.teal][VB.randInt(0, 3)];
          this.grid.impulse(rx, ry, 260, 150, 0.5);
          this.vfx.shockwave(rx, ry, 120, col, 0.95, 2.5);
          this.vfx.burst(rx, ry, col, 9, 30, 125, 2.5);
        }
        for (const e of this.enemies) {
          e.spin += dt;
          e.angle += dt * 0.55;
          const dx = e.x - VB.ARENA.cx;
          const dy = e.y - VB.ARENA.cy;
          const a = Math.atan2(dy, dx) + dt * (e.id % 2 === 0 ? 0.28 : -0.22);
          const r = Math.hypot(dx, dy);
          e.x = VB.ARENA.cx + Math.cos(a) * r;
          e.y = VB.ARENA.cy + Math.sin(a) * r;
        }
        this.grid.update(dt);
        this.vfx.update(dt);
        return;
      }

      if (this.state === "LEVEL_UP") {
        this.upgradeGuard = Math.max(0, this.upgradeGuard - dt);
        this.grid.update(dt);
        this.vfx.update(dt);
        return;
      }

      if (this.state === "GAME_OVER") {
        this.grid.update(dt);
        this.vfx.update(dt);
        this.shakeMag *= Math.exp(-10 * dt);
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
        return;
      }

      if (this.state !== "PLAYING") return;

      // Hitstop freeze frames for juicy punch
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        this.shakeMag *= Math.exp(-10 * dt);
        return;
      }

      this.runTime += dt;
      if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 1;
      }

      const { mx, my } = this._moveVec();
      this._updateTouchAim();
      this.player.update(dt, mx, my, this.mouse.x, this.mouse.y);

      if (Math.hypot(this.player.vx, this.player.vy) > 65) {
        const ma = Math.atan2(-this.player.vy, -this.player.vx);
        this.vfx.thruster(this.player.x + Math.cos(ma) * 12, this.player.y + Math.sin(ma) * 12, ma, this.player.isDashing ? C.cyanSoft : C.cyan, this.player.isDashing ? 195 : 120);
      }

      this._afterimageTimer -= dt;
      if (this.player.isDashing && this._afterimageTimer <= 0) {
        this.vfx.afterimage(this.player.shipPoints(1), C.cyanSoft, 0.22);
        this._afterimageTimer = 0.025;
      }

      if ((this.autoFire || this.mouse.down) && this.player.fireTimer <= 0) {
        const { bullets, anyCrit } = this.player.spawnVolley();
        this.playerBullets.push(...bullets);
        this.player.fireTimer = 1 / this.player.fireRate;
        this.recoil = Math.min(1, this.recoil + 0.45);
        this.audio.play(anyCrit ? "crit_shoot" : "shoot", 1, 0.05);
      }

      if (this.player.rearLevel > 0 && this.player.rearFireTimer <= 0) {
        this.playerBullets.push(...this.player.spawnRearVolley());
        this.player.rearFireTimer = Math.max(0.32, 0.72 - 0.1 * this.player.rearLevel);
      }

      this.recoil = Math.max(0, this.recoil - dt * 6.5);
      this._updateWaves(dt);

      // Update player bullets
      const alivePB = [];
      for (const b of this.playerBullets) {
        const res = b.update(dt, this.enemies);
        if (res.bounced) this.vfx.directionalSparks(res.bounced[0], res.bounced[1], Math.atan2(b.vy, b.vx), b.color, 5, 0.8);
        if (!res.alive) continue;
        let dead = false;
        for (const e of [...this.enemies]) {
          if (e.spawnTimer > 0 || b.hitIds.has(e.id)) continue;
          const dx = e.x - b.x;
          const dy = e.y - b.y;
          const rr = e.radius + b.radius;
          if (dx * dx + dy * dy <= rr * rr) {
            b.hitIds.add(e.id);
            const a = Math.atan2(b.vy, b.vx);
            this.vfx.directionalSparks(b.x, b.y, a + Math.PI, b.color, b.crit ? 9 : 5, 0.7);
            this._damageEnemy(e, b.damage, b.crit, true, Math.cos(a) * 70, Math.sin(a) * 70);
            if (b.pierce > 0) b.pierce--;
            else { dead = true; break; }
          }
        }
        if (!dead) alivePB.push(b);
      }
      this.playerBullets = alivePB;

      // Update enemies
      const orbitalPos = this.player.orbitalPositions();
      for (const [k, v] of this.orbitalHitCd.entries()) {
        if (v - dt <= 0) this.orbitalHitCd.delete(k);
        else this.orbitalHitCd.set(k, v - dt);
      }

      for (const e of [...this.enemies]) {
        if (!this.enemies.includes(e)) continue;
        const { bullets, summons } = e.update(dt, this.player.x, this.player.y, this.timeSec, this.enemies);
        if (bullets.length) {
          this.enemyBullets.push(...bullets);
          this.audio.play("enemy_shoot", 1, 0.14);
        }
        if (summons > 0 && this.enemies.length < 28) {
          const A = VB.ARENA;
          for (let i = 0; i < summons; i++) {
            this.enemies.push(new VB.Enemy("drone", VB.clamp(e.x + VB.rand(-68, 68), A.left + 32, A.right - 32), VB.clamp(e.y + VB.rand(-68, 68), A.top + 32, A.bottom - 32), this.wave));
          }
        }
        if (e.spawnTimer > 0) continue;

        if (e.kind === "lancer" && e.aiState === "charge" && Math.random() < 0.7) {
          this.vfx.thruster(e.x, e.y, e.angle + Math.PI, C.amber, 90);
        }

        for (const [ox, oy] of orbitalPos) {
          if (this.orbitalHitCd.has(e.id)) break;
          if (Math.hypot(e.x - ox, e.y - oy) <= e.radius + 11) {
            this.orbitalHitCd.set(e.id, 0.24);
            const a = Math.atan2(e.y - this.player.y, e.x - this.player.x);
            this.vfx.burst(ox, oy, C.violet, 6, 60, 180, 2.6);
            this._damageEnemy(e, 18 + this.player.orbitalCount * 5, false, true, Math.cos(a) * 160, Math.sin(a) * 160);
          }
        }
        if (!this.enemies.includes(e)) continue;

        const dp = Math.hypot(e.x - this.player.x, e.y - this.player.y);
        if (this.player.isDashing && this.player.dashDamage > 0 && dp <= e.radius + this.player.radius + 12 && !this.player.dashHitIds.has(e.id)) {
          this.player.dashHitIds.add(e.id);
          this.vfx.burst(e.x, e.y, C.cyanSoft, 10, 90, 260, 3.2);
          this._damageEnemy(e, this.player.dashDamage, true, true, this.player.dashDx * 220, this.player.dashDy * 220);
          continue;
        }
        if (dp <= e.radius + this.player.radius - 2) {
          this._damagePlayer(e.x, e.y);
          if (this.state !== "PLAYING") return;
        }
      }

      // Enemy bullets + orbital block
      const aliveEB = [];
      for (const b of this.enemyBullets) {
        if (!b.update(dt).alive) continue;
        let blocked = false;
        for (const [ox, oy] of orbitalPos) {
          if (Math.hypot(b.x - ox, b.y - oy) <= b.radius + 11) {
            this.vfx.burst(b.x, b.y, C.violet, 5, 40, 150, 2.4);
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        if (Math.hypot(b.x - this.player.x, b.y - this.player.y) <= b.radius + this.player.radius - 3) {
          this._damagePlayer(b.x, b.y);
          if (this.state !== "PLAYING") return;
          continue;
        }
        aliveEB.push(b);
      }
      this.enemyBullets = aliveEB;

      // XP orbs
      const magR = this.player.magnetRadius;
      const aliveOrbs = [];
      for (const o of this.xpOrbs) {
        const res = o.update(dt, this.player.x, this.player.y, magR);
        if (res.collected) {
          this.audio.play("pickup", 1, 0.04);
          this.pendingLevelUps += this.player.addXp(o.value);
          this._addScore(o.value * 5);
        } else if (res.alive) aliveOrbs.push(o);
      }
      this.xpOrbs = aliveOrbs;

      // Health drops
      const needHeal = this.player.hp < this.player.maxHp;
      const aliveHD = [];
      for (const h of this.healthDrops) {
        const res = h.update(dt, this.player.x, this.player.y, needHeal);
        if (res.collected) {
          const healed = this.player.heal(h.amount);
          this.audio.play("heal");
          this.vfx.text(this.player.x, this.player.y - 26, healed ? `+${h.amount} HULL` : "+250 SCORE", C.lime, 15, 0.85);
          if (!healed) this._addScore(250);
          this.vfx.burst(this.player.x, this.player.y, C.lime, 14, 60, 220, 3);
        } else if (res.alive) aliveHD.push(h);
      }
      this.healthDrops = aliveHD;

      if (this.pendingLevelUps > 0 && this.state === "PLAYING") this._openLevelUp();

      this.grid.update(dt);
      this.vfx.update(dt);
      this.shakeMag *= Math.exp(-12 * dt);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.65);
      this.borderPulse = Math.max(0, this.borderPulse - dt * 1.8);
    }

    render() {
      const ctx = this.ctx;
      const boss = this._activeBoss();
      const accent = boss && this.state === "PLAYING" ? C.red : this.state === "TITLE" ? C.magenta : C.cyan;

      // Isolated world-space screen shake (HUD stays rock-steady!)
      const sx = this.shakeMag > 0.4 ? VB.rand(-this.shakeMag, this.shakeMag) : 0;
      const sy = this.shakeMag > 0.4 ? VB.rand(-this.shakeMag, this.shakeMag) : 0;

      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

      ctx.save();
      ctx.translate(sx, sy);
      this.grid.draw(ctx, this.timeSec, accent, this.borderPulse);
      for (const o of this.xpOrbs) o.draw(ctx, this.timeSec);
      for (const h of this.healthDrops) h.draw(ctx, this.timeSec);
      for (const e of this.enemies) e.draw(ctx, this.timeSec);
      if (this.state !== "TITLE") {
        for (const b of this.enemyBullets) b.draw(ctx);
        for (const b of this.playerBullets) b.draw(ctx);
        if (this.state !== "GAME_OVER") this.player.draw(ctx, this.timeSec);
      }
      this.vfx.draw(ctx);
      ctx.restore();

      this.grid.drawOverlay(ctx);

      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = VB.rgba(this.flashColor, this.flashAlpha * 0.62);
        ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);
      }

      // Unshaken crisp UI layer
      let showPointer = false;
      this.canvas.classList.remove("playing", "pointer");

      if (this.state === "PLAYING") {
        VB.drawHUD(ctx, this, boss);
        if (!this.touchMode) {
          VB.drawReticle(ctx, this.mouse.x, this.mouse.y, this.timeSec, this.recoil, this.autoFire);
          this.canvas.classList.add("playing");
        }
      } else if (this.state === "TITLE") {
        const res = VB.drawTitleScreen(ctx, this, this.mouse);
        this.titlePlayRect = res.play;
        showPointer = res.hovered;
      } else if (this.state === "LEVEL_UP") {
        VB.drawHUD(ctx, this, boss);
        const res = VB.drawUpgradeOverlay(ctx, this, this.mouse);
        this.upgradeRects = res.rects;
        showPointer = res.hovered;
      } else if (this.state === "PAUSED") {
        VB.drawHUD(ctx, this, boss);
        const res = VB.drawPauseOverlay(ctx, this, this.mouse);
        this.pauseRects = res.rects;
        showPointer = res.hovered;
      } else if (this.state === "GAME_OVER") {
        const res = VB.drawGameOverOverlay(ctx, this, this.mouse);
        this.gameoverRects = res.rects;
        showPointer = res.hovered;
      }
      if (showPointer) this.canvas.classList.add("pointer");
      this._syncTouchHud();
    }

    _loop(now) {
      const dt = (now - this._lastFrame) / 1000;
      this._lastFrame = now;
      this.step(dt);
      this.render();
      requestAnimationFrame((t) => this._loop(t));
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("gameCanvas");
    if (canvas) new Game(canvas);
  });
})(window.VB);
