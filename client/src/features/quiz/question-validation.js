import { isQuizLocation, quizLocationIssue } from "./quiz-location.js";
import { quizAnswerKind } from "./catalog.js";

export const quizAnswerKey = value => String(value ?? "").normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("fr");

export function quizQuestionIssue(question, { publication = false } = {}) {
  const { solution, options, format, mediaId } = question;
  const kind = quizAnswerKind(question);
  const extra=question.recognitionMediaIds??[];
  if(!Array.isArray(extra)||extra.length>5||new Set(extra).size!==extra.length||extra.includes(mediaId))return "Choisis au maximum cinq images supplémentaires distinctes.";
  if (!question.prompt?.trim() || !question.categoryId) return "Renseigne l’énoncé et choisis une catégorie.";
  if (format === "visual" && !mediaId) return "Une question visuelle exige une image.";
  if (isQuizLocation(question)) {
    if (!mediaId || format === "locate" && !question.targetMediaId) return "Choisis les images de cette question.";
    const issue = quizLocationIssue(solution); if (issue) return issue;
    if (format === "locate") {
      if (!solution.reference?.trim()) return "Renseigne le nom du jeu attendu.";
      if (!Number.isFinite(solution.recognitionWeight) || solution.recognitionWeight < .01 || solution.recognitionWeight > .99) return "La part du nom doit être comprise entre 1 et 99 %.";
      const keys = [solution.reference, ...(solution.variants ?? [])].map(quizAnswerKey);
      if (keys.some(key => !key) || new Set(keys).size !== keys.length) return "Les noms acceptés doivent être non vides et distincts.";
    }
  }
  if (["qcm", "multiple", "order"].includes(kind)) {
    if (options.length < 2 || options.some(option => !option.text.trim())) return "Complète au moins deux propositions.";
    const answers = options.map(option => quizAnswerKey(option.text));
    if (new Set(answers).size !== answers.length) return "Les propositions doivent être distinctes.";
    const ids = solution.optionIds ?? [];
    if (ids.some(id => !options.some(option => option.id === id)) || new Set(ids).size !== ids.length) return "La solution doit référencer des propositions existantes et distinctes.";
    if (kind === "qcm" && ids.length !== 1) return "Un QCM exige une seule bonne réponse.";
    if (kind === "multiple" && (!ids.length || ids.length === options.length)) return "Prévois des propositions correctes et incorrectes pour une question à réponses multiples.";
    if (kind === "order" && ids.length !== options.length) return "L’ordre attendu doit inclure tous les éléments une seule fois.";
  }
  if (kind === "free" && !solution.reference?.trim() || kind === "boolean" && typeof solution.value !== "boolean") return "Renseigne la réponse officielle.";
  if (kind === "free" && solution.variants?.length) {
    const keys = [solution.reference, ...solution.variants].map(quizAnswerKey);
    if (keys.some(key => !key) || new Set(keys).size !== keys.length) return "Les variantes doivent être non vides et distinctes de la réponse officielle.";
  }
  if (!Number.isSafeInteger(question.points) || question.points < 1 || question.points > 1000000) return "Renseigne une valeur en points valide.";
  if (publication && (!question.explanation?.trim() || !question.source?.trim() || !question.verifiedAt)) return "Renseigne l’explication, la source et la date de vérification.";
  return "";
}
