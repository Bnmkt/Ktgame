import { createQuizStatisticsStore } from './statistics-store.js';
import { createQuizHistoryIndex } from './history-index.js';
import { randomUUID } from 'node:crypto';
import { quizTransitionEvents } from './events.js';

const parse = row => row ? JSON.parse(row.data) : null;
const bounded = (value, fallback, min, max) => Number.isSafeInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;

// All write methods are called inside the room's existing transaction.
export function createQuizHistoryStore(db) {
  const search = createQuizHistoryIndex(db);
  const statistics = createQuizStatisticsStore(db);
  function append(previous, room, at, operation) {
    let sequence = db.prepare('SELECT sequence FROM quiz_history_state WHERE room_id=?').get(room.id)?.sequence ?? 0;
    for (const event of quizTransitionEvents(previous, room, at, operation)) {
      const result = db.prepare('INSERT OR IGNORE INTO quiz_match_events VALUES(?,?,?,?,?,?,?,?,?)').run(event.id, room.id, event.matchId, sequence + 1, event.at, event.type, event.playerId, event.sessionId, JSON.stringify(event.data));
      if (result.changes) sequence++;
    }
    db.prepare('INSERT INTO quiz_history_state VALUES(?,?) ON CONFLICT(room_id) DO UPDATE SET sequence=excluded.sequence').run(room.id, sequence);
    for (const record of room.history ?? []) {
      for (const result of record.results ?? []) {
        // Legacy records lack eligibility. Do not fabricate personal encounters.
        if (result.participated !== true || !Number.isSafeInteger(record.correctedAt)) continue;
        const inserted = db.prepare('INSERT OR IGNORE INTO quiz_encounter_receipts VALUES(?,?,?)').run(record.sessionId, result.playerId, record.correctedAt);
        if (inserted.changes) db.prepare(`INSERT INTO quiz_question_encounters VALUES(?,?,?,1)
          ON CONFLICT(user_id,question_id) DO UPDATE SET last_at=max(last_at,excluded.last_at),count=count+1`).run(result.playerId, record.question.id, record.correctedAt);
      }
    }
  }
  function archive(room, legacy = false) {
    if (!room.matchId || !['finished', 'cancelled'].includes(room.status)) return;
    const snapshot = {
      id: room.matchId, roomId: room.id, code: room.code, name: room.name, ownerId: room.ownerId,
      startedAt: room.startedAt ?? null, finishedAt: room.finishedAt ?? room.createdAt,
      rules: room.rules ?? room.configuration?.rules ?? null,
      status: room.status, visibility: room.options?.visibility ?? 'private', options: room.options,
      ambience: room.configuration ? { id: room.configuration.id, name: room.configuration.name, type: room.configuration.type } : null,
      players: room.players.map(({ id, pseudo, avatar, nameplate, title, score, elapsedMs, roundWins, abandoned, guest, inventory }) => ({ id, pseudo, avatar, nameplate, title, score, elapsedMs, roundWins, abandoned, guest, unusedPowers: inventory?.length ?? null })),
      ranking: room.ranking ?? [], history: room.history ?? [], summaries: room.summaries ?? [],
      distinctions: room.distinctions ?? {}, pauseHistory: room.pauseHistory ?? [], adjustments: room.adjustments ?? [], awards: room.awards ?? {},
      dataVersion: legacy ? 0 : 1, completeness: { events: !legacy, answerChanges: !legacy && (room.history ?? []).every(row => row.dataVersion === 1) },
      activeDurationMs: legacy ? null : room.activeDurationMs ?? null,
    };
    const saved = db.prepare('INSERT OR IGNORE INTO quiz_matches VALUES(?,?,?,?,?,?,?,?,?)').run(snapshot.id, room.id, room.code, snapshot.startedAt, snapshot.finishedAt, room.status, snapshot.visibility, snapshot.dataVersion, JSON.stringify(snapshot));
    if (!saved.changes) return;
    search.index(snapshot); statistics.index(snapshot);
    for (const player of snapshot.players) db.prepare('INSERT INTO quiz_match_members VALUES(?,?,?,?)').run(snapshot.id, player.id, snapshot.finishedAt, JSON.stringify({ ...player, rank: snapshot.ranking.find(row => row.id === player.id)?.rank ?? null, award: snapshot.awards[player.id] ?? null }));
  }
  function backfill() {
    if (db.prepare("SELECT value FROM quiz_meta WHERE key='history-backfill-v1'").get()) return;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of db.prepare("SELECT data FROM quiz_rooms WHERE status IN ('finished','cancelled')").iterate()) archive(parse(row), true);
      db.prepare("INSERT INTO quiz_meta VALUES('history-backfill-v1','1')").run();
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function deleteForUser(userId) {
    const anonymous = `deleted-${randomUUID()}`;
    // Drop detailed event streams involving this player; a partial stream is not a complete audit.
    const ids = db.prepare('SELECT match_id FROM quiz_match_members WHERE user_id=?').all(userId).map(row => row.match_id);
    for (const id of ids) {
      const snapshot = parse(db.prepare('SELECT data FROM quiz_matches WHERE id=?').get(id));
      for (const player of [...snapshot.players, ...snapshot.ranking, ...snapshot.summaries.flatMap(row => row.players ?? [])]) if (player.id === userId) { player.pseudo = 'Joueur supprimé'; player.avatar = null; player.nameplate = null; player.title = ''; }
      for (const question of snapshot.history) for (const result of question.results ?? []) if (result.playerId === userId) { result.answer = null; result.telemetry = null; }
      const redact = value => Array.isArray(value) ? value.map(redact) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key === userId ? anonymous : key, redact(child)])) : value === userId ? anonymous : value;
      snapshot.completeness.events = false;
      const redacted = redact(snapshot);
      db.prepare('UPDATE quiz_matches SET data=? WHERE id=?').run(JSON.stringify(redacted), id);
      search.index(redacted); search.deleteUser(anonymous); statistics.index(redacted);
      db.prepare('DELETE FROM quiz_match_events WHERE match_id=?').run(id);
    }
    search.deleteUser(userId); statistics.deleteUser(userId);
    db.prepare('DELETE FROM quiz_match_members WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM quiz_question_encounters WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM quiz_encounter_receipts WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM quiz_match_events WHERE player_id=?').run(userId);
    // Also remove lobby events referring to the account in structured payloads.
    for (const row of db.prepare('SELECT id,data FROM quiz_match_events WHERE match_id IS NULL').iterate()) if (row.data.includes(JSON.stringify(userId))) db.prepare('DELETE FROM quiz_match_events WHERE id=?').run(row.id);
  }
  return {
    append, archive, backfill, deleteForUser, statistics, reindex: search.index, list: search.list, choices: search.choices,
    match: id => parse(db.prepare('SELECT data FROM quiz_matches WHERE id=?').get(id)),
    events: (matchId, after = 0, limit = 100) => db.prepare('SELECT id,sequence,at,type,player_id AS playerId,session_id AS sessionId,data FROM quiz_match_events WHERE match_id=? AND sequence>? ORDER BY sequence LIMIT ?').all(matchId, bounded(after, 0, 0, Number.MAX_SAFE_INTEGER), bounded(limit, 100, 1, 200)).map(row => ({ ...row, data: JSON.parse(row.data) })),
    groupEncounters(userIds) {
      if (!Array.isArray(userIds) || userIds.length > 16 || userIds.some(id => typeof id !== 'string')) throw new TypeError('Invalid Quiz participants');
      if (!userIds.length) return [];
      return db.prepare(`SELECT e.question_id AS questionId,count(DISTINCT e.user_id) AS players,max(e.last_at) AS lastAt,sum(e.count) AS count
        FROM quiz_question_encounters e JOIN quiz_questions q ON q.id=e.question_id AND q.status='published'
        WHERE e.user_id IN (${userIds.map(() => '?').join(',')}) GROUP BY e.question_id`).all(...userIds).map(row => ({ ...row }));
    },
    recentEncounters(userIds) {
      if (!Array.isArray(userIds) || userIds.length > 16 || userIds.some(id => typeof id !== 'string')) throw new TypeError('Invalid Quiz participants');
      if (!userIds.length) return [];
      return db.prepare(`SELECT user_id AS userId,question_id AS questionId,last_at AS lastAt,count FROM quiz_question_encounters WHERE user_id IN (${userIds.map(() => '?').join(',')})`).all(...userIds).map(row => ({ ...row }));
    },
    purge(at, retentionDays = 90) {
      const cutoff = at - bounded(retentionDays, 90, 1, 3650) * 86400000;
      // Events for active matches survive; archives stay independently consultable.
      for (const row of db.prepare("SELECT id,data FROM quiz_matches WHERE finished_at<? AND json_extract(data,'$.completeness.events')=1").all(cutoff)) {
        const snapshot = parse(row); snapshot.completeness.events = false; snapshot.completeness.answerChanges = false;
        for (const record of snapshot.history) for (const result of record.results ?? []) result.telemetry = null;
        db.prepare('UPDATE quiz_matches SET data=? WHERE id=?').run(JSON.stringify(snapshot), row.id);
      }
      db.prepare(`DELETE FROM quiz_match_events WHERE at<? AND (match_id IS NULL OR match_id IN (SELECT id FROM quiz_matches))`).run(cutoff);
    },
  };
}
