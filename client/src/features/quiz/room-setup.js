import { quizDurationEstimate } from "./quiz-room-timing.js";
import { quizQuestionCategoryIds } from "./quiz-categories.js";
export function quizQuestionCount(data, formats, categories, difficulties = ["easy", "medium", "hard"]) {
  return (data.coverage ?? []).reduce((total, row) =>
    !difficulties.includes(row.difficulty ?? "medium") || !quizQuestionCategoryIds(row).some(id => categories.includes(id)) ? total : formats.includes(row.format) ? total + row.count :
      row.format === "qcm" && formats.includes("free") && !formats.includes("qcm") ? total + (row.freeCompatibleCount ?? 0) : total, 0);
}

export function quizRoomDuration(configuration) {
  const estimate = quizDurationEstimate(configuration);
  return Math.max(1, Math.ceil((estimate.minMs + estimate.maxMs) / 120000));
}
// Matches the server: the first rounds receive any remainder.
export function quizRoundQuestions(total, rounds) {
  if (!Number.isInteger(total) || !Number.isInteger(rounds) || rounds < 1 || rounds > 20 || total < rounds || total > 200) return [];
  return Array.from({ length: rounds }, (_, index) => Math.floor(total / rounds) + Number(index < total % rounds));
}
