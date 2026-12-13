// Emberfall Tactics — tiny synthesized sound effects (WebAudio, no assets).

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.08),
  move: () => tone(220, 0.12, 'sine', 0.06, 330),
  hit: () => { tone(180, 0.14, 'square', 0.1, 70); tone(90, 0.18, 'sine', 0.14, 50); },
  crit: () => { tone(880, 0.2, 'sawtooth', 0.1, 220); tone(140, 0.25, 'square', 0.12, 60, 0.03); },
  miss: () => tone(500, 0.16, 'sine', 0.07, 900),
  heal: () => { tone(523, 0.18, 'sine', 0.09); tone(659, 0.18, 'sine', 0.09, null, 0.09); tone(784, 0.26, 'sine', 0.09, null, 0.18); },
  fire: () => tone(120, 0.4, 'sawtooth', 0.1, 40),
  death: () => tone(300, 0.5, 'triangle', 0.12, 60),
  turn: () => tone(440, 0.1, 'triangle', 0.07),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, null, i * 0.18)),
  toggleMute: () => { muted = !muted; return muted; },
};
