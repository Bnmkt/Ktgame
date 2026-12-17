import { randomUUID } from "node:crypto";
import { quizDifficultyPoints } from "../../../client/src/features/quiz/catalog.js";

// One-time library revision. Match snapshots and previous question versions stay intact.
export function migrateQuizQuestionPoints(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const key = "question-points-10-15-30-v1";
    if (!db.prepare("SELECT 1 FROM quiz_meta WHERE key=?").get(key)) {
      const now = new Date().toISOString();
      let updated = 0;
      for (const record of db.prepare("SELECT id,revision,data FROM quiz_questions").all()) {
        const previous = JSON.parse(record.data);
        const points = quizDifficultyPoints[previous.difficulty];
        if (!Number.isSafeInteger(points)) throw new Error("Difficulté de question inconnue lors du changement de barème.");
        if (previous.points === points) continue;
        const row = { ...previous, points, revision: record.revision + 1, updatedAt: now };
        const data = JSON.stringify(row);
        db.prepare("UPDATE quiz_questions SET revision=?,data=?,updated_at=? WHERE id=?").run(row.revision, data, now, record.id);
        db.prepare("INSERT INTO quiz_question_versions VALUES(?,?,?,?)").run(record.id, row.revision, data, now);
        db.prepare("INSERT INTO quiz_events VALUES(?,?,?,?,?,?)").run(randomUUID(), "KTGA", "question.points.updated", record.id, JSON.stringify({ previous: previous.points, points, revision: row.revision }), now);
        updated++;
      }
      db.prepare("INSERT INTO quiz_meta VALUES(?,?)").run(key, JSON.stringify({ updated, appliedAt: now }));
    }
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}
