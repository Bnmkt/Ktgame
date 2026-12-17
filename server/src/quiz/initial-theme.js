import { randomUUID } from "node:crypto";

// Set the existing ambience presets to the new default once. Subsequent editor
// choices and already-created room configuration snapshots are preserved.
export function migrateQuizInitialTheme(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const key = "ambience-initial-theme-random-v1";
    if (!db.prepare("SELECT 1 FROM quiz_meta WHERE key=?").get(key)) {
      const now = new Date().toISOString();
      let updated = 0;
      for (const record of db.prepare("SELECT id,data FROM quiz_ambiences").all()) {
        const previous = JSON.parse(record.data);
        if (previous.options?.initialTheme === "random") continue;
        const row = { ...previous, options: { ...previous.options, initialTheme: "random" }, revision: (previous.revision ?? 0) + 1, updatedAt: now };
        db.prepare("UPDATE quiz_ambiences SET data=? WHERE id=?").run(JSON.stringify(row), record.id);
        db.prepare("INSERT INTO quiz_events VALUES(?,?,?,?,?,?)").run(randomUUID(), "KTGA", "ambience.initial-theme.updated", record.id,
          JSON.stringify({ previous: previous.options?.initialTheme ?? null, initialTheme: "random", revision: row.revision }), now);
        updated++;
      }
      db.prepare("INSERT INTO quiz_meta VALUES(?,?)").run(key, JSON.stringify({ updated, appliedAt: now }));
    }
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}
