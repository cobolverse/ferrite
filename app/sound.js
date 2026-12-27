// Every sound is made on the spot by Web Audio: oscillators, noise and filters, in a room of
// reverb made of noise. There are no recordings. Under the works runs a hum that follows how many
// machines are busy, and the music is slow and never quite repeats: open fifths in G Lydian with
// a few struck notes over them, like a plant at the end of a long shift.
let ctx = null, out = null, sfxBus = null, musicBus = null, wet = null, noise = null, on = true, playing = false, timer = 0, bar = 0;
let volume = 0.7, musicLevel = 0.45;

export function startSound() {
  if (ctx) { ctx.resume(); return; }
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -18; squash.knee.value = 12; squash.ratio.value = 4;
  out = ctx.createGain(); out.gain.value = on ? volume : 0;
  out.connect(squash); squash.connect(ctx.destination);
  const n = ctx.sampleRate, room = ctx.createBuffer(2, n * 3.2, n);
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.6; }
  const verb = ctx.createConvolver(); verb.buffer = room;
  wet = ctx.createGain(); wet.gain.value = 0.4; wet.connect(verb); verb.connect(out);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(out);
  musicBus = ctx.createGain(); musicBus.gain.value = musicLevel; musicBus.connect(out);
  const m = ctx.createGain(); m.gain.value = 0.5; musicBus.connect(m); m.connect(wet);
  noise = ctx.createBuffer(1, n, n);
  const d = noise.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
}
export function setSound(yes) { on = yes; if (out) out.gain.setTargetAtTime(yes ? volume : 0, ctx.currentTime, 0.05); }
export const soundOn = () => on;
export function setMusic(v) { musicLevel = v; if (musicBus) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.1); }

function voice({ type = "sine", from, to = from, time = 0.2, gain = 0.2, at = 0, dest = sfxBus, attack = 0.004, pan = 0, filter = null, q = 1, filterTo = null, send = 0.2, release = null }) {
  if (!ctx || !dest) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  if (release) { g.gain.setValueAtTime(gain, t + time - release); g.gain.linearRampToValueAtTime(0.0001, t + time); }
  else g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(filterTo ? from * 6 : from * 3, t); if (filterTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t + time); node.connect(f); node = f; }
  node.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); end = p; }
  end.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = send; end.connect(s); s.connect(wet); }
  o.start(t); o.stop(t + time + 0.05);
}
function hiss({ time = 0.3, gain = 0.3, at = 0, from = 2000, to = 200, type = "lowpass", q = 0.7, pan = 0, send = 0.3 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + time);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  s.connect(f); f.connect(g);
  let end = g;
  if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; }
  end.connect(sfxBus);
  if (send) { const w = ctx.createGain(); w.gain.value = send; end.connect(w); w.connect(wet); }
  s.start(t, Math.random()); s.stop(t + time + 0.05);
}

const NOTE = (n) => 196 * 2 ** (n / 12);
export function sfx(name, o = {}) {
  if (!ctx || !on) return;
  const pan = o.pan ?? 0;
  switch (name) {
    case "click": voice({ type: "triangle", from: 1700, to: 1100, time: 0.05, gain: 0.07, send: 0 }); break;
    case "pick": voice({ type: "sine", from: NOTE(12), time: 0.16, gain: 0.1 }); voice({ type: "sine", from: NOTE(19), time: 0.2, gain: 0.05, at: 0.04 }); break;
    case "open": voice({ type: "sine", from: NOTE(7), to: NOTE(14), time: 0.3, gain: 0.08 }); break;
    case "step": voice({ type: "sine", from: NOTE(16), time: 0.5, gain: 0.06 }); voice({ type: "sine", from: NOTE(23), time: 0.7, gain: 0.04, at: 0.09 }); break;
    case "no": voice({ type: "square", from: 170, to: 140, time: 0.16, gain: 0.05, filter: "lowpass" }); break;
    case "place":
      // A machine set down on the ground: a thud, and a clank of iron.
      voice({ type: "sine", from: 140, to: 55, time: 0.25, gain: 0.22, send: 0.1 });
      hiss({ time: 0.12, gain: 0.08, from: 1800, to: 400, send: 0.15 });
      voice({ type: "square", from: 620, to: 560, time: 0.09, gain: 0.025, at: 0.03, filter: "bandpass", q: 6, send: 0.3 });
      break;
    case "belt": for (let i = 0; i < 3; i++) hiss({ time: 0.05, gain: 0.07, at: i * 0.05, from: 2600, to: 900, type: "bandpass", q: 2, send: 0.05 }); break;
    case "remove": voice({ type: "sine", from: 90, to: 160, time: 0.18, gain: 0.12 }); hiss({ time: 0.18, gain: 0.05, from: 600, to: 2200, send: 0.1 }); break;
    case "study": [0, 4, 7, 11, 14].forEach((n, i) => voice({ type: "sine", from: NOTE(n + 12), time: 1.3, gain: 0.06, at: i * 0.07, send: 0.5 })); break;
    case "boot":
      // The mainframe: relays, then a long chord.
      for (let i = 0; i < 24; i++) hiss({ time: 0.025, gain: 0.1, at: i * 0.06 + Math.random() * 0.02, from: 3000 + (i % 4) * 500, to: 1200, type: "bandpass", q: 4, send: 0.1 });
      [0, 7, 12, 16, 19, 23].forEach((n, i) => voice({ type: i % 2 ? "triangle" : "sine", from: NOTE(n), time: 4, gain: 0.07, at: 1.5 + i * 0.12, attack: 0.3, release: 1.5, send: 0.6 }));
      break;
  }
}

/* ---- the hum of the works */
let humOsc = null, humGain = null, humLevel = 0;
export function hum(level) {
  if (!ctx || !on) return;
  if (!humOsc) {
    humGain = ctx.createGain(); humGain.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 240;
    humOsc = [55, 82.5, 110.4].map((hz) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz; o.connect(f); o.start(); return o; });
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const b = ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = 900; b.Q.value = 0.6;
    const ng = ctx.createGain(); ng.gain.value = 0.25;
    s.connect(b); b.connect(ng); ng.connect(humGain); s.start();
    f.connect(humGain); humGain.connect(sfxBus);
  }
  const want = 0.012 + level * 0.03;
  if (Math.abs(want - humLevel) > 0.002) { humLevel = want; humGain.gain.setTargetAtTime(level > 0 ? want : 0, ctx.currentTime, 0.4); }
}

/* ---- the music */
const CHORDS = [[0, 7, 14, 18], [2, 9, 14, 18], [-3, 4, 11, 14], [-5, 2, 9, 12], [4, 11, 14, 19], [0, 7, 12, 16]];
function playBar(at) {
  const len = 7;
  const c = CHORDS[(bar + (bar % 4 === 3 ? 2 : 0)) % CHORDS.length];
  for (const n of c) {
    voice({ type: "triangle", from: NOTE(n - 12), time: len, gain: 0.03, at, attack: len * 0.4, release: len * 0.45, dest: musicBus, send: 0 });
    voice({ type: "sine", from: NOTE(n - 12) * 1.004, time: len, gain: 0.025, at, attack: len * 0.35, release: len * 0.45, dest: musicBus, send: 0 });
  }
  voice({ type: "sine", from: NOTE(c[0] - 24), time: len, gain: 0.06, at, attack: 1.2, release: 2, dest: musicBus, send: 0 });
  const scale = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16];
  for (let k = 0; k < 3; k++) if (Math.random() < 0.65) {
    const n = scale[Math.floor(Math.random() * scale.length)] + 12;
    voice({ type: "sine", from: NOTE(n), time: 3, gain: 0.022, at: at + 0.6 + k * (len / 3) + Math.random() * 0.4, dest: musicBus, send: 0.7 });
    voice({ type: "sine", from: NOTE(n) * 3.01, time: 0.9, gain: 0.005, at: at + 0.6 + k * (len / 3), dest: musicBus, send: 0.7 });
  }
  bar++;
  return len;
}
export function startMusic() {
  if (!ctx || playing) return;
  playing = true;
  let next = ctx.currentTime + 0.5;
  const go = () => { if (!playing) return; while (next < ctx.currentTime + 2) next += playBar(next - ctx.currentTime); timer = setTimeout(go, 700); };
  go();
}
export function stopMusic() { playing = false; clearTimeout(timer); }
