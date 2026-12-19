import { isQuizLocation, quizLocationIssue } from "../../../client/src/features/quiz/quiz-location.js";
import { randomUUID } from "node:crypto";
import { quizFormats, quizQuestionStatuses, quizAnswerKind, quizDifficultyPoints } from "../../../client/src/features/quiz/catalog.js";
import { quizQuestionIssue } from "../../../client/src/features/quiz/question-validation.js";

export const quizText = (value, maximum = 1000) => typeof value === "string" ? value.trim().slice(0, maximum) : "";
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };

export function quizQcmFreeReference(question) {
  if (question.format !== "qcm" || question.solution?.optionIds?.length !== 1) return null;
  const correct = question.options?.find(option => option.id === question.solution.optionIds[0]);
  return typeof correct?.text === "string" && correct.text.trim() ? correct.text.trim() : null;
}
export function quizQcmAsFree(question) {
  const reference = quizQcmFreeReference(question);
  if (!reference) fail("Ce QCM ne dispose pas d’une réponse libre exploitable.");
  // Adapt only the match snapshot; the source question and its revision stay intact.
  return { ...question, format: "free", answerMode: "free", options: [], solution: { reference, variants: [reference] } };
}
export function normalizeQuizQuestion(input, previous, actorId, { requireComplete = false, historical = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Question invalide.");
  const row = { ...previous, id: previous?.id ?? randomUUID(), format: input.format ?? previous?.format ?? "qcm",
    status: input.status ?? previous?.status ?? "draft", authorId: previous?.authorId ?? actorId,
    prompt: quizText(input.prompt ?? previous?.prompt, 2000), explanation: quizText(input.explanation ?? previous?.explanation, 4000),
    source: quizText(input.source ?? previous?.source, 1000), verifiedAt: quizText(input.verifiedAt ?? previous?.verifiedAt, 10),
    categoryId: quizText(input.categoryId ?? previous?.categoryId, 80), difficulty: input.difficulty ?? previous?.difficulty ?? "medium",
    points: input.points ?? (input.difficulty && input.difficulty !== previous?.difficulty ? quizDifficultyPoints[input.difficulty] : previous?.points) ?? quizDifficultyPoints[input.difficulty ?? previous?.difficulty ?? "medium"], answerMode: input.answerMode ?? previous?.answerMode ?? "qcm",
    mediaId: quizText(input.mediaId ?? previous?.mediaId, 100), options: [], solution: {} };
  if (!quizFormats.some(format => format.id === row.format) || !quizQuestionStatuses.includes(row.status)) fail("Format ou état de question invalide.");
  if (!["easy", "medium", "hard"].includes(row.difficulty) || !Number.isSafeInteger(row.points) || row.points < 1 || row.points > 1000000) fail("Difficulté ou valeur en points invalide.");
  if (row.format === "visual" && !["qcm", "free"].includes(row.answerMode)) fail("Choisis QCM ou réponse libre pour cette image.");
  const subcategoryIds = input.subcategoryIds ?? (input.categoryId && input.categoryId !== previous?.categoryId ? [] : previous?.subcategoryIds) ?? [];
  if (!Array.isArray(subcategoryIds) || subcategoryIds.length > 32 || subcategoryIds.some(id => typeof id !== "string" || !id.trim() || id.length > 80 || id !== id.trim() || id === row.categoryId) || new Set(subcategoryIds).size !== subcategoryIds.length) fail("Sous-catégories invalides : choisis jusqu’à 32 catégories distinctes.");
  row.subcategoryIds = [...subcategoryIds];
  const recognitionMediaIds = input.recognitionMediaIds ?? previous?.recognitionMediaIds ?? [];
  if (!Array.isArray(recognitionMediaIds) || recognitionMediaIds.length > 5 || recognitionMediaIds.some(id => typeof id !== "string" || !/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(id)) || new Set(recognitionMediaIds).size !== recognitionMediaIds.length || recognitionMediaIds.includes(row.mediaId)) fail("Choisis au maximum cinq images supplémentaires distinctes.");
  row.recognitionMediaIds = ["visual", "locate"].includes(row.format) ? [...recognitionMediaIds] : [];
  const kind = quizAnswerKind(row), sourceOptions = input.options ?? previous?.options ?? [];
  if (!Array.isArray(sourceOptions) || sourceOptions.length > 20) fail("Une question accepte au maximum vingt propositions.");
  if (["qcm", "multiple", "order"].includes(kind)) {
    row.options = sourceOptions.map(option => ({ id: quizText(option?.id, 80) || randomUUID(), text: quizText(option?.text, 500) }));
    if (new Set(row.options.map(option => option.id)).size !== row.options.length) fail("Les identifiants des propositions doivent être distincts.");
  }
  const solution = input.solution ?? previous?.solution ?? {};
  if (!solution || typeof solution !== "object" || Array.isArray(solution)) fail("Solution invalide.");
  if (isQuizLocation(row)) {
    row.targetMediaId = row.format === "locate" ? quizText(input.targetMediaId ?? previous?.targetMediaId, 100) : "";
    for (const id of [row.mediaId, row.targetMediaId]) if (id && !/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(id)) fail("Image invalide.");
    const r = solution.region;
    const point = p => ({ x: p?.x, y: p?.y });
    row.solution = { aspect: solution.aspect ?? 1, falloff: solution.falloff ?? .25, region: !r ? null : r.type === "rectangle" ? { type: r.type, ...point(r), width: r.width, height: r.height } : r.type === "circle" ? { type: r.type, ...point(r), radius: r.radius } : { type: r.type, points: Array.isArray(r.points) ? r.points.map(point) : [] } };
    if (r) { const issue = quizLocationIssue(row.solution); if (issue) fail(issue); }
    if (row.format === "locate" && (!historical || typeof solution.reference === "string")) {
      row.identify = true;
      if (!Array.isArray(solution.variants ?? []) || (solution.variants?.length ?? 0) > 20 || (solution.variants ?? []).some(value => typeof value !== "string" || value.length > 1500)) fail("Prévois au maximum vingt variantes de nom.");
      row.solution.reference = quizText(solution.reference, 1500);
      row.solution.variants = (solution.variants ?? []).map(value => quizText(value, 1500));
      row.solution.recognitionWeight = solution.recognitionWeight ?? .5;
      if (typeof row.solution.recognitionWeight !== "number" || !Number.isFinite(row.solution.recognitionWeight) || row.solution.recognitionWeight < .01 || row.solution.recognitionWeight > .99) fail("Part du nom invalide (1 à 99 %).");
    } else delete row.identify;
  }
  else if (kind === "free") {
    row.solution = { reference: quizText(solution.reference, 1500) };
    if (solution.variants !== undefined) {
      if (!Array.isArray(solution.variants) || solution.variants.length > 20 || solution.variants.some(value => typeof value !== "string" || value.length > 1500)) fail("Une réponse accepte jusqu’à vingt variantes de 1 500 caractères.");
      if (solution.variants.length) row.solution.variants = solution.variants.map(value => quizText(value, 1500));
    }
  }
  else if (kind === "boolean") row.solution = { value: typeof solution.value === "boolean" ? solution.value : null };
  else {
    if (!Array.isArray(solution.optionIds ?? []) || (solution.optionIds?.length ?? 0) > 20) fail("Solution invalide.");
    row.solution = { optionIds: [...(solution.optionIds ?? [])] };
    if (new Set(row.solution.optionIds).size !== row.solution.optionIds.length || row.solution.optionIds.some(id => !row.options.some(option => option.id === id))) fail("La solution doit référencer des propositions existantes et distinctes.");
  }
  if (row.verifiedAt && (!/^\d{4}-\d{2}-\d{2}$/.test(row.verifiedAt) || !Number.isFinite(Date.parse(row.verifiedAt)) || new Date(row.verifiedAt).toISOString().slice(0, 10) !== row.verifiedAt)) fail("Date de vérification invalide.");
  if (!historical && (row.status === "published" || requireComplete && ["draft", "pending"].includes(row.status))) {
    const issue = quizQuestionIssue(row, { publication: row.status !== "draft" });
    if (issue) fail(issue);
    if (!row.authorId) fail("Auteur requis.");
  }
  return row;
}

// Every network view of a live question must opt into revealing the correction.
export function publicQuizQuestion(question, { correction = false } = {}) {
  const { solution, explanation, source, verifiedAt, authorId, ...publicFields } = question;
  return correction ? { ...publicFields, solution, explanation, source, verifiedAt, authorId } : publicFields;
}
