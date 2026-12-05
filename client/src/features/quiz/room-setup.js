import { quizFormats } from "./catalog.js";

export const quizRoomPresets = [
  { id: "quick", name: "Pause express", detail: "Un petit défi, sans validation manuelle.", questions: 8, rounds: 2, capacity: 4, formats: ["qcm", "boolean", "multiple"], minutes: "Quelques minutes" },
  { id: "friends", name: "Soirée entre amis", detail: "Tous les formats et le temps de se surprendre.", questions: 20, rounds: 4, capacity: 8, formats: quizFormats.map(row => row.id), minutes: "Le choix convivial" },
  { id: "challenge", name: "Grand défi", detail: "Une grande table, une finale et du suspense.", questions: 30, rounds: 5, capacity: 16, formats: ["qcm", "boolean", "order", "multiple"], minutes: "Pour les compétiteurs" }
];

export function quizQuestionCount(data, formats, themes) {
  if (!data.coverage) return data.published ?? 0;
  const categories = new Map(data.categories.map(row => [row.id, row]));
  return data.coverage.reduce((total, row) => {
    if (!formats.includes(row.format)) return total;
    const visited = new Set();
    for (let id = row.categoryId; id && !visited.has(id); id = categories.get(id)?.parentId) {
      visited.add(id);
      if (themes.includes(id)) return total + row.count;
    }
    return total;
  }, 0);
}
export function quizRoomDefaults(data, presetId = "friends") {
  const preset = quizRoomPresets.find(row => row.id === presetId) ?? quizRoomPresets[1];
  const themes = data.categories.filter(row => !row.parentId).map(row => row.id);
  const initialTheme = [...themes].sort((a, b) => quizQuestionCount(data, preset.formats, [b]) - quizQuestionCount(data, preset.formats, [a]))[0];
  return { name: "", totalQuestions: preset.id === "friends" ? data.defaultRules?.totalQuestions ?? preset.questions : preset.questions, rounds: preset.id === "friends" ? data.defaultRules?.rounds ?? preset.rounds : preset.rounds, capacity: preset.capacity, visibility: "public", victory: "score", themeChoice: "random", formats: [...preset.formats], themes, initialTheme, doubleMethod: "none", doubleEvery: 5, finale: preset.id === "challenge", finalePowers: true, finaleMultiplier: preset.id === "challenge" ? 2 : 1 };
}
export function quizRoomSetupIssue(options, data, step) {
  if (!Number.isInteger(options.capacity) || options.capacity < 2 || options.capacity > 16) return "Choisis entre 2 et 16 places.";
  if (step < 1) return "";
  if (!options.formats.length) return "Choisis au moins un format de question.";
  if (!options.themes.length) return "Choisis au moins un thème.";
  if (!quizQuestionCount(data, options.formats, options.themes)) return "Aucune question ne correspond. Essaie un autre thème ou un autre format.";
  if (step < 2) return "";
  if (!Number.isInteger(options.totalQuestions) || options.totalQuestions < 1 || options.totalQuestions > 200) return "Choisis entre 1 et 200 questions.";
  if (!Number.isInteger(options.rounds) || options.rounds < 1 || options.rounds > Math.min(20, options.totalQuestions)) return "Chaque manche doit contenir au moins une question, avec 20 manches maximum.";
  return "";
}
export function quizRoomDuration(options, data) {
  const rules = data.defaultRules ?? {};
  const duration = options.formats.reduce((total, id) => total + (rules.durations?.[id] ?? (["free", "order"].includes(id) ? 30000 : 20000)), 0) / Math.max(1, options.formats.length);
  const count = Math.min(options.totalQuestions || 0, quizQuestionCount(data, options.formats, options.themes));
  return Math.max(1, Math.ceil((count * (duration + (rules.preparationMs ?? 8000) + (rules.correctionMs ?? 6000)) + options.rounds * (rules.draftMs ?? 25000)) / 60000));
}
