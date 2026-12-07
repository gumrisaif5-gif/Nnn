'use strict';
// ===== Tiny synthesized sound effects (Web Audio, no asset files) =====
const SFX = (() => {
  let ctx = null, on = true, last = {};
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
  }
  function tone(freq, dur, type, vol, slide) {
    if (!ctx || !on) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol) {
    if (!ctx || !on) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; g.gain.value = vol || 0.08;
    s.connect(g); g.connect(ctx.destination); s.start();
  }
  // throttle so dense fights don't become noise soup
  function ok(name, gap) {
    const now = performance.now();
    if (last[name] && now - last[name] < gap) return false;
    last[name] = now; return true;
  }
  return {
    init,
    setOn(v) { on = v; },
    shoot()  { if (ok('s', 60))  tone(620, 0.07, 'square', 0.025, -300); },
    boom()   { if (ok('b', 80))  { noise(0.25, 0.09); tone(120, 0.2, 'sawtooth', 0.05, -70); } },
    zap()    { if (ok('z', 70))  tone(900, 0.1, 'sawtooth', 0.03, -500); },
    snipe()  { if (ok('n', 80))  { tone(200, 0.18, 'square', 0.07, -120); noise(0.08, 0.05); } },
    frost()  { if (ok('f', 80))  tone(1100, 0.12, 'sine', 0.03, 300); },
    kill()   { if (ok('k', 50))  tone(440, 0.08, 'triangle', 0.04, 220); },
    build()  { tone(330, 0.08, 'square', 0.05, 0); setTimeout(() => tone(495, 0.1, 'square', 0.05, 0), 70); },
    upgrade(){ tone(440, 0.08, 'triangle', 0.06, 0); setTimeout(() => tone(660, 0.08, 'triangle', 0.06, 0), 70);
               setTimeout(() => tone(880, 0.12, 'triangle', 0.06, 0), 140); },
    sell()   { tone(500, 0.12, 'triangle', 0.05, -250); },
    leak()   { tone(160, 0.25, 'sawtooth', 0.08, -90); },
    wave()   { tone(300, 0.15, 'square', 0.05, 0); setTimeout(() => tone(450, 0.2, 'square', 0.05, 0), 120); },
    win()    { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.07, 0), i * 140)); },
    lose()   { [400, 320, 240, 160].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sawtooth', 0.07, 0), i * 160)); },
    err()    { tone(140, 0.12, 'square', 0.05, 0); }
  };
})();
