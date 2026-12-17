// Synthesized battlefield cues. AudioContext is created on the first gesture
// so iOS Safari will actually play them.

let ctx = null;
let master = null;
let noiseBuf = null;
let unlocked = false;
let muted = false;
let lastHit = 0;
let lastSwing = 0;

function ac() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  const frames = Math.floor(ctx.sampleRate * 0.4);
  noiseBuf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

export function unlockAudio() {
  const c = ac();
  if (!c) return;
  unlocked = true;
  if (c.state !== "running") c.resume();
  const buf = c.createBuffer(1, 1, c.sampleRate);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(master);
  src.start();
}

export function setMuted(next) {
  muted = !!next;
  if (master) master.gain.value = muted ? 0 : 0.9;
}

export function isMuted() {
  return muted;
}

function ready() {
  return unlocked && ctx && master && !muted;
}

function tone(time, freq, freq2, dur, type, gain) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, freq), time);
  if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(1, freq2), time + dur);
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.03, dur));
  o.connect(g);
  g.connect(master);
  o.start(time);
  o.stop(time + dur + 0.03);
}

function noise(time, dur, freq, q, gain) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, time);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(time);
  src.stop(time + dur + 0.02);
}

export const sfx = {
  swing() {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastSwing < 0.05) return;
    lastSwing = t;
    noise(t, 0.09, 1400, 0.6, 0.18);
    tone(t, 420, 160, 0.12, "sawtooth", 0.06);
  },
  hit() {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastHit < 0.035) return;
    lastHit = t;
    noise(t, 0.04, 1800, 0.8, 0.12);
    tone(t, 240, 90, 0.05, "square", 0.04);
  },
  xp(step) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = Math.min(step, 14);
    tone(t, 640 + n * 42, 880 + n * 55, 0.09, "sine", 0.07);
  },
  hurt() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(t, 150, 55, 0.18, "triangle", 0.1);
    noise(t, 0.1, 200, 0.5, 0.12);
  },
  level() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(t + i * 0.09, f, f, 0.16, "sine", 0.08));
  },
  milestone() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.35, 180, 0.4, 0.2);
    tone(t, 98, 70, 0.45, "sine", 0.12);
    tone(t + 0.08, 196, 140, 0.4, "triangle", 0.05);
  },
  victory() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(t + i * 0.11, f, f * 1.01, 0.22, "sine", 0.08);
    });
  },
  gust() {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastSwing < 0.05) return;
    lastSwing = t;
    noise(t, 0.14, 900, 0.45, 0.08);
    tone(t, 520, 880, 0.16, "sine", 0.045);
  },
  defeat() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [311, 247, 196, 146].forEach((f, i) => tone(t + i * 0.14, f, f * 0.85, 0.24, "triangle", 0.08));
  },
};
