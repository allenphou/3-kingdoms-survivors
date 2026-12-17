import { unlockAudio, setMuted } from "./audio.js";
import { createGame } from "./game.js";
import { bindUI } from "./ui.js";

const app = document.getElementById("app");
const canvas = document.getElementById("game");

function fit() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  app.style.height = `${h}px`;
  app.style.top = `${top}px`;
  if (game) game.resize();
}

let game = null;

function unlock() {
  unlockAudio();
  if (game) setMuted(game.getMuted());
}

document.addEventListener("pointerdown", unlock, { capture: true });
document.addEventListener("keydown", unlock, { capture: true });

function eventElement(event) {
  const target = event.target;
  if (!target) return null;
  if (target.nodeType === 1) return target;
  return target.parentElement || null;
}

document.addEventListener(
  "touchmove",
  (event) => {
    const hit = eventElement(event);
    if (hit && hit.closest(".can-scroll")) return;
    event.preventDefault();
  },
  { passive: false }
);

document.addEventListener("gesturestart", (event) => event.preventDefault());
document.addEventListener("gesturechange", (event) => event.preventDefault());
document.addEventListener("selectstart", (event) => {
  const hit = eventElement(event);
  if (hit && hit.closest(".prose, .sources, p, h1, h2, dd, dt")) return;
  event.preventDefault();
});
document.addEventListener("contextmenu", (event) => event.preventDefault());

fit();
window.addEventListener("resize", fit);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fit);
  window.visualViewport.addEventListener("scroll", fit);
}

game = createGame(canvas);
bindUI(game);
game.startLoop();
setMuted(game.getMuted());

window.__TK = game.debug;
window.__TK.start = (stage) => game.startRun(stage);
window.__TK.choose = (index) => game.choose(index);
window.__TK.toggleMute = () => game.toggleMute();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
