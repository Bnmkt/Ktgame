import test from "node:test";
import assert from "node:assert/strict";
import { createQuizStore } from "../src/quiz/store.js";
import { migrateQuizQuestionPoints } from "../src/quiz/question-points.js";
import { normalizeQuizQuestion } from "../src/quiz/questions.js";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("difficulty defaults apply to new questions and difficulty changes, preserving explicit overrides", () => {
  for (const [difficulty, points] of Object.entries({ easy: 10, medium: 15, hard: 30 })) {
    assert.equal(normalizeQuizQuestion({ difficulty }, null, "editor").points, points);
    assert.equal(normalizeQuizQuestion({ difficulty }, { difficulty: "old", points: 100 }, "editor").points, points);
    assert.equal(normalizeQuizQuestion({ difficulty, points: 40 }, null, "editor").points, 40);
  }
  assert.equal(normalizeQuizQuestion({}, null, "editor").points, 15);
});

test("library migration creates audited revisions once and preserves past matches, versions and profiles", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quiz-points-")), file = path.join(dir, "quiz.sqlite");
  let store, db;
  try {
    store = createQuizStore(file);
    const questions = ["easy", "medium", "hard"].map(difficulty => store.saveQuestion({ difficulty, points: 100, prompt: difficulty }, "original-author"));
    store.close(); store = null;
    db = new DatabaseSync(file);
    db.prepare("DELETE FROM quiz_meta WHERE key=?").run("question-points-10-15-30-v1");
    const snapshot = JSON.stringify({ question: questions[0], score: 100 });
    db.prepare("INSERT INTO quiz_rooms VALUES('OLD','match',1,'finished',?)").run(snapshot);
    db.prepare("INSERT INTO quiz_profiles VALUES('player',?)").run(snapshot);
    migrateQuizQuestionPoints(db);
    migrateQuizQuestionPoints(db);
    assert.equal(db.prepare("SELECT count(*) AS n FROM quiz_events WHERE type='question.points.updated'").get().n, 3);
    assert.equal(db.prepare("SELECT data FROM quiz_rooms WHERE code='OLD'").get().data, snapshot);
    assert.equal(db.prepare("SELECT data FROM quiz_profiles WHERE user_id='player'").get().data, snapshot);
    for (const [index, points] of [10, 15, 30].entries()) {
      const current = JSON.parse(db.prepare("SELECT data FROM quiz_questions WHERE id=?").get(questions[index].id).data);
      assert.equal(current.points, points); assert.equal(current.revision, 2); assert.equal(current.authorId, "original-author");
      assert.equal(JSON.parse(db.prepare("SELECT data FROM quiz_question_versions WHERE question_id=? AND revision=1").get(current.id).data).points, 100);
    }
  } finally { store?.close(); db?.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
