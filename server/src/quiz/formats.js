import { isQuizLocation, hasQuizRecognition, quizUnitPoint, quizLocationAccuracy } from "../../../client/src/features/quiz/quiz-location.js";
import { quizAnswerKind } from "../../../client/src/features/quiz/catalog.js";

const invalid = () => { throw Object.assign(new Error("Réponse incompatible avec cette question."), { status: 400 }); };

// Only known answer fields survive. The client never supplies accuracy, time or score.
export function normalizeQuizAnswer(question, input) {
  if (input === null) return null;
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid();
  const kind = quizAnswerKind(question);
  if (hasQuizRecognition(question)) {
    if (typeof input.text !== "string" || input.text.length > 1500) invalid();
    const text = input.text.trim(), hasPoint = input.x !== undefined || input.y !== undefined;
    if (hasPoint && !quizUnitPoint(input)) invalid();
    return text || hasPoint ? { text, ...(hasPoint ? { x: input.x, y: input.y } : {}) } : null;
  }
  if (isQuizLocation(question)) {
    if (!quizUnitPoint(input)) invalid();
    return { x: input.x, y: input.y };
  }
  if (kind === "free") {
    if (typeof input.text !== "string" || input.text.length > 1500) invalid();
    const text = input.text.trim();
    return text ? { text } : null;
  }
  if (kind === "boolean") {
    if (typeof input.value !== "boolean") invalid();
    return { value: input.value };
  }
  const ids = input.optionIds;
  if (!Array.isArray(ids) || ids.length > question.options.length || new Set(ids).size !== ids.length || ids.some(id => !question.options.some(option => option.id === id))) invalid();
  if (!ids.length) return null;
  if (kind === "qcm" && ids.length !== 1 || kind === "order" && ids.length !== question.options.length) invalid();
  // Multi-selection order has no meaning; option order does for the ordering format.
  return { optionIds: kind === "multiple" ? [...ids].sort() : [...ids] };
}

export function quizAnswerAccuracy(question, answer, manualVerdict) {
  if (answer === null) return 0;
  const kind = quizAnswerKind(question);
  if (hasQuizRecognition(question)) {
    if (answer.text && manualVerdict === undefined) return null;
    if (manualVerdict !== undefined && typeof manualVerdict !== "boolean") invalid();
    const weight = question.solution.recognitionWeight;
    return Number(Boolean(answer.text) && manualVerdict === true) * weight + (quizUnitPoint(answer) ? quizLocationAccuracy(question.solution, answer) : 0) * (1 - weight);
  }
  if (isQuizLocation(question)) return quizLocationAccuracy(question.solution, answer);
  if (kind === "free") {
    if (manualVerdict === undefined) return null; // Host validation after all locks.
    if (typeof manualVerdict !== "boolean") invalid();
    return Number(manualVerdict);
  }
  if (kind === "boolean") return Number(answer.value === question.solution.value);
  const actual = answer.optionIds, expected = question.solution.optionIds;
  if (kind === "qcm") return Number(actual[0] === expected[0]);
  if (kind === "order") return actual.filter((id, index) => id === expected[index]).length / expected.length;
  const correct = actual.filter(id => expected.includes(id)).length;
  return Math.max(0, Math.min(1, (correct - (actual.length - correct)) / expected.length));
}

export function sameQuizAnswer(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}
