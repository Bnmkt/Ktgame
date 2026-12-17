export const quizPreferenceDefaults = { reactions: true, reactionSounds: true, favoriteReactions: [], hiddenReactions: [], master: .7, music: .22, effects: .5, audience: .25, announcer: .6, muted: false, animations: true, lights: .65, particles: .5, reducedMotion: false, flashes: false, performance: false, subtitles: true, speech: false };
export function readQuizPreferences() {
  try { const saved = JSON.parse(localStorage.getItem("ktga-quiz-presentation") ?? "{}"); return { ...quizPreferenceDefaults, reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches, ...Object.fromEntries(Object.entries(saved).filter(([key, value]) => key in quizPreferenceDefaults && typeof value === typeof quizPreferenceDefaults[key] && (!Array.isArray(quizPreferenceDefaults[key]) || Array.isArray(value) && value.length <= 200 && value.every(id => typeof id === "string" && id.length <= 100)) && (typeof value !== "number" || Number.isFinite(value) && value >= 0 && value <= 1))) }; }
  catch { return { ...quizPreferenceDefaults }; }
}
export function saveQuizPreferences(value) { try { localStorage.setItem("ktga-quiz-presentation", JSON.stringify(value)); } catch {} }
