import { audioDebug, setMusicActive, setMuted, sfx } from "./audio.js";
import {
  BOSS_AT,
  ENEMIES,
  HEROES,
  HOLD_AT,
  KINDS,
  OFFER,
  PASSIVES,
  STAGES,
  WEAPONS,
  formatTime,
  xpNeeded,
} from "./data.js";

const WORLD = 3400;
const STEP = 1 / 60;
const SAVE = "three-kingdoms-survivor-save-v1";
const MAX_WEAPONS = 6;
const MAX_PASSIVES = 6;

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE) || "{}") || {};
  } catch (err) {
    return {};
  }
}

function writeSave(data) {
  try {
    localStorage.setItem(SAVE, JSON.stringify(data));
  } catch (err) {
    /* private mode can refuse storage; the fight still runs */
  }
}

export function createGame(canvas) {
  const g = canvas.getContext("2d", { alpha: false });
  const save0 = loadSave();
  let muted = !!save0.muted;
  setMuted(muted);

  const hooks = { onFrame: null, onEvent: null };
  const keys = new Set();
  const touch = { active: false, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  let viewW = 390;
  let viewH = 844;
  let dpr = 1;
  let raf = 0;
  let terrain = null;
  let terrainStage = "";
  let serial = 1;

  const enemies = [];
  const projectiles = [];
  const gems = [];
  const chests = [];
  const arrows = [];
  const slashes = [];
  const puddles = [];
  const bolts = [];
  const rings = [];
  const floats = [];

  const player = { x: WORLD * 0.5, y: 1800, r: 14, facing: -Math.PI / 2, aim: -Math.PI / 2, iframe: 0 };
  const state = {
    mode: "title",
    hero: "guan",
    stage: "baima",
    time: 0,
    level: 1,
    xp: 0,
    kills: 0,
    hp: 100,
    weapons: [],
    passives: {},
    choices: [],
    levelUps: 0,
    bossSpawned: false,
    bossDead: false,
    winQueued: false,
    holdWin: false,
    held: false,
    holdFire: false,
    fired: 0,
    seen: blankSeen(),
    chestCd: 0,
    spawnT: 0,
    spawnN: 0,
    eliteT: 16,
    shake: 0,
    _d: null,
  };

  function blankSeen() {
    return { cavalry: 0, spear: 0, archer: 0, sword: 0, boss: 0 };
  }

  function emit(type) {
    if (hooks.onEvent) hooks.onEvent(type);
  }

  function syncMusic() {
    setMusicActive(state.mode === "playing" || state.mode === "title");
  }

  function pass(id) {
    return state.passives[id] || 0;
  }

  function derived() {
    const might = pass("might");
    const area = pass("area");
    const cool = pass("cooldown");
    const speed = pass("speed");
    const pickup = pass("pickup");
    const amount = pass("amount");
    const armor = pass("armor");
    const duration = pass("duration");
    const recovery = pass("recovery");
    const vitality = pass("vitality");
    return {
      damage: 1 + 0.12 * might,
      area: 1 + 0.12 * area,
      cooldown: Math.pow(0.92, cool),
      speed: 172 * (1 + 0.1 * speed),
      pickup: 150 + 38 * pickup,
      amount,
      armor: Math.max(0.45, 1 - 0.1 * armor),
      duration: 1 + 0.15 * duration,
      recovery,
      maxHp: 100 + 22 * vitality,
      might,
      areaLv: area,
      cool,
      speedLv: speed,
      pickupLv: pickup,
    };
  }

  function statsFor(w) {
    const def = WEAPONS[w.id];
    const d = state._d || derived();
    const n = def.evolved ? 0 : Math.max(0, w.level - 1);
    const count = Math.min(8, def.count + (def.scales ? Math.floor(n / 2) + d.amount : 0));
    const areaBehaviors = { arc: 1, aura: 1, puddle: 1, pulse: 1, orbit: 1 };
    return {
      damage: def.damage * (1 + 0.18 * n) * d.damage,
      cooldown: Math.max(0.16, def.cooldown * Math.pow(0.93, n) * d.cooldown),
      range: def.range * (1 + 0.06 * n) * (areaBehaviors[def.behavior] ? d.area : 1 + 0.04 * d.areaLv),
      radius: def.radius * (1 + 0.05 * n) * (areaBehaviors[def.behavior] ? d.area : 1),
      count,
      arc: def.arc,
      speed: def.speed,
      life: def.life * (def.duration ? d.duration : 1),
      pierce: def.pierce,
      color: def.color,
      behavior: def.behavior,
      sound: def.sound,
      look: def.look,
      flame: !!def.flame,
      spin: def.spin || 2.4,
    };
  }

  function acquire(list, cap) {
    for (let i = 0; i < list.length; i++) if (!list[i].alive) return list[i];
    if (list.length >= cap) return null;
    const item = { alive: false };
    list.push(item);
    return item;
  }

  function float(x, y, text) {
    floats.push({ x, y, text, life: 0.7 });
    if (floats.length > 28) floats.shift();
  }

  function stageMeta() {
    return STAGES[state.stage] || STAGES.baima;
  }

  function heroMeta() {
    return HEROES[state.hero] || HEROES.guan;
  }

  function resetRun(stage) {
    state.stage = stage;
    state.time = 0;
    state.level = 1;
    state.xp = 0;
    state.kills = 0;
    state.levelUps = 0;
    state.choices = [];
    state.bossSpawned = false;
    state.bossDead = false;
    state.winQueued = false;
    state.holdWin = false;
    state.held = false;
    state.holdFire = false;
    state.fired = 0;
    state.seen = blankSeen();
    state.chestCd = 0;
    state.spawnT = 0.4;
    state.spawnN = 0;
    state.eliteT = 18;
    state.shake = 0;
    state.passives = {};
    const startId = state.hero === "zhuge" ? "fan" : "crescent";
    state.weapons = [{ id: startId, level: 1, cd: 0.2, spin: Math.random() * 6, soundCd: 0.2, tick: 0 }];
    state._d = derived();
    state.hp = state._d.maxHp;
    player.x = WORLD * 0.5;
    player.y = stage === "chibi" ? 1720 : 1680;
    player.facing = -Math.PI / 2;
    player.aim = player.facing;
    player.iframe = 0;
    for (const list of [enemies, projectiles, gems, chests, arrows]) {
      for (const item of list) item.alive = false;
    }
    slashes.length = 0;
    puddles.length = 0;
    bolts.length = 0;
    rings.length = 0;
    floats.length = 0;
    ensureTerrain(true);
    const spots = [
      [180, 10, "cavalry"],
      [-160, 24, "spear"],
      [16, -220, "archer"],
      [36, 180, "sword"],
    ];
    for (const [dx, dy, kind] of spots) spawnEnemy(kind, player.x + dx, player.y + dy);
  }

  function setRoster(hero) {
    state.hero = hero === "zhuge" ? "zhuge" : "guan";
    state.stage = heroMeta().stage;
    emit("roster");
  }

  function startRun(stageId) {
    let stage = stageId;
    if (stage !== "baima" && stage !== "chibi") stage = heroMeta().stage;
    if (stage === "chibi") state.hero = "zhuge";
    if (stage === "baima") state.hero = "guan";
    resetRun(stage);
    state.mode = "playing";
    syncMusic();
    emit("start");
  }

  function showTitle() {
    state.mode = "title";
    state.held = false;
    syncMusic();
    emit("title");
  }

  function saveBest() {
    const save = loadSave();
    save.bestTime = Math.max(save.bestTime || 0, state.time);
    save.bestKills = Math.max(save.bestKills || 0, state.kills);
    save.bestLevel = Math.max(save.bestLevel || 0, state.level);
    save.muted = muted;
    writeSave(save);
  }

  function beginVictory() {
    if (state.mode === "victory") return;
    state.mode = "victory";
    syncMusic();
    sfx.victory();
    saveBest();
    emit("victory");
  }

  function addXp(n) {
    if (n <= 0) return;
    state.xp += n;
    let guard = 0;
    while (state.xp >= xpNeeded(state.level) && guard++ < 8) {
      state.xp -= xpNeeded(state.level);
      state.level += 1;
      state.levelUps += 1;
    }
    if (state.levelUps > 0 && state.mode === "playing") openLevel();
  }

  function ownsFamily(id) {
    return state.weapons.some((w) => w.id === id || WEAPONS[w.id].from === id);
  }

  function rollChoices() {
    const evos = [];
    const rest = [];
    for (const w of state.weapons) {
      const def = WEAPONS[w.id];
      if (!def || def.evolved) continue;
      if (w.level >= def.max && pass(def.evolveWith) >= 1) evos.push({ kind: "evolve", id: w.id, w: 20 });
      else if (w.level < def.max) rest.push({ kind: "upgrade", id: w.id, w: 6 });
    }
    if (state.weapons.length < MAX_WEAPONS) {
      for (const id of OFFER) {
        if (!ownsFamily(id)) rest.push({ kind: "weapon", id, w: 4 });
      }
    }
    const owned = Object.keys(state.passives).filter((id) => state.passives[id] > 0).length;
    for (const id of Object.keys(PASSIVES)) {
      const lv = pass(id);
      if (lv >= PASSIVES[id].max) continue;
      if (lv === 0 && owned >= MAX_PASSIVES) continue;
      rest.push({ kind: "passive", id, w: 4 });
    }
    rest.push({ kind: "heal", id: "heal", w: 2 });
    const out = [];
    for (const evo of evos) {
      if (out.length >= 3) break;
      out.push(evo);
    }
    const bag = rest.slice();
    while (out.length < 3 && bag.length) {
      const total = bag.reduce((sum, item) => sum + item.w, 0);
      let r = Math.random() * total;
      let idx = 0;
      for (let i = 0; i < bag.length; i++) {
        r -= bag[i].w;
        if (r <= 0) {
          idx = i;
          break;
        }
      }
      out.push(bag.splice(idx, 1)[0]);
    }
    return out;
  }

  function present(choice) {
    if (choice.kind === "evolve") {
      const next = WEAPONS[WEAPONS[choice.id].evolvesTo];
      return { kind: "evolve", id: choice.id, kicker: "Evolution", name: next.name, desc: next.blurb };
    }
    if (choice.kind === "upgrade") {
      const w = state.weapons.find((item) => item.id === choice.id);
      const def = WEAPONS[choice.id];
      const lv = (w ? w.level : 1) + 1;
      return { kind: "upgrade", id: choice.id, kicker: `Level ${lv}`, name: def.name, desc: def.blurb };
    }
    if (choice.kind === "weapon") {
      const def = WEAPONS[choice.id];
      return { kind: "weapon", id: choice.id, kicker: "New weapon", name: def.name, desc: def.blurb };
    }
    if (choice.kind === "passive") {
      const def = PASSIVES[choice.id];
      return {
        kind: "passive",
        id: choice.id,
        kicker: `Power-up ${pass(choice.id) + 1}`,
        name: def.name,
        desc: def.blurb,
      };
    }
    return { kind: "heal", id: "heal", kicker: "Recover", name: "Field Mend", desc: "Restore about 30% of your health." };
  }

  function openLevel() {
    if (state.levelUps <= 0) return;
    state.levelUps -= 1;
    state.choices = rollChoices();
    state.mode = "levelup";
    syncMusic();
    sfx.level();
    emit("levelup");
  }

  function openChest() {
    state.chestCd = 18;
    state.choices = rollChoices();
    state.mode = "chest";
    syncMusic();
    sfx.chest();
    emit("chest");
  }

  function applyChoice(choice) {
    if (!choice) return;
    if (choice.kind === "evolve") {
      const w = state.weapons.find((item) => item.id === choice.id);
      if (w && WEAPONS[w.id] && !WEAPONS[w.id].evolved) {
        w.id = WEAPONS[w.id].evolvesTo;
        w.evolved = true;
      }
      sfx.evolve();
      return;
    }
    if (choice.kind === "upgrade") {
      const w = state.weapons.find((item) => item.id === choice.id);
      const def = WEAPONS[choice.id];
      if (w && def && w.level < def.max) w.level += 1;
    } else if (choice.kind === "weapon") {
      if (state.weapons.length < MAX_WEAPONS && !ownsFamily(choice.id)) {
        state.weapons.push({ id: choice.id, level: 1, cd: 0.15, spin: Math.random() * 6, soundCd: 0.3, tick: 0 });
      }
    } else if (choice.kind === "passive") {
      const def = PASSIVES[choice.id];
      if (def && pass(choice.id) < def.max) {
        const before = pass(choice.id);
        if (before === 0 && Object.keys(state.passives).filter((id) => state.passives[id] > 0).length >= MAX_PASSIVES) {
          sfx.ui();
          return;
        }
        state.passives[choice.id] = before + 1;
        if (choice.id === "vitality") state.hp += 22;
      }
    } else if (choice.kind === "heal") {
      const maxHp = derived().maxHp;
      state.hp = Math.min(maxHp, state.hp + maxHp * 0.3);
    }
    sfx.ui();
  }

  function choose(index) {
    if (state.mode !== "levelup" && state.mode !== "chest") return;
    const choice = state.choices[index];
    if (!choice) return;
    applyChoice(choice);
    state.choices = [];
    if (state.levelUps > 0) {
      openLevel();
      return;
    }
    if (state.winQueued) {
      beginVictory();
      return;
    }
    state.mode = "playing";
    syncMusic();
    emit("resume");
  }

  function setPaused(on) {
    if (on) {
      if (state.mode !== "playing") return;
      state.held = false;
      state.mode = "paused";
      syncMusic();
      sfx.ui();
      emit("paused");
      return;
    }
    if (state.mode !== "paused" || state.held) return;
    state.mode = "playing";
    syncMusic();
    sfx.ui();
    emit("resume");
  }

  function holdForDive() {
    if (state.mode === "playing") {
      state.held = true;
      state.mode = "paused";
      syncMusic();
    }
  }

  function releaseHold() {
    if (!state.held) return;
    state.held = false;
    if (state.mode === "paused") {
      state.mode = "playing";
      syncMusic();
    }
  }

  function continueMilestone() {
    if (state.mode !== "milestone") return;
    state.mode = "playing";
    syncMusic();
    emit("resume");
  }

  function toggleMute() {
    muted = !muted;
    setMuted(muted);
    const save = loadSave();
    save.muted = muted;
    writeSave(save);
    emit("mute");
    return muted;
  }

  function nearest(n, limit = 99999) {
    const list = [];
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d > limit) continue;
      list.push({ e, d });
    }
    list.sort((a, b) => a.d - b.d);
    return list.slice(0, n).map((item) => item.e);
  }

  function aimNow() {
    const foe = nearest(1)[0];
    if (!foe) return player.facing;
    return Math.atan2(foe.y - player.y, foe.x - player.x);
  }

  function hurtEnemy(e, amount, knock) {
    if (!e || !e.alive) return;
    e.hp -= amount;
    sfx.hit();
    if (knock) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * knock;
      e.y += (dy / len) * knock;
    }
    if (e.hp <= 0) killEnemy(e);
  }

  function hurtPlayer(amount) {
    if (player.iframe > 0 || state.mode !== "playing" || state.hp <= 0) return;
    const d = state._d || derived();
    const loss = Math.max(1, Math.round(amount * d.armor));
    state.hp -= loss;
    player.iframe = 0.48;
    state.shake = reduceMotion ? 0 : 0.12;
    sfx.hurt();
    if (state.hp <= 0) {
      state.hp = 0;
      state.mode = "gameover";
      syncMusic();
      sfx.defeat();
      saveBest();
      emit("gameover");
    }
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    state.kills += 1;
    sfx.death();
    spawnGem(e.x, e.y, e.xp);
    if (e.elite && !e.boss) spawnChest(e.x, e.y);
    if (e.boss) {
      state.bossDead = true;
      state.winQueued = true;
    }
    float(e.x, e.y - e.r - 6, `+${e.xp}`);
  }

  function spawnGem(x, y, xp) {
    const gem = acquire(gems, 120);
    if (!gem) return;
    gem.alive = true;
    gem.x = x;
    gem.y = y;
    gem.xp = xp;
    gem.r = 7;
  }

  function spawnChest(x, y) {
    if (state.chestCd > 0) return;
    if (chests.some((c) => c.alive)) return;
    const chest = acquire(chests, 4);
    if (!chest) return;
    chest.alive = true;
    chest.x = x + 16;
    chest.y = y + 4;
    chest.r = 12;
  }

  function spawnEnemy(kind, x, y, opts = {}) {
    const base = ENEMIES[kind] || ENEMIES.sword;
    const e = acquire(enemies, 80);
    if (!e) return null;
    const boss = !!opts.boss;
    const elite = !!opts.elite && !boss;
    const scale = boss ? 1.7 : elite ? 1.32 : 1;
    const grow = boss ? 1 : 1 + state.time / 95;
    e.alive = true;
    e.uid = ++serial;
    e.kind = kind;
    e.archetype = boss ? opts.archetype || kind : kind;
    e.elite = elite;
    e.boss = boss;
    e.name = opts.name || (boss ? stageMeta().boss : elite ? `Elite ${base.name}` : base.name);
    e.x = x;
    e.y = y;
    e.r = base.r * scale;
    e.maxHp = opts.hp || Math.round(base.hp * grow * (elite ? 4.4 : 1) * (boss ? 1 : 1));
    if (boss && !opts.hp) e.maxHp = 680;
    e.hp = e.maxHp;
    e.speed = base.speed * (elite ? 1.05 : 1) * (boss ? 0.9 : 1);
    e.dmg = base.dmg * (elite ? 1.35 : 1) * (boss ? 1.55 : 1);
    e.xp = boss ? 30 : elite ? 8 : base.xp;
    e.range = base.range * (boss ? 1.2 : 1);
    e.charge = 0;
    e.chargeCd = 0.35;
    e.thrust = 0;
    e.thrustCd = 0.25;
    e.thrustDid = false;
    e.thrusts = 0;
    e.charges = 0;
    e.shots = 0;
    e.shot = 0.32;
    e.windup = 0;
    e.touch = 0;
    e.tele = 0;
    e.bookAt = -1;
    e.facing = 0;
    e.sx = x;
    e.sy = y;
    return e;
  }

  function launch(kind, ang, s, look) {
    const p = acquire(projectiles, 110);
    if (!p) return;
    p.alive = true;
    p.kind = kind;
    p.look = look || s.look;
    p.x = player.x;
    p.y = player.y;
    p.ox = player.x;
    p.oy = player.y;
    p.ang = ang;
    p.dist = 0;
    p.max = Math.max(80, s.range);
    p.speed = s.speed;
    p.vx = Math.cos(ang) * s.speed;
    p.vy = Math.sin(ang) * s.speed;
    p.life = s.life;
    p.r = Math.max(4, s.radius);
    p.damage = s.damage;
    p.pierce = s.pierce || 0;
    p.color = s.color;
    p.knock = kind === "lob" ? 14 : 8;
    p.lift = 78;
    p.back = false;
    p.hit = new Set();
  }

  function spread(kind, s, aim) {
    const n = Math.max(1, s.count | 0);
    const width = n === 1 ? 0 : Math.min(1.15, 0.2 * (n - 1));
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? aim : aim - width / 2 + (width * i) / (n - 1);
      launch(kind, a, s, s.look);
    }
  }

  function fireWeapon(w, s) {
    state.fired += 1;
    const aim = aimNow();
    player.aim = aim;
    if (s.sound && sfx[s.sound]) sfx[s.sound]();
    if (s.behavior === "arc") {
      const n = Math.max(1, s.count | 0);
      for (let i = 0; i < n; i++) {
        slashes.push({
          x: player.x,
          y: player.y,
          ang: aim,
          arc: s.arc,
          r: s.range,
          life: 0.16 + i * 0.09,
          delay: i * 0.08,
          damage: s.damage,
          color: s.color,
          hit: new Set(),
        });
      }
      if (s.flame) {
        launch("throw", aim, { ...s, radius: 16, speed: 280, life: 0.62, pierce: 4, damage: s.damage * 0.55, color: "#ff6a2a" }, "fire");
      }
    } else if (s.behavior === "throw" || s.behavior === "bolt") {
      spread(s.behavior === "bolt" ? "bolt" : "throw", s, aim);
    } else if (s.behavior === "lob") {
      spread("lob", s, aim);
    } else if (s.behavior === "boom") {
      spread("boom", s, aim);
    } else if (s.behavior === "puddle") {
      const foes = nearest(Math.max(1, s.count), 520);
      const n = Math.max(1, s.count | 0);
      for (let i = 0; i < n; i++) {
        const foe = foes[i] || foes[0];
        const a = aim + i * 0.8;
        const dist = foe ? 0 : 70 + i * 24;
        const x = foe ? foe.x + Math.cos(a) * (i === 0 ? 0 : 28) : player.x + Math.cos(a) * dist;
        const y = foe ? foe.y + Math.sin(a) * (i === 0 ? 0 : 28) : player.y + Math.sin(a) * dist;
        puddles.push({ x, y, r: s.range, life: s.life, tick: 0.05, damage: s.damage * 0.5, color: s.color });
      }
      if (puddles.length > 18) puddles.splice(0, puddles.length - 18);
    } else if (s.behavior === "strike") {
      const foes = nearest(Math.max(1, s.count), 540);
      if (!foes.length) {
        bolts.push({ x: player.x + Math.cos(aim) * 90, y: player.y + Math.sin(aim) * 90, life: 0.16, color: s.color });
      }
      for (const foe of foes) {
        hurtEnemy(foe, s.damage, 2);
        bolts.push({ x: foe.x, y: foe.y, life: 0.18, color: s.color });
      }
      if (bolts.length > 24) bolts.splice(0, bolts.length - 24);
    } else if (s.behavior === "pulse") {
      rings.push({ x: player.x, y: player.y, r: 16, max: s.range, life: 0.42, color: s.color });
      if (rings.length > 6) rings.shift();
      for (const e of enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= s.range + e.r) hurtEnemy(e, s.damage, 18);
      }
    }
    w.cd = s.cooldown;
  }

  function updateOrbit(w, s, dt) {
    w.spin += dt * s.spin;
    w.soundCd -= dt;
    if (w.soundCd <= 0) {
      sfx.spin();
      w.soundCd = 0.85;
    }
    const n = Math.max(1, s.count | 0);
    for (let i = 0; i < n; i++) {
      const a = w.spin + (i / n) * Math.PI * 2;
      const x = player.x + Math.cos(a) * s.range;
      const y = player.y + Math.sin(a) * s.range * 0.78;
      for (const e of enemies) {
        if (!e.alive) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        if (dx * dx + dy * dy <= (e.r + s.radius) * (e.r + s.radius)) {
          if (state.time - e.bookAt > 0.28) {
            e.bookAt = state.time;
            hurtEnemy(e, s.damage, 4);
          }
        }
      }
    }
  }

  function updateAura(w, s, dt) {
    w.tick -= dt;
    if (w.tick > 0) return;
    w.tick = s.cooldown;
    if (s.sound && sfx[s.sound]) sfx[s.sound]();
    let hit = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= s.range + e.r) {
        hurtEnemy(e, s.damage, 16);
        hit = true;
      }
    }
    if (hit && WEAPONS[w.id].evolved) {
      const maxHp = (state._d || derived()).maxHp;
      state.hp = Math.min(maxHp, state.hp + 1);
    }
  }

  function updateWeapons(dt) {
    if (state.holdFire) return;
    for (const w of state.weapons) {
      const s = statsFor(w);
      if (s.behavior === "orbit") updateOrbit(w, s, dt);
      else if (s.behavior === "aura") updateAura(w, s, dt);
      else {
        w.cd -= dt;
        if (w.cd <= 0) fireWeapon(w, s);
      }
    }
  }

  function updateSlashes(dt) {
    for (let i = slashes.length - 1; i >= 0; i--) {
      const s = slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        slashes.splice(i, 1);
        continue;
      }
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      for (const e of enemies) {
        if (!e.alive || s.hit.has(e.uid)) continue;
        const dx = e.x - s.x;
        const dy = e.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > s.r + e.r) continue;
        let ang = Math.atan2(dy, dx) - s.ang;
        while (ang > Math.PI) ang -= Math.PI * 2;
        while (ang < -Math.PI) ang += Math.PI * 2;
        if (Math.abs(ang) > s.arc / 2 + 0.08) continue;
        s.hit.add(e.uid);
        hurtEnemy(e, s.damage, 10);
      }
    }
  }

  function hitProjectile(p) {
    for (const e of enemies) {
      if (!e.alive || p.hit.has(e.uid)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= (e.r + p.r) * (e.r + p.r)) {
        p.hit.add(e.uid);
        hurtEnemy(e, p.damage, p.knock || 6);
        if (p.pierce > 0) p.pierce -= 1;
        else {
          p.alive = false;
          return;
        }
      }
    }
  }

  function updateProjectiles(dt) {
    for (const p of projectiles) {
      if (!p.alive) continue;
      if (p.kind === "lob") {
        p.dist += p.speed * dt;
        const u = Math.min(1, p.dist / p.max);
        const lift = Math.sin(u * Math.PI) * p.lift;
        p.x = p.ox + Math.cos(p.ang) * p.dist;
        p.y = p.oy + Math.sin(p.ang) * p.dist - lift;
        if (p.dist >= p.max) p.alive = false;
      } else if (p.kind === "boom") {
        p.dist += p.speed * dt * (p.back ? -1 : 1);
        if (!p.back && p.dist >= p.max) {
          p.back = true;
          p.hit = new Set();
        }
        if (p.back && p.dist <= 0) p.alive = false;
        p.x = p.ox + Math.cos(p.ang) * Math.max(0, p.dist);
        p.y = p.oy + Math.sin(p.ang) * Math.max(0, p.dist);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) p.alive = false;
      }
      if (!p.alive) continue;
      if (p.x < -80 || p.y < -80 || p.x > WORLD + 80 || p.y > WORLD + 80) p.alive = false;
      else hitProjectile(p);
    }
  }

  function updatePuddles(dt) {
    for (let i = puddles.length - 1; i >= 0; i--) {
      const pool = puddles[i];
      pool.life -= dt;
      pool.tick -= dt;
      if (pool.life <= 0) {
        puddles.splice(i, 1);
        continue;
      }
      if (pool.tick <= 0) {
        pool.tick = 0.4;
        for (const e of enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - pool.x, e.y - pool.y) <= pool.r + e.r * 0.4) hurtEnemy(e, pool.damage, 2);
        }
      }
    }
  }

  function touchDamage(e, dt) {
    e.touch -= dt;
    const dist = Math.hypot(e.x - player.x, e.y - player.y);
    if (dist < e.r + player.r && e.touch <= 0) {
      e.touch = 0.5;
      hurtPlayer(e.dmg);
    }
  }

  function updateCavalry(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = Math.atan2(dy, dx);
    if (e.boss && e.tele > 0) {
      e.tele -= dt;
      if (e.tele <= 0) {
        e.charge = 0.55;
        e.charges += 1;
      }
      touchDamage(e, dt);
      return;
    }
    let speed = e.speed;
    if (e.charge > 0) {
      e.charge -= dt;
      speed *= 2.2;
    } else {
      e.chargeCd -= dt;
      const trigger = e.boss ? 320 : 230;
      if (dist < trigger && e.chargeCd <= 0) {
        if (e.boss) {
          e.tele = 0.75;
          e.chargeCd = 2.3;
        } else {
          e.charge = 0.42;
          e.chargeCd = 1.28;
          e.charges += 1;
        }
      }
    }
    e.x += (dx / dist) * speed * dt;
    e.y += (dy / dist) * speed * dt;
    touchDamage(e, dt);
  }

  function updateSpear(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = Math.atan2(dy, dx);
    if (e.thrust > 0) {
      e.thrust -= dt;
      if (!e.thrustDid && e.thrust < 0.18) {
        e.thrustDid = true;
        if (dist < e.range + player.r + 6) hurtPlayer(e.dmg);
      }
    } else {
      e.thrustCd -= dt;
      if (dist > e.range * 0.82) {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      } else if (e.thrustCd <= 0) {
        e.thrust = e.boss ? 0.42 : 0.32;
        e.thrustDid = false;
        e.thrustCd = e.boss ? 0.72 : 0.95;
        e.thrusts += 1;
      }
    }
    touchDamage(e, dt);
  }

  function shootArrow(e) {
    const arrow = acquire(arrows, 48);
    if (!arrow) return;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    arrow.alive = true;
    arrow.x = e.x + (dx / dist) * (e.r + 8);
    arrow.y = e.y + (dy / dist) * (e.r + 8);
    arrow.vx = (dx / dist) * 310;
    arrow.vy = (dy / dist) * 310;
    arrow.life = 1.7;
    arrow.r = 4;
    arrow.damage = e.dmg;
  }

  function updateArcher(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = Math.atan2(dy, dx);
    const prefer = e.boss ? 150 : 188;
    let mx = dx;
    let my = dy;
    if (dist < prefer - 36) {
      mx = -dx;
      my = -dy;
    } else if (dist <= prefer + 48) {
      mx = -dy;
      my = dx;
    }
    const ml = Math.hypot(mx, my) || 1;
    if (e.windup <= 0) {
      e.x += (mx / ml) * e.speed * dt;
      e.y += (my / ml) * e.speed * dt;
    }
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        shootArrow(e);
        e.shots += 1;
        e.shot = e.boss ? 0.8 : 1.15;
      }
    } else {
      e.shot -= dt;
      if (e.shot <= 0 && dist < 360) e.windup = 0.36;
    }
    touchDamage(e, dt);
  }

  function updateSword(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = Math.atan2(dy, dx);
    e.x += (dx / dist) * e.speed * dt;
    e.y += (dy / dist) * e.speed * dt;
    touchDamage(e, dt);
  }

  function separate() {
    const live = [];
    for (const e of enemies) if (e.alive) live.push(e);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.r + b.r - 1;
        if (dist > 0 && dist < min) {
          const push = (min - dist) / 2;
          dx /= dist;
          dy /= dist;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  function clampBody(body) {
    body.x = Math.max(36, Math.min(WORLD - 36, body.x));
    body.y = Math.max(36, Math.min(WORLD - 36, body.y));
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      if (!e.alive) continue;
      const kind = e.boss ? e.archetype : e.kind;
      if (kind === "cavalry") updateCavalry(e, dt);
      else if (kind === "spear") updateSpear(e, dt);
      else if (kind === "archer") updateArcher(e, dt);
      else updateSword(e, dt);
      clampBody(e);
    }
    separate();
  }

  function updateArrows(dt) {
    for (const arrow of arrows) {
      if (!arrow.alive) continue;
      arrow.life -= dt;
      arrow.x += arrow.vx * dt;
      arrow.y += arrow.vy * dt;
      if (Math.hypot(arrow.x - player.x, arrow.y - player.y) < arrow.r + player.r) {
        arrow.alive = false;
        hurtPlayer(arrow.damage);
        continue;
      }
      if (arrow.life <= 0) arrow.alive = false;
    }
  }

  function updatePickups(dt) {
    const reach = (state._d || derived()).pickup;
    for (const gem of gems) {
      if (!gem.alive) continue;
      const dx = player.x - gem.x;
      const dy = player.y - gem.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < reach) {
        gem.x += (dx / dist) * 320 * dt;
        gem.y += (dy / dist) * 320 * dt;
      }
      if (dist < player.r + gem.r) {
        gem.alive = false;
        if (gem.xp > 0) {
          addXp(gem.xp);
          sfx.xp();
        }
        if (state.winQueued && state.mode === "playing") beginVictory();
      }
    }
    if (state.mode !== "playing") return;
    for (const chest of chests) {
      if (!chest.alive) continue;
      const dx = player.x - chest.x;
      const dy = player.y - chest.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < reach) {
        chest.x += (dx / dist) * 260 * dt;
        chest.y += (dy / dist) * 260 * dt;
      }
      if (dist < player.r + chest.r + 4) {
        chest.alive = false;
        openChest();
        return;
      }
    }
  }

  function updateSpawns(dt) {
    state.spawnT -= dt;
    state.eliteT -= dt;
    state.chestCd = Math.max(0, state.chestCd - dt);
    const cap = 58;
    const alive = enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
    if (state.spawnT <= 0 && alive < cap) {
      state.spawnT = Math.max(0.32, 0.95 - state.time / 220);
      const kind = KINDS[state.spawnN % 4];
      state.spawnN += 1;
      const ang = Math.random() * Math.PI * 2;
      const dist = 300 + Math.random() * 180;
      spawnEnemy(kind, player.x + Math.cos(ang) * dist, player.y + Math.sin(ang) * dist);
    }
    if (state.eliteT <= 0 && state.time > 16 && alive < cap) {
      state.eliteT = 14;
      const kind = KINDS[Math.floor(Math.random() * 4)];
      const ang = Math.random() * Math.PI * 2;
      spawnEnemy(kind, player.x + Math.cos(ang) * 260, player.y + Math.sin(ang) * 260, { elite: true });
    }
    if (!state.bossSpawned && state.time >= BOSS_AT) {
      state.bossSpawned = true;
      const meta = stageMeta();
      spawnEnemy(meta.bossKind, player.x + 20, player.y - 260, {
        boss: true,
        archetype: meta.bossKind,
        name: meta.boss,
      });
      state.mode = "milestone";
      syncMusic();
      sfx.milestone();
      emit("milestone");
    }
  }

  function updateFloats(dt) {
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].life -= dt;
      floats[i].y -= 18 * dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].life -= dt;
      if (bolts[i].life <= 0) bolts.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.life -= dt;
      ring.r += (ring.max - ring.r) * Math.min(1, dt * 6);
      if (ring.life <= 0) rings.splice(i, 1);
    }
  }

  function movePlayer(dt) {
    if (player.iframe > 0) player.iframe -= dt;
    let mx = 0;
    let my = 0;
    if (keys.has("arrowup") || keys.has("w") || keys.has("keyw")) my -= 1;
    if (keys.has("arrowdown") || keys.has("s") || keys.has("keys")) my += 1;
    if (keys.has("arrowleft") || keys.has("a") || keys.has("keya")) mx -= 1;
    if (keys.has("arrowright") || keys.has("d") || keys.has("keyd")) mx += 1;
    if (touch.active) {
      mx += touch.x;
      my += touch.y;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    if (len > 0.12) {
      const speed = (state._d || derived()).speed;
      player.x += mx * speed * dt;
      player.y += my * speed * dt;
      player.facing = Math.atan2(my, mx);
      if (!nearest(1)[0]) player.aim = player.facing;
    }
    clampBody(player);
    const d = state._d || derived();
    if (d.recovery > 0 && state.hp < d.maxHp && state.hp > 0) {
      state.hp = Math.min(d.maxHp, state.hp + d.recovery * 0.4 * dt);
    }
  }

  function update(dt) {
    if (state.mode !== "playing") return;
    state._d = derived();
    state.time += dt;
    if (state.shake > 0) state.shake -= dt;
    movePlayer(dt);
    updateWeapons(dt);
    if (state.mode !== "playing") return;
    updateSlashes(dt);
    updateProjectiles(dt);
    updatePuddles(dt);
    updateEnemies(dt);
    if (state.mode !== "playing") return;
    updateArrows(dt);
    updatePickups(dt);
    if (state.mode !== "playing") return;
    updateSpawns(dt);
    updateFloats(dt);
    if (state.time >= HOLD_AT && !state.winQueued && state.mode === "playing") {
      state.winQueued = true;
      state.holdWin = true;
      beginVictory();
    }
  }

  function ensureTerrain(force) {
    if (terrain && terrainStage === state.stage && !force) return;
    terrainStage = state.stage;
    const scale = 0.5;
    const c = document.createElement("canvas");
    c.width = Math.floor(WORLD * scale);
    c.height = Math.floor(WORLD * scale);
    const tg = c.getContext("2d");
    tg.fillStyle = state.stage === "chibi" ? "#d9c4a0" : "#e4cfa6";
    tg.fillRect(0, 0, c.width, c.height);
    tg.font = "18px Palatino, Georgia, serif";
    if (state.stage === "chibi") {
      tg.fillStyle = "#2c4158";
      tg.fillRect(0, 980 * scale, c.width, 640 * scale);
      const ships = [
        [620, 1360],
        [1280, 1420],
        [1200, 1360],
        [1960, 1480],
        [900, 1540],
        [1700, 1630],
        [2460, 1480],
      ];
      for (const [sx, sy] of ships) {
        tg.fillStyle = "#6b4b32";
        tg.fillRect(sx * scale, sy * scale, 110, 28);
        tg.fillStyle = "#c5332a";
        tg.fillRect(sx * scale + 48, sy * scale - 34, 8, 34);
        tg.fillStyle = "#f3e6cf";
        tg.fillRect(sx * scale + 56, sy * scale - 28, 18, 12);
      }
      tg.fillStyle = "#f3e6cf";
      tg.fillText("Yangtze", 780, 1480 * scale);
      tg.fillText("Wulin", 900, 1480 * scale);
      tg.fillStyle = "#1a120c";
      tg.fillText("Red Cliffs", 760, 1660 * scale);
    } else {
      tg.fillStyle = "#c4922f";
      tg.fillRect(0, 1120 * scale, c.width, 340 * scale);
      tg.fillStyle = "#8d6a24";
      tg.fillRect(0, 1120 * scale, c.width, 10);
      tg.fillRect(0, 1450 * scale, c.width, 10);
      tg.fillStyle = "#6a4516";
      tg.fillText("Yellow River", 760, 1490 * scale);
      tg.fillText("Baima Ford", 760, 1560 * scale);
    }
    terrain = c;
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = canvas.clientWidth || window.innerWidth || 390;
    viewH = canvas.clientHeight || window.innerHeight || 844;
    canvas.width = Math.max(1, Math.floor(viewW * dpr));
    canvas.height = Math.max(1, Math.floor(viewH * dpr));
  }

  function worldX(x) {
    return x - cam.x;
  }
  function worldY(y) {
    return y - cam.y;
  }

  function drawActor(kind, e, x, y) {
    const f = e.facing || 0;
    g.save();
    g.translate(x, y);
    g.rotate(f);
    if (kind === "cavalry") {
      g.fillStyle = "#3a2a1c";
      g.beginPath();
      g.ellipse(0, 5, e.r * 1.15, e.r * 0.52, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(e.r * 0.95, 1, e.r * 0.36, e.r * 0.26, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#24180f";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-8, 10);
      g.lineTo(-12, 18);
      g.moveTo(6, 10);
      g.lineTo(8, 18);
      g.stroke();
      g.fillStyle = state.stage === "chibi" ? "#243044" : "#8d1e18";
      g.fillRect(-5, -e.r * 0.85, 10, e.r * 0.62);
      g.fillStyle = "#e6c2a2";
      g.beginPath();
      g.arc(0, -e.r * 0.9, 4.4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = e.charge > 0 || e.tele > 0 ? "#c5332a" : "#c6a15b";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(6, -4);
      g.lineTo(e.r + (e.charge > 0 ? 26 : 16), -1);
      g.stroke();
    } else if (kind === "spear") {
      g.fillStyle = "#6d6a3e";
      g.fillRect(-6, -9, 12, 20);
      g.fillStyle = "#e6c2a2";
      g.beginPath();
      g.arc(0, -13, 4.3, 0, Math.PI * 2);
      g.fill();
      const reach = e.thrust > 0 ? Math.max(46, e.range * 0.85) : 36;
      g.strokeStyle = "#8a5a2a";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(8, 0);
      g.lineTo(reach, 0);
      g.stroke();
      g.fillStyle = "#e7e1d4";
      g.beginPath();
      g.moveTo(reach + 8, 0);
      g.lineTo(reach - 2, -4);
      g.lineTo(reach - 2, 4);
      g.fill();
    } else if (kind === "archer") {
      g.fillStyle = "#c6a56a";
      g.fillRect(-5, -8, 10, 18);
      g.fillStyle = "#e6c2a2";
      g.beginPath();
      g.arc(0, -12, 4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#5c3b22";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(2, 0, 11, -1.15, 1.15);
      g.stroke();
      if (e.windup > 0) {
        g.strokeStyle = "#f3e6cf";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(4, 0);
        g.lineTo(24, 0);
        g.stroke();
        g.fillStyle = "#1a120c";
        g.beginPath();
        g.moveTo(24, 0);
        g.lineTo(18, -3);
        g.lineTo(18, 3);
        g.fill();
      }
    } else {
      g.fillStyle = "#4a5560";
      g.fillRect(-7, -9, 14, 20);
      g.fillStyle = "#e6c2a2";
      g.beginPath();
      g.arc(0, -13, 4.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e2c56a";
      g.beginPath();
      g.arc(-9, 2, 7.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#d7dde6";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(6, 2);
      g.lineTo(20, -8);
      g.stroke();
    }
    g.restore();
  }

  function draw() {
    ensureTerrain(false);
    cam.x = Math.max(0, Math.min(WORLD - viewW, player.x - viewW / 2));
    cam.y = Math.max(0, Math.min(WORLD - viewH, player.y - viewH / 2));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#c4ae86";
    g.fillRect(0, 0, viewW, viewH);
    if (state.shake > 0 && !reduceMotion) {
      g.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
    }
    if (terrain) {
      g.drawImage(terrain, cam.x * 0.5, cam.y * 0.5, viewW * 0.5, viewH * 0.5, 0, 0, viewW, viewH);
    }
    for (const pool of puddles) {
      g.fillStyle = pool.color;
      g.globalAlpha = 0.45;
      g.beginPath();
      g.ellipse(worldX(pool.x), worldY(pool.y), pool.r, pool.r * 0.72, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    for (const gem of gems) {
      if (!gem.alive) continue;
      g.fillStyle = "#1b735c";
      g.beginPath();
      const x = worldX(gem.x);
      const y = worldY(gem.y);
      g.moveTo(x, y - 7);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 7);
      g.lineTo(x - 6, y);
      g.fill();
    }
    for (const chest of chests) {
      if (!chest.alive) continue;
      const x = worldX(chest.x);
      const y = worldY(chest.y);
      g.fillStyle = "#c6a15b";
      g.fillRect(x - 10, y - 8, 20, 14);
      g.fillStyle = "#f0d48a";
      g.fillRect(x - 11, y - 12, 22, 6);
      g.fillStyle = "#8d1e18";
      g.fillRect(x - 2, y - 8, 4, 14);
    }
    const live = enemies.filter((e) => e.alive).sort((a, b) => a.y - b.y);
    for (const e of live) {
      const kind = e.boss ? e.archetype : e.kind;
      state.seen[kind] = (state.seen[kind] || 0) + 1;
      const x = worldX(e.x);
      const y = worldY(e.y);
      if (e.boss && e.tele > 0) {
        g.strokeStyle = "rgba(197,51,42,0.85)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(worldX(player.x), worldY(player.y));
        g.stroke();
      }
      drawActor(kind, e, x, y);
      if (e.elite || e.boss) {
        g.strokeStyle = e.boss ? "#c5332a" : "#f0d48a";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, e.r + 8, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "#1a120c";
        g.font = "12px Palatino, Georgia, serif";
        g.textAlign = "center";
        g.fillText(e.name, x, y - e.r - 12);
      }
      if (e.boss || e.elite) {
        const bw = 28;
        g.fillStyle = "rgba(26,18,12,0.7)";
        g.fillRect(x - bw / 2, y + e.r + 6, bw, 4);
        g.fillStyle = "#c5332a";
        g.fillRect(x - bw / 2, y + e.r + 6, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
    for (const p of projectiles) {
      if (!p.alive) continue;
      const x = worldX(p.x);
      const y = worldY(p.y);
      g.save();
      g.translate(x, y);
      g.rotate(p.ang || 0);
      if (p.look === "knife") {
        g.strokeStyle = p.color;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-7, 0);
        g.lineTo(8, 0);
        g.stroke();
      } else if (p.look === "fire") {
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(0, 0, p.r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#fff4c8";
        g.beginPath();
        g.arc(-2, 0, p.r * 0.4, 0, Math.PI * 2);
        g.fill();
      } else if (p.look === "fan") {
        g.fillStyle = p.color;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.ellipse(0, 0, p.r + 4, p.r * 0.7, 0, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      } else if (p.look === "axe") {
        g.strokeStyle = "#6a4516";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-8, 0);
        g.lineTo(6, 0);
        g.stroke();
        g.fillStyle = p.color;
        g.beginPath();
        g.ellipse(8, 0, 7, 5, 0, 0, Math.PI * 2);
        g.fill();
      } else if (p.look === "cross") {
        g.strokeStyle = p.color;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-8, 0);
        g.lineTo(8, 0);
        g.moveTo(0, -8);
        g.lineTo(0, 8);
        g.stroke();
      } else if (p.kind === "bolt" || p.look === "bolt") {
        g.strokeStyle = p.color;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-12, 0);
        g.lineTo(10, 0);
        g.stroke();
      } else {
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(0, 0, p.r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    for (const arrow of arrows) {
      if (!arrow.alive) continue;
      g.save();
      g.translate(worldX(arrow.x), worldY(arrow.y));
      g.rotate(Math.atan2(arrow.vy, arrow.vx));
      g.strokeStyle = "#f3e6cf";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-8, 0);
      g.lineTo(7, 0);
      g.stroke();
      g.fillStyle = "#1a120c";
      g.beginPath();
      g.moveTo(9, 0);
      g.lineTo(4, -3);
      g.lineTo(4, 3);
      g.fill();
      g.restore();
    }
    for (const s of slashes) {
      if (s.delay > 0) continue;
      g.strokeStyle = s.color;
      g.lineWidth = 7;
      g.lineCap = "round";
      g.beginPath();
      g.arc(worldX(s.x), worldY(s.y), Math.max(24, s.r * 0.72), s.ang - s.arc / 2, s.ang + s.arc / 2);
      g.stroke();
    }
    for (const w of state.weapons) {
      const def = WEAPONS[w.id];
      if (!def || def.behavior !== "orbit") continue;
      const s = statsFor(w);
      const n = Math.max(1, s.count | 0);
      for (let i = 0; i < n; i++) {
        const a = w.spin + (i / n) * Math.PI * 2;
        const x = worldX(player.x + Math.cos(a) * s.range);
        const y = worldY(player.y + Math.sin(a) * s.range * 0.78);
        g.fillStyle = s.color;
        g.fillRect(x - 6, y - 8, 12, 16);
        g.strokeStyle = "#1a120c";
        g.strokeRect(x - 6, y - 8, 12, 16);
      }
    }
    const aura = state.weapons.find((w) => WEAPONS[w.id] && WEAPONS[w.id].behavior === "aura");
    if (aura) {
      const s = statsFor(aura);
      g.strokeStyle = s.color;
      g.globalAlpha = 0.75;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(worldX(player.x), worldY(player.y), s.range, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const bolt of bolts) {
      g.strokeStyle = bolt.color;
      g.lineWidth = 3;
      g.beginPath();
      const x = worldX(bolt.x);
      const y = worldY(bolt.y);
      g.moveTo(x, y - 90);
      g.lineTo(x - 6, y - 40);
      g.lineTo(x + 4, y - 20);
      g.lineTo(x, y);
      g.stroke();
    }
    for (const ring of rings) {
      g.strokeStyle = ring.color;
      g.globalAlpha = Math.max(0, ring.life * 2);
      g.lineWidth = 4;
      g.beginPath();
      g.arc(worldX(ring.x), worldY(ring.y), ring.r, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(worldX(player.x), worldY(player.y));
    g.rotate(player.aim || 0);
    if (player.iframe > 0 && Math.floor(player.iframe * 16) % 2 === 0) g.globalAlpha = 0.55;
    if (state.hero === "zhuge") {
      g.fillStyle = "#243044";
      g.beginPath();
      g.arc(0, 0, 13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f3e6cf";
      g.beginPath();
      g.ellipse(16, 0, 11, 6, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#1a120c";
      g.stroke();
    } else {
      g.fillStyle = "#1b735c";
      g.beginPath();
      g.arc(0, 0, 13, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#e2c56a";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(16, 0, 14, 0.2, 2.2);
      g.stroke();
    }
    g.restore();
    g.globalAlpha = 1;
    g.font = "bold 13px Palatino, Georgia, serif";
    g.textAlign = "center";
    for (const item of floats) {
      g.fillStyle = "#1a120c";
      g.fillText(item.text, worldX(item.x), worldY(item.y));
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!loop.last) loop.last = now;
    const delta = Math.min(0.1, (now - loop.last) / 1000);
    loop.last = now;
    if (state.mode === "playing") {
      loop.acc = (loop.acc || 0) + delta;
      let steps = 0;
      while (loop.acc >= STEP && steps < 3) {
        update(STEP);
        loop.acc -= STEP;
        steps += 1;
      }
    } else {
      loop.acc = 0;
      for (let i = bolts.length - 1; i >= 0; i--) {
        bolts[i].life -= delta;
        if (bolts[i].life <= 0) bolts.splice(i, 1);
      }
    }
    draw();
    if (hooks.onFrame) hooks.onFrame();
  }

  function weaponRows() {
    return state.weapons.map((w) => {
      const def = WEAPONS[w.id];
      const evolved = !!def.evolved;
      let note = "";
      if (!evolved && w.level >= def.max) {
        const mate = PASSIVES[def.evolveWith];
        note = mate ? `Evolves with ${mate.name}` : "";
      }
      return { id: w.id, name: def.name, level: w.level, evolved, note };
    });
  }

  function passiveRows() {
    return Object.keys(state.passives)
      .filter((id) => state.passives[id] > 0 && PASSIVES[id])
      .map((id) => ({ id, name: PASSIVES[id].name, level: state.passives[id] }));
  }

  function bossLive() {
    return enemies.find((e) => e.alive && e.boss) || null;
  }

  function snapshot() {
    const d = derived();
    const boss = bossLive();
    const meta = stageMeta();
    let objective = `${meta.boss} ${formatTime(Math.max(0, BOSS_AT - state.time))}`;
    if (state.bossSpawned && !state.bossDead) objective = meta.boss;
    if (state.bossDead) objective = "Hold";
    return {
      mode: state.mode,
      hero: state.hero,
      stage: state.stage,
      hp: state.hp,
      maxHp: d.maxHp,
      level: state.level,
      xp: state.xp,
      xpNeed: xpNeeded(state.level),
      kills: state.kills,
      time: state.time,
      x: player.x,
      y: player.y,
      fired: state.fired,
      holdFire: state.holdFire,
      weapons: weaponRows(),
      passives: { ...state.passives },
      choices: state.choices.map(present),
      enemies: enemies
        .filter((e) => e.alive)
        .map((e) => ({
          kind: e.kind,
          x: e.x,
          y: e.y,
          sx: e.sx,
          sy: e.sy,
          thrusts: e.thrusts,
          charges: e.charges,
          shots: e.shots,
          windup: e.windup,
          elite: e.elite,
          boss: e.boss,
          name: e.name,
        })),
      arrows: arrows.filter((a) => a.alive).length,
      projectiles: projectiles.filter((p) => p.alive).length,
      seen: { ...state.seen },
      hudWeapon: hudWeapon(),
      objective,
      boss: boss
        ? { name: boss.name, hp: boss.hp, max: boss.maxHp }
        : null,
      muted,
    };
  }

  function hudWeapon() {
    const w = state.weapons[0];
    if (!w || !WEAPONS[w.id]) return "";
    const extra = state.weapons.length - 1;
    const name = WEAPONS[w.id].short;
    return extra > 0 ? `${name} +${extra}` : name;
  }

  function getPause() {
    const d = derived();
    return {
      hp: `${Math.ceil(state.hp)} / ${d.maxHp}`,
      speed: Math.round(d.speed),
      damage: `x${d.damage.toFixed(2)}`,
      area: `x${d.area.toFixed(2)}`,
      cooldown: `x${d.cooldown.toFixed(2)}`,
      pickup: Math.round(d.pickup),
      armor: `x${d.armor.toFixed(2)}`,
      amount: d.amount,
      duration: `x${d.duration.toFixed(2)}`,
      recovery: d.recovery,
      time: formatTime(state.time),
      kills: state.kills,
      level: state.level,
      weapons: weaponRows(),
      passives: passiveRows(),
    };
  }

  function endCopy() {
    const meta = stageMeta();
    if (state.mode === "victory") return state.holdWin ? meta.hold : meta.victory;
    return meta.defeat;
  }

  const debug = {
    getState: snapshot,
    getPause,
    audio: audioDebug,
    setRoster,
    showTitle,
    holdFire(v) {
      state.holdFire = !!v;
    },
    clearEnemies() {
      for (const e of enemies) e.alive = false;
    },
    resetSeen() {
      state.seen = blankSeen();
    },
    spawn(kind, x, y, hp) {
      return spawnEnemy(kind, x, y, { hp });
    },
    spawnElite(kind, x, y) {
      return spawnEnemy(kind, x, y, { elite: true, hp: 40 });
    },
    slayKind(kind) {
      const e = enemies.find((item) => item.alive && item.kind === kind && !item.boss);
      if (e) killEnemy(e);
    },
    setWeapon(id, level) {
      let w = state.weapons.find((item) => item.id === id);
      if (!w) {
        w = { id, level: 1, cd: 0.1, spin: 0, soundCd: 0, tick: 0 };
        state.weapons.push(w);
      }
      w.level = level;
    },
    addPassive(id, n) {
      if (!PASSIVES[id]) return;
      state.passives[id] = Math.max(pass(id), n);
    },
    forceLevelUp() {
      state.levelUps += 1;
      if (state.mode === "playing" || state.mode === "paused") {
        if (state.mode === "paused") state.held = false;
        openLevel();
      }
    },
    hurt(n) {
      hurtPlayer(n);
    },
    killBoss() {
      const boss = enemies.find((e) => e.alive && e.boss);
      if (boss) killEnemy(boss);
    },
    quiet() {
      state.spawnT = 9999;
      state.eliteT = 9999;
    },
    pause() {
      setPaused(true);
    },
    resume() {
      setPaused(false);
    },
  };

  ensureTerrain(true);
  syncMusic();

  return {
    setHooks(next) {
      hooks.onFrame = next.onFrame || null;
      hooks.onEvent = next.onEvent || null;
    },
    startRun,
    showTitle,
    setRoster,
    choose,
    setPaused,
    continueMilestone,
    holdForDive,
    releaseHold,
    toggleMute,
    getMuted: () => muted,
    getMode: () => state.mode,
    getState: snapshot,
    getPause,
    getChoices: () => state.choices.map(present),
    getBest() {
      const save = loadSave();
      return {
        time: formatTime(save.bestTime || 0),
        kills: save.bestKills || 0,
        level: save.bestLevel || 0,
      };
    },
    getRoster() {
      const hero = heroMeta();
      const stage = STAGES[hero.stage];
      const weapon = WEAPONS[hero.weapon];
      return {
        hero: state.hero,
        heroName: hero.name,
        courtesy: hero.courtesy,
        stage: hero.stage,
        stageName: stage.name,
        place: stage.place,
        year: stage.year,
        weapon: weapon.name,
        blurb: hero.blurb,
      };
    },
    endCopy,
    milestoneCopy: () => stageMeta().milestone,
    setKeys(down, code) {
      const id = String(code || "").toLowerCase();
      if (down) keys.add(id);
      else keys.delete(id);
    },
    setTouch(active, x, y) {
      touch.active = !!active;
      touch.x = x || 0;
      touch.y = y || 0;
    },
    clearInput() {
      keys.clear();
      touch.active = false;
    },
    resize,
    startLoop() {
      resize();
      if (!raf) raf = requestAnimationFrame(loop);
    },
    debug,
  };
}
