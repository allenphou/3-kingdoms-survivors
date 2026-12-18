# 3 Kingdoms Survivors

A one-handed survivor-style battle in the browser, made for iPhone Safari. Play Guan Yu at the Battle of Baima in 200 CE, or Zhuge Liang at the Battle of Red Cliffs in 208 CE. Move. Weapons attack on their own.

The title is **3 Kingdoms Survivors**. The whole game is in English.

## Run it

From this folder:

```bash
python3 -m http.server 8734
```

Open `http://127.0.0.1:8734`. On an iPhone, use Share, then Add to Home Screen. The first tap or key unlocks sound. That is required by Safari.

## How to play

Drag anywhere on the battlefield, or use WASD / arrow keys. Pause with the on-screen Pause button, or with P / Escape. The pause screen lists your health, move speed, damage, area, cooldown, pickup range, and the rest of your build, plus every weapon and power-up.

A level-up pauses the fight and offers three choices. You can hold six weapons and six power-ups. A weapon at max rank evolves when you also own its paired power-up. The offer shows up on the next level-up, or in a supply chest dropped by an elite. Elites do not ask questions.

Guan Yu starts with the Green Dragon Crescent Blade. Zhuge Liang starts with the Feather Fan. Other arms include the Whip, Magic Wand, Knife, Axe, Cross, Orbiting Tomes, Warding Aura, Holy Water, Fireball, Lightning Ring, and Star Pulse.

Four troop types take the field: Cavalry charge, Spearmen thrust, Archers keep their distance and shoot, and Swordsmen advance behind a shield. Yan Liang is the cavalry champion at Baima. Zhang Yun is the spear champion at Red Cliffs.

## Sound

Hits, weapon families, gem pickups, level-ups, chests, evolutions, and the battle music are synthesized in the browser. No audio files are loaded. Mute with the Audio button or the M key. Music pauses while the fight is paused or muted.

## Map

The title screen, the pause menu, and the Codex open a sketch of Cao Wei, Shu Han, and Eastern Wu around 230 CE, with the Yellow River, the Huai, the Yangtze, and the Qinling range. Baima and Red Cliffs can be fought. Guandu, Hefei, and Yiling stay marked Coming Soon and can still be read. The borders are the middle of the Three Kingdoms age. Baima (200) and Red Cliffs (208) are earlier, pinned on that later map where the ground is today.

## What is history, and what is the novel

Chen Shou's *Records of the Three Kingdoms* is the spine. *Romance of the Three Kingdoms* is the later novel. The Codex says which is which.

Guan Yu did kill Yan Liang at Baima while serving Cao Cao. The crescent blade is the novel's image; the form shows up in the Song manual *Wujing Zongyao*, long after 200. Wen Chou is not this boss. Zhuge Liang was Liu Bei's envoy at Red Cliffs, not the commander of the fire ships. Huang Gai proposed that attack under Zhou Yu. The east wind and the feather fan are the later story. Cao Cao's fleet in 208 was still a Han army. Cao Wei was founded in 220.

## Files

`index.html`, `manifest.webmanifest`, `sw.js`, `css/game.css`, `js/`, and `icons/`. The service worker is network-first. Its cache name changes when the build changes, so a home-screen icon picks up the new version.
