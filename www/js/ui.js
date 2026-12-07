'use strict';
// ===== UI: menu, HUD, input, main loop =====
let scene = 'menu';            // menu | game
let buttons = [];              // clickable regions rebuilt every frame
let pendingAir = false;        // airstrike targeting mode

function btn(x, y, w, h, fn) { buttons.push({ x, y, w, h, fn }); }

function drawMenu() {
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
  const t = performance.now() / 1000;
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = 'rgba(77,243,163,0.07)';
    ctx.beginPath(); ctx.arc((i * 97 + t * 8 * (1 + i % 3)) % W, (i * 53) % H, 2 + i % 4, 0, 6.283); ctx.fill();
  }
  text('NEON', W / 2, 90, 46, '#4df3a3', 'center', true);
  text('DEFENSE', W / 2, 135, 40, '#ffffff', 'center', true);
  text('Tower Defense', W / 2, 170, 14, '#8a93b8', 'center');
  MAPS.forEach((m, i) => {
    const y = 215 + i * 105;
    ctx.fillStyle = m.bg; rr(30, y, 300, 90, 14); ctx.fill();
    ctx.strokeStyle = m.accent; ctx.lineWidth = 2; ctx.stroke();
    text(m.name, 50, y + 28, 20, '#fff', 'left', true);
    text('Best wave: ' + SAVE.best[i] + ' / ' + TOTAL_WAVES, 50, y + 54, 13, '#9aa5b1');
    text('★'.repeat(SAVE.stars[i]) + '☆'.repeat(3 - SAVE.stars[i]), 50, y + 74, 14, '#ffd166');
    text('▶', 300, y + 45, 26, m.accent, 'center', true);
    btn(30, y, 300, 90, () => { SFX.init(); newGame(i); G.hover = null; scene = 'game'; });
  });
  text(SAVE.sound ? '🔊 Sound on' : '🔇 Sound off', W / 2, 560, 14, '#9aa5b1', 'center');
  btn(100, 540, 160, 40, () => { SAVE.sound = !SAVE.sound; SFX.setOn(SAVE.sound); writeSave(SAVE); });
}

function chip(x, y, w, h, label, sub, color, enabled, fn) {
  ctx.fillStyle = enabled ? '#161d3a' : '#0f1428';
  rr(x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = enabled ? color : '#2a3050'; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 - (sub ? 7 : 0), 12, enabled ? '#fff' : '#566', 'center', true);
  if (sub) text(sub, x + w / 2, y + h / 2 + 9, 11, enabled ? '#ffd166' : '#566', 'center');
  btn(x, y, w, h, fn);
}

function drawHud() {
  ctx.fillStyle = '#0f1530'; ctx.fillRect(0, 0, W, GY);
  text('♥ ' + G.lives, 14, 20, 16, '#ff4d6d', 'left', true);
  text('● ' + Math.floor(G.gold), 94, 20, 16, '#ffd166', 'left', true);
  const wl = G.endless ? 'Wave ' + G.wave : 'Wave ' + G.wave + '/' + TOTAL_WAVES;
  text(wl, W - 14, 20, 14, '#fff', 'right', true);
  // speed / pause / menu
  chip(14, 38, 50, 26, G.paused ? '▶' : '❚❚', null, '#8a93b8', true, () => { G.paused = !G.paused; });
  chip(70, 38, 50, 26, 'x' + G.speed, null, '#8a93b8', true, () => { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 3 : 1; });
  chip(126, 38, 50, 26, '✕', null, '#8a93b8', true, () => { scene = 'menu'; G = null; });
  // wave button
  const ready = !G.queue.length && G.state === 'play' && (G.endless || G.wave < TOTAL_WAVES);
  const lbl = G.countdown > 0 ? 'Next ' + Math.ceil(G.countdown) + 's' : G.waveLive ? 'Wave live' : 'Start wave';
  chip(W - 124, 36, 110, 30, lbl, null, '#4df3a3', ready && G.countdown > 0 || (ready && !G.waveLive), () => { startWave(); });
}

function drawPanel() {
  ctx.fillStyle = '#0f1530'; ctx.fillRect(0, PANEL_Y, W, H - PANEL_Y);
  if (G.sel) { drawSelPanel(); return; }
  const bw = 66, gap = 6, x0 = 8;
  TOWER_ORDER.forEach((k, i) => {
    const b = TOWERS[k], x = x0 + i * (bw + gap), act = G.build === k;
    ctx.fillStyle = act ? '#1f2a55' : '#161d3a'; rr(x, PANEL_Y + 8, bw, 56, 8); ctx.fill();
    ctx.strokeStyle = act ? '#fff' : b.color; ctx.lineWidth = act ? 2.5 : 1.2; ctx.stroke();
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x + bw / 2, PANEL_Y + 25, 9, 0, 6.283); ctx.fill();
    text(b.icon, x + bw / 2, PANEL_Y + 26, 11, '#0b1020', 'center', true);
    text(b.name, x + bw / 2, PANEL_Y + 43, 10, '#fff', 'center');
    text('● ' + b.cost, x + bw / 2, PANEL_Y + 56, 10, G.gold >= b.cost ? '#ffd166' : '#ff6b6b', 'center', true);
    btn(x, PANEL_Y + 8, bw, 56, () => { G.build = G.build === k ? null : k; pendingAir = false; });
  });
  // abilities
  const a1 = G.abil.air, a2 = G.abil.frz;
  chip(8, PANEL_Y + 72, 170, 26, a1 > 0 ? 'Airstrike ' + Math.ceil(a1) + 's' : pendingAir ? 'Tap map to strike' : 'Airstrike', null, '#ff9f43', a1 <= 0,
       () => { pendingAir = !pendingAir; G.build = null; });
  chip(182, PANEL_Y + 72, 170, 26, a2 > 0 ? 'Freeze ' + Math.ceil(a2) + 's' : 'Freeze all', null, '#6fd3ff', a2 <= 0, () => { freezeAll(); });
  const hint = G.build ? TOWERS[G.build].desc + ' Tap a cell to build.' : 'Pick a tower, then tap the grid.';
  text(hint, W / 2, PANEL_Y + 112, 12, '#8a93b8', 'center');
}

function drawSelPanel() {
  const t = G.sel, b = TOWERS[t.type], st = tstat(t);
  text(b.name + ' · Lv ' + (t.lv + 1), 12, PANEL_Y + 18, 15, b.color, 'left', true);
  text('Dmg ' + Math.round(st.dmg) + '   Range ' + Math.round(st.range) + '   Rate ' + (1 / st.rate).toFixed(1) + '/s',
       12, PANEL_Y + 40, 12, '#cfd6f5', 'left');
  text('Target: ' + MODES[t.mode], 12, PANEL_Y + 60, 12, '#9aa5b1', 'left');
  btn(8, PANEL_Y + 48, 150, 24, () => { t.mode = (t.mode + 1) % 3; });
  const maxed = t.lv >= MAX_LV, uc = maxed ? 0 : upgradeCost(t);
  chip(8, PANEL_Y + 78, 110, 40, maxed ? 'MAX' : 'Upgrade', maxed ? null : '● ' + uc, '#4df3a3', !maxed && G.gold >= uc, () => { upgradeTower(t); });
  chip(124, PANEL_Y + 78, 110, 40, 'Sell', '● ' + sellValue(t), '#ff6b6b', true, () => { sellTower(t); });
  chip(240, PANEL_Y + 78, 112, 40, 'Close', null, '#8a93b8', true, () => { G.sel = null; });
}

function drawEnd() {
  ctx.fillStyle = 'rgba(5,8,20,0.82)'; ctx.fillRect(0, 0, W, H);
  const won = G.state === 'won';
  text(won ? 'VICTORY' : 'DEFEAT', W / 2, 200, 40, won ? '#4df3a3' : '#ff4d6d', 'center', true);
  if (won) text('★'.repeat(G.stars) + '☆'.repeat(3 - G.stars), W / 2, 250, 34, '#ffd166', 'center');
  text('Waves: ' + G.wave + '   Kills: ' + G.kills, W / 2, 295, 16, '#cfd6f5', 'center');
  let y = 340;
  if (won) { chip(80, y, 200, 44, 'Endless mode', null, '#c77dff', true, continueEndless); y += 56; }
  chip(80, y, 200, 44, 'Retry', null, '#4df3a3', true, () => { const m = G.map; newGame(m); G.hover = null; });
  chip(80, y + 56, 200, 44, 'Menu', null, '#8a93b8', true, () => { scene = 'menu'; G = null; });
}

// ---------- input ----------
function toLogical(ev) {
  const r = cv.getBoundingClientRect();
  return [(ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H];
}
function cellAt(x, y) {
  if (y < GY || y >= GY + ROWS * CELL || x < GX || x >= GX + COLS * CELL) return null;
  return { c: Math.floor((x - GX) / CELL), r: Math.floor((y - GY) / CELL) };
}

cv.addEventListener('pointerdown', ev => {
  ev.preventDefault(); SFX.init();
  const [x, y] = toLogical(ev);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return; }
  }
  if (scene !== 'game' || !G || G.state !== 'play') return;
  const cell = cellAt(x, y);
  if (pendingAir && y > GY && y < PANEL_Y) { if (airstrike(x, y)) pendingAir = false; return; }
  if (!cell) return;
  const tw = G.towers.find(t => t.c === cell.c && t.r === cell.r);
  if (tw) { G.sel = tw; G.build = null; return; }
  if (G.build) {
    G.hover = cell;
    buildTower(G.build, cell.c, cell.r);          // stay in build mode for fast placement
  } else G.sel = null;
}, { passive: false });

cv.addEventListener('pointermove', ev => {
  if (scene !== 'game' || !G) return;
  const [x, y] = toLogical(ev);
  G.hover = cellAt(x, y);
});

// ---------- main loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  buttons = [];
  ctx.save();
  if (scene === 'menu') drawMenu();
  else if (G) {
    const steps = G.speed;
    for (let i = 0; i < steps; i++) update(dt);
    if (G.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    drawWorld();
    ctx.restore(); ctx.save();
    drawHud(); drawPanel();
    if (G.state !== 'play') drawEnd();
  }
  ctx.restore();
  requestAnimationFrame(frame);
}
SFX.setOn(SAVE.sound);
resize();
requestAnimationFrame(frame);
