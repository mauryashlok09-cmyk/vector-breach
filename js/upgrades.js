/* VECTOR BREACH — 17 synergistic roguelike upgrades & custom vector icons */
(function (VB) {
  "use strict";

  const UPGRADES = [
    { id: "split_shot", name: "SPLIT SHOT", rarity: "rare", maxLevel: 5, summary: "Fire additional bolts in a tight neon fan.", statText: "+1 Projectile / Volley", icon: "split" },
    { id: "rapid_cap", name: "RAPID CAPACITOR", rarity: "common", maxLevel: 6, summary: "Overclock coil cycling for faster fire rate.", statText: "+22% Fire Rate", icon: "rapid" },
    { id: "rail_rounds", name: "RAIL ROUNDS", rarity: "common", maxLevel: 6, summary: "Accelerate slugs for heavier impact damage.", statText: "+34% Damage  +10% Speed", icon: "rail" },
    { id: "piercing", name: "PIERCING CORE", rarity: "rare", maxLevel: 4, summary: "Bolts punch straight through enemy hulls.", statText: "+1 Pierce per Shot", icon: "pierce" },
    { id: "ricochet", name: "RICOCHET MATRIX", rarity: "rare", maxLevel: 3, summary: "Shots rebound off arena walls with sparks.", statText: "+1 Arena Bounce", icon: "ricochet" },
    { id: "homing", name: "MICRO-GUIDANCE", rarity: "rare", maxLevel: 3, summary: "Bolts subtly curve toward the nearest threat.", statText: "+Seeker Steering", icon: "homing" },
    { id: "orbitals", name: "PLASMA ORBITALS", rarity: "epic", maxLevel: 4, summary: "Spinning blades shred foes and block shots.", statText: "+1 Orbiting Blade", icon: "orbital" },
    { id: "crit", name: "CRIT OVERCLOCK", rarity: "common", maxLevel: 5, summary: "Higher chance for golden 2.2x critical spikes.", statText: "+12% Crit Chance", icon: "crit" },
    { id: "thrusters", name: "VECTOR THRUSTERS", rarity: "common", maxLevel: 5, summary: "Boost hull agility and recharge Phase Dash faster.", statText: "+14% Speed  -16% Dash CD", icon: "thrust" },
    { id: "phase_lance", name: "PHASE LANCE", rarity: "rare", maxLevel: 4, summary: "Dashing slices enemies in your slipstream.", statText: "Dash Deals Heavy Damage", icon: "lance" },
    { id: "blast", name: "BLAST ROUNDS", rarity: "epic", maxLevel: 3, summary: "Defeated foes erupt into lethal neon shrapnel.", statText: "Death Explosion + Shrapnel", icon: "blast" },
    { id: "chain_arc", name: "CHAIN ARC", rarity: "epic", maxLevel: 3, summary: "Hits leap electric arcs to nearby hostiles.", statText: "Lightning Chains on Hit", icon: "chain" },
    { id: "magnet", name: "TRACTOR MAGNET", rarity: "common", maxLevel: 4, summary: "Widen shard suction range and boost XP gain.", statText: "+55% Range  +18% XP", icon: "magnet" },
    { id: "hull", name: "HULL PLATING", rarity: "common", maxLevel: 5, summary: "Reinforce chassis integrity and patch damage.", statText: "+1 Max HP & Heal 1 HP", icon: "hull" },
    { id: "aegis", name: "AEGIS RING", rarity: "epic", maxLevel: 3, summary: "Regenerating barrier absorbs a lethal hit.", statText: "Rechargeable Shield Ring", icon: "aegis" },
    { id: "rear_turret", name: "REAR COUNTER", rarity: "rare", maxLevel: 3, summary: "Auto-fires counter-bolts behind your ship.", statText: "+Auto Rear Volley", icon: "rear" },
    { id: "nova", name: "NOVA REACTOR", rarity: "rare", maxLevel: 3, summary: "Charge EMP faster and expand shockwave force.", statText: "+35% EMP Gain  +Blast Size", icon: "nova" },
  ];

  const UPGRADE_MAP = Object.create(null);
  for (const u of UPGRADES) UPGRADE_MAP[u.id] = u;

  const WEIGHTS = { common: 1.0, rare: 0.72, epic: 0.46 };

  VB.UPGRADES = UPGRADES;
  VB.UPGRADE_MAP = UPGRADE_MAP;

  VB.rollUpgrades = function (player, count = 3) {
    const pool = [];
    for (const u of UPGRADES) {
      const cur = player.upgrades[u.id] || 0;
      if (cur >= u.maxLevel) continue;
      let w = WEIGHTS[u.rarity] || 0.7;
      if (cur > 0) w *= 1.08;
      if (u.id === "hull" && player.hp < Math.max(2, player.maxHp - 1)) w *= 1.35;
      if (player.level <= 2 && ["split_shot", "rapid_cap", "orbitals", "piercing", "chain_arc"].includes(u.id)) {
        w *= 1.28;
      }
      pool.push({ u, w });
    }
    const chosen = [];
    while (chosen.length < count && pool.length > 0) {
      const total = pool.reduce((acc, item) => acc + item.w, 0);
      let pick = Math.random() * total;
      let idx = 0;
      for (let i = 0; i < pool.length; i++) {
        pick -= pool[i].w;
        if (pick <= 0) {
          idx = i;
          break;
        }
      }
      chosen.push(pool[idx].u);
      pool.splice(idx, 1);
    }
    return chosen;
  };

  VB.applyUpgrade = function (player, id) {
    player.upgrades[id] = (player.upgrades[id] || 0) + 1;
    if (id === "hull") {
      player.maxHp += 1;
      player.hp = Math.min(player.maxHp, player.hp + 1);
    } else if (id === "aegis") {
      player.shieldActive = true;
      player.shieldRechargeTimer = 0;
    } else if (id === "nova") {
      player.empCharge = Math.min(100, player.empCharge + 35);
    }
  };

  VB.drawUpgradeIcon = function (ctx, iconId, cx, cy, color, radius = 25) {
    const white = VB.mixHex(color, "#ffffff", 0.6);
    ctx.save();
    ctx.translate(cx, cy);

    // Outer hex badge
    const hr = radius + 11;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = ((60 * i - 30) * Math.PI) / 180;
      const px = Math.cos(a) * hr;
      const py = Math.sin(a) * hr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = VB.rgba(color, 0.16);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    switch (iconId) {
      case "split":
        [-0.44, 0, 0.44].forEach((ang) => {
          const ex = Math.cos(ang - Math.PI / 2) * (radius - 2);
          const ey = Math.sin(ang - Math.PI / 2) * (radius - 2);
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 12);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.fillStyle = white;
          ctx.beginPath();
          ctx.arc(ex, ey, 4, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      case "rapid":
        ctx.beginPath();
        [[-4, -17], [10, -2], [1, -2], [6, 17], [-10, 2], [-1, 2]].forEach(([x, y], i) =>
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        );
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = white;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      case "rail":
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-16, 13);
        ctx.lineTo(13, -13);
        ctx.stroke();
        ctx.strokeStyle = white;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.moveTo(19, -18);
        ctx.lineTo(6, -15);
        ctx.lineTo(15, -5);
        ctx.closePath();
        ctx.fill();
        break;
      case "pierce":
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        [-8, 6].forEach((ox) => {
          ctx.beginPath();
          ctx.moveTo(ox, -13);
          ctx.lineTo(ox, 13);
          ctx.stroke();
        });
        ctx.strokeStyle = white;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-19, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.moveTo(21, 0);
        ctx.lineTo(11, -6);
        ctx.lineTo(11, 6);
        ctx.closePath();
        ctx.fill();
        break;
      case "ricochet":
        ctx.strokeStyle = white;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-19, -13);
        ctx.lineTo(19, -13);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-15, 11);
        ctx.lineTo(-2, -12);
        ctx.lineTo(15, 9);
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.arc(15, 9, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "homing":
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = white;
        [[-19, 0, -9, 0], [9, 0, 19, 0], [0, -19, 0, -9], [0, 9, 0, 19]].forEach(([a, b, c, d]) => {
          ctx.beginPath();
          ctx.moveTo(a, b);
          ctx.lineTo(c, d);
          ctx.stroke();
        });
        break;
      case "orbital":
        ctx.strokeStyle = VB.rgba(color, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        [0, 120, 240].forEach((deg) => {
          const a = (deg * Math.PI) / 180;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 15, Math.sin(a) * 15, 5, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      case "crit":
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? 17 : 6;
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = white;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      case "thrust":
        ctx.strokeStyle = white;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-12, 8);
        ctx.lineTo(16, -7);
        ctx.lineTo(3, 12);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-19, 14);
        ctx.lineTo(-9, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-16, 1);
        ctx.lineTo(-8, -5);
        ctx.stroke();
        break;
      case "lance":
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-17, 11);
        ctx.lineTo(19, -12);
        ctx.lineTo(-2, 15);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = white;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-17, 11);
        ctx.lineTo(19, -12);
        ctx.stroke();
        break;
      case "blast":
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
          ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
          ctx.stroke();
        }
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "chain":
        ctx.beginPath();
        [[-16, -8], [-3, -2], [-6, 6], [6, 2], [17, 10]].forEach(([x, y], i) =>
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        );
        ctx.strokeStyle = color;
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.strokeStyle = white;
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      case "magnet":
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 1, 11, Math.PI, 0, true);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-11, 1);
        ctx.lineTo(-11, -11);
        ctx.moveTo(11, 1);
        ctx.lineTo(11, -11);
        ctx.stroke();
        ctx.strokeStyle = white;
        ctx.beginPath();
        ctx.moveTo(-11, -11);
        ctx.lineTo(-11, -6);
        ctx.moveTo(11, -11);
        ctx.lineTo(11, -6);
        ctx.stroke();
        break;
      case "hull":
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        [[0, -16], [14, -8], [12, 9], [0, 17], [-12, 9], [-14, -8]].forEach(([x, y], i) =>
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        );
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = white;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(0, 7);
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.stroke();
        break;
      case "aegis":
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = white;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "rear":
        ctx.strokeStyle = white;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(9, 4);
        ctx.lineTo(-9, 4);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.lineTo(0, 17);
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.arc(0, 17, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "nova":
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
    }

    ctx.restore();
  };
})(window.VB);
