/* VECTOR BREACH — HUD, animated reticle, Title, Upgrade Draft, Pause, Game Over */
(function (VB) {
  "use strict";

  const C = VB.COLORS;

  function drawGlowText(ctx, text, x, y, font, color, glowColor = null, align = "center") {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 18;
      ctx.fillStyle = VB.rgba(glowColor, 0.72);
      ctx.fillText(text, x, y);
      ctx.shadowBlur = 6;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  VB.drawReticle = function (ctx, x, y, timeSec, recoil = 0, autoFire = false) {
    const col = autoFire ? C.teal : C.cyanSoft;
    const r = 11 + recoil * 8;
    const ang = timeSec * 1.4;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = ang + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
      ctx.lineTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    ctx.strokeStyle = VB.rgba(col, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  VB.drawHUD = function (ctx, g, boss) {
    const A = VB.ARENA;
    const p = g.player;

    // Top bar translucent backing
    ctx.fillStyle = "rgba(6, 9, 19, 0.80)";
    ctx.fillRect(0, 0, VB.SCREEN_W, A.y - 8);

    ctx.save();
    ctx.textBaseline = "middle";

    // --- LEFT: HULL + AEGIS ---
    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.fillStyle = C.muted;
    ctx.fillText("HULL", A.left, 22);

    const maxPips = Math.max(p.maxHp, p.hp);
    const pipX0 = A.left + 48;
    for (let i = 0; i < maxPips; i++) {
      const px = pipX0 + i * 24;
      const py = 22;
      ctx.beginPath();
      ctx.moveTo(px, py - 8);
      ctx.lineTo(px + 9, py);
      ctx.lineTo(px, py + 8);
      ctx.lineTo(px - 9, py);
      ctx.closePath();
      if (i < p.hp) {
        ctx.fillStyle = p.hp <= 2 ? C.coral : C.cyan;
        ctx.fill();
        ctx.strokeStyle = C.white;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = "#182236";
        ctx.fill();
        ctx.strokeStyle = C.dim;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (p.aegisLevel > 0) {
      const sx = pipX0 + maxPips * 24 + 6;
      ctx.fillStyle = p.shieldActive ? C.blue : C.dim;
      ctx.fillText(p.shieldActive ? "AEGIS" : `AEGIS ${Math.ceil(p.shieldRechargeTimer)}s`, sx, 22);
    }

    // EMP Bar
    const empReady = p.empCharge >= 100;
    ctx.fillStyle = empReady ? C.amber : C.muted;
    ctx.fillText("EMP [E/RMB]", A.left, 48);
    const gx = A.left + 94;
    const gy = 42;
    const gw = 160;
    const gh = 12;
    VB.traceChamfer(ctx, gx, gy, gw, gh, 4);
    ctx.fillStyle = "#101626";
    ctx.fill();
    const fw = (gw - 4) * VB.clamp(p.empCharge / 100, 0, 1);
    if (fw > 1) {
      const pulse = empReady ? 0.8 + 0.2 * Math.sin(g.timeSec * 10) : 1;
      ctx.fillStyle = empReady ? VB.rgba(C.amber, pulse) : C.violet;
      ctx.fillRect(gx + 2, gy + 2, fw, gh - 4);
    }
    VB.traceChamfer(ctx, gx, gy, gw, gh, 4);
    ctx.strokeStyle = empReady ? C.amber : C.dim;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (empReady) {
      ctx.fillStyle = C.gold;
      ctx.fillText("READY", gx + gw + 8, 48);
    }

    // --- CENTER: WAVE ---
    const wCol = boss ? C.red : C.cyanSoft;
    drawGlowText(ctx, `WAVE ${String(g.wave).padStart(2, "0")}`, VB.SCREEN_W * 0.5, 24, `700 26px ${VB.FONT_DISPLAY}`, wCol, wCol, "center");
    const bw = 190;
    const bx = VB.SCREEN_W * 0.5 - bw * 0.5;
    const by = 43;
    ctx.fillStyle = "#101628";
    ctx.fillRect(bx, by, bw, 7);
    const frac = boss ? VB.clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1) : VB.clamp(g.waveKills / Math.max(1, g.waveQuota), 0, 1);
    ctx.fillStyle = boss ? C.red : C.cyan;
    ctx.fillRect(bx + 1, by + 1, (bw - 2) * frac, 5);
    ctx.strokeStyle = boss ? VB.rgba(C.red, 0.8) : C.dim;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, 7);

    // --- RIGHT: SCORE, COMBO, BEST, TOGGLES ---
    ctx.textAlign = "right";
    ctx.font = `700 22px ${VB.FONT_MONO}`;
    const scoreStr = g.score.toLocaleString();
    ctx.fillStyle = C.white;
    ctx.fillText(scoreStr, A.right, 22);
    const scoreW = ctx.measureText(scoreStr).width;
    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText("SCORE", A.right - scoreW - 10, 22);

    // Combo badge
    if (g.combo > 1) {
      const cCol = g.combo >= 8 ? C.gold : g.combo >= 4 ? C.amber : C.teal;
      const cStr = `x${g.combo} COMBO`;
      ctx.font = `700 12px ${VB.FONT_MONO}`;
      const cw = ctx.measureText(cStr).width + 20;
      const cx = A.right - scoreW - 62 - cw;
      VB.traceChamfer(ctx, cx, 11, cw, 22, 5);
      ctx.fillStyle = VB.rgba(cCol, 0.16);
      ctx.fill();
      ctx.strokeStyle = cCol;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = cCol;
      ctx.fillText(cStr, cx + cw * 0.5, 22);
      ctx.fillRect(cx + 4, 30, (cw - 8) * VB.clamp(g.comboTimer / 3.4, 0, 1), 2);
      ctx.textAlign = "right";
    }

    // Status pills row
    ctx.font = `600 11px ${VB.FONT_MONO}`;
    let fx = A.right;
    const bestStr = `BEST ${g.highScore.toLocaleString()}`;
    ctx.fillStyle = g.score >= g.highScore && g.highScore > 0 ? C.gold : C.muted;
    ctx.fillText(bestStr, fx, 48);
    if (!g.touchMode) {
      fx -= ctx.measureText(bestStr).width + 14;
      const flags = [
        ["[P] PAUSE", C.muted, "pause"],
        ["[N] BGM", g.audio.muted || g.audio.musicMuted ? C.dim : C.muted, "music"],
        ["[M] SFX", g.audio.muted ? C.dim : C.muted, "sfx"],
        ["[F] AUTO", g.autoFire ? C.teal : C.dim, "auto"],
      ];
      g.hudPills = {};
      for (const [label, col, key] of flags) {
        const w = ctx.measureText(label).width;
        const x0 = fx - w;
        ctx.fillStyle = col;
        ctx.fillText(label, fx, 48);
        g.hudPills[key] = { x: x0 - 4, y: 38, w: w + 8, h: 20 };
        fx -= w + 12;
      }
    } else {
      g.hudPills = {};
    }

    // --- BOTTOM: XP RAIL + UPGRADE CHIPS ---
    const xpY = A.bottom + 18;
    ctx.textAlign = "left";
    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.teal;
    ctx.fillText(`LV.${String(p.level).padStart(2, "0")}`, A.left, xpY);
    const upEntries = Object.entries(p.upgrades);
    const barX = A.left + 50;
    const barW = upEntries.length ? Math.min(A.w - 50, 560) : A.w - 50;
    ctx.fillStyle = "#0e1626";
    ctx.fillRect(barX, xpY - 4, barW, 8);
    const xpf = VB.clamp(p.xp / Math.max(1, p.xpNext), 0, 1);
    if (xpf > 0) {
      ctx.fillStyle = C.teal;
      ctx.fillRect(barX + 1, xpY - 3, (barW - 2) * xpf, 6);
    }
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, xpY - 4, barW, 8);

    // Compact upgrade badges bottom-right
    if (upEntries.length) {
      ctx.font = `700 11px ${VB.FONT_MONO}`;
      ctx.textAlign = "left";
      let chipX = A.right;
      for (let i = upEntries.length - 1; i >= 0; i--) {
        const [uid, lvl] = upEntries[i];
        const udef = VB.UPGRADE_MAP[uid];
        if (!udef) continue;
        const rcol = VB.RARITY_COLORS[udef.rarity] || C.cyan;
        const tag = `${udef.name.slice(0, 4)} ${lvl}`;
        const tw = ctx.measureText(tag).width + 12;
        chipX -= tw;
        if (chipX < barX + barW + 14) break;
        ctx.fillStyle = VB.rgba(rcol, 0.14);
        ctx.fillRect(chipX, xpY - 9, tw, 18);
        ctx.strokeStyle = VB.rgba(rcol, 0.65);
        ctx.lineWidth = 1;
        ctx.strokeRect(chipX, xpY - 9, tw, 18);
        ctx.fillStyle = rcol;
        ctx.fillText(tag, chipX + 6, xpY + 0.5);
        chipX -= 6;
      }
    }

    // --- BOSS HP BAR ---
    if (boss && boss.spawnTimer <= 0.4) {
      const bw2 = 490;
      const bx2 = VB.SCREEN_W * 0.5 - bw2 * 0.5;
      const by2 = A.top + 16;
      VB.traceChamfer(ctx, bx2 - 18, by2 - 20, bw2 + 36, 42, 8);
      ctx.fillStyle = "rgba(18, 6, 18, 0.84)";
      ctx.fill();
      ctx.strokeStyle = VB.rgba(boss.color, 0.85);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = `700 12px ${VB.FONT_MONO}`;
      ctx.fillStyle = VB.mixHex(boss.color, C.white, 0.38);
      ctx.fillText(`BOSS // ${boss.bossName}`, VB.SCREEN_W * 0.5, by2 - 7);

      const hpf = VB.clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
      ctx.fillStyle = "#1c0c18";
      ctx.fillRect(bx2, by2 + 3, bw2, 11);
      if (hpf > 0) {
        ctx.fillStyle = boss.color;
        ctx.fillRect(bx2 + 1, by2 + 4, (bw2 - 2) * hpf, 9);
        ctx.fillStyle = VB.rgba("#ffffff", 0.35);
        ctx.fillRect(bx2 + 1, by2 + 4, (bw2 - 2) * hpf, 3);
      }
      ctx.strokeStyle = VB.rgba(boss.color, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx2, by2 + 3, bw2, 11);
    }

    // --- WAVE BANNER (only during active combat) ---
    if (g.state === "PLAYING" && g.bannerTimer > 0 && g.bannerText) {
      const prog = g.bannerTimer / Math.max(0.01, g.bannerDur);
      const a = prog > 0.85 ? (1 - prog) / 0.15 : prog < 0.25 ? prog / 0.25 : 1;
      const by3 = VB.SCREEN_H * 0.5 - 148;
      ctx.save();
      ctx.globalAlpha = VB.clamp(a, 0, 1);
      ctx.fillStyle = "rgba(6, 10, 22, 0.78)";
      ctx.fillRect(0, by3, VB.SCREEN_W, 70);
      ctx.strokeStyle = g.bannerColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(180, by3);
      ctx.lineTo(VB.SCREEN_W - 180, by3);
      ctx.moveTo(180, by3 + 70);
      ctx.lineTo(VB.SCREEN_W - 180, by3 + 70);
      ctx.stroke();
      drawGlowText(ctx, g.bannerText, VB.SCREEN_W * 0.5, by3 + 25, `700 30px ${VB.FONT_DISPLAY}`, g.bannerColor, g.bannerColor);
      if (g.bannerSub) {
        ctx.font = `700 13px ${VB.FONT_MONO}`;
        ctx.textAlign = "center";
        ctx.fillStyle = C.white;
        ctx.fillText(g.bannerSub, VB.SCREEN_W * 0.5, by3 + 52);
      }
      ctx.restore();
    }

    ctx.restore();
  };

  VB.drawTitleScreen = function (ctx, g, mousePos) {
    ctx.fillStyle = "rgba(4, 6, 14, 0.48)";
    ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

    const cx = VB.SCREEN_W * 0.5;
    const cy = VB.SCREEN_H * 0.5 - 40;
    const pulse = 0.5 + 0.5 * Math.sin(g.timeSec * 2.2);

    VB.drawGlow(ctx, C.cyan, cx - 90, cy - 38, 220, 0.25 + 0.1 * pulse);
    VB.drawGlow(ctx, C.magenta, cx + 140, cy - 34, 180, 0.2);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 14px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.magenta;
    ctx.fillText("NEON VECTOR  //  ARENA ROGUELIKE", cx, cy - 104);

    drawGlowText(ctx, "VECTOR BREACH", cx, cy - 42, `800 84px ${VB.FONT_DISPLAY}`, C.white, C.cyan);

    const uw = 460;
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - uw * 0.5, cy + 16);
    ctx.lineTo(cx + uw * 0.5, cy + 16);
    ctx.stroke();
    ctx.fillStyle = C.magenta;
    ctx.beginPath(); ctx.arc(cx - uw * 0.5, cy + 16, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.cyanSoft;
    ctx.beginPath(); ctx.arc(cx + uw * 0.5, cy + 16, 4.5, 0, Math.PI * 2); ctx.fill();

    ctx.font = `500 16px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText("DODGE  •  FIRE  •  DRAFT AUGMENTS  •  SURVIVE THE SWARM", cx, cy + 48);

    const btn = { x: cx - 152, y: cy + 92, w: 304, h: 64 };
    const hov = VB.pointInRect(mousePos.x, mousePos.y, btn);
    if (hov) VB.drawGlow(ctx, C.cyan, cx, btn.y + btn.h * 0.5, 130, 0.45);
    VB.traceChamfer(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = hov ? "rgba(18, 52, 84, 0.94)" : "rgba(8, 22, 42, 0.90)";
    ctx.fill();
    ctx.strokeStyle = hov ? C.cyanSoft : C.cyan;
    ctx.lineWidth = hov ? 3 : 2;
    ctx.stroke();
    drawGlowText(
      ctx,
      g.touchMode ? "TAP TO DEPLOY" : "DEPLOY  [ENTER]",
      cx,
      btn.y + btn.h * 0.5,
      `700 24px ${VB.FONT_MONO}`,
      hov ? C.white : C.cyanSoft,
      C.cyan
    );

    if (g.highScore > 0) {
      ctx.font = `700 14px ${VB.FONT_MONO}`;
      ctx.fillStyle = C.gold;
      ctx.fillText(`PERSONAL BEST   ${g.highScore.toLocaleString()}`, cx, btn.y + btn.h + 32);
    }

    // Control legend pills (adapts to touch vs desktop)
    const pills = g.touchMode
      ? [
          ["LEFT THUMB", "MOVE"],
          ["AUTO-AIM", "FIRE"],
          ["DASH", "DODGE"],
          ["EMP", "CLEAR"],
        ]
      : [
          ["WASD", "MOVE"],
          ["MOUSE", "AIM & FIRE"],
          ["SPACE", "PHASE DASH"],
          ["E / RMB", "EMP BLAST"],
          ["F", "AUTO-FIRE"],
          ["M / N", "SFX / BGM"],
        ];
    ctx.font = `700 12px ${VB.FONT_MONO}`;
    const items = pills.map(([k, d]) => {
      const kw = ctx.measureText(k).width;
      const dw = ctx.measureText(d).width;
      return { k, d, kw, dw, w: kw + dw + 26 };
    });
    const totalW = items.reduce((s, it) => s + it.w, 0) + (items.length - 1) * 10;
    let px = cx - totalW * 0.5;
    const py = VB.SCREEN_H - 96;
    ctx.textAlign = "left";
    for (const it of items) {
      VB.traceChamfer(ctx, px, py, it.w, 30, 6);
      ctx.fillStyle = "rgba(10, 16, 30, 0.85)";
      ctx.fill();
      ctx.strokeStyle = C.dim;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = C.cyanSoft;
      ctx.fillText(it.k, px + 9, py + 15);
      ctx.fillStyle = C.muted;
      ctx.fillText(it.d, px + 9 + it.kw + 8, py + 15);
      px += it.w + 10;
    }

    ctx.restore();
    return { play: btn, hovered: hov };
  };

  VB.getUpgradeCardRects = function (count) {
    const cw = 288;
    const ch = 362;
    const gap = 36;
    const totalW = count * cw + Math.max(0, count - 1) * gap;
    const sx = VB.SCREEN_W * 0.5 - totalW * 0.5;
    const y = VB.SCREEN_H * 0.5 - ch * 0.5 + 26;
    return Array.from({ length: count }, (_, i) => ({ x: sx + i * (cw + gap), y, w: cw, h: ch }));
  };

  VB.drawUpgradeOverlay = function (ctx, g, mousePos) {
    ctx.fillStyle = "rgba(4, 6, 16, 0.78)";
    ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

    drawGlowText(ctx, `LEVEL ${g.player.level}  //  SYSTEM UPGRADE`, VB.SCREEN_W * 0.5, 108, `800 40px ${VB.FONT_DISPLAY}`, C.white, C.teal);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 14px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText("CHOOSE ONE AUGMENT  (CLICK OR PRESS 1 / 2 / 3)", VB.SCREEN_W * 0.5, 148);
    ctx.restore();

    const rects = VB.getUpgradeCardRects(g.upgradeChoices.length);
    let anyHover = false;
    g.upgradeChoices.forEach((u, i) => {
      const base = rects[i];
      const hov = VB.pointInRect(mousePos.x, mousePos.y, base);
      if (hov) anyHover = true;
      const r = { x: base.x, y: base.y - (hov ? 10 : 0), w: base.w, h: base.h };
      const rcol = VB.RARITY_COLORS[u.rarity] || C.cyan;
      const curLvl = g.player.upgrades[u.id] || 0;

      if (hov) VB.drawGlow(ctx, rcol, r.x + r.w * 0.5, r.y + r.h * 0.5, 180, 0.34);
      VB.traceChamfer(ctx, r.x, r.y, r.w, r.h, 16);
      ctx.fillStyle = hov ? "rgba(15, 24, 46, 0.96)" : "rgba(9, 14, 28, 0.95)";
      ctx.fill();
      ctx.strokeStyle = hov ? VB.mixHex(rcol, C.white, 0.35) : VB.rgba(rcol, 0.78);
      ctx.lineWidth = hov ? 3 : 2;
      ctx.stroke();

      // Top rarity bar
      ctx.strokeStyle = rcol;
      ctx.lineWidth = hov ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(r.x + 20, r.y + 4);
      ctx.lineTo(r.x + r.w - 20, r.y + 4);
      ctx.stroke();

      // Key badge
      VB.traceChamfer(ctx, r.x + 16, r.y + 18, 28, 24, 5);
      ctx.fillStyle = VB.rgba(rcol, 0.25);
      ctx.fill();
      ctx.strokeStyle = rcol;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 13px ${VB.FONT_MONO}`;
      ctx.fillStyle = C.white;
      ctx.fillText(String(i + 1), r.x + 30, r.y + 30);

      ctx.textAlign = "right";
      ctx.font = `700 11px ${VB.FONT_MONO}`;
      ctx.fillStyle = rcol;
      ctx.fillText(u.rarity.toUpperCase(), r.x + r.w - 18, r.y + 30);

      const cx = r.x + r.w * 0.5;
      VB.drawGlow(ctx, rcol, cx, r.y + 108, 62, 0.34 + 0.1 * Math.sin(g.timeSec * 4 + i));
      VB.drawUpgradeIcon(ctx, u.icon, cx, r.y + 108, rcol, 26);

      ctx.textAlign = "center";
      ctx.font = `700 20px ${VB.FONT_MONO}`;
      ctx.fillStyle = C.white;
      ctx.fillText(u.name, cx, r.y + 178);

      // Level pips
      const pGap = 16;
      const px0 = cx - ((u.maxLevel - 1) * pGap) * 0.5;
      const py0 = r.y + 202;
      for (let p = 0; p < u.maxLevel; p++) {
        ctx.beginPath();
        ctx.arc(px0 + p * pGap, py0, p === curLvl ? 5 : 4, 0, Math.PI * 2);
        if (p < curLvl) { ctx.fillStyle = rcol; ctx.fill(); }
        else if (p === curLvl) { ctx.fillStyle = C.gold; ctx.fill(); ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(px0 + p * pGap, py0, 2, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.strokeStyle = C.dim; ctx.lineWidth = 1.2; ctx.stroke(); }
      }

      // Wrapped summary
      ctx.font = `400 14px ${VB.FONT_DISPLAY}`;
      ctx.fillStyle = C.muted;
      const lines = VB.wrapLines(ctx, u.summary, r.w - 48);
      let ly = r.y + 232;
      for (const line of lines.slice(0, 3)) {
        ctx.fillText(line, cx, ly);
        ly += 22;
      }

      // Stat pill
      const pill = { x: r.x + 20, y: r.y + r.h - 76, w: r.w - 40, h: 38 };
      VB.traceChamfer(ctx, pill.x, pill.y, pill.w, pill.h, 8);
      ctx.fillStyle = VB.rgba(rcol, 0.16);
      ctx.fill();
      ctx.strokeStyle = VB.rgba(rcol, 0.65);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.font = `700 14px ${VB.FONT_MONO}`;
      ctx.fillStyle = VB.mixHex(rcol, C.white, 0.45);
      ctx.fillText(u.statText, cx, pill.y + pill.h * 0.5);

      ctx.font = `700 11px ${VB.FONT_MONO}`;
      ctx.fillStyle = hov ? C.white : C.dim;
      const footer = g.upgradeGuard > 0 ? "INITIALIZING..." : curLvl === 0 ? "NEW AUGMENT" : `LV ${curLvl} → ${curLvl + 1}`;
      ctx.fillText(footer, cx, r.y + r.h - 20);
      ctx.restore();
    });

    return { rects, hovered: anyHover };
  };

  VB.drawPauseOverlay = function (ctx, g, mousePos) {
    ctx.fillStyle = "rgba(4, 6, 16, 0.72)";
    ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

    const p = { x: VB.SCREEN_W * 0.5 - 200, y: VB.SCREEN_H * 0.5 - 172, w: 400, h: 344 };
    VB.traceChamfer(ctx, p.x, p.y, p.w, p.h, 16);
    ctx.fillStyle = "rgba(10, 14, 28, 0.96)";
    ctx.fill();
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawGlowText(ctx, "PAUSED", VB.SCREEN_W * 0.5, p.y + 48, `800 36px ${VB.FONT_DISPLAY}`, C.white, C.cyan);

    const specs = [
      ["resume", "RESUME  [ESC / P]", C.cyan],
      ["restart", "RESTART RUN  [R]", C.amber],
      ["title", "RETURN TO TITLE", C.muted],
    ];
    const rects = {};
    let anyHover = false;
    let by = p.y + 104;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 18px ${VB.FONT_MONO}`;
    for (const [k, label, col] of specs) {
      const r = { x: p.x + 60, y: by, w: 280, h: 48 };
      const hov = VB.pointInRect(mousePos.x, mousePos.y, r);
      if (hov) anyHover = true;
      VB.traceChamfer(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = VB.rgba(col, hov ? 0.24 : 0.09);
      ctx.fill();
      ctx.strokeStyle = hov ? VB.mixHex(col, C.white, 0.35) : col;
      ctx.lineWidth = hov ? 2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = hov ? C.white : col;
      ctx.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.5);
      rects[k] = r;
      by += 62;
    }

    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(
      `SFX [M]: ${g.audio.muted ? "OFF" : "ON"}   |   MUSIC [N]: ${g.audio.muted || g.audio.musicMuted ? "OFF" : "ON"}`,
      VB.SCREEN_W * 0.5,
      p.y + p.h - 26
    );
    ctx.restore();
    return { rects, hovered: anyHover };
  };

  VB.drawGameOverOverlay = function (ctx, g, mousePos) {
    ctx.fillStyle = "rgba(12, 4, 14, 0.80)";
    ctx.fillRect(0, 0, VB.SCREEN_W, VB.SCREEN_H);

    const p = { x: VB.SCREEN_W * 0.5 - 315, y: VB.SCREEN_H * 0.5 - 224, w: 630, h: 448 };
    VB.traceChamfer(ctx, p.x, p.y, p.w, p.h, 18);
    ctx.fillStyle = "rgba(12, 10, 24, 0.96)";
    ctx.fill();
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 2;
    ctx.stroke();

    const cx = VB.SCREEN_W * 0.5;
    drawGlowText(ctx, "SYSTEM BREACHED", cx, p.y + 54, `800 46px ${VB.FONT_DISPLAY}`, C.coral, C.red);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (g.isNewRecord) {
      ctx.font = `700 14px ${VB.FONT_MONO}`;
      ctx.fillStyle = C.gold;
      ctx.fillText("★  NEW HIGH SCORE  ★", cx, p.y + 92);
    }

    drawGlowText(ctx, g.score.toLocaleString(), cx, p.y + 136, `800 50px ${VB.FONT_MONO}`, C.white, g.isNewRecord ? C.gold : C.cyan);
    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(`BEST: ${g.highScore.toLocaleString()}`, cx, p.y + 174);

    const mins = Math.floor(g.runTime / 60);
    const secs = Math.floor(g.runTime % 60);
    const stats = [
      ["WAVE", String(g.wave).padStart(2, "0"), C.cyan],
      ["KILLS", String(g.kills), C.magenta],
      ["MAX COMBO", `x${g.maxCombo}`, C.amber],
      ["TIME", `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`, C.teal],
    ];
    const cw = 130;
    const gap = 12;
    let sx = cx - (stats.length * cw + (stats.length - 1) * gap) * 0.5;
    const sy = p.y + 198;
    for (const [label, val, col] of stats) {
      VB.traceChamfer(ctx, sx, sy, cw, 68, 8);
      ctx.fillStyle = "#101422";
      ctx.fill();
      ctx.strokeStyle = VB.rgba(col, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.font = `700 11px ${VB.FONT_MONO}`;
      ctx.fillStyle = C.muted;
      ctx.fillText(label, sx + cw * 0.5, sy + 20);
      ctx.font = `700 26px ${VB.FONT_MONO}`;
      ctx.fillStyle = col;
      ctx.fillText(val, sx + cw * 0.5, sy + 46);
      sx += cw + gap;
    }

    ctx.font = `700 12px ${VB.FONT_MONO}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(`AUGMENTS INSTALLED  (LV.${g.player.level})`, cx, p.y + 294);

    const entries = Object.entries(g.player.upgrades).slice(0, 8);
    if (entries.length) {
      ctx.font = `700 11px ${VB.FONT_MONO}`;
      ctx.textAlign = "left";
      const tags = entries
        .map(([uid, lvl]) => {
          const u = VB.UPGRADE_MAP[uid];
          return u ? { txt: `${u.name} ${lvl}`, col: VB.RARITY_COLORS[u.rarity] || C.cyan } : null;
        })
        .filter(Boolean);
      const rows = tags.length > 4 ? [tags.slice(0, 4), tags.slice(4)] : [tags];
      let ry = p.y + 312;
      for (const row of rows) {
        const rw = row.reduce((s, t) => s + ctx.measureText(t.txt).width + 16, 0) + (row.length - 1) * 6;
        let tx = cx - rw * 0.5;
        for (const t of row) {
          const tw = ctx.measureText(t.txt).width + 16;
          ctx.fillStyle = VB.rgba(t.col, 0.14);
          ctx.fillRect(tx, ry, tw, 20);
          ctx.strokeStyle = VB.rgba(t.col, 0.65);
          ctx.lineWidth = 1;
          ctx.strokeRect(tx, ry, tw, 20);
          ctx.fillStyle = t.col;
          ctx.fillText(t.txt, tx + 8, ry + 10.5);
          tx += tw + 6;
        }
        ry += 25;
      }
      ctx.textAlign = "center";
    } else {
      ctx.fillStyle = C.dim;
      ctx.fillText("NONE", cx, p.y + 322);
    }

    const retry = { x: cx - 224, y: p.y + p.h - 68, w: 226, h: 48 };
    const title = { x: cx + 18, y: p.y + p.h - 68, w: 206, h: 48 };
    let anyHover = false;
    ctx.font = `700 19px ${VB.FONT_MONO}`;
    for (const [r, label, col] of [[retry, "PLAY AGAIN  [R]", C.cyan], [title, "TITLE MENU", C.muted]]) {
      const hov = VB.pointInRect(mousePos.x, mousePos.y, r);
      if (hov) anyHover = true;
      VB.traceChamfer(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = VB.rgba(col, hov ? 0.25 : 0.12);
      ctx.fill();
      ctx.strokeStyle = hov ? VB.mixHex(col, C.white, 0.35) : col;
      ctx.lineWidth = hov ? 2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = hov ? C.white : col;
      ctx.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.5);
    }
    ctx.restore();
    return { rects: { retry, title }, hovered: anyHover };
  };
})(window.VB);
