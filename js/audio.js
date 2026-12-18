// Synthesized effects and a battle loop. Nothing is loaded from a file.
// The context stays suspended until the first tap or key, which is what
// iPhone Safari requires before it will make sound.

let ctx = null;
let master = null;
let musicGain = null;
let noiseBuf = null;
let unlocked = false;
let muted = false;
let desired = false;
let musicOn = false;
let musicTimer = null;
const gate = Object.create(null);

const BASS = [110, 130.81, 146.83, 130.81, 110, 98, 110, 146.83];
const LEAD = [440, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392];

function ac() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.0001;
  musicGain.connect(master);
  const frames = Math.floor(ctx.sampleRate * 0.4);
  noiseBuf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function refreshMusic() {
  if (!unlocked || !ctx) return;
  if (desired && !muted) startScheduler();
  else stopScheduler();
}

export function unlockAudio() {
  const c = ac();
  if (!c) return;
  unlocked = true;
  if (c.state !== "running") c.resume().catch(() => {});
  try {
    const buf = c.createBuffer(1, 1, c.sampleRate);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(master);
    src.start();
  } catch (err) {
    /* a failed silent buffer must not break the tap */
  }
  refreshMusic();
}

export function setMuted(next) {
  muted = !!next;
  if (master && ctx) {
    try {
      master.gain.setTargetAtTime(muted ? 0.0001 : 0.9, ctx.currentTime, 0.02);
    } catch (err) {
      master.gain.value = muted ? 0 : 0.9;
    }
  }
  refreshMusic();
}

export function isMuted() {
  return muted;
}

export function setMusicActive(on) {
  desired = !!on;
  refreshMusic();
}

export function audioDebug() {
  return {
    unlocked,
    muted,
    music: musicOn && !!musicTimer,
    desired,
    ctx: ctx ? ctx.state : "none",
  };
}

function ready() {
  return unlocked && ctx && master && !muted;
}

function allow(name, gap) {
  if (!ready()) return 0;
  const t = ctx.currentTime;
  if (t - (gate[name] || 0) < gap) return 0;
  gate[name] = t;
  return t;
}

function tone(time, freq, freq2, dur, type, gain, dest) {
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(40, freq), time);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq2), time + dur);
    g.gain.setValueAtTime(Math.max(0.0001, gain), time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.03, dur));
    o.connect(g);
    g.connect(dest || master);
    o.start(time);
    o.stop(time + dur + 0.04);
  } catch (err) {
    /* keep a bad note from surfacing as a console error */
  }
}

function noise(time, dur, freq, q, gain, dest) {
  try {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(Math.max(60, freq), time);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gain), time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest || master);
    src.start(time);
    src.stop(time + dur + 0.02);
  } catch (err) {
    /* ignore */
  }
}

function startScheduler() {
  if (!ctx || !musicGain) return;
  if (musicTimer) return;
  musicOn = true;
  try {
    musicGain.gain.setTargetAtTime(0.42, ctx.currentTime, 0.05);
  } catch (err) {
    musicGain.gain.value = 0.42;
  }
  const loop = () => {
    if (!musicOn || !ctx) return;
    const t0 = ctx.currentTime + 0.04;
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * 0.214;
      tone(t, BASS[i], BASS[i], 0.18, "square", 0.07, musicGain);
      if (i % 2 === 0) tone(t, LEAD[i], LEAD[i] * 1.01, 0.16, "triangle", 0.05, musicGain);
      else noise(t, 0.04, 6000, 0.6, 0.025, musicGain);
    }
    musicTimer = setTimeout(loop, 1710);
  };
  loop();
}

function stopScheduler() {
  musicOn = false;
  if (musicTimer) {
    clearTimeout(musicTimer);
    musicTimer = null;
  }
  if (musicGain && ctx) {
    try {
      musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
    } catch (err) {
      musicGain.gain.value = 0.0001;
    }
  }
}

let xpChain = 0;
let xpAt = 0;

export const sfx = {
  slash() {
    const t = allow("slash", 0.05);
    if (!t) return;
    noise(t, 0.08, 1600, 0.55, 0.16);
    tone(t, 480, 140, 0.12, "sawtooth", 0.055);
  },
  zap() {
    const t = allow("zap", 0.04);
    if (!t) return;
    tone(t, 880, 1760, 0.07, "square", 0.045);
    tone(t, 1320, 660, 0.09, "sine", 0.03);
  },
  toss() {
    const t = allow("toss", 0.035);
    if (!t) return;
    noise(t, 0.05, 2400, 0.8, 0.1);
    tone(t, 740, 420, 0.06, "triangle", 0.04);
  },
  whoosh() {
    const t = allow("whoosh", 0.06);
    if (!t) return;
    noise(t, 0.16, 700, 0.4, 0.1);
    tone(t, 280, 90, 0.16, "sine", 0.04);
  },
  spin() {
    const t = allow("spin", 0.07);
    if (!t) return;
    tone(t, 520, 760, 0.08, "triangle", 0.04);
    tone(t + 0.06, 640, 420, 0.08, "sine", 0.03);
  },
  blast() {
    const t = allow("blast", 0.08);
    if (!t) return;
    noise(t, 0.18, 280, 0.5, 0.16);
    tone(t, 180, 70, 0.2, "sawtooth", 0.05);
  },
  crack() {
    const t = allow("crack", 0.07);
    if (!t) return;
    noise(t, 0.12, 3200, 0.7, 0.16);
    tone(t, 1400, 180, 0.14, "square", 0.04);
  },
  pulse() {
    const t = allow("pulse", 0.12);
    if (!t) return;
    tone(t, 220, 90, 0.22, "sine", 0.07);
    noise(t, 0.12, 400, 0.4, 0.06);
  },
  hit() {
    const t = allow("hit", 0.03);
    if (!t) return;
    noise(t, 0.04, 1900, 0.85, 0.11);
    tone(t, 260, 90, 0.05, "square", 0.035);
  },
  death() {
    const t = allow("death", 0.04);
    if (!t) return;
    noise(t, 0.07, 1400, 0.6, 0.1);
    tone(t, 660, 220, 0.09, "triangle", 0.045);
  },
  xp() {
    if (!ready()) return;
    const now = performance.now();
    if (now - xpAt > 420) xpChain = 0;
    xpAt = now;
    xpChain = Math.min(14, xpChain + 1);
    const f = 560 + xpChain * 46;
    tone(ctx.currentTime, f, f * 1.18, 0.07, "square", 0.05);
  },
  level() {
    const t = allow("level", 0.05);
    if (!t) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(t + i * 0.08, f, f, 0.16, "sine", 0.07));
  },
  evolve() {
    const t = allow("evolve", 0.05);
    if (!t) return;
    [392, 523.25, 659.25, 784, 1046.5].forEach((f, i) => {
      tone(t + i * 0.09, f, f * 1.02, 0.2, "triangle", 0.07);
      tone(t + i * 0.09, f * 0.5, f * 0.5, 0.2, "square", 0.03);
    });
  },
  chest() {
    const t = allow("chest", 0.05);
    if (!t) return;
    tone(t, 330, 440, 0.12, "square", 0.05);
    tone(t + 0.1, 523, 784, 0.18, "triangle", 0.07);
    noise(t, 0.08, 1800, 0.5, 0.06);
  },
  ui() {
    const t = allow("ui", 0.03);
    if (!t) return;
    tone(t, 620, 740, 0.05, "sine", 0.04);
  },
  hurt() {
    const t = allow("hurt", 0.08);
    if (!t) return;
    tone(t, 160, 55, 0.18, "triangle", 0.09);
    noise(t, 0.1, 220, 0.5, 0.1);
  },
  milestone() {
    const t = allow("milestone", 0.05);
    if (!t) return;
    noise(t, 0.3, 180, 0.4, 0.16);
    tone(t, 98, 70, 0.4, "sine", 0.1);
  },
  victory() {
    const t = allow("victory", 0.05);
    if (!t) return;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(t + i * 0.1, f, f, 0.22, "sine", 0.07));
  },
  defeat() {
    const t = allow("defeat", 0.05);
    if (!t) return;
    [311, 247, 196, 146].forEach((f, i) => tone(t + i * 0.13, f, f * 0.9, 0.22, "triangle", 0.07));
  },
};
