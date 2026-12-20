import { quizSoundDefaults } from "../sound-catalog.js";
import { quizAssetUrl } from "./preload.js";
import { quizMusic } from "./audio-cues.js";
// Original synthesized motifs. A single scheduler owns all voices and loops.
export function createQuizAudio(getPreferences, assets = {}, settings = {}) {
  let context, channels, timer, beat = 0, current = "waiting", disposed = false, sample, tension = 0, ducked = false, lastCue = 0;
  const nodes = new Set(), recent = new Map();
  const options = key => ({ ...quizSoundDefaults(key), ...settings[key] });
  function media(key, channel, fallback = () => {}, complete = () => {}, source = assets[key]) {
    const audio = new window.Audio(quizAssetUrl(source)), config = options(key);
    let ended = false;
    audio.quizChannel = channel; audio.quizKey = key; audio.volume = volume(channel) * config.volume;
    audio.loop = config.loop && config.start === 0 && config.end === null;
    const reset = () => { try { audio.currentTime = config.start; } catch {} };
    const release = failed => {
      if (ended) return; ended = true; audio.pause(); nodes.delete(audio);
      audio.onended = audio.onerror = audio.ontimeupdate = audio.onloadedmetadata = null;
      complete(); if (failed && !disposed) fallback();
    };
    const finish = () => { if (config.loop && !disposed) { reset(); audio.play().catch(() => release(true)); } else release(false); };
    audio.onloadedmetadata = () => { if (config.start >= audio.duration || config.end !== null && config.end > audio.duration) release(true); else reset(); };
    audio.ontimeupdate = () => { if (config.end !== null && audio.currentTime >= config.end) finish(); };
    audio.onended = finish; audio.onerror = () => release(true);
    nodes.add(audio); audio.play().catch(() => release(true)); return audio;
  }
  function volume(channel) { const p = getPreferences(); return p.muted || document.hidden || channel === "announcer" && !p.speech ? 0 : p.master * (p[channel] ?? 1); }
  function tone(frequency, at, duration, channel = "effects", type = "sine", gain = .12) {
    if (!context || disposed) return;
    const oscillator = context.createOscillator(), envelope = context.createGain();
    oscillator.type = type; oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, at); envelope.gain.linearRampToValueAtTime(gain, at + .015); envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(envelope); envelope.connect(channels[channel]); nodes.add(oscillator);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); nodes.delete(oscillator); };
    oscillator.start(at); oscillator.stop(at + duration + .02);
  }
  function sync() { if (!volume("announcer") || !getPreferences().speech) { window.speechSynthesis?.cancel(); ducked = false; } if (context) for (const [key, node] of Object.entries(channels)) { const level=volume(key) * (key === "music" && ducked ? .25 : 1); node.gain.cancelScheduledValues(context.currentTime); node.gain.setValueAtTime(level, context.currentTime); } if (sample) sample.volume = volume("music") * options(sample.quizKey).volume * (ducked ? .25 : 1); for (const node of nodes) if (node.pause) node.volume = volume(node.quizChannel ?? "effects") * options(node.quizKey).volume * (node.quizChannel === "music" && ducked ? .25 : 1); }
  function unlock() {
    if (disposed) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio(); channels = Object.fromEntries(["music", "effects", "audience", "announcer"].map(key => { const gain = context.createGain(); gain.connect(context.destination); return [key, gain]; }));
      sync();
      timer = setInterval(() => {
        sync(); if (context.state !== "running" || document.hidden || !volume("music") || sample) return;
        const id = current === "answer" && tension ? tension === 2 ? "urgent" : "tension" : current;
        if (!options(`music-${id}`).enabled) return;
        const notes = quizMusic[id] ?? quizMusic.waiting;
        if (!options(`music-${id}`).loop && beat >= notes.length) return;
        tone(notes[beat++ % notes.length], context.currentTime, .42, "music", "triangle", .1 * options(`music-${id}`).volume);
      }, 500);
    }
    context.resume().catch(() => {});
    if (!sample && assets[`music-${current}`] && options(`music-${current}`).enabled) sample = media(`music-${current}`, "music", () => { sample = null; });
  }
  function cue(kind, key = kind) {
    if (disposed || document.hidden || !context || !volume(kind === "applause" ? "audience" : "effects") || !options(`sound-${kind}`).enabled) return;
    const time = performance.now(); if (time - lastCue < 90 || time - (recent.get(key) ?? -Infinity) < 400) return;
    lastCue = time;
    recent.set(key, time); if (recent.size > 200) recent.delete(recent.keys().next().value);
    const custom = assets[`sound-${kind}`];
    if (custom) { media(`sound-${kind}`, kind === "applause" ? "audience" : "effects", () => { if (!disposed) motif(kind); }); return; }
    motif(kind);
  }
  function motif(kind) {
    const powerIndex = ["shield","purification","counter","sabotage","shuffle","silence","curse","double","duel","all-in","bounty","extra-time","streak","catch-up","focus"].indexOf(kind);
    const notes = powerIndex >= 0 ? [220 * 2 ** (powerIndex / 12), 330 * 2 ** (powerIndex / 12)] : kind === "incorrect" ? [220, 174.61] : ["correct", "finale", "leader"].includes(kind) ? [523.25, 659.25, 783.99, 1046.5] : kind === "tick" ? [880] : kind === "hover" ? [440] : [392, 523.25];
    notes.forEach((note, i) => tone(note, context.currentTime + i * .09, .16, "effects", "sine", .12 * options(`sound-${kind}`).volume));
    if (["correct", "finale", "applause"].includes(kind) && options("sound-applause").enabled) {
      if (assets["sound-applause"]) { media("sound-applause", "audience"); return; }
      for (let i = 0; i < 20; i++) tone(200 + (i * 137 % 1100), context.currentTime + i * .035, .07, "audience", "triangle", .04 * options("sound-applause").volume);
    }
  }
  function scene(id) {
    if (id === current) return;
    current = id; beat = 0; if (sample) { sample.pause(); sample.onended = sample.ontimeupdate = sample.onerror = sample.onloadedmetadata = null; nodes.delete(sample); } sample = null; window.speechSynthesis?.cancel(); ducked = false;
    const path = assets[`music-${id}`];
    if (path && context && options(`music-${id}`).enabled) sample = media(`music-${id}`, "music", () => { sample = null; });
    cue(id);
  }
  function announce(text, id) {
    const p = getPreferences(); if (disposed || !p.speech || !volume("announcer") || document.hidden || !options(`voice-${id}`).enabled) return;
    const custom = assets[`voice-${id}`];
    if (custom) { ducked = true; sync(); const done = () => { ducked = false; sync(); }; media(`voice-${id}`, "announcer", done, done); return; }
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(text); speech.lang = "fr-FR"; speech.volume = volume("announcer") * options(`voice-${id}`).volume;
    ducked = true; sync(); speech.onend = speech.onerror = () => { ducked = false; sync(); }; window.speechSynthesis.speak(speech);
  }
  function reaction(soundId, key) {
    const p = getPreferences(); if (!p.reactions || !p.reactionSounds || !context || disposed || !volume("effects")) return;
    if (!soundId) { cue("select", key); return; }
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(soundId)) return;
    const time = performance.now(); if (time - lastCue < 250) return; lastCue = time;
    media("sound-select", "effects", () => {}, () => {}, `/api/quiz/presentation-media/${soundId}`);
  }
  return { reaction, unlock, sync, cue, scene, announce, tension: value => { if (value === tension) return; tension = value; if (current === "answer" && context) { if (sample) { sample.pause(); sample.onended = sample.ontimeupdate = sample.onerror = sample.onloadedmetadata = null; nodes.delete(sample); sample = null; } const id = tension ? tension === 2 ? "urgent" : "tension" : "answer"; if (assets[`music-${id}`] && options(`music-${id}`).enabled) sample = media(`music-${id}`, "music", () => { sample = null; }); } }, close() { disposed = true; clearInterval(timer); sample?.pause(); window.speechSynthesis?.cancel(); for (const node of nodes) { if (node.pause) { node.pause(); node.onended = node.onerror = node.ontimeupdate = node.onloadedmetadata = null; node.removeAttribute("src"); node.load(); } else { try { node.stop(); } catch {} } } nodes.clear(); context?.close().catch(() => {}); } };
}
