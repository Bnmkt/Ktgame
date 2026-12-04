import assert from "node:assert/strict";
import test from "node:test";
import { normalizeQuizAnswer, quizAnswerAccuracy, sameQuizAnswer } from "../src/quiz/formats.js";
import { calculateQuizScore, rankQuizPlayers, quizRoundWinners } from "../src/quiz/scoring.js";

const options = ["a", "b", "c", "d"].map(id => ({ id, text: id }));
const question = (format, solution) => ({ format, options, solution });

test("answer validation handles six formats without accepting client score metadata", () => {
  const q = question("qcm", { optionIds: ["a"] });
  assert.deepEqual(normalizeQuizAnswer(q, { optionIds: ["a"], score: 10000, accuracy: 1 }), { optionIds: ["a"] });
  for (const answer of [{ optionIds: ["a", "b"] }, { optionIds: ["a", "a"] }, { optionIds: ["unknown"] }, "a", { value: true }]) assert.throws(() => normalizeQuizAnswer(q, answer), { status: 400 });
  assert.equal(quizAnswerAccuracy(q, normalizeQuizAnswer(q, { optionIds: ["b"] })), 0);
  assert.equal(quizAnswerAccuracy(q, normalizeQuizAnswer(q, { optionIds: ["a"] })), 1);
  const bool = question("boolean", { value: false });
  assert.equal(quizAnswerAccuracy(bool, normalizeQuizAnswer(bool, { value: false })), 1);
  const free = question("free", { reference: "Test" }), text = normalizeQuizAnswer(free, { text: " Test " });
  assert.deepEqual(text, { text: "Test" }); assert.equal(quizAnswerAccuracy(free, text), null);
  assert.equal(quizAnswerAccuracy(free, text, true), 1); assert.equal(quizAnswerAccuracy(free, text, false), 0);
  assert.equal(normalizeQuizAnswer(free, { text: " " }), null);
  assert.throws(() => quizAnswerAccuracy(free, text, 0.5), { status: 400 });
  for (const answerMode of ["qcm", "free"]) {
    const visual = { ...q, format: "visual", answerMode };
    assert.ok(normalizeQuizAnswer(visual, answerMode === "qcm" ? { optionIds: ["a"] } : { text: "Test" }));
  }
});

test("partial ordering and multiple selections implement validated exactness formulas", () => {
  const order = question("order", { optionIds: ["a", "b", "c", "d"] });
  assert.equal(quizAnswerAccuracy(order, normalizeQuizAnswer(order, { optionIds: ["a", "b", "d", "c"] })), 0.5);
  assert.throws(() => normalizeQuizAnswer(order, { optionIds: ["a"] }), { status: 400 });
  const multiple = question("multiple", { optionIds: ["a", "b"] });
  for (const [ids, expected] of [[["a"], 0.5], [["a", "c"], 0], [["a", "b", "c"], 0.5], [["a", "b", "c", "d"], 0], [["b", "a"], 1]]) {
    assert.equal(quizAnswerAccuracy(multiple, normalizeQuizAnswer(multiple, { optionIds: ids })), expected);
  }
  assert.ok(sameQuizAnswer(normalizeQuizAnswer(multiple, { optionIds: ["a", "b"] }), normalizeQuizAnswer(multiple, { optionIds: ["b", "a"] })));
  assert.equal(quizAnswerAccuracy(order, null), 0);
});

test("score examples, per-step rounding, maximum multiplier and total floor", () => {
  const score = extra => calculateQuizScore({ points: 100, accuracy: 1, elapsedMs: 4000, normalDurationMs: 20000, ...extra });
  assert.equal(score({}).total, 98);
  assert.equal(score({ elapsedMs: 20000 }).total, 90);
  assert.equal(score({ elapsedMs: 25000 }).total, 90);
  assert.equal(score({ accuracy: 0.5, elapsedMs: 10000 }).total, 48);
  assert.equal(score({ multipliers: [2, 2, 3], bonuses: [20], penalties: [25] }).total, 289);
  assert.equal(score({ accuracy: 0, penalties: [100], totalBefore: 30 }).delta, -30);
  assert.equal(score({ accuracy: 0, penalties: [100], totalBefore: 30, allowNegative: true }).total, -70);
  assert.equal(score({ accuracy: 0 }).total, 0);
  assert.throws(() => score({ accuracy: NaN }), RangeError);
  assert.throws(() => score({ normalDurationMs: 0 }), RangeError);
});

test("time tiebreaks, shared victories, domination and voluntary abandonment", () => {
  const players = [
    { id: "a", score: 100, roundWins: 1, elapsedMs: 1000 },
    { id: "b", score: 100, roundWins: 2, elapsedMs: 2000 },
    { id: "c", score: 100, roundWins: 1, elapsedMs: 1000 },
    { id: "gone", score: 9999, roundWins: 9, elapsedMs: 0, abandoned: true }
  ];
  assert.deepEqual(rankQuizPlayers(players).map(({ id, rank }) => [id, rank]), [["a", 1], ["c", 1], ["b", 3]]);
  assert.deepEqual(quizRoundWinners(players), ["a", "c"]);
  assert.deepEqual(rankQuizPlayers(players, { victory: "rounds" }).filter(row => row.winner).map(row => row.id), ["b"]);
  assert.equal(players[0].rank, undefined);
});
