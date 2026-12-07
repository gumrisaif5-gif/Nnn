'use strict';
// ===== Combat: towers, projectiles, effects, abilities =====

function tstat(t) {
  const b = TOWERS[t.type];
  return {
    dmg: b.dmg * LV_DMG[t.lv],
    range: b.range + LV_RANGE[t.lv],
    rate: b.rate * LV_RATE[t.lv]
  };
}
const upgradeCost = t => Math.round(TOWERS[t.type].cost * LV_COST[t.lv + 1]);
const sellValue = t => Math.floor(t.spent * 0.7);

function canPlace(c, r) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  if (G.blocked[r][c]) return false;
  return !G.towers.some(t => t.c === c && t.r === r);
}

function buildTower(type, c, r) {
  const cost = TOWERS[type].cost;
  if (!canPlace(c, r)) { SFX.err(); return null; }
  if (G.gold < cost) { SFX.err(); addText(cx(c), cy(r), 'Not enough gold', '#ff6b6b'); return null; }
  G.gold -= cost;
  const t = { type, c, r, x: cx(c), y: cy(r), lv: 0, cd: 0.2, spent: cost, ang: -Math.PI / 2, mode: 0, flash: 0, pop: 0.3 };
  G.towers.push(t);
  addRing(t.x, t.y, 30, TOWERS[type].color);
  SFX.build();
  return t;
}

function upgradeTower(t) {
  if (t.lv >= MAX_LV) return false;
  const cost = upgradeCost(t);
  if (G.gold < cost) { SFX.err(); addText(t.x, t.y - 20, 'Not enough gold', '#ff6b6b'); return false; }
  G.gold -= cost; t.spent += cost; t.lv++; t.pop = 0.3;
  addRing(t.x, t.y, 36, TOWERS[t.type].color);
  SFX.upgrade();
  return true;
}

function sellTower(t) {
  G.gold += sellValue(t);
  addText(t.x, t.y, '+' + sellValue(t), '#ffd166');
  G.towers.splice(G.towers.indexOf(t), 1);
  if (G.sel === t) G.sel = null;
  SFX.sell();
}

const MODES = ['First', 'Strong', 'Close'];

function pickTarget(t, range) {
  const air = TOWERS[t.type].air;
  let best = null, bs = -1;
  for (const e of G.enemies) {
    if (e.fly && !air) continue;
    const d = dist(t.x, t.y, e.x, e.y);
    if (d > range + e.r) continue;
    const s = t.mode === 0 ? e.prog : t.mode === 1 ? e.hp : 1000 - d;
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

function dealDmg(e, dmg) {
  const eff = Math.max(dmg * 0.25, dmg - e.armor);
  e.hp -= eff; e.flash = 0.08;
  if (e.hp <= 0 && !e.dead) killEnemy(e);
  return eff;
}

function killEnemy(e) {
  e.dead = true;
  const i = G.enemies.indexOf(e);
  if (i >= 0) G.enemies.splice(i, 1);
  G.gold += e.gold; G.kills++;
  addText(e.x, e.y - 8, '+' + e.gold, '#ffd166');
  burst(e.x, e.y, e.color, e.boss ? 40 : 8, e.boss ? 160 : 90);
  if (e.boss) { addRing(e.x, e.y, 90, e.color); G.shake = 0.5; }
  SFX.kill();
}

function stepTowers(dt) {
  for (const t of G.towers) {
    if (t.pop > 0) t.pop -= dt;
    if (t.flash > 0) t.flash -= dt;
    t.cd -= dt;
    const st = tstat(t);
    const tgt = pickTarget(t, st.range);
    if (tgt) t.ang = Math.atan2(tgt.y - t.y, tgt.x - t.x);
    if (t.cd > 0 || !tgt) continue;
    t.cd = st.rate; t.flash = 0.09;
    fire(t, tgt, st);
  }
}

function fire(t, tgt, st) {
  const b = TOWERS[t.type];
  const mx = t.x + Math.cos(t.ang) * 14, my = t.y + Math.sin(t.ang) * 14;
  switch (t.type) {
    case 'arrow':
      G.shots.push({ x: mx, y: my, tgt, speed: 430, dmg: st.dmg, color: b.color, kind: 'arrow' });
      SFX.shoot(); break;
    case 'cannon':
      G.shots.push({ x: mx, y: my, tgt, speed: 250, dmg: st.dmg, color: b.color, kind: 'bomb', splash: b.splash + t.lv * 6 });
      SFX.shoot(); break;
    case 'frost':
      G.shots.push({ x: mx, y: my, tgt, speed: 320, dmg: st.dmg, color: b.color, kind: 'ice',
                     slowF: 0.5 - 0.07 * t.lv, slowT: 1.4 + 0.35 * t.lv });
      SFX.frost(); break;
    case 'tesla': {
      let cur = tgt; const hit = [tgt]; let px = mx, py = my;
      const links = b.chain + t.lv;
      for (let k = 0; k < links && cur; k++) {
        addBeam(px, py, cur.x, cur.y, b.color, 0.12, 2);
        dealDmg(cur, st.dmg * (k === 0 ? 1 : 0.75));
        px = cur.x; py = cur.y;
        let nxt = null, nd = 70;
        for (const e of G.enemies) {
          if (hit.includes(e)) continue;
          const d = dist(px, py, e.x, e.y);
          if (d < nd) { nd = d; nxt = e; }
        }
        if (nxt) hit.push(nxt);
        cur = nxt;
      }
      SFX.zap(); break;
    }
    case 'sniper': {
      const crit = Math.random() < b.crit + 0.08 * t.lv;
      addBeam(mx, my, tgt.x, tgt.y, crit ? '#ffffff' : b.color, 0.15, crit ? 4 : 2);
      const d = dealDmg(tgt, st.dmg * (crit ? 2.5 : 1));
      if (crit) addText(tgt.x, tgt.y - 14, 'CRIT ' + Math.round(d), '#ffffff');
      burst(tgt.x, tgt.y, b.color, 5, 70);
      SFX.snipe(); break;
    }
  }
}

function stepShots(dt) {
  const s = G.shots;
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    const tg = p.tgt;
    if (!tg || tg.dead || tg.hp <= 0) { s.splice(i, 1); continue; }
    const dx = tg.x - p.x, dy = tg.y - p.y, d = Math.hypot(dx, dy), mv = p.speed * dt;
    if (d <= mv + tg.r * 0.5) { impact(p, tg); s.splice(i, 1); continue; }
    p.x += dx / d * mv; p.y += dy / d * mv; p.a = Math.atan2(dy, dx);
  }
}

function impact(p, tg) {
  if (p.kind === 'bomb') {
    SFX.boom();
    addRing(tg.x, tg.y, p.splash, p.color);
    burst(tg.x, tg.y, p.color, 12, 110);
    for (const e of G.enemies.slice()) {
      if (e.fly) continue;
      const d = dist(e.x, e.y, tg.x, tg.y);
      if (d <= p.splash) dealDmg(e, p.dmg * (1 - 0.4 * d / p.splash));
    }
    return;
  }
  dealDmg(tg, p.dmg);
  if (p.kind === 'ice') {
    if (tg.slowF > p.slowF || tg.slowT <= 0) tg.slowF = p.slowF;
    tg.slowT = Math.max(tg.slowT, p.slowT);
    burst(tg.x, tg.y, p.color, 4, 50);
  } else burst(tg.x, tg.y, p.color, 3, 60);
}

// ----- abilities -----
function airstrike(x, y) {
  if (G.abil.air > 0) return false;
  G.abil.air = 40;
  const dmg = 140 * (1 + G.wave * 0.12);
  for (let k = 0; k < 5; k++) {
    const ax = x + (Math.random() - 0.5) * 50, ay = y + (Math.random() - 0.5) * 50;
    setTimeout(() => {
      if (!G || G.state !== 'play') return;
      addRing(ax, ay, 55, '#ff9f43'); burst(ax, ay, '#ff9f43', 14, 140); G.shake = 0.25; SFX.boom();
      for (const e of G.enemies.slice()) if (dist(e.x, e.y, ax, ay) < 55) dealDmg(e, dmg * 0.4);
    }, k * 140);
  }
  return true;
}

function freezeAll() {
  if (G.abil.frz > 0) return false;
  G.abil.frz = 55; G.freezeT = 3;
  addRing(W / 2, H / 2, 260, '#6fd3ff'); SFX.frost();
  return true;
}

// ----- effects -----
function addText(x, y, txt, color) { if (G.texts.length < 40) G.texts.push({ x, y, txt, color, life: 0.9 }); }
function addRing(x, y, r, color) { G.rings.push({ x, y, r, color, life: 0.35, max: 0.35 }); }
function addBeam(x1, y1, x2, y2, color, life, w) { G.beams.push({ x1, y1, x2, y2, color, life, max: life, w }); }
function burst(x, y, color, n, sp) {
  for (let i = 0; i < n && G.parts.length < 350; i++) {
    const a = Math.random() * 6.283, v = sp * (0.3 + Math.random() * 0.7);
    G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3, max: 0.65, color, s: 1.5 + Math.random() * 2 });
  }
}

function stepFx(dt) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; p.life -= dt;
    if (p.life <= 0) { G.parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.95; p.vy *= 0.95;
  }
  for (let i = G.texts.length - 1; i >= 0; i--) {
    const t = G.texts[i]; t.life -= dt; t.y -= 22 * dt;
    if (t.life <= 0) G.texts.splice(i, 1);
  }
  for (let i = G.beams.length - 1; i >= 0; i--) { G.beams[i].life -= dt; if (G.beams[i].life <= 0) G.beams.splice(i, 1); }
  for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].life -= dt; if (G.rings[i].life <= 0) G.rings.splice(i, 1); }
}
