import assert from "node:assert/strict";
import test from "node:test";
import { createQuizRoom, createQuizPlayer, startQuizRoom, advanceQuizRoom } from "../src/quiz/match.js";
import { normalizeQuizRules } from "../src/quiz/settings.js";

const categories = [{ id: "a", name: "A", enabled: true }, { id: "b", name: "B", enabled: true }];
const questions = Array.from({ length: 30 }, (_, index) => ({
  id: `question-${index}`, revision: 1, categoryId: index < 2 ? "a" : "b", format: "boolean", status: "published",
  prompt: `Question ${index}`, solution: { value: true }, options: [], points: 10, difficulty: "easy",
  explanation: "Correction", source: "Fixture", verifiedAt: "2026-12-14", authorId: "fixture"
}));
const settings = { rules: normalizeQuizRules({ powersEnabled: false, totalQuestions: 12, rounds: 3,
  preparationMs: 1000, correctionMs: 1000, themeSelectionMs: 1000, durations: { boolean: 5000 } }) };
function fixture(code, { reverse = false, themeChoice = "random", initialTheme = "a" } = {}) {
  const library = reverse ? [...questions].reverse() : questions;
  const user = { id: "host", pseudo: "Host" };
  let room = createQuizRoom({ user, input: { totalQuestions: 12, rounds: 3, initialTheme, themeChoice,
    themes: reverse ? ["b", "a"] : ["a", "b"], formats: ["boolean"] }, settings, questions: library, categories, now: 0 });
  room.code = code;
  room.players.push(createQuizPlayer({ id: "player", pseudo: "Player" }));
  for (const player of room.players) { player.ready = true; player.connected = true; }
  room.offlineSince = null;
  const context = { questionVersion: (id, revision) => questions.find(q => q.id === id && q.revision === revision),
    random: () => { throw Error("Question and theme selection must not consume ambient randomness"); } };
  room = startQuizRoom(room, settings, library, categories, 0, context);
  return { room, context };
}
function finish(room, context, persist = false) {
  for (let now = 1000; now <= 200000 && room.status === "playing"; now += 1000) {
    if (persist) room = JSON.parse(JSON.stringify(room));
    room = advanceQuizRoom(room, now, context);
  }
  assert.equal(room.status, "finished");
  assert.equal(room.history.length, 12);
  assert.equal(new Set(room.history.map(row => row.question.id)).size, 12);
  return { ids: room.history.map(row => row.question.id), themes: room.summaries.map(row => row.themeId) };
}
test("table code determines all rounds, independent of library ordering, random calls and persistence", () => {
  const a = fixture("AB1234567890"), b = fixture("ab1234567890", { reverse: true });
  assert.equal(a.room.roundQuestions.length, 4);
  assert.equal(a.room.roundQuestions.filter(q => q.categoryId === "a").length, 2, "fallback fills a short preferred theme");
  const original = finish(a.room, a.context);
  assert.deepEqual(finish(b.room, b.context, true), original);
  const c = fixture("CD1234567890");
  assert.notDeepEqual(finish(c.room, c.context).ids, original.ids);
});
test("theme vote ties use the table seed and survive persisted reloads", () => {
  const a = fixture("EF1234567890", { themeChoice: "vote" });
  const b = fixture("EF1234567890", { themeChoice: "vote", reverse: true });
  assert.deepEqual(finish(a.room, a.context), finish(b.room, b.context, true));
});
test("random initial theme is seeded by table code and varies between tables", () => {
  const a = fixture("AB1234567890", { initialTheme: "random" });
  const b = fixture("AB1234567890", { initialTheme: "random", reverse: true });
  assert.equal(a.room.options.initialTheme, "random");
  assert.deepEqual(finish(a.room, a.context), finish(b.room, b.context, true));
  const choices = new Set(Array.from({ length: 16 }, (_, i) => fixture(`TABLE${i}`, { initialTheme: "random" }).room.roundQuestions[0].categoryId));
  assert.deepEqual([...choices].sort(), ["a", "b"]);
});
test("already running matches without a draw version retain their existing random behaviour", () => {
  const { room, context } = fixture("AB1234567890");
  delete room.questionDrawVersion;
  let draws = 0;
  context.random = () => { draws++; return 0; };
  finish(room, context, true);
  assert(draws > 0);
});
