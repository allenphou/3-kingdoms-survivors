// Tap-to-hear Mandarin. Uses a zh-CN voice when the device has one.
// If speechSynthesis is missing or no Chinese voice is installed, callers
// still get a visible fallback notice instead of a thrown error.

let noteFn = () => {};

export function onSpeechNote(fn) {
  noteFn = fn;
}

function loadVoices(synth) {
  const current = synth.getVoices ? synth.getVoices() : [];
  if (current && current.length) return Promise.resolve(current);
  if (!synth.addEventListener) return Promise.resolve([]);
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(synth.getVoices ? synth.getVoices() : []);
    };
    synth.addEventListener("voiceschanged", finish, { once: true });
    setTimeout(finish, 400);
  });
}

function pickZh(voices) {
  const norm = (v) => String(v.lang || "").toLowerCase().replace(/_/g, "-");
  return (
    voices.find((v) => norm(v) === "zh-cn") ||
    voices.find((v) => norm(v).startsWith("zh-cn")) ||
    voices.find((v) => norm(v).startsWith("zh")) ||
    null
  );
}

const FALLBACK =
  "No zh-CN voice is available on this device. The name stays on screen with pinyin. 此设备没有可用的普通话语音，名称与拼音仍会保留。";

export async function speak(text) {
  const synth = window.speechSynthesis;
  if (!synth || typeof synth.speak !== "function" || typeof SpeechSynthesisUtterance !== "function") {
    noteFn(FALLBACK);
    return false;
  }
  let voices = [];
  try {
    voices = await loadVoices(synth);
  } catch {
    voices = [];
  }
  const zh = pickZh(voices || []);
  if ((voices || []).length && !zh) noteFn(FALLBACK);
  try {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    utter.rate = 0.88;
    if (zh) {
      try {
        utter.voice = zh;
      } catch {
        // A voice object the browser will not accept should not block the attempt.
      }
    }
    synth.cancel();
    synth.speak(utter);
    return true;
  } catch {
    noteFn(FALLBACK);
    return false;
  }
}
