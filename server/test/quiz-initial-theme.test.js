import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { migrateQuizInitialTheme } from "../src/quiz/initial-theme.js";
import { quizRoomOptions, normalizeQuizAmbience } from "../src/quiz/ambiences.js";
import { defaultQuizRules } from "../src/quiz/settings.js";
import { createQuizRoom, createQuizPlayer, startQuizRoom } from "../src/quiz/match.js";

const categories = [{ id: "science", name: "Science", enabled: true }, { id: "empty", name: "Empty", enabled: true }];
test("random is the default initial theme and a selected fixed theme remains supported", () => {
  for (const initialTheme of [undefined, "random", "removed"]) assert.equal(quizRoomOptions({ initialTheme }, defaultQuizRules, categories).initialTheme, "random");
  assert.equal(quizRoomOptions({ initialTheme: "science" }, defaultQuizRules, categories).initialTheme, "science");
  assert.equal(normalizeQuizAmbience({ name: "Test", type: "classic", enabled: false, rules: {}, options: {} }, defaultQuizRules, categories).options.initialTheme, "random");
  assert.throws(() => quizRoomOptions({ themes: [] }, defaultQuizRules, categories));
});
test("the random initial theme excludes selected categories without compatible questions", () => {
  const questions = [{ id: "q", revision: 1, categoryId: "science", status: "published", format: "boolean", prompt: "Question", solution: { value: true } }];
  const settings = { rules: defaultQuizRules }, user = { id: "host" };
  let room = createQuizRoom({ user, input: { themes: ["empty", "science"], initialTheme: "random", totalQuestions: 1, rounds: 1 }, settings, questions, categories });
  room.players.push(createQuizPlayer({ id: "player" }));
  for (const player of room.players) { player.ready = true; player.connected = true; }
  room = startQuizRoom(room, settings, questions, categories, 0, { random: () => 0 });
  assert.equal(room.themeId, "science");
  assert.equal(room.roundQuestions[0].id, "q");
});
test("existing ambience defaults migrate once, without touching room snapshots or later editor choices", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE quiz_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE quiz_ambiences(id TEXT PRIMARY KEY,data TEXT NOT NULL);
      CREATE TABLE quiz_events(id TEXT PRIMARY KEY,actor_id TEXT,type TEXT,target_id TEXT,data TEXT,created_at TEXT);
      CREATE TABLE quiz_rooms(code TEXT PRIMARY KEY,data TEXT);`);
    const previous = { id: "quick", name: "Quick", revision: 4, rules: { totalQuestions: 8 }, options: { initialTheme: "science", themes: ["science"], themeChoice: "vote" } };
    db.prepare("INSERT INTO quiz_ambiences VALUES(?,?)").run(previous.id, JSON.stringify(previous));
    db.prepare("INSERT INTO quiz_rooms VALUES(?,?)").run("ROOM", JSON.stringify({ configuration: previous }));
    db.exec("CREATE TRIGGER reject_update BEFORE UPDATE ON quiz_ambiences BEGIN SELECT RAISE(ABORT,'test failure'); END");
    assert.throws(() => migrateQuizInitialTheme(db), /test failure/);
    assert.equal(db.prepare("SELECT count(*) n FROM quiz_meta").get().n, 0);
    db.exec("DROP TRIGGER reject_update");
    migrateQuizInitialTheme(db);
    const next = JSON.parse(db.prepare("SELECT data FROM quiz_ambiences").get().data);
    assert.equal(next.options.initialTheme, "random"); assert.equal(next.revision, 5);
    assert.deepEqual(next.rules, previous.rules); assert.equal(next.options.themeChoice, "vote");
    assert.deepEqual(JSON.parse(db.prepare("SELECT data FROM quiz_rooms").get().data).configuration, previous);
    next.options.initialTheme = "science";
    db.prepare("UPDATE quiz_ambiences SET data=?").run(JSON.stringify(next));
    migrateQuizInitialTheme(db);
    assert.equal(JSON.parse(db.prepare("SELECT data FROM quiz_ambiences").get().data).options.initialTheme, "science");
    assert.equal(db.prepare("SELECT count(*) n FROM quiz_events").get().n, 1);
  } finally { db.close(); }
});
