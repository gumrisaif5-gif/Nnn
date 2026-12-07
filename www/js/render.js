'use strict';
// ===== Rendering (canvas 2D) =====
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let scale = 1, offX = 0, offY = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const vw = window.innerWidth, vh = window.innerHeight;
  scale = Math.min(vw / W, vh / H);
  cv.style.width = W * scale + 'px';
  cv.style.height = H * scale + 'px';
  cv.width = Math.round(W * scale * dpr);
  cv.height = Math.round(H * scale * dpr);
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  const r = cv.getBoundingClientRect();
  offX = r.left; offY = r.top;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(s, x, y, size, color, align, bold) {
  ctx.font = (bold ? '700 ' : '500 ') + size + 'px system-ui,sans-serif';
  ctx.fillStyle = color || '#fff'; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

// pre-rendered map background (grid + path) for speed
let bgCache = null, bgMap = -1;
function buildBg() {
  const c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2;
  const g = c.getContext('2d'); g.scale(2, 2);
  const m = G.m;
  g.fillStyle = m.bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.04)'; g.lineWidth = 1;
  for (let i = 0; i <= COLS; i++) { g.beginPath(); g.moveTo(GX + i * CELL, GY); g.lineTo(GX + i * CELL, GY + ROWS * CELL); g.stroke(); }
  for (let j = 0; j <= ROWS; j++) { g.beginPath(); g.moveTo(GX, GY + j * CELL); g.lineTo(GX + COLS * CELL, GY + j * CELL); g.stroke(); }
  // path
  const pl = () => { g.beginPath(); G.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.save(); g.beginPath(); g.rect(0, GY, W, ROWS * CELL); g.clip();
  pl(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = CELL - 2; g.stroke();
  pl(); g.strokeStyle = m.accent; g.globalAlpha = 0.18; g.lineWidth = CELL - 6; g.stroke(); g.globalAlpha = 1;
  pl(); g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.setLineDash([6, 8]); g.stroke(); g.setLineDash([]);
  g.restore();
  // base marker
  const e = G.pts[G.pts.length - 1];
  const ex = Math.max(14, Math.min(W - 14, e[0])), ey = Math.max(GY + 14, Math.min(GY + ROWS * CELL - 14, e[1]));
  g.fillStyle = '#ff4d6d'; g.shadowColor = '#ff4d6d'; g.shadowBlur = 14;
  g.beginPath(); g.arc(ex, ey, 11, 0, 6.283); g.fill(); g.shadowBlur = 0;
  g.fillStyle = '#fff'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♥', ex, ey + 1);
  bgCache = c; bgMap = G.map;
}

function drawTower(t, sel) {
  const b = TOWERS[t.type];
  const s = 1 + (t.pop > 0 ? Math.sin(t.pop / 0.3 * 3.14) * 0.25 : 0);
  ctx.save(); ctx.translate(t.x, t.y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; rr(-15, -15, 30, 30, 7); ctx.fill();
  ctx.fillStyle = '#141a33'; rr(-14, -14, 28, 28, 6); ctx.fill();
  ctx.strokeStyle = b.color; ctx.lineWidth = 1.5; ctx.shadowColor = b.color; ctx.shadowBlur = t.flash > 0 ? 14 : 4; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.save(); ctx.rotate(t.ang);
  ctx.fillStyle = b.color;
  switch (t.type) {
    case 'arrow': ctx.fillRect(0, -2, 16, 4); break;
    case 'cannon': ctx.fillRect(0, -4, 14, 8); break;
    case 'frost': ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-3, -6); ctx.lineTo(-3, 6); ctx.fill(); break;
    case 'tesla': ctx.fillRect(0, -1.5, 12, 3); ctx.beginPath(); ctx.arc(12, 0, 3.5, 0, 6.283); ctx.fill(); break;
    case 'sniper': ctx.fillRect(0, -1.5, 22, 3); break;
  }
  ctx.restore();
  ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.283); ctx.fill();
  ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.283); ctx.fill();
  ctx.restore();
  for (let i = 0; i <= t.lv && t.lv > 0; i++) {         // level pips
    ctx.fillStyle = '#ffd166'; ctx.fillRect(t.x - 12 + i * 6, t.y + 11, 4, 3);
  }
}

function drawEnemy(e) {
  ctx.save(); ctx.translate(e.x, e.y);
  if (e.fly) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 12, e.r, e.r * 0.45, 0, 0, 6.283); ctx.fill(); ctx.translate(0, -6); }
  const col = e.flash > 0 ? '#ffffff' : e.color;
  ctx.fillStyle = col;
  if (e.slowF < 1 || G.freezeT > 0) { ctx.shadowColor = '#6fd3ff'; ctx.shadowBlur = 8; }
  ctx.rotate(e.ang);
  if (e.fly) { ctx.beginPath(); ctx.moveTo(e.r + 2, 0); ctx.lineTo(-e.r, -e.r); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r, e.r); ctx.closePath(); ctx.fill(); }
  else if (e.boss) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.0472; ctx.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r); } ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(0, 0, e.r * 0.45, 0, 6.283); ctx.fill(); }
  else if (e.type === 'tank') { rr(-e.r, -e.r, e.r * 2, e.r * 2, 4); ctx.fill(); ctx.fillStyle = '#0b1020'; ctx.fillRect(-2, -2, e.r, 4); }
  else if (e.heal) { ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#0b1020'; ctx.fillRect(-1.5, -5, 3, 10); ctx.fillRect(-5, -1.5, 10, 3); }
  else { ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(e.r * 0.35, 0, e.r * 0.28, 0, 6.283); ctx.fill(); }
  ctx.restore();
  if (e.hp < e.maxHp) {                                  // health bar
    const w = Math.max(14, e.r * 2), y = e.y - e.r - (e.fly ? 13 : 7);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - w / 2, y, w, 3);
    ctx.fillStyle = e.hp / e.maxHp > 0.5 ? '#4df3a3' : e.hp / e.maxHp > 0.25 ? '#ffd166' : '#ff4d6d';
    ctx.fillRect(e.x - w / 2, y, w * e.hp / e.maxHp, 3);
  }
}

function drawWorld() {
  if (bgMap !== G.map) buildBg();
  ctx.drawImage(bgCache, 0, 0, W, H);

  // build preview + selected range
  const hov = G.hover;
  if (G.build && hov) {
    const ok = canPlace(hov.c, hov.r), b = TOWERS[G.build];
    ctx.fillStyle = ok ? 'rgba(77,243,163,0.18)' : 'rgba(255,77,109,0.22)';
    ctx.fillRect(GX + hov.c * CELL, GY + hov.r * CELL, CELL, CELL);
    ctx.strokeStyle = ok ? b.color : '#ff4d6d'; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx(hov.c), cy(hov.r), b.range, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (G.sel) {
    const t = G.sel, st = tstat(t);
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.strokeStyle = TOWERS[t.type].color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(t.x, t.y, st.range, 0, 6.283); ctx.fill(); ctx.stroke();
  }
  for (const t of G.towers) drawTower(t, t === G.sel);
  for (const e of G.enemies) if (!e.fly) drawEnemy(e);
  for (const e of G.enemies) if (e.fly) drawEnemy(e);

  // shots
  for (const p of G.shots) {
    ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 6;
    if (p.kind === 'arrow') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a || 0); ctx.fillRect(-5, -1, 10, 2); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 'bomb' ? 4 : 3, 0, 6.283); ctx.fill(); }
    ctx.shadowBlur = 0;
  }
  // beams
  for (const b of G.beams) {
    ctx.globalAlpha = b.life / b.max; ctx.strokeStyle = b.color; ctx.lineWidth = b.w; ctx.shadowColor = b.color; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1);
    const n = 4;
    for (let i = 1; i < n; i++) { const t = i / n; ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 8, b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 8); }
    ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  for (const r of G.rings) {
    const k = 1 - r.life / r.max; ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.3 + 0.7 * k), 0, 6.283); ctx.stroke();
  }
  for (const p of G.parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
  ctx.globalAlpha = 1;
  for (const t of G.texts) { ctx.globalAlpha = Math.min(1, t.life * 2); text(t.txt, t.x, t.y, 12, t.color, 'center', true); }
  ctx.globalAlpha = 1;
  if (G.freezeT > 0) { ctx.fillStyle = 'rgba(111,211,255,' + (0.12 * Math.min(1, G.freezeT)) + ')'; ctx.fillRect(0, 0, W, H); }
}
