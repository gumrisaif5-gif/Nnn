'use strict';
// ===== Neon Defense — static game data =====
const W = 360, H = 700;          // logical resolution
const CELL = 40, COLS = 9, ROWS = 12;
const GX = 0, GY = 70;           // grid origin (below HUD)
const PANEL_Y = GY + ROWS * CELL; // 550

const TOWERS = {
  arrow:  { name: 'Arrow',  icon: 'A', color: '#4df3a3', cost: 50,  dmg: 8,  range: 90,  rate: 0.45, air: true,
            desc: 'Fast, cheap. Hits air.' },
  cannon: { name: 'Cannon', icon: 'C', color: '#ff9f43', cost: 90,  dmg: 26, range: 100, rate: 1.3,  air: false, splash: 42,
            desc: 'Area damage. Ground only.' },
  frost:  { name: 'Frost',  icon: 'F', color: '#6fd3ff', cost: 70,  dmg: 4,  range: 85,  rate: 0.8,  air: true, slow: 0.5,
            desc: 'Slows enemies.' },
  tesla:  { name: 'Tesla',  icon: 'T', color: '#c77dff', cost: 130, dmg: 14, range: 95,  rate: 0.9,  air: true, chain: 3,
            desc: 'Chain lightning.' },
  sniper: { name: 'Sniper', icon: 'S', color: '#ff5d73', cost: 160, dmg: 70, range: 200, rate: 2.2,  air: true, crit: 0.25,
            desc: 'Huge range & damage.' }
};
const TOWER_ORDER = ['arrow', 'cannon', 'frost', 'tesla', 'sniper'];
const LV_DMG   = [1, 1.7, 2.8, 4.6];
const LV_RATE  = [1, 0.9, 0.8, 0.66];
const LV_RANGE = [0, 10, 20, 34];
const LV_COST  = [0, 0.7, 1.1, 1.8];   // upgrade price = base cost * factor
const MAX_LV = 3;

const ENEMIES = {
  grunt:  { hp: 30,  speed: 40, gold: 4,  r: 8,  color: '#ff6b6b', armor: 0 },
  runner: { hp: 18,  speed: 82, gold: 4,  r: 6,  color: '#ffd166', armor: 0 },
  swarm:  { hp: 10,  speed: 62, gold: 2,  r: 5,  color: '#f78fb3', armor: 0 },
  tank:   { hp: 150, speed: 27, gold: 11, r: 11, color: '#9aa5b1', armor: 2 },
  flyer:  { hp: 42,  speed: 56, gold: 6,  r: 7,  color: '#74b9ff', armor: 0, fly: true },
  healer: { hp: 70,  speed: 36, gold: 9,  r: 8,  color: '#55efc4', armor: 0, heal: 7 },
  boss:   { hp: 1600, speed: 22, gold: 120, r: 16, color: '#e84393', armor: 3, boss: true }
};

// Paths as waypoints in grid coordinates (col,row). Off-grid points are allowed.
const MAPS = [
  { name: 'Neon Valley', bg: '#0e1630', accent: '#4df3a3', startGold: 220, lives: 20,
    path: [[-1,1],[7,1],[7,3],[1,3],[1,5],[7,5],[7,7],[1,7],[1,9],[9,9]] },
  { name: 'Spiral Core', bg: '#160e30', accent: '#c77dff', startGold: 240, lives: 18,
    path: [[-1,5],[1,5],[1,1],[7,1],[7,9],[3,9],[3,4],[5,4],[5,6]] },
  { name: 'Zigzag Run', bg: '#0e2a30', accent: '#6fd3ff', startGold: 260, lives: 16,
    path: [[4,-1],[4,2],[1,2],[1,5],[7,5],[7,8],[2,8],[2,11],[9,11]] }
];

const TOTAL_WAVES = 30;
const hpScale = w => 1 + 0.12 * w + 0.016 * w * w;

// Wave generator: returns list of groups {t:type, n:count, gap:seconds}
function makeWave(w) {
  const g = [];
  const n = w + 1;
  if (w % 10 === 9) {                       // boss waves: 10, 20, 30
    g.push({ t: 'boss', n: 1 + Math.floor(w / 10), gap: 4 });
    g.push({ t: 'grunt', n: 6 + w, gap: 0.6 });
    if (w > 10) g.push({ t: 'healer', n: 3, gap: 1.5 });
    return g;
  }
  switch (w % 5) {
    case 0: g.push({ t: 'grunt', n: 6 + n, gap: 0.8 }); break;
    case 1: g.push({ t: 'runner', n: 6 + n, gap: 0.5 });
            g.push({ t: 'grunt', n: 4 + (n >> 1), gap: 0.8 }); break;
    case 2: g.push({ t: 'tank', n: 2 + (n >> 2), gap: 2 });
            g.push({ t: 'grunt', n: 6 + n, gap: 0.7 }); break;
    case 3: g.push({ t: 'flyer', n: 5 + (n >> 1), gap: 0.9 });
            g.push({ t: 'swarm', n: 10 + n, gap: 0.3 }); break;
    case 4: g.push({ t: 'healer', n: 2 + (n >> 3), gap: 1.6 });
            g.push({ t: 'tank', n: 2 + (n >> 3), gap: 2 });
            g.push({ t: 'runner', n: 6 + n, gap: 0.45 }); break;
  }
  return g;
}

// Save data (localStorage with safe fallback)
const SAVE_KEY = 'neon-defense-v1';
function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || { stars: [0, 0, 0], best: [0, 0, 0], sound: true }; }
  catch (e) { return { stars: [0, 0, 0], best: [0, 0, 0], sound: true }; }
}
function writeSave(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {} }
