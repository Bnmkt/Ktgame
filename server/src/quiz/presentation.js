import { quizSoundCatalog, quizSoundDefaults } from "../../../client/src/features/quiz/sound-catalog.js";
export const defaultQuizPresentation = Object.freeze({
  version: 1, enabled: true, compactTransitions: true, introMs: 15000, roundIntroMs: 3000,
  questionIntroMs: 2000, suspenseMs: 4000, roundResultsMs: 8000, finaleMs: 12000,
  preset: "classic", lightIntensity: 0.65, particles: 0.5,
  audio: {}, audioRevision: 0, assets: {}, announcements: true, showDifficulty: true,
  projectorCount: 6, projectorAngle: 18, lightColors: []
});

export function normalizeQuizPresentation(input = {}, previous = defaultQuizPresentation) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Object.assign(new Error("Mise en scène invalide."), { status: 400 });
  const next = structuredClone(previous);
  for (const key of ["introMs", "roundIntroMs", "questionIntroMs", "suspenseMs", "roundResultsMs", "finaleMs"]) {
    if (input[key] === undefined) continue;
    if (!Number.isSafeInteger(input[key]) || input[key] < 0 || input[key] > 30000) throw Object.assign(new Error("Durée de mise en scène invalide."), { status: 400 });
    next[key] = input[key];
  }
  for (const key of ["enabled", "announcements", "showDifficulty", "compactTransitions"]) if (input[key] !== undefined) {
    if (typeof input[key] !== "boolean") throw Object.assign(new Error("Option de mise en scène invalide."), { status: 400 });
    next[key] = input[key];
  }
  for (const key of ["lightIntensity", "particles"]) if (input[key] !== undefined) {
    if (typeof input[key] !== "number" || !Number.isFinite(input[key]) || input[key] < 0 || input[key] > 1) throw Object.assign(new Error("Intensité invalide."), { status: 400 });
    next[key] = input[key];
  }
  if (input.preset !== undefined) {
    if (!["classic", "christmas", "halloween", "birthday"].includes(input.preset)) throw Object.assign(new Error("Décor inconnu."), { status: 400 });
    next.preset = input.preset;
  }
  for (const [key, min, max] of [["projectorCount", 2, 12], ["projectorAngle", 0, 40]]) if (input[key] !== undefined) {
    if (!Number.isInteger(input[key]) || input[key] < min || input[key] > max) throw Object.assign(new Error("Configuration des projecteurs invalide."), { status: 400 });
    next[key] = input[key];
  }
  if (input.lightColors !== undefined) {
    if (!Array.isArray(input.lightColors) || input.lightColors.length > 2 || input.lightColors.some(color => typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color))) throw Object.assign(new Error("Couleurs des projecteurs invalides."), { status: 400 });
    next.lightColors = [...input.lightColors];
  }
  if (input.assets !== undefined) {
    if (!input.assets || typeof input.assets !== "object" || Array.isArray(input.assets)) throw Object.assign(new Error("Ressources invalides."), { status: 400 });
    next.assets = {};
    for (const [key, value] of Object.entries(input.assets)) {
      if (!/^[a-z][a-z0-9-]{0,60}$/.test(key) || typeof value !== "string" || value.length > 240 || value && !/^\/api\/(?:media|quiz\/presentation-media)\/[a-zA-Z0-9._-]+$/.test(value)) throw Object.assign(new Error("Référence de ressource invalide."), { status: 400 });
      next.assets[key] = value;
    }
  }
  if (input.audio !== undefined) {
    if (!input.audio || typeof input.audio !== "object" || Array.isArray(input.audio)) throw Object.assign(new Error("Configuration sonore invalide."), { status: 400 });
    next.audio = {};
    for (const [key, patch] of Object.entries(input.audio)) {
      if (!quizSoundCatalog.some(row => row.key === key) || !patch || typeof patch !== "object") throw Object.assign(new Error("Son inconnu."), { status: 400 });
      const row = { ...quizSoundDefaults(key), ...patch };
      if (typeof row.enabled !== "boolean" || typeof row.loop !== "boolean" || typeof row.volume !== "number" || !Number.isFinite(row.volume) || row.volume < 0 || row.volume > 1 || typeof row.start !== "number" || !Number.isFinite(row.start) || row.start < 0 || row.start > 3600 || row.end !== null && (typeof row.end !== "number" || !Number.isFinite(row.end) || row.end <= row.start || row.end > 3600)) throw Object.assign(new Error("Volume ou découpe audio invalide."), { status: 400 });
      next.audio[key] = { enabled: row.enabled, volume: row.volume, start: row.start, end: row.end, loop: key.startsWith("music-") && row.loop };
    }
  }
  next.audio ??= {}; next.audioRevision ??= 0;
  return { ...next, version: 1 };
}

export function enterQuizScene(room, phase, at, duration) {
  room.phase = phase; room.phaseStartedAt = at; room.until = at + duration;
}
