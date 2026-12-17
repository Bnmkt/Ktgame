import test from "node:test";
import assert from "node:assert/strict";
import { quizRoundQuestions } from "../src/features/quiz/room-setup.js";
import { distributeQuizQuestions } from "../../server/src/quiz/settings.js";

test("the displayed programme matches the actual match distribution, including uneven rounds", () => {
  for (let total = 1; total <= 200; total++) for (let rounds = 1; rounds <= Math.min(total, 20); rounds++) {
    assert.deepEqual(quizRoundQuestions(total, rounds), distributeQuizQuestions(total, rounds));
  }
  assert.deepEqual(quizRoundQuestions(11, 3), [4, 4, 3]);
  for (const [total, rounds] of [[0, 0], [1, 2], [20, 1.5], [Infinity, 4], [201, 4]]) assert.deepEqual(quizRoundQuestions(total, rounds), []);
});
