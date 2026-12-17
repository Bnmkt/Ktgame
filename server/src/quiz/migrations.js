// Additive extensions: keep the original schema_version and legacy tables readable.
export function migrateQuizHistory(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS quiz_migrations(id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)`);
  if (db.prepare("SELECT 1 FROM quiz_migrations WHERE id='history-v1'").get()) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      CREATE TABLE quiz_matches(id TEXT PRIMARY KEY,room_id TEXT NOT NULL,room_code TEXT NOT NULL,
        started_at INTEGER,finished_at INTEGER NOT NULL,status TEXT NOT NULL,visibility TEXT NOT NULL,
        data_version INTEGER NOT NULL,data TEXT NOT NULL);
      CREATE INDEX quiz_matches_time ON quiz_matches(finished_at DESC,id);
      CREATE INDEX quiz_matches_room ON quiz_matches(room_id,finished_at DESC);
      CREATE TABLE quiz_match_members(match_id TEXT NOT NULL REFERENCES quiz_matches(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,finished_at INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(match_id,user_id));
      CREATE INDEX quiz_match_members_user ON quiz_match_members(user_id,finished_at DESC,match_id);
      CREATE TABLE quiz_match_events(id TEXT PRIMARY KEY,room_id TEXT NOT NULL,match_id TEXT,
        sequence INTEGER NOT NULL,at INTEGER NOT NULL,type TEXT NOT NULL,player_id TEXT,session_id TEXT,data TEXT NOT NULL,
        UNIQUE(room_id,sequence));
      CREATE INDEX quiz_match_events_match ON quiz_match_events(match_id,sequence);
      CREATE INDEX quiz_match_events_time ON quiz_match_events(at);
      CREATE INDEX quiz_match_events_player ON quiz_match_events(player_id,at);
      CREATE TABLE quiz_question_encounters(user_id TEXT NOT NULL,question_id TEXT NOT NULL,
        last_at INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(user_id,question_id));
      CREATE INDEX quiz_question_encounters_recent ON quiz_question_encounters(user_id,last_at);
      CREATE TABLE quiz_encounter_receipts(session_id TEXT NOT NULL,user_id TEXT NOT NULL,
        at INTEGER NOT NULL,PRIMARY KEY(session_id,user_id));
      CREATE TABLE quiz_history_state(room_id TEXT PRIMARY KEY,sequence INTEGER NOT NULL);
    `);
    db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('history-v1', Date.now());
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
