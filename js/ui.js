import { allEntries, getEntry } from "./content.js";
import { onSpeechNote, speak } from "./speech.js";
import { mountMap } from "./map.js";

function el(id) {
  return document.getElementById(id);
}

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

export function bindUI(game) {
  const titleMap = el("title-map");
  const atlasMap = el("atlas-map");
  if (titleMap) mountMap(titleMap);
  if (atlasMap) mountMap(atlasMap);

  let codexOpen = false;
  let diveOpen = false;
  let atlasOpen = false;
  let held = false;
  let paintedMode = "";
  let choiceRef = null;
  let noticeKey = "";
  let noteTimer = 0;
  let toastTimer = 0;
  let pointerId = null;
  let origin = null;

  const stick = el("stick");
  const knob = el("stick-knob");

  onSpeechNote((text) => {
    const note = el("speech-note");
    note.hidden = false;
    note.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      note.hidden = true;
    }, 5600);
  });

  function syncOverlays() {
    el("codex").classList.toggle("is-open", codexOpen);
    el("dive").classList.toggle("is-open", diveOpen);
    el("atlas").classList.toggle("is-open", atlasOpen);
  }

  function releaseIfClear() {
    if (!diveOpen && !atlasOpen && !codexOpen && held) {
      held = false;
      game.releaseHold();
    }
  }

  function openLayer() {
    if (!diveOpen && !atlasOpen && !codexOpen) held = game.holdForDive() || held;
  }

  function openCodex() {
    openLayer();
    codexOpen = true;
    syncOverlays();
  }

  function openAtlas() {
    openLayer();
    atlasOpen = true;
    syncOverlays();
  }

  function openDive(id) {
    const entry = getEntry(id);
    if (!entry) return;
    renderDive(entry);
    openLayer();
    diveOpen = true;
    syncOverlays();
  }

  function closeTop() {
    if (diveOpen) diveOpen = false;
    else if (atlasOpen) atlasOpen = false;
    else if (codexOpen) codexOpen = false;
    else return false;
    syncOverlays();
    releaseIfClear();
    return true;
  }

  function goTitle() {
    game.showTitle();
    diveOpen = false;
    atlasOpen = false;
    codexOpen = false;
    held = false;
    game.releaseHold();
    syncOverlays();
    endStick();
  }

  function goRun(stage) {
    diveOpen = false;
    atlasOpen = false;
    codexOpen = false;
    held = false;
    syncOverlays();
    game.releaseHold();
    endStick();
    game.clearInput();
    game.startRun(stage);
  }

  function renderCodex() {
    const list = el("codex-list");
    list.replaceChildren();
    for (const entry of allEntries()) {
      const row = node("div", "codex-item");
      const btn = node("button", "codex-row");
      btn.type = "button";
      btn.dataset.entry = entry.id;
      const seal = node("div", "codex-seal", entry.seal);
      const body = node("div");
      body.append(node("strong", "", `${entry.en}  ${entry.zh}`));
      body.append(node("small", "", entry.py));
      body.append(node("em", "", entry.listEn));
      btn.append(seal, body);
      const hear = node("button", "speak", "听");
      hear.type = "button";
      hear.dataset.speak = entry.zh;
      hear.setAttribute("aria-label", `Pronounce ${entry.zh} ${entry.py}`);
      row.append(btn, hear);
      list.append(row);
    }
  }

  function renderNames(entry) {
    const row = node("div", "chip-row");
    for (const name of entry.names || []) {
      const hear = node("button", "speak", "听");
      hear.type = "button";
      hear.dataset.speak = name.zh;
      hear.setAttribute("aria-label", `Pronounce ${name.zh} ${name.py}`);
      const label = node("span");
      label.lang = "zh-Hans";
      label.textContent = name.zh;
      const py = node("small", "", ` ${name.py}`);
      if (name.entry && name.entry !== entry.id) {
        const link = node("button", "chip");
        link.type = "button";
        link.dataset.entry = name.entry;
        link.append(label, document.createTextNode(` ${name.en}`));
        row.append(hear, link);
      } else {
        hear.append(document.createTextNode(" "), label, py);
        row.append(hear);
      }
    }
    return row;
  }

  function renderDive(entry) {
    const sheet = el("dive-sheet");
    sheet.replaceChildren();
    const head = node("div", "modal-head");
    const titles = node("div");
    titles.append(node("p", "seal-line", `${entry.roleZh || "典籍"} · ${entry.roleEn || "Codex"}`));
    const h = node("h2", "", "");
    h.id = "dive-title";
    const zh = node("span");
    zh.lang = "zh-Hans";
    zh.textContent = entry.zh;
    h.append(zh, document.createTextNode(` · ${entry.en}`));
    titles.append(h);
    titles.append(node("p", "py-line", entry.py));
    const close = node("button", "hud-btn close-btn", "关");
    close.type = "button";
    close.id = "btn-dive-close";
    close.setAttribute("aria-label", "Close 关闭");
    head.append(titles, close);
    sheet.append(head);

    if (entry.stage === "soon") {
      sheet.append(node("p", "soon-banner", "Coming Soon · 尚未出战"));
    }
    if (entry.stage === "play") {
      const fight = node("button", "btn");
      fight.type = "button";
      fight.id = "btn-fight";
      const redCliffs = entry.id === "chibi";
      fight.dataset.stage = redCliffs ? "chibi" : "baima";
      fight.append(node("span", "btn-main", redCliffs ? "出战 · Fight Red Cliffs" : "出战 · Fight Baima"));
      fight.append(node("small", "", "chū zhàn"));
      sheet.append(fight);
    }

    sheet.append(renderNames(entry));

    if (entry.lenses) {
      const lenses = node("div", "lenses");
      for (const lens of entry.lenses) {
        const card = node("div", "lens");
        card.append(node("b", "", `${lens.kZh} · ${lens.kEn}`));
        card.append(node("p", "", lens.en));
        const zhP = node("p");
        zhP.lang = "zh-Hans";
        zhP.textContent = lens.zh;
        card.append(zhP);
        lenses.append(card);
      }
      sheet.append(lenses);
    }

    for (const block of entry.blocks || []) {
      const section = node("section", "dive-block prose");
      const title = node("h3");
      const zhH = node("span");
      zhH.lang = "zh-Hans";
      zhH.textContent = block.hZh;
      title.append(zhH, document.createTextNode(` · ${block.hEn}`));
      section.append(title);
      const count = Math.max(block.en.length, block.zh.length);
      for (let i = 0; i < count; i++) {
        if (block.en[i]) section.append(node("p", "", block.en[i]));
        if (block.zh[i]) {
          const p = node("p", "lang-zh");
          p.lang = "zh-Hans";
          p.textContent = block.zh[i];
          section.append(p);
        }
      }
      sheet.append(section);
    }
  }

  function renderChoices(choices) {
    const wrap = el("levelup-cards");
    wrap.replaceChildren();
    choices.forEach((choice, index) => {
      const card = node("article", "choice");
      card.append(node("div", "choice-seal", choice.seal));
      const pick = node("button", "choice-pick");
      pick.type = "button";
      pick.dataset.choice = String(index);
      pick.append(node("p", "choice-kicker", `${choice.tagEn} ${choice.tagZh} · ${choice.rank}`));
      pick.append(node("p", "choice-name", `${choice.en} · ${choice.zh}`));
      pick.append(node("p", "choice-desc", choice.blurbEn));
      const descZh = node("p", "choice-desc");
      descZh.lang = "zh-Hans";
      descZh.textContent = choice.blurbZh;
      pick.append(descZh);
      const about = node("button", "chip", "典");
      about.type = "button";
      about.dataset.entry = choice.entry || "about";
      about.setAttribute("aria-label", `About ${choice.en}`);
      card.append(pick, about);
      wrap.append(card);
    });
  }

  function fillStats(target, view) {
    target.replaceChildren();
    const rows = [
      ["Time 时间", view.timeLabel],
      ["Kills 斩敌", String(view.kills)],
      ["Level 等级", String(view.level)],
      ["Best 最佳", view.bestTime > 0 ? view.bestTimeLabel : "—"],
    ];
    for (const [k, v] of rows) {
      const wrap = node("div");
      wrap.append(node("dt", "", k), node("dd", "", v));
      target.append(wrap);
    }
  }

  function showToast(text) {
    const toast = el("toast");
    toast.hidden = false;
    toast.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function paintMute(muted) {
    const btn = el("btn-mute");
    btn.setAttribute("aria-pressed", muted ? "true" : "false");
    btn.textContent = muted ? "静" : "音";
    btn.setAttribute("aria-label", muted ? "Unmute 恢复声音" : "Mute 静音");
  }

  function endStick() {
    pointerId = null;
    origin = null;
    stick.hidden = true;
    knob.style.left = "34px";
    knob.style.top = "34px";
    game.setTouch(0, 0, false);
  }

  let scrollKey = "";

  function renderScroll(view) {
    const q = view.question;
    if (!q) return;
    el("scroll-ask-en").textContent = q.askEn;
    el("scroll-ask-zh").textContent = q.askZh;
    const terms = el("scroll-terms");
    terms.replaceChildren();
    for (const term of q.terms || []) {
      const hear = node("button", "speak", "听");
      hear.type = "button";
      hear.dataset.speak = term.zh;
      hear.setAttribute("aria-label", `Pronounce ${term.zh} ${term.py}`);
      const label = node("span");
      label.lang = "zh-Hans";
      label.textContent = term.zh;
      hear.append(document.createTextNode(" "), label, node("small", "", ` ${term.py}`));
      terms.append(hear);
    }
    const choices = el("scroll-choices");
    choices.replaceChildren();
    q.choices.forEach((choice, index) => {
      const btn = node("button", "btn btn-secondary scroll-choice");
      btn.type = "button";
      btn.dataset.scrollChoice = String(index);
      if (view.scrollGraded) {
        btn.disabled = true;
        if (index === q.answer) btn.classList.add("is-right");
        else if (index === view.scrollPick) btn.classList.add("is-wrong");
      }
      btn.append(node("span", "btn-main", choice.en));
      const zh = node("p");
      zh.lang = "zh-Hans";
      zh.textContent = choice.zh;
      btn.append(zh);
      const row = node("div", "scroll-choice-row");
      row.append(btn);
      if (choice.speak) {
        const hear = node("button", "speak", "听");
        hear.type = "button";
        hear.dataset.speak = choice.speak;
        hear.setAttribute("aria-label", `Pronounce ${choice.speak}`);
        row.append(hear);
      }
      choices.append(row);
    });
    const result = el("scroll-result");
    const fact = el("scroll-fact");
    const cont = el("btn-scroll-continue");
    if (!view.scrollGraded) {
      result.hidden = true;
      fact.hidden = true;
      cont.hidden = true;
      return;
    }
    const reward = {
      rank: "Correct. The weapon rises a rank. 答对了，兵器升一阶。",
      might: "Correct. The weapon is already at the top, so might and a heal arrive instead. 答对了。兵器已满，改为武威和回复。",
      heal: "Correct. A heal, since the weapon and might are full. 答对了。兵器和武威都满了，改为回复。",
      consolation: "Not quite. The record is below, and the line still steadies you. 这一问没有答中。史实写在下面，气血和一点经验仍会回来。",
    };
    result.hidden = false;
    result.textContent = reward[view.scrollReward] || reward.consolation;
    fact.hidden = false;
    el("scroll-fact-en").textContent = q.factEn;
    el("scroll-fact-zh").textContent = q.factZh;
    const hear = el("scroll-fact-hear");
    hear.dataset.speak = q.factSpeak || "";
    hear.setAttribute("aria-label", `Pronounce ${q.factSpeak || ""}`);
    cont.hidden = false;
  }

  function paintRoster(view) {
    const zhuge = view.hero === "zhuge";
    el("card-guan").classList.toggle("is-selected", !zhuge);
    el("card-zhuge").classList.toggle("is-selected", zhuge);
    el("stage-card").classList.toggle("is-selected", !zhuge);
    el("stage-card-chibi").classList.toggle("is-selected", zhuge);
    const guan = el("pick-guan");
    const kongming = el("pick-zhuge");
    guan.textContent = zhuge ? "选用 · Select" : "选用 · Selected";
    kongming.textContent = zhuge ? "选用 · Selected" : "选用 · Select";
    guan.setAttribute("aria-pressed", zhuge ? "false" : "true");
    kongming.setAttribute("aria-pressed", zhuge ? "true" : "false");
    el("dock-guan").setAttribute("aria-pressed", zhuge ? "false" : "true");
    el("dock-zhuge").setAttribute("aria-pressed", zhuge ? "true" : "false");
    const label = zhuge ? "出战 · Zhuge Liang at Red Cliffs" : "出战 · Guan Yu at Baima";
    if (el("start-label").textContent !== label) el("start-label").textContent = label;
    el("weapon-seal").textContent = zhuge ? "扇" : "刀";
    el("weapon-kicker").textContent = zhuge ? "Weapon 兵器 · Yǔshàn" : "Weapon 兵器 · Qīnglóng Yǎnyuèdāo";
    el("weapon-title").textContent = zhuge ? "Feather Fan" : "Green Dragon Crescent Blade";
    el("weapon-zh").textContent = zhuge ? "羽扇" : "青龙偃月刀";
    el("weapon-note").textContent = zhuge
      ? " · the later image. East wind and fire, as a ranged weapon"
      : " · the Song-dynasty shape, later Guan Yu's blade in the Romance";
    const weaponSpeak = zhuge ? "羽扇" : "青龙偃月刀";
    const speak = el("weapon-speak");
    speak.dataset.speak = weaponSpeak;
    speak.setAttribute("aria-label", `Pronounce ${weaponSpeak}`);
    const spoken = speak.querySelector("[lang]");
    if (spoken) spoken.textContent = weaponSpeak;
    el("chip-weapon").dataset.entry = zhuge ? "feather-fan" : "weapon";
  }

  function paint(view) {
    const onTitle = view.mode === "title";
    el("screen-title").classList.toggle("is-open", onTitle);
    el("hud").hidden = view.mode !== "playing";
    el("hint").hidden = !(view.mode === "playing" && view.time < 5);

    if (el("hud-time").textContent !== view.timeLabel) el("hud-time").textContent = view.timeLabel;
    if (el("hud-level").textContent !== String(view.level)) el("hud-level").textContent = String(view.level);
    if (el("hud-kills").textContent !== String(view.kills)) el("hud-kills").textContent = String(view.kills);
    el("hud-weapon").textContent = `${view.weaponZh} ${view.weaponRank}`;
    el("hud-objective").textContent = view.objective.en;
    const place = el("btn-place");
    if (place.textContent !== view.place) {
      place.textContent = view.place;
      place.dataset.entry = view.placeEntry;
      place.setAttribute("aria-label", view.placeLabel);
    }
    if (view.bossZh) el("boss-name").textContent = `${view.bossZh} ${view.bossEn}`;

    const hpPct = Math.max(0, Math.min(100, (view.hp / Math.max(1, view.maxHp)) * 100));
    el("hp-fill").style.width = `${hpPct}%`;
    el("hp-meter").setAttribute("aria-valuenow", String(Math.round(hpPct)));
    el("hp-meter").setAttribute("aria-valuemax", "100");
    const xpPct = Math.max(0, Math.min(100, (view.xp / Math.max(1, view.xpNeed)) * 100));
    el("xp-fill").style.width = `${xpPct}%`;
    el("xp-meter").setAttribute("aria-valuenow", String(Math.round(xpPct)));

    const boss = el("boss-meter");
    boss.hidden = !view.bossAlive;
    if (view.bossAlive) {
      el("boss-fill").style.width = `${Math.max(0, Math.min(100, (view.bossHp / view.bossMax) * 100))}%`;
    }

    paintMute(view.muted);

    if (onTitle) {
      const best = view.bestTime > 0 || view.bestKills > 0
        ? `Best 最佳 ${view.bestTimeLabel} · ${view.bestKills} kills · Lv ${view.bestLevel}`
        : "Best 最佳 —";
      if (el("best-line").textContent !== best) el("best-line").textContent = best;
      paintRoster(view);
    }

    const overlays = diveOpen || atlasOpen || codexOpen;
    el("levelup").classList.toggle("is-open", view.mode === "levelup");
    el("scroll").classList.toggle("is-open", view.mode === "scroll" && !overlays);
    el("pause").classList.toggle("is-open", view.mode === "paused" && !overlays);
    el("milestone").classList.toggle("is-open", view.mode === "milestone" && !overlays);
    el("gameover").classList.toggle("is-open", view.mode === "gameover");
    el("victory").classList.toggle("is-open", view.mode === "victory");

    if (view.mode === "levelup" && choiceRef !== view.choices) {
      choiceRef = view.choices;
      renderChoices(view.choices || []);
    }
    if (view.mode !== "levelup") choiceRef = null;

    if (view.mode === "scroll" && view.question) {
      const key = `${view.question.id}:${view.scrollGraded ? view.scrollPick : "ask"}`;
      if (key !== scrollKey) {
        scrollKey = key;
        renderScroll(view);
      }
    } else {
      scrollKey = "";
    }

    if (view.mode !== paintedMode) {
      if (view.mode === "gameover") {
        const who = view.lastHitEn ? `${view.lastHitEn} broke the line. ${view.lastHitZh}破阵。` : "The vanguard broke through.";
        el("over-reason").textContent = who;
        fillStats(el("over-stats"), view);
      }
      if (view.mode === "milestone") {
        el("milestone-title").textContent = view.milestoneZh;
        el("milestone-copy").textContent = view.milestoneEn;
        const speak = el("milestone-speak");
        speak.dataset.speak = view.bossZh;
        speak.setAttribute("aria-label", `Pronounce ${view.bossZh}`);
        speak.replaceChildren(document.createTextNode("听 "));
        const name = node("span");
        name.lang = "zh-Hans";
        name.textContent = view.bossZh;
        speak.append(name, document.createTextNode(` ${view.bossPy || ""}`));
        el("milestone-about").dataset.entry = view.bossEntry;
        el("milestone-about").textContent = `About ${view.bossZh}`;
      }
      if (view.mode === "victory") {
        const heldField = view.victoryKind === "hold";
        el("victory-kicker").textContent = heldField ? "守成 · Held" : "凯旋 · Victory";
        el("victory-title").textContent = heldField ? view.victoryHoldZh : view.victoryKillZh;
        el("victory-copy").textContent = heldField ? view.victoryHoldEn : view.victoryKillEn;
        el("victory-entry").dataset.entry = view.placeEntry;
        const vspeak = el("victory-speak");
        vspeak.dataset.speak = view.battleSpeak;
        vspeak.setAttribute("aria-label", `Pronounce ${view.battleSpeak}`);
        const vname = vspeak.querySelector("[lang]");
        if (vname) vname.textContent = view.battleSpeak;
        fillStats(el("victory-stats"), view);
      }
      if (view.mode !== "playing") endStick();
      paintedMode = view.mode;
    }

    if (view.notice && view.notice.en !== noticeKey) {
      noticeKey = view.notice.en;
      showToast(`${view.notice.zh} ${view.notice.en}`);
    }
  }

  game.setHooks({
    onFrame: paint,
    onEvent(type) {
      if (type === "paused" || type === "levelup" || type === "milestone" || type === "victory" || type === "gameover" || type === "scroll") {
        endStick();
      }
    },
  });

  renderCodex();

  function eventElement(event) {
    const target = event.target;
    if (!target) return null;
    if (target.nodeType === 1) return target;
    return target.parentElement || null;
  }

  el("app").addEventListener("click", (event) => {
    const hit = eventElement(event);
    if (!hit) return;
    const button = hit.closest("button");
    if (!button) return;
    const id = button.id;
    if (id === "btn-fight") {
      goRun(button.dataset.stage);
      return;
    }
    if (id === "btn-start" || id === "btn-restart-pause" || id === "btn-restart-over" || id === "btn-restart-win") {
      goRun();
      return;
    }
    if (id === "btn-scroll-continue") {
      game.closeScroll();
      return;
    }
    if (button.dataset.scrollChoice != null) {
      game.gradeScroll(Number(button.dataset.scrollChoice));
      return;
    }
    if (button.dataset.hero) {
      game.setRoster(button.dataset.hero);
      return;
    }
    if (id === "btn-title-pause" || id === "btn-title-over" || id === "btn-title-win") {
      goTitle();
      return;
    }
    if (id === "btn-codex" || id === "btn-codex-hud" || id === "btn-codex-pause" || id === "btn-codex-over" || id === "btn-codex-win") {
      openCodex();
      return;
    }
    if (id === "btn-map" || id === "btn-map-pause" || id === "btn-map-codex") {
      openAtlas();
      return;
    }
    if (id === "btn-codex-close") {
      codexOpen = false;
      syncOverlays();
      releaseIfClear();
      return;
    }
    if (id === "btn-atlas-close") {
      atlasOpen = false;
      syncOverlays();
      releaseIfClear();
      return;
    }
    if (id === "btn-dive-close") {
      diveOpen = false;
      syncOverlays();
      releaseIfClear();
      return;
    }
    if (id === "btn-pause") {
      game.setPaused(true);
      return;
    }
    if (id === "btn-resume") {
      game.setPaused(false);
      return;
    }
    if (id === "btn-milestone") {
      game.continueMilestone();
      return;
    }
    if (id === "btn-mute") {
      paintMute(game.toggleMute());
      return;
    }
    if (button.dataset.choice != null && !hit.closest("[data-entry], [data-speak]")) {
      game.choose(Number(button.dataset.choice));
      return;
    }
    const speaker = hit.closest("[data-speak]");
    if (speaker && speaker.dataset.speak) speak(speaker.dataset.speak);
    const entryBtn = hit.closest("[data-entry]");
    if (entryBtn && entryBtn.dataset.entry) openDive(entryBtn.dataset.entry);
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key.startsWith("arrow")) event.preventDefault();
    if (key === "escape") {
      if (closeTop()) return;
      if (game.getMode() === "paused") game.setPaused(false);
      else if (game.getMode() === "milestone") game.continueMilestone();
      else if (game.getMode() === "scroll" && game.getState().scrollGraded) game.closeScroll();
      return;
    }
    if (!event.repeat && key === "p" && game.getMode() === "playing") game.setPaused(true);
    if (!event.repeat && key === "m") paintMute(game.toggleMute());
    if (game.getMode() === "levelup" && !diveOpen && ["1", "2", "3"].includes(key)) {
      game.choose(Number(key) - 1);
      return;
    }
    if (game.getMode() === "scroll" && !diveOpen && ["1", "2", "3"].includes(key)) {
      game.gradeScroll(Number(key) - 1);
      return;
    }
    syncKeys(event, true);
  });

  window.addEventListener("keyup", (event) => syncKeys(event, false));

  const heldKeys = new Set();
  function syncKeys(event, down) {
    const key = event.key.toLowerCase();
    const moveKeys = ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"];
    if (!moveKeys.includes(key)) return;
    if (down) heldKeys.add(key);
    else heldKeys.delete(key);
    const x = (heldKeys.has("arrowright") || heldKeys.has("d") ? 1 : 0) - (heldKeys.has("arrowleft") || heldKeys.has("a") ? 1 : 0);
    const y = (heldKeys.has("arrowdown") || heldKeys.has("s") ? 1 : 0) - (heldKeys.has("arrowup") || heldKeys.has("w") ? 1 : 0);
    game.setKeys(x, y);
  }

  function stickFrom(event) {
    if (!origin) return;
    let dx = event.clientX - origin.x;
    let dy = event.clientY - origin.y;
    const mag = Math.hypot(dx, dy);
    if (mag < 12) {
      game.setTouch(0, 0, true);
      knob.style.left = "34px";
      knob.style.top = "34px";
      return;
    }
    const nx = dx / mag;
    const ny = dy / mag;
    const reach = Math.min(28, mag);
    knob.style.left = `${34 + nx * reach}px`;
    knob.style.top = `${34 + ny * reach}px`;
    game.setTouch(nx, ny, true);
  }

  el("app").addEventListener("pointerdown", (event) => {
    if (game.getMode() !== "playing") return;
    const hit = eventElement(event);
    if (!hit || hit.closest("button, a, .modal, .hud")) return;
    pointerId = event.pointerId;
    origin = { x: event.clientX, y: event.clientY };
    const rect = el("app").getBoundingClientRect();
    stick.hidden = false;
    stick.style.left = `${event.clientX - rect.left}px`;
    stick.style.top = `${event.clientY - rect.top}px`;
    stickFrom(event);
  });

  el("app").addEventListener("pointermove", (event) => {
    if (pointerId !== event.pointerId) return;
    stickFrom(event);
  });

  function onUp(event) {
    if (pointerId !== event.pointerId) return;
    endStick();
  }
  el("app").addEventListener("pointerup", onUp);
  el("app").addEventListener("pointercancel", onUp);

  paint(game.getState());
}
