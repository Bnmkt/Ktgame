import { randomUUID } from "node:crypto";
import { quizFormats, quizQuestionStatuses, quizAnswerKind } from "../../../client/src/features/quiz/catalog.js";

export const quizText = (value, maximum = 1000) => typeof value === "string" ? value.trim().slice(0, maximum) : "";
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
export function normalizeQuizQuestion(input, previous, actorId) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Question invalide.");
  const row = { ...previous, id: previous?.id ?? randomUUID(), format: input.format ?? previous?.format ?? "qcm",
    status: input.status ?? previous?.status ?? "draft", authorId: previous?.authorId ?? actorId,
    prompt: quizText(input.prompt ?? previous?.prompt, 2000), explanation: quizText(input.explanation ?? previous?.explanation, 4000),
    source: quizText(input.source ?? previous?.source, 1000), verifiedAt: quizText(input.verifiedAt ?? previous?.verifiedAt, 10),
    categoryId: quizText(input.categoryId ?? previous?.categoryId, 80), difficulty: input.difficulty ?? previous?.difficulty ?? "medium",
    points: input.points ?? previous?.points ?? 100, answerMode: input.answerMode ?? previous?.answerMode ?? "qcm",
    mediaId: quizText(input.mediaId ?? previous?.mediaId, 100), options: [], solution: {} };
  if (!quizFormats.some(format => format.id === row.format) || !quizQuestionStatuses.includes(row.status)) fail("Format ou état de question invalide.");
  if (!["easy", "medium", "hard"].includes(row.difficulty) || !Number.isSafeInteger(row.points) || row.points < 1 || row.points > 1000000) fail("Difficulté ou valeur en points invalide.");
  if (row.format === "visual" && !["qcm", "free"].includes(row.answerMode)) fail("Choisis QCM ou réponse libre pour cette image.");
  const kind = quizAnswerKind(row), sourceOptions = input.options ?? previous?.options ?? [];
  if (!Array.isArray(sourceOptions) || sourceOptions.length > 20) fail("Une question accepte au maximum vingt propositions.");
  if (["qcm", "multiple", "order"].includes(kind)) {
    row.options = sourceOptions.map(option => ({ id: quizText(option?.id, 80) || randomUUID(), text: quizText(option?.text, 500) }));
    if (new Set(row.options.map(option => option.id)).size !== row.options.length) fail("Les identifiants des propositions doivent être distincts.");
  }
  const solution = input.solution ?? previous?.solution ?? {};
  if (!solution || typeof solution !== "object" || Array.isArray(solution)) fail("Solution invalide.");
  if (kind === "free") row.solution = { reference: quizText(solution.reference, 1500) };
  else if (kind === "boolean") row.solution = { value: typeof solution.value === "boolean" ? solution.value : null };
  else {
    if (!Array.isArray(solution.optionIds ?? []) || (solution.optionIds?.length ?? 0) > 20) fail("Solution invalide.");
    row.solution = { optionIds: [...(solution.optionIds ?? [])] };
    if (new Set(row.solution.optionIds).size !== row.solution.optionIds.length || row.solution.optionIds.some(id => !row.options.some(option => option.id === id))) fail("La solution doit référencer des propositions existantes et distinctes.");
  }
  if (row.verifiedAt && (!/^\d{4}-\d{2}-\d{2}$/.test(row.verifiedAt) || !Number.isFinite(Date.parse(row.verifiedAt)) || new Date(row.verifiedAt).toISOString().slice(0, 10) !== row.verifiedAt)) fail("Date de vérification invalide.");
  if (row.status === "published") {
    if (!row.prompt || !row.explanation || !row.source || !row.verifiedAt || !row.categoryId || !row.authorId) fail("Énoncé, solution, explication, source, catégorie, auteur et date de vérification sont obligatoires pour publier.");
    if (row.format === "visual" && !row.mediaId) fail("Une question visuelle exige une image.");
    if (["qcm", "multiple", "order"].includes(kind) && (row.options.length < 2 || row.options.some(option => !option.text))) fail("Complète au moins deux propositions.");
    if (kind === "qcm" && row.solution.optionIds.length !== 1) fail("Un QCM exige une seule bonne réponse.");
    if (kind === "multiple" && (!row.solution.optionIds.length || row.solution.optionIds.length === row.options.length)) fail("Prévois des propositions correctes et incorrectes pour une question à réponses multiples.");
    if (kind === "order" && row.solution.optionIds.length !== row.options.length) fail("L'ordre attendu doit inclure tous les éléments une seule fois.");
    if (kind === "free" && !row.solution.reference || kind === "boolean" && row.solution.value === null) fail("Renseigne la réponse officielle.");
  }
  return row;
}

// Every network view of a live question must opt into revealing the correction.
export function publicQuizQuestion(question, { correction = false } = {}) {
  const { solution, explanation, source, verifiedAt, authorId, ...publicFields } = question;
  return correction ? { ...publicFields, solution, explanation, source, verifiedAt, authorId } : publicFields;
}
