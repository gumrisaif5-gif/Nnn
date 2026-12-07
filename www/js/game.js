'use strict';
// ===== Game core: state, path, waves, enemies =====
let G = null;
let SAVE = loadSave();

const cx = c => GX + c * CELL + CELL / 2;
const cy = r => GY + r * CELL + CELL / 2;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function newGame(mapIdx) {
  const m = MAPS[mapIdx];
  const pts = m.path.map(p => [cx(p[0]), cy(p[1])]);
  const segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    segs.push({ a: pts[i - 1], b: pts[i], l, start: total });
    total += l;
  }
  // blocked cells = every grid cell the path crosses
  const blocked = [];
  for (let r = 0; r < ROWS; r++) blocked.push(new Array(COLS).fill(false));
  for (let i = 1; i < m.path.length; i++) {
    const [c0, r0] = m.path[i - 1], [c1, r1] = m.path[i];
    const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    for (let k = 0; k <= n; k++) {
      const c = c0 + Math.sign(c1 - c0) * k, r = r0 + Math.sign(r1 - r0) * k;
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS) blocked[r][c] = true;
    }
  }
  const s = pts[0], e = pts[pts.length - 1];
  G = {
    map: mapIdx, m, pts, segs, total, blocked,
    air: { sx: s[0], sy: s[1], ex: e[0], ey: e[1], total: dist(s[0], s[1], e[0], e[1]) },
    gold: m.startGold, lives: m.lives, maxLives: m.lives,
    wave: 0, towers: [], enemies: [], shots: [], parts: [], texts: [], beams: [], rings: [],
    queue: [], clock: 0, waveLive: false, countdown: -1,
    speed: 1, paused: false, state: 'play', endless: false,
    abil: { air: 0, frz: 0 }, freezeT: 0, kills: 0, time: 0, shake: 0, sel: null, build: null
  };
  return G;
}

// position along the ground path at distance d
function pathPos(d) {
  const segs = G.segs;
  if (d >= G.total) { const s = segs[segs.length - 1]; return [s.b[0], s.b[1]]; }
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (d <= s.start + s.l) {
      const t = (d - s.start) / s.l;
      return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
    }
  }
  return [segs[0].a[0], segs[0].a[1]];
}

function startWave() {
  if (G.state !== 'play') return false;
  if (!G.endless && G.wave >= TOTAL_WAVES) return false;
  if (G.queue.length) return false;             // still spawning
  if (G.countdown > 0) G.gold += Math.ceil(G.countdown) * 2;   // early-call bonus
  const w = G.wave;
  const groups = makeWave(w);
  let t = 0;
  G.queue = [];
  for (const gr of groups) {
    for (let i = 0; i < gr.n; i++) { G.queue.push({ t: gr.t, at: t, w }); t += gr.gap; }
    t += 1.2;
  }
  G.queue.sort((a, b) => a.at - b.at);
  G.clock = 0; G.wave++; G.waveLive = true; G.countdown = -1;
  SFX.wave();
  return true;
}

function spawnEnemy(type, w) {
  const b = ENEMIES[type];
  const sc = hpScale(w) * (b.boss ? 1.4 : 1);
  const hp = b.hp * sc;
  const e = { type, hp, maxHp: hp, d: 0, prog: 0, x: 0, y: 0, r: b.r, speed: b.speed, fly: !!b.fly,
              armor: b.armor, gold: Math.round(b.gold * (1 + 0.03 * w)), color: b.color,
              slowT: 0, slowF: 1, heal: b.heal || 0, healT: 0, boss: !!b.boss, flash: 0, ang: 0 };
  if (e.fly) { e.x = G.air.sx; e.y = G.air.sy; } else { const p = pathPos(0); e.x = p[0]; e.y = p[1]; }
  G.enemies.push(e);
}

function stepEnemies(dt) {
  const en = G.enemies;
  for (let i = en.length - 1; i >= 0; i--) {
    const e = en[i];
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
    let f = e.slowF;
    if (G.freezeT > 0) f = Math.min(f, 0.15);
    if (e.flash > 0) e.flash -= dt;
    const mv = e.speed * f * dt;
    const px = e.x, py = e.y;
    e.d += mv;
    if (e.fly) {
      e.prog = e.d / G.air.total;
      const t = Math.min(1, e.prog);
      e.x = G.air.sx + (G.air.ex - G.air.sx) * t;
      e.y = G.air.sy + (G.air.ey - G.air.sy) * t;
    } else {
      e.prog = e.d / G.total;
      const p = pathPos(e.d); e.x = p[0]; e.y = p[1];
    }
    if (mv > 0) e.ang = Math.atan2(e.y - py, e.x - px);
    if (e.heal) {                                   // healers mend nearby allies
      e.healT -= dt;
      if (e.healT <= 0) {
        e.healT = 0.5;
        for (const o of en) if (o !== e && dist(o.x, o.y, e.x, e.y) < 55 && o.hp < o.maxHp)
          o.hp = Math.min(o.maxHp, o.hp + e.heal * 0.5 * (1 + G.wave * 0.1));
      }
    }
    if (e.prog >= 1) { e.dead = true; en.splice(i, 1); leak(e); }
  }
}

function leak(e) {
  G.lives -= e.boss ? 5 : 1;
  G.shake = 0.3;
  SFX.leak();
  addText(e.x, e.y, e.boss ? '-5' : '-1', '#ff4d6d');
  if (G.lives <= 0) { G.lives = 0; endGame(false); }
}

function stepWaves(dt) {
  if (G.queue.length) {
    G.clock += dt;
    while (G.queue.length && G.queue[0].at <= G.clock) {
      const q = G.queue.shift();
      spawnEnemy(q.t, q.w);
    }
  } else if (G.waveLive && G.enemies.length === 0) {
    G.waveLive = false;
    const reward = 20 + G.wave * 3;
    G.gold += reward;
    addText(W / 2, GY + 30, 'Wave clear +' + reward, '#ffd166');
    if (!G.endless && G.wave >= TOTAL_WAVES) { endGame(true); return; }
    G.countdown = 12;
  }
  if (G.countdown > 0) {
    G.countdown -= dt;
    if (G.countdown <= 0) { G.countdown = -1; startWave(); }
  }
}

function endGame(won) {
  if (G.state !== 'play') return;
  G.state = won ? 'won' : 'lost';
  G.stars = 0;
  if (won) {
    const f = G.lives / G.maxLives;
    G.stars = f >= 0.8 ? 3 : f >= 0.5 ? 2 : 1;
    SAVE.stars[G.map] = Math.max(SAVE.stars[G.map], G.stars);
    SFX.win();
  } else SFX.lose();
  SAVE.best[G.map] = Math.max(SAVE.best[G.map], G.wave);
  writeSave(SAVE);
}

function continueEndless() {
  if (G.state !== 'won') return;
  G.state = 'play'; G.endless = true; G.countdown = 8;
}

function update(dt) {
  if (!G || G.state !== 'play' || G.paused) return;
  G.time += dt;
  if (G.freezeT > 0) G.freezeT -= dt;
  if (G.abil.air > 0) G.abil.air -= dt;
  if (G.abil.frz > 0) G.abil.frz -= dt;
  if (G.shake > 0) G.shake -= dt;
  stepWaves(dt);
  stepEnemies(dt);
  stepTowers(dt);
  stepShots(dt);
  stepFx(dt);
}
