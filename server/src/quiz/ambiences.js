import { quizFormats } from "../../../client/src/features/quiz/catalog.js";
import { normalizeQuizRules } from "./settings.js";
import { quizText } from "./questions.js";

export function quizFailure(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

export function quizRoomAccess(input) {
  const capacity = input.capacity ?? 8;
  const visibility = input.visibility ?? "public";
  if (!integer(capacity, 2, 16) || !["public", "private", "friends"].includes(visibility)) quizFailure("Accès ou capacité du salon invalide.");
  return { capacity, visibility };
}

export function quizRoomOptions(input, rules, categories) {
  const totalQuestions = input.totalQuestions ?? rules.totalQuestions;
  const rounds = input.rounds ?? rules.rounds;
  const victory = input.victory ?? "score";
  const themeChoice = input.themeChoice ?? "random";
  const formats = input.formats ?? quizFormats.map(row => row.id);
  const themes = input.themes ?? categories.filter(row => row.enabled && !row.parentId).map(row => row.id);
  if (!integer(totalQuestions, 1, 200) || !integer(rounds, 1, Math.min(20, totalQuestions))) quizFailure("Nombre de questions ou de manches invalide.");
  if (!["score", "rounds"].includes(victory) || !["random", "vote", "first", "last"].includes(themeChoice)) quizFailure("Mode de partie invalide.");
  const enabled = activeQuizCategories(categories);
  if (!Array.isArray(formats) || !formats.length || formats.some(id => !quizFormats.some(row => row.id === id)) ||
      !Array.isArray(themes) || !themes.length || themes.some(id => !enabled.has(id))) quizFailure("Choisis au moins un format et une catégorie active.");
  const doubleMethod = input.doubleMethod ?? "none";
  const doubleEvery = input.doubleEvery ?? 5;
  const finaleMultiplier = input.finaleMultiplier ?? 1;
  if (!["none", "random", "last", "every"].includes(doubleMethod) || !integer(doubleEvery, 1, 200) || !integer(finaleMultiplier, 1, 10)) quizFailure("Réglages de finale invalides.");
  for (const key of ["finale", "finalePowers"]) if (input[key] !== undefined && typeof input[key] !== "boolean") quizFailure("Réglages de finale invalides.");
  return { totalQuestions, rounds, victory, themeChoice, formats: [...new Set(formats)], themes: [...new Set(themes)], initialTheme: themes.includes(input.initialTheme) ? input.initialTheme : themes[0], doubleMethod, doubleEvery, finale: input.finale === true, finaleMultiplier, finalePowers: input.finalePowers !== false };
}

export function activeQuizCategories(categories) {
  const byId = new Map(categories.map(row => [row.id, row]));
  const enabled = new Set();
  for (const row of categories) {
    let node = row;
    const seen = new Set();
    while (node?.enabled && !seen.has(node.id)) {
      seen.add(node.id);
      if (!node.parentId) { enabled.add(row.id); break; }
      node = byId.get(node.parentId);
    }
  }
  return enabled;
}

export function quizQuestionReserve(questions, categories, options, exact = true) {
  const enabled = activeQuizCategories(categories);
  const parents = new Map(categories.map(row => [row.id, row.parentId]));
  return questions.flatMap(question => {
    if (question.status !== "published" || !enabled.has(question.categoryId) || !options.formats.includes(question.format)) return [];
    const ancestors = [];
    for (let id = question.categoryId; id; id = parents.get(id)) ancestors.push(id);
    const themeIds = options.themes.filter(id => exact ? id === question.categoryId : ancestors.includes(id));
    if (!themeIds.length) return [];
    return [{ id: question.id, revision: question.revision, categoryId: question.categoryId, rootId: ancestors.at(-1), themeIds, format: question.format, answerMode: question.answerMode }];
  });
}

export function requireQuizCoverage(reserve, count) {
  if (reserve.length < count) quizFailure(`Il faut ${count} questions compatibles. La réserve en contient ${reserve.length}.`, 409);
}

export function normalizeQuizAmbience(input, defaults, categories, { custom = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) quizFailure("Ambiance invalide.");
  if (!input.rules || typeof input.rules !== "object" || Array.isArray(input.rules) ||
      !input.options || typeof input.options !== "object" || Array.isArray(input.options)) quizFailure("Les règles et les catégories de l’ambiance sont requises.");
  const name = custom ? "Personnalisée" : quizText(input.name, 80);
  const description = custom ? "" : quizText(input.description, 500);
  const type = custom ? "custom" : input.type;
  const enabled = custom ? true : input.enabled;
  if (!name || !custom && !["classic", "event"].includes(type) || typeof enabled !== "boolean") quizFailure("Renseigne le nom, le type et l’état de l’ambiance.");
  const rules = normalizeQuizRules(input.rules, defaults, { player: custom });
  const options = quizRoomOptions({ ...input.options, totalQuestions: rules.totalQuestions, rounds: rules.rounds }, rules, categories);
  delete options.totalQuestions;
  delete options.rounds;
  return { name, description, type, enabled, rules, options };
}
