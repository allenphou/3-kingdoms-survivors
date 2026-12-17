import { ENEMIES, MEND, UPGRADES, WEAPONS, formatTime, xpNeeded } from "./content.js";
import { CHIBI_ENEMIES, FANS, TRIVIA, stageMeta } from "./roster.js";
import { sfx } from "./audio.js";

const TAU = Math.PI * 2;
const WORLD = 3400;
const TSCALE = 0.5;
const SAVE_KEY = "three-kingdoms-survivor-save-v1";
const BOSS_AT = 150;
const HOLD_AT = 300;
const STEP = 1 / 60;

const FONT = '"PingFang SC","Hiragino Sans GB","WenQuanYi Micro Hei","Noto Sans CJK SC","Microsoft YaHei",sans-serif';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePool(n, factory) {
  const list = [];
  for (let i = 0; i < n; i++) list.push(factory());
  return list;
}

function acquire(pool, factory) {
  for (let i = 0; i < pool.length; i++) if (!pool[i].alive) return pool[i];
  const item = factory();
  pool.push(item);
  return item;
}

function blankEnemy() {
  return { alive: false };
}
function blankOrb() {
  return { alive: false };
}
function blankSlash() {
  return { alive: false };
}
function blankFlame() {
  return { alive: false };
}
function blankShot() {
  return { alive: false };
}
function blankBit() {
  return { alive: false };
}
function blankText() {
  return { alive: false };
}

export function createGame(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const player = {
    x: WORLD * 0.5,
    y: WORLD * 0.46,
    r: 15,
    hp: 100,
    maxHp: 100,
    face: -Math.PI / 2,
    aim: -Math.PI / 2,
    atk: 0.35,
    swing: 0,
    iframe: 0,
  };

  const input = { kx: 0, ky: 0, tx: 0, ty: 0, touch: false };
  const stats = { might: 0, haste: 0, speed: 0, pickup: 0, vitality: 0, guard: 0 };

  const enemies = makePool(80, blankEnemy);
  const orbs = makePool(100, blankOrb);
  const slashes = makePool(16, blankSlash);
  const flames = makePool(64, blankFlame);
  const shots = makePool(28, blankShot);
  const bits = makePool(140, blankBit);
  const texts = makePool(28, blankText);
  const pending = [];

  const state = {
    mode: "title",
    hero: "guan-yu",
    stage: "baima",
    time: 0,
    idle: 0,
    level: 1,
    xp: 0,
    kills: 0,
    weapon: 1,
    damageDealt: 0,
    slashCount: 0,
    flameCount: 0,
    gustCount: 0,
    lastArc: WEAPONS[1].arc,
    bossSpawned: false,
    bossDead: false,
    boss: null,
    winQueued: null,
    victoryKind: null,
    choices: [],
    muted: false,
    best: loadSave(),
    lastHitEn: "",
    lastHitZh: "",
    shake: 0,
    xpChain: 0,
    xpChainT: 0,
    toastsAt: { sixty: false, heavy: false },
    scrollCd: 0,
    asked: [],
    question: null,
    scrollGraded: false,
    scrollCorrect: false,
    scrollPick: -1,
    scrollReward: "",
    frame: 0,
    fps: 0,
  };

  let camX = 0;
  let camY = 0;
  let viewW = 390;
  let viewH = 700;
  let dpr = 1;
  let markSerial = 1;
  let onFrame = () => {};
  let onEvent = () => {};
  let terrain = null;
  let raf = 0;
  let lastTs = 0;
  let acc = 0;
  let fpsCount = 0;
  let fpsStamp = 0;

  function loadSave() {
    const empty = { bestTime: 0, bestKills: 0, bestLevel: 0, muted: false };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return empty;
      const data = JSON.parse(raw);
      return {
        bestTime: Number(data.bestTime) || 0,
        bestKills: Number(data.bestKills) || 0,
        bestLevel: Number(data.bestLevel) || 0,
        muted: !!data.muted,
      };
    } catch {
      return empty;
    }
  }

  function persist() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          bestTime: state.best.bestTime,
          bestKills: state.best.bestKills,
          bestLevel: state.best.bestLevel,
          muted: state.muted,
        })
      );
    } catch {
      /* private mode or a full disk should not crash the run */
    }
  }

  function saveBest() {
    state.best.bestTime = Math.max(state.best.bestTime, state.time);
    state.best.bestKills = Math.max(state.best.bestKills, state.kills);
    state.best.bestLevel = Math.max(state.best.bestLevel, state.level);
    persist();
  }

  function weapons() {
    return state.hero === "zhuge" ? FANS : WEAPONS;
  }

  function foeTable() {
    return state.stage === "chibi" ? CHIBI_ENEMIES : ENEMIES;
  }

  function meta() {
    return stageMeta(state.stage);
  }

  function derived() {
    const w = weapons()[state.weapon];
    return {
      interval: w.interval * Math.pow(0.93, stats.haste),
      damageMul: 1 + 0.12 * stats.might,
      speed: 172 * (1 + 0.1 * stats.speed),
      pickup: 150 + 38 * stats.pickup,
      maxHp: 100 + 22 * stats.vitality,
      guard: Math.max(0.5, 1 - 0.1 * stats.guard),
      weapon: w,
    };
  }

  function emit(type) {
    onEvent(type);
  }

  function resetPools() {
    for (const list of [enemies, orbs, slashes, flames, shots, bits, texts]) {
      for (const item of list) item.alive = false;
    }
    pending.length = 0;
  }

  function resetRun() {
    resetPools();
    player.x = WORLD * 0.5;
    player.y = WORLD * 0.47;
    player.hp = 100;
    player.maxHp = 100;
    player.face = -Math.PI / 2;
    player.aim = -Math.PI / 2;
    player.atk = 0.28;
    player.swing = 0;
    player.iframe = 0;
    stats.might = 0;
    stats.haste = 0;
    stats.speed = 0;
    stats.pickup = 0;
    stats.vitality = 0;
    stats.guard = 0;
    state.time = 0;
    state.level = 1;
    state.xp = 0;
    state.kills = 0;
    state.weapon = 1;
    state.damageDealt = 0;
    state.slashCount = 0;
    state.flameCount = 0;
    state.gustCount = 0;
    state.lastArc = weapons()[1].arc;
    state.bossSpawned = false;
    state.bossDead = false;
    state.boss = null;
    state.winQueued = null;
    state.victoryKind = null;
    state.choices = [];
    state.lastHitEn = "";
    state.lastHitZh = "";
    state.shake = 0;
    state.xpChain = 0;
    state.xpChainT = 0;
    state.toastsAt.sixty = false;
    state.toastsAt.heavy = false;
    state.scrollCd = 0;
    state.asked = [];
    state.question = null;
    state.scrollGraded = false;
    state.scrollCorrect = false;
    state.scrollPick = -1;
    state.scrollReward = "";
    input.kx = 0;
    input.ky = 0;
    input.tx = 0;
    input.ty = 0;
    input.touch = false;
    camX = player.x - viewW / 2;
    camY = player.y - viewH / 2;
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const b = acquire(bits, blankBit);
      const a = rand(0, TAU);
      const s = rand(speed * 0.3, speed);
      b.alive = true;
      b.x = x;
      b.y = y;
      b.vx = Math.cos(a) * s;
      b.vy = Math.sin(a) * s;
      b.life = b.max = rand(0.18, 0.42);
      b.color = color;
      b.size = rand(1.5, 3.4);
    }
  }

  function floatText(x, y, text, color) {
    const t = acquire(texts, blankText);
    t.alive = true;
    t.x = x;
    t.y = y;
    t.vy = -38;
    t.life = t.max = 0.55;
    t.text = text;
    t.color = color;
  }

  function spawnEnemy(kind, x, y) {
    let alive = 0;
    for (const e of enemies) if (e.alive) alive++;
    if (alive >= 70 && kind !== "boss") return null;
    const def = foeTable()[kind];
    const e = acquire(enemies, blankEnemy);
    const scale = kind === "boss" ? 1 : 1 + state.time / 140;
    e.alive = true;
    e.kind = kind;
    e.look = def.look || kind;
    e.elite = !!def.elite;
    e.entry = def.entry;
    e.en = def.en;
    e.zh = def.zh;
    e.shotEvery = def.shot || 0;
    e.shotRange = def.shotRange || 210;
    e.x = x;
    e.y = y;
    e.maxHp = Math.round(def.hp * (kind === "boss" ? 1 : scale));
    e.hp = e.maxHp;
    e.r = def.r;
    e.speed = def.speed * (kind === "boss" ? 1 : 1 + Math.min(0.35, state.time / 400));
    e.dmg = def.dmg;
    e.xp = def.xp;
    e.touchCd = 0.2;
    e.shotCd = 0.8;
    e.flash = 0;
    e.hitBy = 0;
    e.flameBy = 0;
    e.charge = 0;
    e.tele = kind === "boss" ? 1.7 : 0;
    e.armor = def.armor || 1;
    if (kind === "boss") state.boss = e;
    return e;
  }

  function spawnRing() {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      spawnEnemy("foot", player.x + Math.cos(a) * 118, player.y + Math.sin(a) * 118);
    }
  }

  function spawnPos() {
    const margin = 46;
    const side = (Math.random() * 4) | 0;
    let x = camX + rand(0, viewW);
    let y = camY + rand(0, viewH);
    if (side === 0) x = camX - margin;
    if (side === 1) x = camX + viewW + margin;
    if (side === 2) y = camY - margin;
    if (side === 3) y = camY + viewH + margin;
    return {
      x: clamp(x, 48, WORLD - 48),
      y: clamp(y, 48, WORLD - 48),
    };
  }

  function pickKind() {
    const t = state.time;
    const bag = ["foot", "foot", "foot", "foot"];
    if (t > 16) bag.push("skim", "skim");
    if (t > 34) bag.push("skim");
    if (t > 48) bag.push("halb");
    if (t > 90) bag.push("halb", "foot");
    return bag[(Math.random() * bag.length) | 0];
  }

  function hasScroll() {
    for (const o of orbs) if (o.alive && o.kind === "scroll") return true;
    return false;
  }

  function spawnOrb(x, y, value, kind) {
    const scroll = kind === "scroll";
    let alive = 0;
    for (const o of orbs) if (o.alive) alive++;
    if (alive > 90 && !scroll) {
      addXp(value);
      return;
    }
    const o = acquire(orbs, blankOrb);
    o.alive = true;
    o.kind = scroll ? "scroll" : "xp";
    o.x = x + rand(-6, 6);
    o.y = y + rand(-6, 6);
    o.vx = rand(-30, 30);
    o.vy = rand(-50, -10);
    o.value = value;
    o.pull = 0;
    o.magnet = false;
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    state.kills += 1;
    burst(e.x, e.y, e.kind === "boss" ? "#c5332a" : "#1a120c", e.kind === "boss" ? 22 : 7, 90);
    const gems = e.kind === "boss" ? 8 : e.xp > 1 ? 2 : 1;
    const each = Math.max(1, Math.round(e.xp / gems));
    for (let i = 0; i < gems; i++) spawnOrb(e.x, e.y, each);
    if (e.elite && state.scrollCd <= 0 && !hasScroll() && state.mode === "playing") {
      spawnOrb(e.x, e.y, 0, "scroll");
      floatText(e.x, e.y - e.r - 8, "史卷", "#8d5a12");
    }
    if (e.kind === "boss") {
      state.bossDead = true;
      state.winQueued = meta().id === "chibi" ? "zhangyun" : "yanliang";
      addXp(Math.max(12, e.xp));
      if (state.mode === "playing") beginVictory(state.winQueued);
    }
  }

  function hurt(amount, src) {
    if (state.mode !== "playing") return;
    if (player.iframe > 0) return;
    const d = derived();
    const dealt = Math.max(1, Math.round(amount * d.guard));
    player.hp -= dealt;
    player.iframe = 0.62;
    state.shake = Math.min(7, state.shake + (src && src.kind === "boss" ? 5 : 3));
    if (src) {
      state.lastHitEn = src.en || "the vanguard";
      state.lastHitZh = src.zh || "袁军";
    }
    sfx.hurt();
    burst(player.x, player.y, "#c5332a", 6, 70);
    floatText(player.x, player.y - 20, `-${dealt}`, "#8d1e18");
    if (player.hp <= 0) {
      player.hp = 0;
      beginDefeat();
    }
  }

  function addXp(n) {
    state.xp += n;
    const need = xpNeeded(state.level);
    if (state.xp >= need && state.mode === "playing") {
      state.xp -= need;
      state.level += 1;
      state.mode = "levelup";
      state.choices = rollChoices();
      input.touch = false;
      sfx.level();
      emit("levelup");
    }
  }

  function rollChoices() {
    const pool = [];
    if (state.weapon < 6) pool.push({ kind: "weapon", id: "weapon", weight: 5 });
    for (const up of UPGRADES) {
      if (stats[up.id] < up.max) pool.push({ kind: "stat", id: up.id, weight: up.weight, def: up });
    }
    pool.push({ kind: "mend", id: "mend", weight: 1.2, def: MEND });
    const picks = [];
    const bag = pool.slice();
    while (picks.length < 3 && bag.length) {
      let total = 0;
      for (const item of bag) total += item.weight;
      let r = Math.random() * total;
      let index = bag.length - 1;
      for (let i = 0; i < bag.length; i++) {
        r -= bag[i].weight;
        if (r <= 0) {
          index = i;
          break;
        }
      }
      picks.push(describeChoice(bag.splice(index, 1)[0]));
    }
    return picks;
  }

  function describeChoice(item) {
    if (item.kind === "weapon") {
      const next = weapons()[state.weapon + 1];
      return {
        kind: "weapon",
        id: "weapon",
        seal: next.seal,
        en: next.en,
        zh: next.zh,
        py: next.py,
        entry: next.entry || (state.hero === "zhuge" ? "feather-fan" : "weapon"),
        blurbEn: next.blurbEn,
        blurbZh: next.blurbZh,
        rank: `${state.weapon + 1}/6`,
        tagEn: next.tagEn || "Blade",
        tagZh: next.tagZh || "青龙偃月刀",
      };
    }
    const def = item.def;
    const rank = item.kind === "stat" ? `${stats[def.id] + 1}/${def.max}` : "—";
    let entry = def.entry;
    if (state.hero === "zhuge") {
      if (def.id === "might" || def.id === "speed" || def.id === "vitality") entry = "zhuge-liang";
      if (def.id === "haste" || def.id === "mend") entry = "chibi";
      if (def.id === "pickup") entry = "feather-fan";
      if (def.id === "guard") entry = "chain-guard";
    }
    return {
      kind: item.kind,
      id: def.id,
      seal: def.seal,
      en: def.en,
      zh: def.zh,
      py: def.py,
      entry,
      blurbEn: def.blurbEn,
      blurbZh: def.blurbZh,
      rank,
      tagEn: item.kind === "mend" ? "Recover" : "Passive",
      tagZh: item.kind === "mend" ? "回复" : "被动",
    };
  }

  function applyChoice(choice) {
    const d = derived();
    if (choice.kind === "weapon") {
      state.weapon = Math.min(6, state.weapon + 1);
      return;
    }
    if (choice.kind === "mend") {
      player.hp = Math.min(d.maxHp, player.hp + d.maxHp * 0.35);
      return;
    }
    stats[choice.id] += 1;
    const after = derived();
    player.maxHp = after.maxHp;
    if (choice.id === "vitality") player.hp = Math.min(after.maxHp, player.hp + 22);
    else player.hp = Math.min(player.hp, after.maxHp);
  }

  function choose(index) {
    if (state.mode !== "levelup") return;
    const choice = state.choices[index];
    if (!choice) return;
    applyChoice(choice);
    state.mode = "playing";
    addXp(0);
    if (state.mode === "playing" && state.winQueued) beginVictory(state.winQueued);
    if (state.mode === "playing") emit("resume");
  }

  function fire(origin) {
    const w = weapons()[state.weapon];
    if (state.hero === "zhuge") {
      fireFan(w);
      return;
    }
    const s = acquire(slashes, blankSlash);
    s.alive = true;
    s.x = player.x;
    s.y = player.y;
    s.ang = player.aim;
    s.arc = w.arc;
    s.r = w.radius;
    s.life = s.max = w.whirl ? 0.24 : 0.18;
    s.damage = w.damage;
    s.follow = !!w.whirl;
    s.color = w.color;
    s.inner = w.inner;
    s.width = w.width;
    s.trail = !!w.trail;
    s.mark = ++markSerial;
    state.slashCount += 1;
    state.lastArc = w.arc;
    player.swing = 0.2;
    sfx.swing();
    if (origin && w.flame) spawnFlame(w);
    if (origin && w.waves > 1) pending.push({ t: 0.12 });
  }

  function primeFlame(f) {
    f.alive = true;
    f.style = "flame";
    f.chain = 0;
    f.ember = -1;
    f.gale = false;
    f.linked = false;
    return f;
  }

  function spawnFlame(w) {
    const f = primeFlame(acquire(flames, blankFlame));
    f.x = player.x + Math.cos(player.aim) * 28;
    f.y = player.y + Math.sin(player.aim) * 28;
    f.ang = player.aim;
    f.speed = 340;
    f.life = 0.72;
    f.r = 16;
    f.damage = w.flameDamage || 16;
    f.mark = ++markSerial;
    state.flameCount += 1;
  }

  function spawnGust(ang, w, child, ox, oy) {
    const f = primeFlame(acquire(flames, blankFlame));
    const originX = ox == null ? player.x : ox;
    const originY = oy == null ? player.y : oy;
    f.style = "gust";
    f.x = originX + Math.cos(ang) * (child ? 36 : 22);
    f.y = originY + Math.sin(ang) * (child ? 36 : 22);
    f.ang = ang;
    f.speed = w.speed || 280;
    f.life = child ? 0.42 : w.life || 0.72;
    f.r = child ? Math.max(12, (w.radius || 14) * 0.75) : w.radius || 14;
    f.damage = child ? w.damage * 0.7 : w.damage;
    f.mark = ++markSerial;
    f.chain = !child && w.chain ? 1 : 0;
    f.ember = !child && w.ember ? 0.02 : -1;
    f.gale = !!(w.gale && !child);
    state.flameCount += 1;
  }

  function spawnEmber(x, y, dmg) {
    const f = primeFlame(acquire(flames, blankFlame));
    f.style = "ember";
    f.x = x;
    f.y = y;
    f.ang = 0;
    f.speed = 0;
    f.life = 0.42;
    f.r = 13;
    f.damage = dmg;
    f.mark = ++markSerial;
  }

  function fireFan(w) {
    const n = w.volley || 1;
    const spread = w.spread || 0;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      spawnGust(player.aim + t * spread, w, false);
    }
    state.gustCount += 1;
    state.lastArc = spread || w.radius;
    player.swing = 0.2;
    sfx.gust();
  }

  function nearestOther(from, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const e of enemies) {
      if (!e.alive || e === from) continue;
      const dx = e.x - from.x;
      const dy = e.y - from.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = e;
      }
    }
    return best;
  }

  function damageEnemy(e, amount, ang) {
    const dmg = Math.max(1, Math.round(amount * derived().damageMul * (e.armor || 1)));
    e.hp -= dmg;
    e.flash = 0.08;
    state.damageDealt += dmg;
    const kb = (e.kind === "halb" ? 8 : e.kind === "boss" ? 4 : 16);
    e.x += Math.cos(ang) * kb;
    e.y += Math.sin(ang) * kb;
    sfx.hit();
    burst(e.x, e.y, "#c5332a", 3, 50);
    if (e.hp <= 0) killEnemy(e);
    else if (e.kind === "boss" || dmg >= 18) floatText(e.x, e.y - e.r, String(dmg), "#6e1d16");
  }

  function nearest(maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = e;
      }
    }
    return best;
  }

  function updatePlaying(dt) {
    state.time += dt;
    state.xpChainT -= dt;
    if (state.xpChainT <= 0) state.xpChain = 0;

    if (state.scrollCd > 0) state.scrollCd -= dt;

    const stage = meta();
    if (!state.toastsAt.heavy && state.time >= 48) {
      state.toastsAt.heavy = true;
      state.notice = stage.toastHeavy;
      emit("toast");
    }
    if (!state.toastsAt.sixty && state.time >= 60) {
      state.toastsAt.sixty = true;
      state.notice = stage.toastThick;
      emit("toast");
    }

    if (!state.bossSpawned && state.time >= BOSS_AT) {
      openMilestone();
      return;
    }
    if (state.time >= HOLD_AT && !state.bossDead && !state.winQueued) {
      state.winQueued = "hold";
      if (state.mode === "playing") beginVictory("hold");
      return;
    }

    const d = derived();
    let mx = input.kx;
    let my = input.ky;
    if (input.touch) {
      mx = input.tx;
      my = input.ty;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    player.x = clamp(player.x + mx * d.speed * dt, 36, WORLD - 36);
    player.y = clamp(player.y + my * d.speed * dt, 36, WORLD - 36);
    if (mag > 0.2) player.face = Math.atan2(my, mx);
    const target = nearest(480);
    player.aim = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.face;

    if (player.swing > 0) player.swing -= dt;
    if (player.iframe > 0) player.iframe -= dt;
    player.atk -= dt;
    if (player.atk <= 0) {
      fire(true);
      player.atk = d.interval;
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i].t -= dt;
      if (pending[i].t <= 0) {
        pending.splice(i, 1);
        fire(false);
      }
    }

    updateEnemies(dt, d);
    updateShots(dt);
    updateSlashes(dt);
    updateFlames(dt);
    updateOrbs(dt, d);
    updateBits(dt);
    updateTexts(dt);
    separate();
    spawnWave(dt);
    state.shake = Math.max(0, state.shake - dt * 8);
    if (player.hp <= 0 && state.mode === "playing") beginDefeat();
  }

  function updateEnemies(dt, d) {
    for (const e of enemies) {
      if (!e.alive) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.touchCd -= dt;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      let tx = player.x;
      let ty = player.y;
      let spd = e.speed;
      if (e.shotEvery) {
        if (dist < 92) {
          const side = Math.atan2(dy, dx) + Math.PI / 2;
          tx = player.x + Math.cos(side) * 110;
          ty = player.y + Math.sin(side) * 110;
        }
        e.shotCd -= dt;
        if (e.shotCd <= 0 && dist < e.shotRange + 20 && dist > 48) {
          e.shotCd = e.shotEvery;
          const shot = acquire(shots, blankShot);
          shot.alive = true;
          shot.x = e.x;
          shot.y = e.y;
          shot.ang = Math.atan2(dy, dx);
          shot.speed = 230;
          shot.life = 1.3;
          shot.r = 4;
          shot.dmg = 4;
          shot.en = e.en;
          shot.zh = e.zh;
          shot.kind = e.kind;
          shot.fire = e.look === "archer";
        }
      }
      if (e.kind === "boss") {
        e.tele -= dt;
        e.charge -= dt;
        if (e.tele <= 0 && e.charge <= 0) e.tele = 0.01;
        if (e.tele > 0 && e.tele < 0.02) {
          e.charge = 0.42;
          e.tele = 2.8;
        }
        if (e.charge > 0) spd *= 2.35;
      }
      e.x += (Math.cos(Math.atan2(ty - e.y, tx - e.x)) * spd * dt);
      e.y += (Math.sin(Math.atan2(ty - e.y, tx - e.x)) * spd * dt);
      e.x = clamp(e.x, 30, WORLD - 30);
      e.y = clamp(e.y, 30, WORLD - 30);
      if (dist < e.r + player.r + 2 && e.touchCd <= 0) {
        e.touchCd = e.kind === "boss" ? 0.55 : 0.8;
        hurt(e.dmg, e);
        if (state.mode !== "playing") return;
      }
    }
  }

  function updateShots(dt) {
    for (const s of shots) {
      if (!s.alive) continue;
      s.x += Math.cos(s.ang) * s.speed * dt;
      s.y += Math.sin(s.ang) * s.speed * dt;
      s.life -= dt;
      const dx = s.x - player.x;
      const dy = s.y - player.y;
      if (dx * dx + dy * dy < (s.r + player.r) * (s.r + player.r)) {
        s.alive = false;
        hurt(s.dmg, s);
        continue;
      }
      if (s.life <= 0 || s.x < 0 || s.y < 0 || s.x > WORLD || s.y > WORLD) s.alive = false;
    }
  }

  function updateSlashes(dt) {
    const dmgMul = 1;
    for (const s of slashes) {
      if (!s.alive) continue;
      if (s.follow) {
        s.x = player.x;
        s.y = player.y;
      }
      s.life -= dt;
      if (s.life <= 0) {
        s.alive = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.alive || e.hitBy === s.mark) continue;
        const dx = e.x - s.x;
        const dy = e.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > s.r + e.r) continue;
        if (s.arc < TAU - 0.05) {
          let diff = Math.atan2(dy, dx) - s.ang;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          if (Math.abs(diff) > s.arc * 0.5 + 0.2) continue;
        }
        e.hitBy = s.mark;
        damageEnemy(e, s.damage * dmgMul, Math.atan2(dy, dx));
      }
    }
  }

  function updateFlames(dt) {
    for (const f of flames) {
      if (!f.alive) continue;
      if (f.style !== "ember") {
        f.x += Math.cos(f.ang) * f.speed * dt;
        f.y += Math.sin(f.ang) * f.speed * dt;
      }
      if (typeof f.ember === "number" && f.ember > -0.5) {
        f.ember -= dt;
        if (f.ember <= 0) {
          f.ember = 0.12;
          spawnEmber(f.x, f.y, f.damage * 0.4);
        }
      }
      f.life -= dt;
      if (f.life <= 0) {
        f.alive = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.alive || e.flameBy === f.mark) continue;
        const dx = e.x - f.x;
        const dy = e.y - f.y;
        if (dx * dx + dy * dy > (f.r + e.r) * (f.r + e.r)) continue;
        e.flameBy = f.mark;
        damageEnemy(e, f.damage, f.ang || Math.atan2(dy, dx));
        burst(f.x, f.y, f.style === "gust" ? (f.gale ? "#c5332a" : "#d7efe4") : "#f0d48a", 2, 40);
        if (f.chain && !f.linked) {
          f.linked = true;
          const next = nearestOther(e, 220);
          if (next) {
            const ang = Math.atan2(next.y - e.y, next.x - e.x);
            spawnGust(ang, { damage: f.damage, radius: f.r, speed: f.speed, life: 0.42 }, true, e.x, e.y);
          }
        }
      }
    }
  }

  function updateOrbs(dt, d) {
    for (const o of orbs) {
      if (!o.alive) continue;
      const dx = player.x - o.x;
      const dy = player.y - o.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (o.kind === "scroll") {
        if (state.mode !== "playing") continue;
        if (dist < d.pickup) o.magnet = true;
        if (o.magnet) {
          o.pull = Math.min(760, o.pull + 1400 * dt);
          o.x += (dx / dist) * o.pull * dt;
          o.y += (dy / dist) * o.pull * dt;
        } else {
          o.vx *= 0.9;
          o.vy *= 0.9;
          o.x += o.vx * dt;
          o.y += o.vy * dt;
        }
        if (dist < player.r + 16) {
          o.alive = false;
          openScroll();
          return;
        }
        continue;
      }
      o.vx *= 0.9;
      o.vy *= 0.9;
      if (dist < d.pickup) o.magnet = true;
      if (o.magnet) {
        o.pull = Math.min(760, o.pull + 1400 * dt);
        o.x += (dx / dist) * o.pull * dt;
        o.y += (dy / dist) * o.pull * dt;
      } else {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
      }
      if (dist < player.r + 10) {
        o.alive = false;
        state.xpChain += 1;
        state.xpChainT = 1.15;
        sfx.xp(state.xpChain);
        addXp(o.value);
        if (state.mode !== "playing") return;
      }
    }
  }

  function updateBits(dt) {
    for (const b of bits) {
      if (!b.alive) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.96;
      b.vy *= 0.96;
      if (b.life <= 0) b.alive = false;
    }
  }

  function updateTexts(dt) {
    for (const t of texts) {
      if (!t.alive) continue;
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) t.alive = false;
    }
  }

  function separate() {
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 <= 0 || d2 >= min * min) continue;
        const dist = Math.sqrt(d2);
        const push = (min - dist) * 0.5;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }

  let spawnAcc = 0;
  function spawnWave(dt) {
    const rate = Math.min(2.15, 0.22 + state.time * 0.012) * (state.boss && state.boss.alive ? 0.72 : 1);
    spawnAcc += dt * rate;
    let guard = 0;
    while (spawnAcc >= 1 && guard < 3) {
      spawnAcc -= 1;
      guard++;
      const p = spawnPos();
      spawnEnemy(pickKind(), p.x, p.y);
    }
  }

  function openMilestone() {
    const ang = player.aim;
    const dist = Math.max(viewW, viewH) * 0.42 + 70;
    const x = clamp(player.x + Math.cos(ang) * dist, 80, WORLD - 80);
    const y = clamp(player.y + Math.sin(ang) * dist, 80, WORLD - 80);
    spawnEnemy("boss", x, y);
    state.bossSpawned = true;
    state.mode = "milestone";
    sfx.milestone();
    emit("milestone");
  }

  function beginVictory(kind) {
    if (state.mode === "victory" || state.mode === "gameover") return;
    state.victoryKind = kind;
    state.winQueued = null;
    state.mode = "victory";
    input.touch = false;
    sfx.victory();
    saveBest();
    emit("victory");
  }

  function beginDefeat() {
    if (state.mode === "gameover" || state.mode === "victory") return;
    state.mode = "gameover";
    input.touch = false;
    sfx.defeat();
    saveBest();
    emit("gameover");
  }

  function objective() {
    const stage = meta();
    if (state.bossDead) return { en: stage.doneEn, zh: stage.doneZh };
    if (!state.bossSpawned) {
      const left = Math.max(0, BOSS_AT - state.time);
      return { en: `${stage.objectiveWait} ${formatTime(left)}`, zh: `${stage.bossZh} ${formatTime(left)}` };
    }
    return { en: stage.objectiveFightEn, zh: stage.objectiveFightZh };
  }

  function nextQuestion() {
    const unused = TRIVIA.filter((q) => !state.asked.includes(q.id));
    const bag = unused.length ? unused : TRIVIA;
    const q = bag[(Math.random() * bag.length) | 0];
    if (!state.asked.includes(q.id)) state.asked.push(q.id);
    return q;
  }

  function openScroll() {
    if (state.mode !== "playing") return;
    state.question = nextQuestion();
    state.scrollGraded = false;
    state.scrollCorrect = false;
    state.scrollPick = -1;
    state.scrollReward = "";
    state.mode = "scroll";
    input.touch = false;
    sfx.gust();
    emit("scroll");
  }

  function gradeScroll(index) {
    if (state.mode !== "scroll" || state.scrollGraded) return;
    const q = state.question;
    if (!q) return;
    state.scrollGraded = true;
    state.scrollPick = index;
    state.scrollCorrect = index === q.answer;
    const d = derived();
    if (state.scrollCorrect) {
      if (state.weapon < 6) {
        state.weapon += 1;
        state.scrollReward = "rank";
      } else if (stats.might < 5) {
        stats.might += 1;
        player.hp = Math.min(d.maxHp, player.hp + d.maxHp * 0.4);
        state.scrollReward = "might";
      } else {
        player.hp = Math.min(d.maxHp, player.hp + d.maxHp * 0.4);
        state.scrollReward = "heal";
      }
      sfx.level();
    } else {
      const heal = Math.max(8, Math.round(d.maxHp * 0.18));
      player.hp = Math.min(d.maxHp, player.hp + heal);
      state.xp += 2;
      state.scrollReward = "consolation";
      sfx.xp(1);
    }
    emit("scroll");
  }

  function closeScroll() {
    if (state.mode !== "scroll") return;
    state.scrollCd = 22;
    state.question = null;
    state.scrollGraded = false;
    state.mode = "playing";
    addXp(0);
    if (state.mode === "playing" && state.winQueued) beginVictory(state.winQueued);
    if (state.mode === "playing") emit("resume");
  }

  function fillView() {
    const d = derived();
    const w = weapons()[state.weapon];
    const stage = meta();
    const boss = state.boss && state.boss.alive ? state.boss : null;
    return {
      mode: state.mode,
      hero: state.hero,
      stage: state.stage,
      x: player.x,
      y: player.y,
      hp: player.hp,
      maxHp: d.maxHp,
      xp: state.xp,
      xpNeed: xpNeeded(state.level),
      level: state.level,
      kills: state.kills,
      time: state.time,
      timeLabel: formatTime(state.time),
      weaponRank: state.weapon,
      weaponEn: w.en,
      weaponZh: w.zh,
      weaponPy: w.py,
      slashCount: state.slashCount,
      flameCount: state.flameCount,
      gustCount: state.gustCount,
      lastArc: state.lastArc,
      damageDealt: state.damageDealt,
      bossAlive: !!boss,
      bossHp: boss ? boss.hp : 0,
      bossMax: boss ? boss.maxHp : 1,
      bossZh: stage.bossZh,
      bossEn: stage.bossEn,
      bossPy: stage.bossPy,
      bossEntry: stage.bossEntry,
      milestoneZh: stage.milestoneZh,
      milestoneEn: stage.milestoneEn,
      place: stage.place,
      placeEntry: stage.placeEntry,
      placeLabel: stage.placeLabel,
      battleSpeak: stage.battleSpeak,
      victoryKillZh: stage.victoryKillZh,
      victoryKillEn: stage.victoryKillEn,
      victoryHoldZh: stage.victoryHoldZh,
      victoryHoldEn: stage.victoryHoldEn,
      muted: state.muted,
      bestTime: state.best.bestTime,
      bestKills: state.best.bestKills,
      bestLevel: state.best.bestLevel,
      bestTimeLabel: formatTime(state.best.bestTime),
      choices: state.choices,
      victoryKind: state.victoryKind,
      lastHitEn: state.lastHitEn,
      lastHitZh: state.lastHitZh,
      objective: objective(),
      notice: state.notice || null,
      fps: state.fps,
      frame: state.frame,
      flame: !!w.flame,
      whirl: !!w.whirl,
      question: state.question,
      scrollGraded: state.scrollGraded,
      scrollCorrect: state.scrollCorrect,
      scrollPick: state.scrollPick,
      scrollReward: state.scrollReward,
    };
  }

  function ensureTerrain() {
    const id = state.stage === "chibi" ? "chibi" : "baima";
    if (terrain && terrain._stage === id) return;
    terrain = id === "chibi" ? buildChibi() : buildTerrain();
    terrain._stage = id;
  }

  function buildChibi() {
    const c = document.createElement("canvas");
    c.width = Math.floor(WORLD * TSCALE);
    c.height = Math.floor(WORLD * TSCALE);
    const g = c.getContext("2d");
    const rnd = mulberry32(208);
    g.setTransform(TSCALE, 0, 0, TSCALE, 0, 0);
    g.fillStyle = "#cbb892";
    g.fillRect(0, 0, WORLD, WORLD);
    for (let i = 0; i < 36; i++) {
      g.fillStyle = i % 2 ? "rgba(70, 58, 36, 0.06)" : "rgba(255, 244, 220, 0.16)";
      g.beginPath();
      g.ellipse(rnd() * WORLD, rnd() * WORLD, 80 + rnd() * 220, 36 + rnd() * 90, rnd() * 3, 0, TAU);
      g.fill();
    }
    const top = WORLD * 0.3;
    const bot = WORLD * 0.48;
    g.fillStyle = "#23485a";
    g.fillRect(0, top, WORLD, bot - top);
    g.fillStyle = "#1a3948";
    for (let x = 0; x <= WORLD; x += 70) {
      g.fillRect(x, top + 18 + Math.sin(x * 0.01) * 10, 46, bot - top - 36);
    }
    g.strokeStyle = "rgba(214, 232, 226, 0.35)";
    g.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const y = top + 30 + i * 28;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= WORLD; x += 48) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 6);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const sx = 700 + (i % 3) * 900;
      const sy = 1260 + Math.floor(i / 3) * 150;
      g.fillStyle = "#3a2a1c";
      g.beginPath();
      g.moveTo(sx - 70, sy);
      g.lineTo(sx + 78, sy);
      g.lineTo(sx + 48, sy + 28);
      g.lineTo(sx - 48, sy + 28);
      g.closePath();
      g.fill();
      g.strokeStyle = "#e2c56a";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx, sy - 54);
      g.stroke();
      g.fillStyle = i % 2 ? "#8d1e18" : "#1a120c";
      g.beginPath();
      g.moveTo(sx, sy - 50);
      g.lineTo(sx + 28, sy - 34);
      g.lineTo(sx, sy - 22);
      g.fill();
    }
    g.strokeStyle = "rgba(36, 48, 28, 0.4)";
    g.lineWidth = 2;
    for (let i = 0; i < 50; i++) {
      const rx = rnd() * WORLD;
      const ry = bot + rnd() * 36;
      g.beginPath();
      g.moveTo(rx, ry);
      g.quadraticCurveTo(rx + 8, ry - 16, rx + 1, ry - 30);
      g.stroke();
    }
    g.fillStyle = "#1a120c";
    g.font = `600 42px ${FONT}`;
    g.textAlign = "center";
    g.globalAlpha = 0.55;
    g.fillText("长江", WORLD * 0.32, top + 90);
    g.fillText("赤壁", WORLD * 0.62, bot + 70);
    g.globalAlpha = 0.4;
    g.font = `500 28px ${FONT}`;
    g.fillText("乌林", WORLD * 0.22, top + 48);
    g.fillText("曹军水寨", WORLD * 0.74, top + 150);
    g.globalAlpha = 1;
    g.font = `600 34px ${FONT}`;
    g.fillStyle = "rgba(26,18,12,0.45)";
    g.fillText("建安十三年 · 赤壁", WORLD * 0.5, WORLD * 0.9);
    c._scale = TSCALE;
    return c;
  }

  function buildTerrain() {
    const c = document.createElement("canvas");
    c.width = Math.floor(WORLD * TSCALE);
    c.height = Math.floor(WORLD * TSCALE);
    const g = c.getContext("2d");
    const rnd = mulberry32(200);
    g.setTransform(TSCALE, 0, 0, TSCALE, 0, 0);
    g.fillStyle = "#e5d0aa";
    g.fillRect(0, 0, WORLD, WORLD);
    for (let i = 0; i < 48; i++) {
      g.fillStyle = i % 2 ? "rgba(90,62,32,0.045)" : "rgba(255,248,230,0.18)";
      g.beginPath();
      g.ellipse(rnd() * WORLD, rnd() * WORLD, 70 + rnd() * 240, 40 + rnd() * 140, rnd() * 3, 0, TAU);
      g.fill();
    }
    const riverY = WORLD * 0.34;
    g.beginPath();
    g.moveTo(0, riverY);
    for (let x = 0; x <= WORLD; x += 40) {
      g.lineTo(x, riverY + Math.sin(x * 0.01) * 26 + Math.sin(x * 0.003) * 18);
    }
    g.lineTo(WORLD, riverY + 150);
    g.lineTo(0, riverY + 150);
    g.closePath();
    g.fillStyle = "#c6a56a";
    g.fill();
    g.beginPath();
    g.moveTo(0, riverY + 28);
    for (let x = 0; x <= WORLD; x += 40) {
      g.lineTo(x, riverY + 36 + Math.sin(x * 0.01 + 1) * 18);
    }
    g.lineTo(WORLD, riverY + 118);
    g.lineTo(0, riverY + 118);
    g.closePath();
    g.fillStyle = "rgba(92,68,36,0.28)";
    g.fill();
    // ford gap
    g.fillStyle = "#ddc496";
    g.fillRect(WORLD * 0.46, riverY + 10, WORLD * 0.1, 120);
    g.fillStyle = "#1a120c";
    g.font = `600 42px ${FONT}`;
    g.textAlign = "center";
    g.globalAlpha = 0.55;
    g.fillText("黄河", WORLD * 0.28, riverY + 78);
    g.fillText("白马津", WORLD * 0.51, riverY + 78);
    g.globalAlpha = 0.35;
    g.font = `500 28px ${FONT}`;
    g.fillText("白马", WORLD * 0.62, riverY + 250);
    g.fillText("通往延津", WORLD * 0.22, riverY + 280);
    g.globalAlpha = 1;
    // fields
    g.strokeStyle = "rgba(48,32,18,0.16)";
    g.lineWidth = 2;
    for (let y = riverY + 180; y < WORLD - 80; y += 120) {
      for (let x = 80; x < WORLD - 80; x += 150) {
        g.strokeRect(x + (y % 240 === 0 ? 20 : 0), y, 110, 70);
      }
    }
    // mountains north
    g.fillStyle = "rgba(36,28,22,0.18)";
    for (let i = 0; i < 9; i++) {
      const mx = 180 + i * 360;
      g.beginPath();
      g.moveTo(mx - 160, riverY - 20);
      g.lineTo(mx, riverY - 180 - rnd() * 80);
      g.lineTo(mx + 170, riverY - 10);
      g.fill();
    }
    // reeds
    g.strokeStyle = "rgba(36,48,28,0.35)";
    g.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const rx = rnd() * WORLD;
      const ry = riverY + 130 + rnd() * 40;
      g.beginPath();
      g.moveTo(rx, ry);
      g.quadraticCurveTo(rx + 8, ry - 18, rx + 2, ry - 32);
      g.stroke();
    }
    // roads
    g.strokeStyle = "rgba(90,62,32,0.28)";
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(WORLD * 0.5, WORLD * 0.95);
    g.lineTo(WORLD * 0.51, riverY + 140);
    g.stroke();
    g.font = `600 34px ${FONT}`;
    g.fillStyle = "rgba(26,18,12,0.4)";
    g.fillText("建安五年 · 白马", WORLD * 0.5, WORLD * 0.9);
    c._scale = TSCALE;
    return c;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    viewW = Math.max(1, rect.width);
    viewH = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
  }

  function onScreen(x, y, pad) {
    return x > camX - pad && x < camX + viewW + pad && y > camY - pad && y < camY + viewH + pad;
  }

  function draw() {
    ensureTerrain();
    const shake = reduceMotion ? 0 : state.shake;
    const sx = Math.sin(state.time * 40) * shake;
    const sy = Math.cos(state.time * 33) * shake * 0.6;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = meta().ground;
    ctx.fillRect(0, 0, viewW, viewH);
    const scale = terrain._scale;
    let srcX = camX * scale;
    let srcY = camY * scale;
    let srcW = viewW * scale;
    let srcH = viewH * scale;
    srcW = Math.min(srcW, terrain.width - Math.max(0, srcX));
    srcH = Math.min(srcH, terrain.height - Math.max(0, srcY));
    if (srcW > 1 && srcH > 1) {
      ctx.drawImage(terrain, Math.max(0, srcX), Math.max(0, srcY), srcW, srcH, sx, sy, srcW / scale, srcH / scale);
    }
    ctx.save();
    ctx.translate(-camX + sx, -camY + sy);

    for (const o of orbs) if (o.alive && o.kind !== "scroll" && onScreen(o.x, o.y, 20)) drawOrb(o);
    for (const s of slashes) if (s.alive) drawSlash(s);
    for (const e of enemies) if (e.alive && onScreen(e.x, e.y, 40)) drawEnemy(e);
    for (const o of orbs) if (o.alive && o.kind === "scroll" && onScreen(o.x, o.y, 24)) drawOrb(o);
    for (const s of shots) if (s.alive && onScreen(s.x, s.y, 10)) drawShot(s);
    for (const f of flames) if (f.alive) drawFlame(f);

    const moving = Math.hypot(input.touch ? input.tx : input.kx, input.touch ? input.ty : input.ky) > 0.15;
    const aim = state.mode === "title" ? Math.sin(state.idle * 0.45) * 0.7 - Math.PI / 2 : player.aim;
    const px = state.mode === "title" ? WORLD * 0.5 : player.x;
    const py = state.mode === "title" ? WORLD * 0.47 : player.y;
    if (state.mode === "title" || onScreen(player.x, player.y, 40)) {
      drawHero(px, py, aim, state.mode === "title" ? false : moving, player.swing, player.iframe);
    }
    for (const b of bits) if (b.alive && onScreen(b.x, b.y, 10)) drawBit(b);
    for (const t of texts) if (t.alive) drawFloat(t);
    ctx.restore();

    if (player.hp / Math.max(1, derived().maxHp) < 0.35 && state.mode === "playing") {
      const grd = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.3, viewW / 2, viewH / 2, viewH * 0.72);
      grd.addColorStop(0, "rgba(140,20,16,0)");
      grd.addColorStop(1, "rgba(120,16,12,0.28)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function drawOrb(o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.kind === "scroll") {
      ctx.fillStyle = "#f4e7cf";
      ctx.fillRect(-9, -12, 18, 24);
      ctx.strokeStyle = "#c5332a";
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -12, 18, 24);
      ctx.fillStyle = "#1a120c";
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("史", 0, 4);
      ctx.restore();
      return;
    }
    ctx.fillStyle = "#1f8a68";
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#f0d48a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawSlash(s) {
    const t = 1 - s.life / s.max;
    const alpha = Math.sin(Math.min(1, t) * Math.PI);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = "round";
    const rad = s.r * (0.78 + 0.22 * t);
    ctx.beginPath();
    ctx.arc(0, 0, rad, -s.arc / 2, s.arc / 2);
    ctx.stroke();
    if (s.trail) {
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.78, -s.arc / 2, s.arc / 2);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.strokeStyle = s.inner;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.9, -s.arc / 2, s.arc / 2);
    ctx.stroke();
    if (s.arc > TAU - 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.55, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFlame(f) {
    if (f.style === "ember") {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = "#c5332a";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f0d48a";
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (f.style === "gust") {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.ang);
      ctx.strokeStyle = f.gale ? "#c5332a" : "#d7efe4";
      ctx.fillStyle = f.gale ? "rgba(197,51,42,0.35)" : "rgba(215,239,228,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, f.r, -0.7, 0.7);
      ctx.arc(0, 0, Math.max(4, f.r * 0.45), 0.7, -0.7, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.ang);
    ctx.fillStyle = "#c5332a";
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.bezierCurveTo(8, -16, -16, -12, -28, -5);
    ctx.bezierCurveTo(-12, 0, -16, 12, -28, 6);
    ctx.bezierCurveTo(-8, 10, 8, 14, 22, 0);
    ctx.fill();
    ctx.fillStyle = "#f0d48a";
    ctx.beginPath();
    ctx.arc(6, 0, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawShot(s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.strokeStyle = s.fire ? "#c5332a" : "#1a120c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(6, 0);
    ctx.stroke();
    if (s.fire) {
      ctx.fillStyle = "#f0d48a";
      ctx.beginPath();
      ctx.arc(6, 0, 2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBit(b) {
    ctx.globalAlpha = Math.max(0, b.life / b.max);
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.size, b.size);
    ctx.globalAlpha = 1;
  }

  function drawFloat(t) {
    ctx.globalAlpha = Math.max(0, t.life / t.max);
    ctx.font = `700 13px ${FONT}`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f4e7cf";
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.globalAlpha = 1;
  }

  function drawHero(x, y, aim, moving, swing, iframe) {
    if (state.hero === "zhuge") {
      drawZhuge(x, y, aim, moving, swing, iframe);
      return;
    }
    const rank = state.weapon;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(28,18,10,0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 12, 18, 7, 0, 0, TAU);
    ctx.fill();
    const step = moving ? Math.sin(performance.now() / 70) * 3 : 0;
    ctx.strokeStyle = "#2a1e18";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(-11, 16 + step);
    ctx.moveTo(8, 8);
    ctx.lineTo(11, 16 - step);
    ctx.moveTo(-7, 1);
    ctx.lineTo(-12, -7 - step);
    ctx.moveTo(7, 0);
    ctx.lineTo(13, -8 + step);
    ctx.stroke();
    ctx.fillStyle = "#3a2c24";
    ctx.beginPath();
    ctx.ellipse(0, 4, 16, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#4a382c";
    ctx.beginPath();
    ctx.ellipse(14, -1, 5, 3.4, 0.4, 0, TAU);
    ctx.fill();
    const blink = iframe > 0 && Math.sin(performance.now() / 35) > 0;
    ctx.fillStyle = blink ? "#f4e7cf" : "#c5332a";
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(10, 2);
    ctx.lineTo(0, 7);
    ctx.lineTo(-10, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f0d48a";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#e6c2a0";
    ctx.beginPath();
    ctx.arc(0, -12, 5.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-2.2, -9);
    ctx.lineTo(-3.2, -3);
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -1);
    ctx.moveTo(2.2, -9);
    ctx.lineTo(3.2, -3);
    ctx.stroke();
    ctx.strokeStyle = "#1b735c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(1, -23);
    ctx.stroke();
    ctx.save();
    ctx.rotate(aim);
    const sweep = swing > 0 ? (swing / 0.2 - 0.5) * (rank >= 5 ? 0.2 : 0.9) : 0;
    ctx.rotate(sweep);
    ctx.strokeStyle = rank >= 6 ? "#c5332a" : "#e2c56a";
    ctx.lineWidth = rank >= 2 ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(26 + rank, 0);
    ctx.stroke();
    ctx.fillStyle = rank >= 6 ? "#c5332a" : rank >= 5 ? "#1f8a68" : "#146b56";
    ctx.beginPath();
    const reach = 22 + rank * 1.6;
    ctx.moveTo(reach, 0);
    ctx.quadraticCurveTo(reach + 16, -8 - rank, reach + 6, -16 - rank);
    ctx.quadraticCurveTo(reach + 10, -4, reach + 2, -1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f0d48a";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (rank >= 6) {
      ctx.fillStyle = "#f0d48a";
      ctx.beginPath();
      ctx.arc(reach + 4, -8, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawZhuge(x, y, aim, moving, swing, iframe) {
    const rank = state.weapon;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(28,18,10,0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 6, 0, 0, TAU);
    ctx.fill();
    const step = moving ? Math.sin(performance.now() / 80) * 2 : 0;
    ctx.strokeStyle = "#2a1e18";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 8);
    ctx.lineTo(-8, 16 + step);
    ctx.moveTo(6, 8);
    ctx.lineTo(8, 16 - step);
    ctx.stroke();
    ctx.fillStyle = "#f4e7cf";
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, 10);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#1f8a68";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const blink = iframe > 0 && Math.sin(performance.now() / 35) > 0;
    ctx.fillStyle = blink ? "#f4e7cf" : "#1a120c";
    ctx.fillRect(-8, -22, 16, 5);
    ctx.fillStyle = "#e6c2a0";
    ctx.beginPath();
    ctx.arc(0, -12, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(-7, -20, 14, 3);
    ctx.save();
    ctx.rotate(aim);
    const sweep = swing > 0 ? (swing / 0.2 - 0.5) * 0.5 : 0;
    ctx.rotate(sweep);
    ctx.strokeStyle = rank >= 6 ? "#c5332a" : "#d7efe4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(16 + rank, 0);
    ctx.stroke();
    ctx.fillStyle = rank >= 3 ? "#c5332a" : "#f7efd4";
    ctx.beginPath();
    ctx.moveTo(16, -2);
    ctx.quadraticCurveTo(28 + rank, -10, 22, 0);
    ctx.quadraticCurveTo(28 + rank, 10, 16, 2);
    ctx.fill();
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.fillStyle = "rgba(28,18,10,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.45, e.r * 0.9, e.r * 0.38, 0, 0, TAU);
    ctx.fill();
    if (e.flash > 0) ctx.globalAlpha = 0.55;
    const look = e.look || e.kind;
    if (look === "marine") drawMarine();
    else if (look === "archer") drawArcher();
    else if (look === "chain") drawChain();
    else if (look === "zhang") drawBoss(e);
    else if (e.kind === "foot") drawFoot();
    else if (e.kind === "skim") drawSkim();
    else if (e.kind === "halb") drawHalb();
    else drawBoss(e);
    ctx.globalAlpha = 1;
    if (e.hp < e.maxHp) {
      const w = e.r * 2;
      ctx.fillStyle = "rgba(26,18,12,0.35)";
      ctx.fillRect(-w / 2, -e.r - 8, w, 3);
      ctx.fillStyle = e.kind === "boss" ? "#e2c56a" : "#c5332a";
      ctx.fillRect(-w / 2, -e.r - 8, w * clamp(e.hp / e.maxHp, 0, 1), 3);
    }
    ctx.restore();
  }

  function drawFoot() {
    ctx.fillStyle = "#6a4a32";
    ctx.beginPath();
    ctx.ellipse(0, 2, 9, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.arc(0, -10, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#8d1e18";
    ctx.beginPath();
    ctx.arc(-8, 2, 6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#e2c56a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(16, -12);
    ctx.stroke();
  }

  function drawSkim() {
    ctx.fillStyle = "#c6a56a";
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#3a2a1c";
    ctx.beginPath();
    ctx.arc(0, -8, 4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(8, 2, 7, Math.PI * 0.15, Math.PI * 0.9);
    ctx.stroke();
  }

  function drawHalb() {
    ctx.fillStyle = "#2a211c";
    ctx.fillRect(-10, -8, 20, 22);
    ctx.strokeStyle = "#e2c56a";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-10, -8, 20, 22);
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.arc(0, -14, 5.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#d7c7a4";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(12, 16);
    ctx.lineTo(12, -20);
    ctx.moveTo(12, -12);
    ctx.lineTo(20, -6);
    ctx.stroke();
  }

  function drawMarine() {
    ctx.fillStyle = "#3d4c55";
    ctx.beginPath();
    ctx.ellipse(0, 2, 9, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.arc(0, -10, 5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#d7c7a4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-9, 2, 6, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#e2c56a";
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(15, -8);
    ctx.stroke();
  }

  function drawArcher() {
    ctx.fillStyle = "#8d6a45";
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#3a2a1c";
    ctx.beginPath();
    ctx.arc(0, -8, 4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(7, 0, 8, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = "#c5332a";
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(18, -2);
    ctx.stroke();
  }

  function drawChain() {
    ctx.fillStyle = "#241c18";
    ctx.fillRect(-11, -8, 22, 22);
    ctx.strokeStyle = "#e2c56a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 2, 8, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.strokeStyle = "#d7c7a4";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-11, -8, 22, 22);
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.arc(0, -14, 5.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#c5332a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 14);
    ctx.lineTo(12, -16);
    ctx.stroke();
  }

  function drawBoss(e) {
    const wind = e.charge > 0 ? "#f0d48a" : e.look === "zhang" ? "#1a3948" : "#c5332a";
    ctx.fillStyle = wind;
    ctx.beginPath();
    ctx.ellipse(0, 4, 16, 18, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#f0d48a";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#e6c2a0";
    ctx.beginPath();
    ctx.arc(0, -16, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(-12, -30, 24, 5);
    ctx.beginPath();
    ctx.ellipse(0, -40, 16, 7, 0, 0, TAU);
    ctx.fillStyle = "rgba(244,231,207,0.92)";
    ctx.fill();
    ctx.strokeStyle = "#e2c56a";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, -48);
    ctx.stroke();
    ctx.fillStyle = "#8d1e18";
    ctx.fillRect(18, -8, 4, 22);
    ctx.fillStyle = "#f4e7cf";
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(e.zh || "颜良", 0, 8);
    if (e.look === "zhang") {
      ctx.fillStyle = "#1a3948";
      ctx.fillRect(-16, 16, 32, 6);
      ctx.fillStyle = "#e2c56a";
      ctx.fillRect(-2, -48, 4, 16);
    }
  }

  function updateCamera(dt, snap) {
    const tx = clamp(player.x - viewW / 2, 0, Math.max(0, WORLD - viewW));
    const ty = clamp(player.y - viewH / 2, 0, Math.max(0, WORLD - viewH));
    if (snap) {
      camX = tx;
      camY = ty;
      return;
    }
    const k = 1 - Math.pow(0.001, dt);
    camX += (tx - camX) * k;
    camY += (ty - camY) * k;
  }

  function frame(now) {
    state.frame += 1;
    fpsCount += 1;
    if (!fpsStamp) fpsStamp = now;
    if (now - fpsStamp >= 1000) {
      state.fps = fpsCount;
      fpsCount = 0;
      fpsStamp = now;
    }
    if (!lastTs) lastTs = now;
    let dt = Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;
    if (state.mode === "title") {
      state.idle += dt;
      player.x = WORLD * 0.5;
      player.y = WORLD * 0.47;
      updateCamera(dt, false);
    } else if (state.mode === "playing") {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 3 && state.mode === "playing") {
        updatePlaying(STEP);
        acc -= STEP;
        guard++;
      }
      if (state.mode !== "playing") acc = 0;
      updateCamera(dt, false);
    }
    draw();
    onFrame(fillView());
    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    resize();
    ensureTerrain();
    const lookX = WORLD * 0.5 - viewW / 2;
    const lookY = WORLD * 0.47 - viewH / 2;
    camX = clamp(lookX, 0, Math.max(0, WORLD - viewW));
    camY = clamp(lookY, 0, Math.max(0, WORLD - viewH));
    state.muted = !!state.best.muted;
    cancelAnimationFrame(raf);
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }

  function setRoster(hero) {
    state.hero = hero === "zhuge" ? "zhuge" : "guan-yu";
    state.stage = state.hero === "zhuge" ? "chibi" : "baima";
    terrain = null;
    emit("roster");
  }

  function startRun(stageId) {
    if (stageId === "chibi" || stageId === "baima") state.stage = stageId;
    if (state.stage !== "chibi") state.stage = "baima";
    state.hero = state.stage === "chibi" ? "zhuge" : "guan-yu";
    resetRun();
    terrain = null;
    spawnAcc = 0;
    state.mode = "playing";
    spawnRing();
    updateCamera(0, true);
    emit("start");
  }

  function showTitle() {
    resetRun();
    state.mode = "title";
    emit("title");
  }

  function setPaused(paused) {
    if (paused && state.mode === "playing") {
      state.mode = "paused";
      input.touch = false;
      emit("paused");
    } else if (!paused && state.mode === "paused") {
      state.mode = "playing";
      emit("resume");
    }
  }

  function continueMilestone() {
    if (state.mode !== "milestone") return;
    state.mode = "playing";
    emit("resume");
  }

  const api = {
    startLoop,
    startRun,
    setRoster,
    gradeScroll,
    closeScroll,
    showTitle,
    choose,
    setPaused,
    continueMilestone,
    resize,
    setHooks(hooks) {
      onFrame = hooks.onFrame || onFrame;
      onEvent = hooks.onEvent || onEvent;
    },
    setKeys(x, y) {
      input.kx = x;
      input.ky = y;
    },
    setTouch(x, y, active) {
      input.touch = active;
      input.tx = x;
      input.ty = y;
    },
    clearInput() {
      input.kx = 0;
      input.ky = 0;
      input.tx = 0;
      input.ty = 0;
      input.touch = false;
    },
    toggleMute() {
      state.muted = !state.muted;
      state.best.muted = state.muted;
      persist();
      return state.muted;
    },
    getMuted() {
      return state.muted;
    },
    getMode() {
      return state.mode;
    },
    getState() {
      return fillView();
    },
    holdForDive() {
      if (state.mode === "playing") {
        state.mode = "paused";
        state._held = true;
        input.touch = false;
        emit("paused");
        return true;
      }
      return false;
    },
    releaseHold() {
      if (state._held && state.mode === "paused") {
        state._held = false;
        state.mode = "playing";
        emit("resume");
      } else {
        state._held = false;
      }
    },
    debug: {
      getState: () => fillView(),
      setWeapon(rank) {
        state.weapon = clamp(rank, 1, 6);
        player.atk = 0;
      },
      hurt(n) {
        player.iframe = 0;
        hurt(n, { en: "the vanguard", zh: "袁军", kind: "foot" });
      },
      killBoss() {
        if (state.mode === "title") startRun();
        if (!state.bossSpawned) {
          spawnEnemy("boss", player.x + 90, player.y);
          state.bossSpawned = true;
        }
        if (state.mode === "milestone" || state.mode === "paused" || state.mode === "levelup") state.mode = "playing";
        const boss = state.boss;
        if (boss && boss.alive) damageEnemy(boss, 99999, 0);
      },
      spawnNear(kind) {
        spawnEnemy(kind || "foot", player.x + 80, player.y);
      },
      slayKind(kind) {
        for (const e of enemies) {
          if (!e.alive || e.kind !== kind) continue;
          damageEnemy(e, 99999, 0);
          return true;
        }
        return false;
      },
      spawnScroll() {
        if (state.mode !== "playing") return false;
        spawnOrb(player.x + 12, player.y, 0, "scroll");
        return true;
      },
      gradeScroll,
      closeScroll,
      setRoster,
      showTitle() {
        showTitle();
      },
    },
  };

  state.muted = !!state.best.muted;
  return api;
}
