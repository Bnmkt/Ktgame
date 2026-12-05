import assert from "node:assert/strict";
import test from "node:test";
import { createQuizQuestionSession, advanceQuizQuestionSession, confirmQuizQuestionPower, submitQuizQuestionAnswer, validateQuizQuestionAnswer, transferQuizQuestionHost, quizQuestionSessionView } from "../src/quiz/question-session.js";

const question = (format = "qcm") => ({ id: "question", revision: 1, status: "published", format, points: 100,
  prompt: "Énoncé officiel", explanation: "Explication privée jusqu’au verrouillage", source: "https://source.example.test",
  verifiedAt: "2026-12-04", categoryId: "science", difficulty: "medium", authorId: "author",
  options: ["a", "b", "c", "d"].map(id => ({ id, text: `Option ${id}` })),
  solution: format === "free" ? { reference: "Référence officielle" } : { optionIds: ["a"] } });
const create = (format = "qcm", count = 2) => createQuizQuestionSession({ question: question(format),
  players: Array.from({ length: count }, (_, i) => ({ id: `p${i}`, pseudo: `Joueur ${i}`, inventory: ["sabotage", "extra-time", "silence", "shuffle"], score: 100 })), hostId: "p0", now: 0 });
const command = (session, playerId, extra = {}) => ({ sessionId: session.id, phaseNumber: session.phaseNumber, playerId, ...extra });
const answer = (session, playerId, at, ids = ["a"], sequence = 1) => submitQuizQuestionAnswer(session, command(session, playerId, { sequence, answer: { optionIds: ids } }), at);

test("preparation hides the prompt and all private data; the answer timer starts collectively", () => {
  const session = create(), before = structuredClone(session);
  const view = quizQuestionSessionView(session, "p0", 1000);
  assert.equal(view.question.prompt, undefined); assert.equal(view.question.solution, undefined);
  assert.equal(view.me.canAnswer, false); assert.deepEqual(view.me.inventory, before.players[0].inventory);
  const next = advanceQuizQuestionSession(session, 8000);
  assert.equal(next.phase, "answer"); assert.equal(next.startedAt, 8000); assert.equal(next.collectiveDeadline, 28000);
  assert.equal(quizQuestionSessionView(next, "p0", 8000).question.prompt, "Énoncé officiel");
  assert.deepEqual(session, before);
});

test("sixteen answers do not end the question early; correction and completion follow deadlines", () => {
  let session = advanceQuizQuestionSession(create("qcm", 16), 8000);
  for (let i = 0; i < 16; i++) session = answer(session, `p${i}`, 9000 + i);
  assert.equal(session.phase, "answer"); assert.equal(session.results, null);
  assert.equal(advanceQuizQuestionSession(session, 27999).phase, "answer");
  session = advanceQuizQuestionSession(session, 28000);
  assert.equal(session.phase, "correction"); assert.equal(session.results.length, 16);
  assert.equal(session.results[0].accuracy, 1); assert.equal(session.results[0].elapsedMs, 1000);
  assert.equal(session.results[0].total, 200); // 90 + round(9.5)
  assert.equal(quizQuestionSessionView(session, "p0", 28000).players[0].score, 200);
  assert.equal(advanceQuizQuestionSession(session, 34000).phase, "complete");
});

test("unchanged answers preserve the effective timestamp; meaningful edits reset it", () => {
  let session = advanceQuizQuestionSession(create(), 8000);
  session = answer(session, "p0", 12000);
  session = answer(session, "p0", 15000, ["a"], 2);
  assert.equal(session.answers.p0.effectiveAt, 12000);
  session = answer(session, "p0", 16000, ["b"], 3);
  session = answer(session, "p0", 18000, ["a"], 4);
  assert.equal(session.answers.p0.effectiveAt, 18000);
  assert.throws(() => answer(session, "p0", 19000, ["b"], 3), { status: 409 });
  assert.equal(advanceQuizQuestionSession(session, 28000).results[0].elapsedMs, 10000);
});

test("individual deadlines reject sabotaged responses while other participants can continue", () => {
  let session = create();
  session = confirmQuizQuestionPower(session, command(session, "p1", { powerId: "sabotage", targetId: "p0" }), 1000);
  assert.equal(session.players[1].inventory.includes("sabotage"), false);
  const committed = structuredClone(session);
  assert.throws(() => confirmQuizQuestionPower(session, command(session, "p1", { powerId: "silence", targetId: "p0" }), 2000), { status: 400 });
  assert.deepEqual(session, committed);
  session = advanceQuizQuestionSession(session, 8000);
  assert.equal(quizQuestionSessionView(session, "p0", 21000).me.deadline, 22000);
  assert.throws(() => answer(session, "p0", 22000), { status: 409 });
  session = answer(session, "p1", 24000);
  assert.equal(session.phase, "answer"); assert.equal(session.answers.p0.value, null);
});

test("extra time extends the collective wait, but speed uses normal duration and absences use collective duration", () => {
  let session = create();
  session = confirmQuizQuestionPower(session, command(session, "p0", { powerId: "extra-time" }), 1000);
  session = advanceQuizQuestionSession(session, 8000);
  assert.equal(session.collectiveDeadline, 33000);
  session = answer(session, "p0", 30000);
  assert.throws(() => answer(session, "p1", 30000), { status: 409 });
  session = advanceQuizQuestionSession(session, 33000);
  assert.equal(session.results[0].speedPoints, 0); assert.equal(session.results[0].delta, 90);
  assert.equal(session.results[1].elapsedMs, 25000); assert.equal(session.results[1].accuracy, 0);
});

test("receipt time drives acceptance and stale screens or forged score fields cannot change results", () => {
  const session = advanceQuizQuestionSession(create(), 8000);
  // The adapter passes its captured receipt time, even when execution is later.
  const valid = submitQuizQuestionAnswer(session, command(session, "p0", { sequence: 1, answer: { optionIds: ["a"], accuracy: 1, elapsedMs: 0, score: 999999 } }), 27999);
  assert.equal(valid.answers.p0.effectiveAt, 27999);
  assert.throws(() => answer(session, "p0", 28000), { status: 409 });
  assert.throws(() => submitQuizQuestionAnswer(session, { ...command(session, "p0"), sessionId: "old", sequence: 1, answer: null }, 9000), { status: 409 });
  assert.throws(() => submitQuizQuestionAnswer(session, { ...command(session, "p0"), phaseNumber: 1, sequence: 1, answer: null }, 9000), { status: 409 });
  assert.equal(advanceQuizQuestionSession(valid, 28000).results[0].delta, 90);
});

test("solutions, other answers, inventories, power targets and attacks remain private until their permitted phase", () => {
  let session = create();
  session = confirmQuizQuestionPower(session, command(session, "p1", { powerId: "silence", targetId: "p0" }), 1000);
  assert.deepEqual(quizQuestionSessionView(session, "p0", 2000).me.attacks, []);
  session = advanceQuizQuestionSession(session, 8000); session = answer(session, "p1", 9000, ["b"]);
  const local = quizQuestionSessionView(session, "p0", 10000), attacker = quizQuestionSessionView(session, "p1", 10000), spectator = quizQuestionSessionView(session, null, 10000);
  assert.equal(local.me.attacks[0].playerId, "p1"); assert.equal(local.me.silenceNext, true);
  assert.deepEqual(attacker.me.attacks, []); assert.equal(attacker.me.play.targetId, "p0");
  assert.equal(spectator.me, undefined);
  for (const view of [local, attacker, spectator]) {
    assert.equal(view.question.solution, undefined); assert.equal(view.question.source, undefined); assert.equal(view.question.authorId, undefined); assert.equal(view.seed, undefined);
    for (const player of view.players) { assert.equal(player.answer, undefined); assert.equal(player.inventory, undefined); assert.equal(player.play, undefined); }
  }
  const correction = quizQuestionSessionView(advanceQuizQuestionSession(session, 28000), null, 28000);
  assert.deepEqual(correction.question.solution, { optionIds: ["a"] });
  assert.deepEqual(correction.players[1].answer, { optionIds: ["b"] });
  assert.equal(correction.results[0].silenceNext, undefined);
});

test("free responses wait for the host after all locks, without an inactivity deadline", () => {
  let session = advanceQuizQuestionSession(create("free"), 8000);
  session = submitQuizQuestionAnswer(session, command(session, "p0", { sequence: 1, answer: { text: "Réponse" } }), 9000);
  session = advanceQuizQuestionSession(session, 38000);
  assert.equal(session.phase, "validation"); assert.equal(session.until, null);
  assert.equal(advanceQuizQuestionSession(session, 86400000).phase, "validation");
  assert.throws(() => validateQuizQuestionAnswer(session, command(session, "p1", { subjectId: "p0", correct: true }), 40000), { status: 403 });
  session = transferQuizQuestionHost(session, "p1");
  session = validateQuizQuestionAnswer(session, command(session, "p1", { subjectId: "p0", correct: true }), 41000);
  assert.equal(session.phase, "correction"); assert.equal(session.results[0].accuracy, 1); assert.equal(session.results[1].accuracy, 0);
  assert.throws(() => validateQuizQuestionAnswer(session, command(session, "p1", { subjectId: "p0", correct: false }), 42000), { status: 409 });
});

test("manual validation progresses once per player and cannot run before collective expiry", () => {
  let session = advanceQuizQuestionSession(create("free"), 8000);
  for (const playerId of ["p0", "p1"]) session = submitQuizQuestionAnswer(session, command(session, playerId, { sequence: 1, answer: { text: "Réponse" } }), 9000);
  assert.throws(() => validateQuizQuestionAnswer(session, command(session, "p0", { subjectId: "p1", correct: true }), 10000), { status: 409 });
  session = advanceQuizQuestionSession(session, 38000);
  session = validateQuizQuestionAnswer(session, command(session, "p0", { subjectId: "p0", correct: true }), 40000);
  assert.equal(session.phase, "validation"); assert.equal(session.verdicts.p0, true); assert.equal(session.verdicts.p1, null);
  assert.throws(() => validateQuizQuestionAnswer(session, command(session, "p0", { subjectId: "p0", correct: false }), 41000), { status: 409 });
  session = validateQuizQuestionAnswer(session, command(session, "p0", { subjectId: "p1", correct: false }), 42000);
  assert.equal(session.phase, "correction"); assert.equal(session.results[1].delta, 0);
});

test("recovery from JSON preserves choices and deadlines without replaying preparation", () => {
  let session = create();
  session = confirmQuizQuestionPower(session, command(session, "p1", { powerId: "shuffle", targetId: "p0" }), 1000);
  session = advanceQuizQuestionSession(session, 8000); session = answer(session, "p0", 9000);
  const restored = JSON.parse(JSON.stringify(session));
  assert.deepEqual(quizQuestionSessionView(restored, "p0", 12000), quizQuestionSessionView(session, "p0", 12000));
  assert.equal(quizQuestionSessionView(restored, "p0", 12000).me.shuffled, true);
  assert.deepEqual(advanceQuizQuestionSession(restored, 28000).results, advanceQuizQuestionSession(session, 28000).results);
});

test("public projections are detached from private state", () => {
  let session = advanceQuizQuestionSession(create(), 8000); session = answer(session, "p0", 9000);
  session = advanceQuizQuestionSession(session, 28000);
  const original = structuredClone(session), view = quizQuestionSessionView(session, "p0", 28000);
  view.question.options[0].text = "Tampered"; view.results[0].answer.optionIds.push("b"); view.me.inventory.length = 0;
  assert.deepEqual(session, original);
});


test("accepted free-answer variants are validated at the collective deadline", () => {
  const question = { format: "free", status: "published", authorId: "admin", id: "variants", prompt: "Sommet ?", solution: { reference: "Le mont Everest", variants: ["Everest"] } };
  const players = [{ id: "a" }, { id: "b" }];
  let session = createQuizQuestionSession({ question, players, hostId: "a", now: 1000, skipPreparation: true });
  for (const id of ["a", "b"]) {
    session = submitQuizQuestionAnswer(session, { playerId: id, sessionId: session.id, phaseNumber: session.phaseNumber, sequence: 1, answer: { text: id === "a" ? " EVEREST " : "Autre nom" } }, 1100);
  }
  assert.equal(quizQuestionSessionView(session, "b", 2000).question.solution, undefined);
  const review = advanceQuizQuestionSession(session, session.until);
  assert.equal(review.phase, "validation");
  assert.equal(review.verdicts.a, true);
  assert.equal(review.verdicts.b, null);
});
