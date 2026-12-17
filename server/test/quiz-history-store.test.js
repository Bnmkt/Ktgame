import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createQuizStore } from '../src/quiz/store.js';
import { migrateQuizHistory } from '../src/quiz/migrations.js';
import { recordQuizAnswerTelemetry } from '../src/quiz/events.js';

const player = id => ({ id, pseudo: id, score: 0, elapsedMs: 0, roundWins: 0, connected: true, abandoned: false, guest: false });
function room() {
  return { id: 'room-1', code: 'ABCDEF123456', revision: 0, createdAt: 0, startedAt: 1000, matchId: 'match-1', ownerId: 'p0',
    status: 'playing', options: { visibility: 'private' }, players: [player('p0'), player('p1')], history: [], summaries: [], receipts: {}, reserve: [] };
}
const correction = () => ({ sessionId: 'session-1', dataVersion: 1, round: 1, correctedAt: 6000,
  question: { id: 'question-1', revision: 2, categoryId: 'science', subcategoryIds: ['space'], format: 'free', difficulty: 'easy', solution: { reference: 'Mars' } },
  results: [{ playerId: 'p0', participated: true, answer: { text: 'Mars' }, accuracy: 1, delta: 10, total: 10, telemetry: { initial: { text: 'Mars' }, firstAt: 2000, finalAt: 2000 } },
    { playerId: 'p1', participated: false, answer: null, accuracy: 0, delta: 0, total: 0 }] });

test('history migration is additive, repeatable and rejects partial failures atomically', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE legacy(value TEXT); INSERT INTO legacy VALUES(\'retained\')');
  migrateQuizHistory(db); migrateQuizHistory(db);
  assert.equal(db.prepare('SELECT count(*) AS n FROM quiz_migrations').get().n, 1);
  assert.equal(db.prepare('SELECT value FROM legacy').get().value, 'retained'); db.close();
  const broken = new DatabaseSync(':memory:'); broken.exec('CREATE TABLE quiz_match_members(test TEXT)');
  assert.throws(() => migrateQuizHistory(broken));
  assert.equal(broken.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='quiz_matches'").get().n, 0); broken.close();
});

test('corrections and encounters are idempotent; terminal archives outlive room purge and restart', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-history-')), filename = path.join(directory, 'quiz.sqlite');
  let store = createQuizStore(filename);
  try {
    let state = store.saveRoom(room(), { at: 1000 });
    state.history.push(correction()); state = store.saveRoom(state, { at: 6000 });
    state = store.saveRoom(state, { at: 6001 });
    assert.equal(store.historyStore.events(state.matchId).filter(row => row.type === 'question.corrected').length, 1);
    assert.deepEqual(store.historyStore.recentEncounters(['p0', 'p1']), [{ userId: 'p0', questionId: 'question-1', lastAt: 6000, count: 1 }]);
    const events = store.historyStore.events(state.matchId);
    assert.equal(new Set(events.map(row => row.sequence)).size, events.length);
    assert.equal(store.historyStore.match(state.matchId), null);
    state.status = 'cancelled'; state.finishedAt = 7000; state.ranking = [];
    state = store.saveRoom(state, { at: 7000 });
    assert.equal(store.historyStore.match(state.matchId).history[0].question.revision, 2);
    store.purgeRooms(8 * 86400000);
    assert.equal(store.room(state.code), null);
    store.close(); store = createQuizStore(filename);
    assert.equal(store.historyStore.match(state.matchId).history.length, 1);
    assert.equal(store.historyStore.events(state.matchId).filter(row => row.type === 'match.finished').length, 1);
    store.historyStore.purge(100 * 86400000, 90);
    assert.equal(store.historyStore.events(state.matchId).length, 0);
    assert.equal(store.historyStore.match(state.matchId).history.length, 1);
  } finally { store.close(); fs.rmSync(directory, { recursive: true, force: true }); }
});

test('legacy backfill preserves known answers without fabricating events, timings or rewards', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-legacy-')), filename = path.join(directory, 'quiz.sqlite');
  let store = createQuizStore(filename); store.close();
  const db = new DatabaseSync(filename);
  const old = { ...room(), status: 'cancelled', finishedAt: 10000, history: [{ ...correction(), dataVersion: undefined, correctedAt: undefined }] };
  db.prepare('INSERT INTO quiz_rooms VALUES(?,?,?,?,?)').run(old.code, old.id, 0, old.status, JSON.stringify(old));
  db.prepare("DELETE FROM quiz_meta WHERE key='history-backfill-v1'").run(); db.close();
  store = createQuizStore(filename);
  try {
    const saved = store.historyStore.match(old.matchId);
    assert.equal(saved.dataVersion, 0); assert.equal(saved.activeDurationMs, null);
    assert.equal(saved.completeness.events, false); assert.deepEqual(saved.awards, {});
    assert.equal(store.historyStore.events(old.matchId).length, 0);
    assert.equal(store.historyStore.recentEncounters(['p0']).length, 0);
    assert.equal(store.pendingRewards().length, 0);
  } finally { store.close(); fs.rmSync(directory, { recursive: true, force: true }); }
});

test('personal deletion removes archived identity, answers, memberships and encounter records', () => {
  const store = createQuizStore(':memory:');
  try {
    let state = store.saveRoom(room(), { at: 1000 }); state.history.push(correction());
    state.status = 'cancelled'; state.finishedAt = 7000; state = store.saveRoom(state, { at: 7000 });
    store.deleteForUser('p0');
    const saved = store.historyStore.match(state.matchId);
    assert.equal(JSON.stringify(saved).includes('"p0"'), false);
    assert.equal(saved.history[0].results[0].answer, null);
    assert.equal(saved.history[0].results[0].telemetry, null);
    assert.equal(store.historyStore.events(state.matchId).length, 0);
    assert.equal(store.historyStore.recentEncounters(['p0']).length, 0);
  } finally { store.close(); }
});

test('answer telemetry coalesces typing and bounds discrete changes without changing scoring time', () => {
  const record = { effectiveAt: 42, value: null };
  for (let index = 0; index < 100; index++) recordQuizAnswerTelemetry(record, { text: 'a'.repeat(index + 1) }, 1000 + index * 10, true);
  assert.equal(record.effectiveAt, 42);
  assert.equal(record.telemetry.checkpoints.length, 0);
  assert.equal(record.telemetry.changes, 0);
  assert.equal(record.telemetry.initial.text.length, 100);
  recordQuizAnswerTelemetry(record, { text: 'Mars' }, 5000, true);
  assert.equal(record.telemetry.changes, 1); assert.equal(record.telemetry.firstAt, 1000);
  recordQuizAnswerTelemetry(record, { text: 'Mars' }, 6000, false);
  assert.equal(record.telemetry.finalAt, 5000);
  const discrete = {};
  for (let i = 0; i < 100; i++) recordQuizAnswerTelemetry(discrete, { optionIds: [i % 2 ? 'a' : 'b'] }, i * 100, true);
  assert.equal(discrete.telemetry.checkpoints.length, 32); assert.equal(discrete.telemetry.truncated, true);
});
