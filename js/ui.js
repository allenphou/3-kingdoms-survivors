import { allEntries, getEntry } from "./content.js";
import { mountMap } from "./map.js";

function eventElement(event) {
  const target = event.target;
  if (!target) return null;
  if (target.nodeType === 1) return target;
  return target.parentElement || null;
}

function show(el, on) {
  if (!el) return;
  el.classList.toggle("is-open", !!on);
  if (on) el.removeAttribute("hidden");
  else el.setAttribute("hidden", "");
}

export function bindUI(game) {
  const title = document.getElementById("screen-title");
  const hud = document.getElementById("hud");
  const hint = document.getElementById("hint");
  const stick = document.getElementById("stick");
  const stickKnob = document.getElementById("stick-knob");
  const levelup = document.getElementById("levelup");
  const chest = document.getElementById("chest");
  const pause = document.getElementById("pause");
  const milestone = document.getElementById("milestone");
  const victory = document.getElementById("victory");
  const gameover = document.getElementById("gameover");
  const codex = document.getElementById("codex");
  const dive = document.getElementById("dive");
  const atlas = document.getElementById("atlas");
  const toast = document.getElementById("toast");
  const bossMeter = document.getElementById("boss-meter");

  const overlays = { codex: false, dive: false, atlas: false };
  let toastTimer = 0;
  let stickId = null;

  mountMap(document.getElementById("title-map"));
  mountMap(document.getElementById("atlas-map"));
  paintCodex();
  paintRoster();
  paintBest();
  paintMute();

  game.setHooks({
    onFrame() {
      const mode = game.getMode();
      if (mode === "playing" || mode === "paused") paintHud();
    },
    onEvent(type) {
      if (type === "start") {
        show(title, false);
        hud.hidden = false;
        hint.hidden = false;
        closeAllOverlays(true);
        hideModals();
        paintHud();
      } else if (type === "title") {
        show(title, true);
        hud.hidden = true;
        hint.hidden = true;
        stick.hidden = true;
        hideModals();
        closeAllOverlays(true);
        paintRoster();
        paintBest();
      } else if (type === "levelup") {
        renderChoices(document.getElementById("levelup-cards"), game.getChoices());
        const st = game.getState();
        document.getElementById("levelup-kicker").textContent = `Level ${st.level}`;
        show(levelup, true);
      } else if (type === "chest") {
        renderChoices(document.getElementById("chest-cards"), game.getChoices());
        show(chest, true);
      } else if (type === "paused") {
        paintPause();
        show(pause, true);
      } else if (type === "resume") {
        show(levelup, false);
        show(chest, false);
        show(pause, false);
        show(milestone, false);
      } else if (type === "milestone") {
        document.getElementById("milestone-copy").textContent = game.milestoneCopy();
        show(milestone, true);
      } else if (type === "victory") {
        hideModals();
        document.getElementById("victory-copy").textContent = game.endCopy();
        paintScore(document.getElementById("victory-score"));
        show(victory, true);
      } else if (type === "gameover") {
        hideModals();
        document.getElementById("gameover-copy").textContent = game.endCopy();
        paintScore(document.getElementById("gameover-score"));
        show(gameover, true);
      } else if (type === "roster") {
        paintRoster();
        const roster = game.getRoster();
        popToast(`${roster.heroName}, ${roster.stageName}`);
      } else if (type === "mute") {
        paintMute();
      }
    },
  });

  document.addEventListener("click", (event) => {
    const el = eventElement(event);
    if (!el || !el.closest) return;
    const hit = el.closest("[data-choice], [data-hero], [data-entry], button");
    if (!hit) return;
    if (hit.dataset.choice != null && hit.closest("#levelup, #chest")) {
      game.choose(Number(hit.dataset.choice));
      return;
    }
    if (hit.dataset.hero) {
      game.setRoster(hit.dataset.hero);
      return;
    }
    if (hit.dataset.entry) {
      openDive(hit.dataset.entry);
      return;
    }
    const id = hit.id;
    if (id === "btn-start") game.startRun();
    else if (id === "btn-fight") {
      closeAllOverlays(false);
      game.startRun(hit.dataset.stage || undefined);
    } else if (id === "btn-pause") game.setPaused(true);
    else if (id === "btn-resume") game.setPaused(false);
    else if (id === "btn-continue") game.continueMilestone();
    else if (id === "btn-again" || id === "btn-retry") game.startRun(game.getState().stage);
    else if (id === "btn-title" || id === "btn-title-dead") game.showTitle();
    else if (id === "btn-mute" || id === "btn-mute-title") game.toggleMute();
    else if (id === "btn-codex" || id === "btn-codex-hud" || id === "btn-codex-pause" || id === "btn-codex-end") openCodex();
    else if (id === "btn-map" || id === "btn-map-pause" || id === "btn-map-end") openAtlas();
    else if (id === "btn-codex-close") closeCodex();
    else if (id === "btn-dive-close") closeDive();
    else if (id === "btn-atlas-close") closeAtlas();
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key;
    if (key === "m" || key === "M") {
      if (event.repeat) return;
      game.toggleMute();
      return;
    }
    if (key === "Escape" || key === "p" || key === "P") {
      if (closeTopOverlay()) return;
      const mode = game.getMode();
      if (key === "Escape" && mode === "milestone") {
        game.continueMilestone();
        return;
      }
      if (mode === "paused") game.setPaused(false);
      else if (mode === "playing") game.setPaused(true);
      return;
    }
    if (key === "1" || key === "2" || key === "3") {
      const mode = game.getMode();
      if ((mode === "levelup" || mode === "chest") && !overlays.dive) game.choose(Number(key) - 1);
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(key)) event.preventDefault();
    game.setKeys(true, event.code || key);
  });

  window.addEventListener("keyup", (event) => {
    game.setKeys(false, event.code || event.key);
  });

  const app = document.getElementById("app");
  app.addEventListener("pointerdown", onPointerDown);
  app.addEventListener("pointermove", onPointerMove);
  app.addEventListener("pointerup", onPointerUp);
  app.addEventListener("pointercancel", onPointerUp);

  function onPointerDown(event) {
    if (game.getMode() !== "playing") return;
    const el = eventElement(event);
    if (!el || el.closest("button, .modal, .sheet, a")) return;
    stickId = event.pointerId;
    stick.hidden = false;
    stick.style.left = `${event.clientX}px`;
    stick.style.top = `${event.clientY}px`;
    stickKnob.style.left = "34px";
    stickKnob.style.top = "34px";
    game.setTouch(true, 0, 0);
  }

  function onPointerMove(event) {
    if (event.pointerId !== stickId) return;
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const max = 36;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(max, len);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    stickKnob.style.left = `${34 + nx}px`;
    stickKnob.style.top = `${34 + ny}px`;
    game.setTouch(true, dx / max, dy / max);
  }

  function onPointerUp(event) {
    if (event.pointerId !== stickId) return;
    stickId = null;
    stick.hidden = true;
    game.setTouch(false, 0, 0);
  }

  function hideModals() {
    for (const el of [levelup, chest, pause, milestone, victory, gameover]) show(el, false);
  }

  function anyOverlay() {
    return overlays.codex || overlays.dive || overlays.atlas;
  }

  function lockSim() {
    if (!anyOverlay()) return;
    game.holdForDive();
  }

  function openCodex() {
    const was = anyOverlay();
    overlays.codex = true;
    show(codex, true);
    if (!was) lockSim();
  }

  function openAtlas() {
    const was = anyOverlay();
    overlays.atlas = true;
    show(atlas, true);
    if (!was) lockSim();
  }

  function openDive(id) {
    const entry = getEntry(id);
    if (!entry) return;
    const was = anyOverlay();
    overlays.dive = true;
    document.getElementById("dive-title").textContent = entry.title;
    document.getElementById("dive-role").textContent = entry.role;
    document.getElementById("dive-summary").textContent = entry.summary;
    const body = document.getElementById("dive-body");
    body.replaceChildren();
    for (const text of entry.paragraphs) {
      const p = document.createElement("p");
      p.textContent = text;
      body.append(p);
    }
    const fight = document.getElementById("btn-fight");
    if (entry.playable) {
      fight.hidden = false;
      fight.dataset.stage = entry.id;
      fight.textContent = entry.id === "chibi" ? "Fight Red Cliffs" : "Fight Baima";
    } else {
      fight.hidden = true;
      fight.dataset.stage = "";
    }
    show(dive, true);
    if (!was) lockSim();
  }

  function closeCodex() {
    overlays.codex = false;
    show(codex, false);
    releaseIfClear();
  }

  function closeAtlas() {
    overlays.atlas = false;
    show(atlas, false);
    releaseIfClear();
  }

  function closeDive() {
    overlays.dive = false;
    show(dive, false);
    releaseIfClear();
  }

  function releaseIfClear() {
    if (!anyOverlay()) game.releaseHold();
  }

  function closeTopOverlay() {
    if (overlays.dive) {
      closeDive();
      return true;
    }
    if (overlays.atlas) {
      closeAtlas();
      return true;
    }
    if (overlays.codex) {
      closeCodex();
      return true;
    }
    return false;
  }

  function closeAllOverlays(release) {
    overlays.codex = false;
    overlays.dive = false;
    overlays.atlas = false;
    show(codex, false);
    show(dive, false);
    show(atlas, false);
    if (release) game.releaseHold();
  }

  function paintHud() {
    const st = game.getState();
    document.getElementById("hud-time").textContent = format(st.time);
    document.getElementById("hud-level").textContent = String(st.level);
    document.getElementById("hud-kills").textContent = String(st.kills);
    document.getElementById("hud-hp").textContent = `${Math.ceil(st.hp)}`;
    document.getElementById("hud-xp").textContent = `${st.xp}/${st.xpNeed}`;
    document.getElementById("hud-weapon").textContent = st.hudWeapon;
    document.getElementById("hud-objective").textContent = st.objective;
    hint.hidden = st.time > 5;
    if (st.boss) {
      bossMeter.hidden = false;
      document.getElementById("boss-name").textContent = st.boss.name;
      document.getElementById("boss-fill").style.width = `${Math.max(0, (st.boss.hp / st.boss.max) * 100)}%`;
    } else {
      bossMeter.hidden = true;
    }
  }

  function paintPause() {
    const panel = game.getPause();
    const stats = document.getElementById("pause-stats");
    const rows = [
      ["HP", panel.hp],
      ["Move Speed", panel.speed],
      ["Damage", panel.damage],
      ["Area", panel.area],
      ["Cooldown", panel.cooldown],
      ["Pickup Range", panel.pickup],
      ["Armor", panel.armor],
      ["Amount", panel.amount],
      ["Duration", panel.duration],
      ["Recovery", panel.recovery],
    ];
    stats.replaceChildren();
    for (const [label, value] of rows) {
      const wrap = document.createElement("div");
      const name = document.createElement("span");
      name.textContent = label;
      const strong = document.createElement("strong");
      strong.textContent = String(value);
      wrap.append(name, strong);
      stats.append(wrap);
    }
    const weapons = document.getElementById("pause-weapons");
    weapons.replaceChildren();
    for (const weapon of panel.weapons) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = weapon.name;
      const meta = document.createElement("span");
      if (weapon.evolved) {
        meta.className = "badge";
        meta.textContent = "Evolved";
      } else {
        meta.textContent = `Lv ${weapon.level}`;
      }
      li.append(name, meta);
      weapons.append(li);
      if (weapon.note) {
        const note = document.createElement("li");
        note.className = "loadout-note";
        note.textContent = weapon.note;
        weapons.append(note);
      }
    }
    const passives = document.getElementById("pause-passives");
    passives.replaceChildren();
    if (!panel.passives.length) {
      const li = document.createElement("li");
      li.textContent = "None yet";
      passives.append(li);
    } else {
      for (const item of panel.passives) {
        const li = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = item.name;
        const meta = document.createElement("span");
        meta.textContent = `Lv ${item.level}`;
        li.append(name, meta);
        passives.append(li);
      }
    }
  }

  function renderChoices(root, choices) {
    root.replaceChildren();
    choices.forEach((choice, index) => {
      const card = document.createElement("article");
      card.className = "choice";
      card.dataset.choice = String(index);
      const mark = document.createElement("div");
      mark.className = "choice-mark";
      mark.textContent = (choice.name || "?").slice(0, 1);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-pick";
      btn.dataset.choice = String(index);
      const kicker = document.createElement("p");
      kicker.className = "choice-kicker";
      kicker.textContent = choice.kicker;
      const name = document.createElement("p");
      name.className = "choice-name";
      name.textContent = choice.name;
      const desc = document.createElement("p");
      desc.className = "choice-desc";
      desc.textContent = choice.desc;
      btn.append(kicker, name, desc);
      card.append(mark, btn);
      root.append(card);
    });
  }

  function paintCodex() {
    const list = document.getElementById("codex-list");
    list.replaceChildren();
    for (const entry of allEntries()) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "codex-row";
      btn.dataset.entry = entry.id;
      const strong = document.createElement("strong");
      strong.textContent = entry.title;
      const small = document.createElement("small");
      small.textContent = entry.role;
      btn.append(strong, small);
      list.append(btn);
    }
  }

  function paintRoster() {
    const roster = game.getRoster();
    const guan = document.getElementById("dock-guan");
    const zhuge = document.getElementById("dock-zhuge");
    guan.setAttribute("aria-pressed", roster.hero === "guan" ? "true" : "false");
    zhuge.setAttribute("aria-pressed", roster.hero === "zhuge" ? "true" : "false");
    document.getElementById("start-label").textContent =
      roster.stage === "chibi" ? "Begin at Red Cliffs" : "Begin at Baima";
    document.getElementById("weapon-title").textContent = roster.weapon;
    document.getElementById("weapon-blurb").textContent = roster.blurb;
    document.getElementById("stage-name").textContent = roster.stageName;
    document.getElementById("stage-place").textContent = `${roster.place}, ${roster.year}`;
    document.getElementById("hero-name").textContent = `${roster.heroName}, ${roster.courtesy}`;
  }

  function paintBest() {
    const best = game.getBest();
    document.getElementById("best-line").textContent =
      `Best ${best.time} - ${best.kills} kills - Lv ${best.level}`;
  }

  function paintMute() {
    const on = !game.getMuted();
    for (const id of ["btn-mute", "btn-mute-title"]) {
      const btn = document.getElementById(id);
      if (!btn) continue;
      btn.textContent = on ? "Audio" : "Muted";
      btn.setAttribute("aria-pressed", on ? "false" : "true");
      btn.setAttribute("aria-label", on ? "Mute audio" : "Unmute audio");
    }
  }

  function paintScore(el) {
    const st = game.getState();
    el.textContent = `${format(st.time)} - ${st.kills} kills - Lv ${st.level}`;
  }

  function popToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 1600);
  }

  function format(t) {
    const s = Math.max(0, Math.floor(t));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
}
