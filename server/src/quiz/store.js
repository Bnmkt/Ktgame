import { normalizeQuizFormatDefinitions } from "./format-settings.js";
import { attachQuizStatisticsMaintenance } from "./statistics-maintenance.js";
import { attachQuizDistinctions } from "./distinction-store.js";
import { attachQuizReactions } from "./reactions.js";
import { migrateQuizHistory } from "./migrations.js";
import { createQuizHistoryStore } from "./history-store.js";
import { quizCategoryPath, quizCategoryActive } from "../../../client/src/features/quiz/quiz-categories.js";
import { normalizeQuizShop } from "./shop.js";
import { quizSoundCatalog } from "../../../client/src/features/quiz/sound-catalog.js";
import { attachQuizIdentity } from "./identity.js";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { normalizeQuizQuestion, quizText } from "./questions.js";
import { migrateQuizQuestionPoints } from "./question-points.js";
import { migrateQuizInitialTheme } from "./initial-theme.js";
import { normalizeQuizPresentation } from "./presentation.js";
import { quizRoleIds } from "./permissions.js";
import { quizQuestionStatuses } from "../../../client/src/features/quiz/catalog.js";
import { normalizeQuizRules } from "./settings.js";
import { activeQuizCategories, normalizeQuizAmbience, quizQuestionReserve } from "./ambiences.js";

const error = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const objectInput = input => { if (!input || typeof input !== "object" || Array.isArray(input)) error("Données invalides."); };
export function createQuizStore(filename) {
  if (filename !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS quiz_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_roles(user_id TEXT PRIMARY KEY,roles TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_categories(id TEXT PRIMARY KEY,parent_id TEXT REFERENCES quiz_categories(id),name TEXT NOT NULL,enabled INTEGER NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_questions(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,status TEXT NOT NULL,category_id TEXT REFERENCES quiz_categories(id),format TEXT NOT NULL,data TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS quiz_questions_lookup ON quiz_questions(status,category_id,format);
    CREATE TABLE IF NOT EXISTS quiz_question_versions(question_id TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(question_id,revision));
    CREATE TABLE IF NOT EXISTS quiz_events(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,type TEXT NOT NULL,target_id TEXT NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS quiz_events_time ON quiz_events(created_at);`);
  db.exec(`CREATE TABLE IF NOT EXISTS quiz_rooms(code TEXT PRIMARY KEY,id TEXT NOT NULL,revision INTEGER NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS quiz_rooms_status ON quiz_rooms(status);
    CREATE TABLE IF NOT EXISTS quiz_settlements(match_id TEXT PRIMARY KEY,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_profiles(user_id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_rewards(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,tokens INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quiz_question_reports(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,question_id TEXT NOT NULL,data TEXT NOT NULL,UNIQUE(user_id,question_id));`);
  db.prepare("INSERT OR IGNORE INTO quiz_meta VALUES('schema_version','1')").run();
  const schema = db.prepare("SELECT value FROM quiz_meta WHERE key='schema_version'").get().value;
  if (schema !== "1") { db.close(); throw new Error("Version de base KT Quiz non prise en charge."); }
  try { migrateQuizQuestionPoints(db); } catch (failure) { db.close(); throw failure; }
  // Keep the existing tables and stored matches intact. Older releases can still read them.
  db.exec("CREATE TABLE IF NOT EXISTS quiz_ambiences(id TEXT PRIMARY KEY, data TEXT NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS quiz_presentation_media(id TEXT PRIMARY KEY, mime TEXT NOT NULL, name TEXT NOT NULL, body BLOB NOT NULL)");
  try { migrateQuizInitialTheme(db); } catch (failure) { db.close(); throw failure; }
  db.prepare("INSERT OR IGNORE INTO quiz_meta VALUES('settings',?)").run(JSON.stringify({ enabled: false, maintenance: false, questionFormats: ["qcm", "boolean", "free", "order", "visual", "multiple"] }));
  const transaction = work => { db.exec("BEGIN IMMEDIATE"); try { const result = work(); db.exec("COMMIT"); return result; } catch (failure) { db.exec("ROLLBACK"); throw failure; } };
  const event = (actor, type, target, data = {}) => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO quiz_events VALUES(?,?,?,?,?,?)").run(randomUUID(), actor, type, target, JSON.stringify(data), now);
    db.prepare("DELETE FROM quiz_events WHERE created_at < ?").run(new Date(Date.now() - 7 * 86400000).toISOString());
  };
  const categories = () => db.prepare("SELECT id,parent_id AS parentId,name,enabled,updated_at AS updatedAt FROM quiz_categories ORDER BY name,id").all().map(row => ({ ...row, enabled: Boolean(row.enabled) }));
  const question = id => { const row = db.prepare("SELECT data FROM quiz_questions WHERE id=?").get(id); return row ? JSON.parse(row.data) : null; };
  const settings = () => { const current = JSON.parse(db.prepare("SELECT value FROM quiz_meta WHERE key='settings'").get().value); return { ...current, rewards: Array(16).fill(0), ...current, presentation: { ...normalizeQuizPresentation(current.presentation ?? {}), audioRevision: current.presentation?.audioRevision ?? 0 }, rules: normalizeQuizRules(current.rules ?? {}), formatDefinitions: normalizeQuizFormatDefinitions(current.formatDefinitions ?? {}) }; };
  const room = code => { const row = db.prepare("SELECT data FROM quiz_rooms WHERE code=?").get(code); return row ? JSON.parse(row.data) : null; };
  const profile = id => JSON.parse(db.prepare("SELECT data FROM quiz_profiles WHERE user_id=?").get(id)?.data ?? '{"xp":0,"games":0,"wins":0,"themes":{}}');
  const ambience = id => {
    const row = db.prepare("SELECT data FROM quiz_ambiences WHERE id=?").get(id);
    return row ? JSON.parse(row.data) : null;
  };
  const ambiences = () => db.prepare("SELECT data FROM quiz_ambiences ORDER BY rowid").all().map(row => JSON.parse(row.data));
  const published = () => db.prepare("SELECT data FROM quiz_questions WHERE status='published'").all().map(row => JSON.parse(row.data));
  function writeAmbience(row) {
    db.prepare("INSERT INTO quiz_ambiences VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").run(row.id, JSON.stringify(row));
    return row;
  }
  const shopCatalogue = () => JSON.parse(db.prepare("SELECT value FROM quiz_meta WHERE key='shop-catalogue-v1'").get()?.value ?? '{"revision":0,"items":[]}');
  const reactions = attachQuizReactions(db, transaction, event, { categories, profile, shopCatalogue, roles: id => JSON.parse(db.prepare("SELECT roles FROM quiz_roles WHERE user_id=?").get(id)?.roles ?? "[]") });
  const identities = attachQuizIdentity(db, transaction, event, { categories, profile });
  try { migrateQuizHistory(db); } catch (failure) { db.close(); throw failure; }
  const distinctions = attachQuizDistinctions(db, transaction, event, { shopCatalogue });
  const historyStore = createQuizHistoryStore(db);
  const statisticsMaintenance = attachQuizStatisticsMaintenance(db, transaction, event, historyStore);
  try { historyStore.backfill(); } catch (failure) { db.close(); throw failure; }
  return {
    ...identities, ...reactions,
    historyStore, distinctions, statisticsMaintenance,
    shopCatalogue,
    saveShopCatalogue(input, actor, mediaExists) {
      return transaction(() => { const result = normalizeQuizShop(input, shopCatalogue(), categories(), mediaExists); db.prepare("INSERT INTO quiz_meta VALUES('shop-catalogue-v1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(result)); event(actor, "shop.updated", "catalogue"); return result; });
    },
    soundLibrary: () => db.prepare("SELECT id,mime,name,length(body) AS bytes FROM quiz_presentation_media ORDER BY rowid DESC").all().map(row => ({ ...row, url: `/api/quiz/presentation-media/${row.id}` })),
    saveSounds(input, actor) {
      return transaction(() => {
        const current = settings(), presentation = current.presentation;
        if (input.revision !== presentation.audioRevision) error("Les sons ont changé. Recharge l’éditeur.", 409);
        if (!input.assets || typeof input.assets !== "object" || Array.isArray(input.assets)) error("Ressources sonores invalides.");
        const assets = { ...presentation.assets };
        for (const [key, value] of Object.entries(input.assets)) {
          if (!quizSoundCatalog.some(row => row.key === key) || typeof value !== "string") error("Son inconnu.");
          if (value && (!value.startsWith("/api/quiz/presentation-media/") || !db.prepare("SELECT 1 FROM quiz_presentation_media WHERE id=?").get(value.split("/").at(-1)))) error("Fichier sonore indisponible.");
          assets[key] = value;
        }
        current.presentation = normalizeQuizPresentation({ assets, audio: input.audio }, presentation);
        current.presentation.audioRevision++;
        db.prepare("UPDATE quiz_meta SET value=? WHERE key='settings'").run(JSON.stringify(current)); event(actor, "sounds.updated", "quiz"); return current.presentation;
      });
    },
    close: () => db.close(),
    settings, categories, question, room, profile, ambience, ambiences,
    selectionQuestions() {
      return db.prepare(`SELECT id,revision,category_id AS categoryId,format,status,
        json_extract(data,'$.difficulty') AS difficulty,json_extract(data,'$.answerMode') AS answerMode,
        json_extract(data,'$.subcategoryIds') AS subcategories,
        (format='qcm' AND json_array_length(data,'$.solution.optionIds')=1 AND EXISTS(
          SELECT 1 FROM json_each(quiz_questions.data,'$.options') option WHERE json_extract(option.value,'$.id')=json_extract(quiz_questions.data,'$.solution.optionIds[0]') AND length(trim(json_extract(option.value,'$.text')))>0
        )) AS freeCompatible FROM quiz_questions WHERE status='published'`).all().map(row => ({ ...row, subcategoryIds: JSON.parse(row.subcategories ?? '[]'), freeCompatible: Boolean(row.freeCompatible) }));
    },
    presentationMedia(id) { return db.prepare("SELECT mime,body FROM quiz_presentation_media WHERE id=?").get(id); },
    savePresentationMedia(body, mime, name, actor) {
      const id = randomUUID();
      return transaction(() => { db.prepare("INSERT INTO quiz_presentation_media VALUES(?,?,?,?)").run(id, mime, (() => { try { return decodeURIComponent(String(name ?? "Son Quiz")).slice(0,120); } catch { return "Son Quiz"; } })(), body); event(actor, "presentation.media.saved", id); return { id, url: `/api/quiz/presentation-media/${id}` }; });
    },
    leaderboard(limit = 100, userId = "") {
      const size = Math.max(1, Math.min(100, Number(limit) || 100));
      const total = db.prepare("SELECT count(*) AS count FROM quiz_profiles WHERE CAST(json_extract(data,'$.games') AS INTEGER)>0").get().count;
      const rows = db.prepare(`WITH ranked AS (
        SELECT user_id,data,ROW_NUMBER() OVER (ORDER BY CAST(json_extract(data,'$.xp') AS INTEGER) DESC,CAST(json_extract(data,'$.wins') AS INTEGER) DESC,CAST(json_extract(data,'$.games') AS INTEGER) DESC,user_id ASC) AS rank
        FROM quiz_profiles WHERE CAST(json_extract(data,'$.games') AS INTEGER)>0
      ) SELECT user_id AS userId,data,rank FROM ranked WHERE rank<=? OR user_id=? ORDER BY rank,user_id`).all(size, userId);
      return { total, rows: rows.map(row => ({ userId: row.userId, rank: row.rank, ...JSON.parse(row.data) })) };
    },
    seedAmbiences() {
      return transaction(() => {
        if (db.prepare("SELECT 1 FROM quiz_meta WHERE key='ambiences-seeded'").get()) return;
        const library = published();
        const catalog = categories();
        const enabled = activeQuizCategories(catalog);
        for (const [id, name, description, total, rounds, formats] of [
          ["quick", "Pause express", "Un petit défi aux réponses automatiques.", 8, 2, ["qcm", "boolean", "multiple"]],
          ["friends", "Soirée entre amis", "Tous les formats et des thèmes variés.", 20, 4, undefined],
          ["challenge", "Grand défi", "Une finale qui compte double.", 24, 5, undefined]
        ]) {
          const themes = [...new Set(library.filter(row => enabled.has(row.categoryId) && (!formats || formats.includes(row.format))).map(row => row.categoryId))];
          if (!themes.length) continue;
          const count = library.filter(row => themes.includes(row.categoryId) && (!formats || formats.includes(row.format))).length;
          const totalQuestions = Math.min(total, count);
          const rules = { totalQuestions, rounds: Math.min(rounds, totalQuestions), inventorySize: 1 };
          const options = { themes, formats, finale: id === "challenge", finaleMultiplier: id === "challenge" ? 2 : 1 };
          writeAmbience({ id, revision: 1, ...normalizeQuizAmbience({ name, description, type: "classic", enabled: true, options, rules }, settings().rules, catalog) });
        }
        db.prepare("INSERT INTO quiz_meta VALUES('ambiences-seeded','1')").run();
      });
    },
    saveAmbience(input, actor, id) {
      const previous = id ? ambience(id) : null;
      if (id && !previous) error("Ambiance introuvable.", 404);
      if (previous && input.revision !== previous.revision) error("Cette ambiance a été modifiée. Actualise la liste.", 409);
      const catalog = categories();
      const row = normalizeQuizAmbience(input, settings().rules, catalog);
      return transaction(() => {
        const saved = writeAmbience({ ...row, id: id ?? randomUUID(), revision: (previous?.revision ?? 0) + 1 });
        event(actor, "ambience.saved", saved.id);
        return saved;
      });
    },
    deleteAmbience(id, actor) {
      return transaction(() => {
        if (!db.prepare("DELETE FROM quiz_ambiences WHERE id=?").run(id).changes) error("Ambiance introuvable.", 404);
        event(actor, "ambience.deleted", id);
      });
    },
    setAmbienceAvailability(id, { revision, enabled }, actor) {
      const current = ambience(id);
      if (!current) error("Ambiance introuvable.", 404);
      if (current.revision !== revision) error("Cette ambiance a été modifiée. Actualise la liste.", 409);
      if (typeof enabled !== "boolean") error("État invalide.");
      return transaction(() => {
        const saved = writeAmbience({ ...current, enabled, revision: revision + 1 });
        event(actor, "ambience.availability", id, { enabled });
        return saved;
      });
    },
    meta: key => db.prepare("SELECT value FROM quiz_meta WHERE key=?").get(key)?.value,
    setMeta: (key, value) => db.prepare("INSERT INTO quiz_meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, value),
    rooms: () => db.prepare("SELECT data FROM quiz_rooms WHERE status IN ('waiting','playing')").all().map(row => JSON.parse(row.data)),
    purgeRooms: at => db.prepare("DELETE FROM quiz_rooms WHERE status NOT IN ('waiting','playing') AND coalesce(json_extract(data,'$.finishedAt'),json_extract(data,'$.createdAt')) < ?").run(at - 7 * 86400000),
    saveRoom(input, { at = Date.now(), operation = null } = {}) {
      return transaction(() => {
        const previous = room(input.code);
        if (previous && previous.revision !== input.revision) error("Le salon a changé.", 409);
        const next = structuredClone(input); next.revision++;
        if (next.status === "finished" && !db.prepare("SELECT 1 FROM quiz_settlements WHERE match_id=?").get(next.matchId)) {
          next.awards = {};
          for (const player of next.players.filter(row => !row.abandoned && !row.guest)) {
            const rank = next.ranking.find(row => row.id === player.id), progress = profile(player.id);
            const previousThemes = { ...progress.themes };
            const extra = Math.max(0, next.players.length - 1), rules = next.xpRules ?? { completionXp: 20, victoryXp: 25, completionParticipantXp: 10, victoryParticipantXp: 5 };
            const xp = next.history.length ? rules.completionXp + extra * rules.completionParticipantXp + (rank?.winner ? rules.victoryXp + extra * rules.victoryParticipantXp : 0) : 0;
            progress.xp = Math.min(1000000000, progress.xp + xp); progress.games++; if (rank?.winner) progress.wins++;
            const themes = new Map();
            for (const record of next.history) if (record.results.some(result => result.playerId === player.id)) {
              const theme = next.reserve.find(ref => ref.id === record.question.id)?.rootId ?? record.question.categoryId;
              themes.set(theme, (themes.get(theme) ?? 0) + 1);
            }
            const count = [...themes.values()].reduce((sum, value) => sum + value, 0); let remainder = xp;
            for (const [theme, appearances] of themes) { const award = Math.floor(xp * appearances / count); progress.themes[theme] = (progress.themes[theme] ?? 0) + award; remainder -= award; }
            if (themes.size) { const first = themes.keys().next().value; progress.themes[first] += remainder; }
            db.prepare("INSERT INTO quiz_profiles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data").run(player.id, JSON.stringify(progress));
            const tokens = next.history.length ? next.rewardRules?.[(rank?.rank ?? 17) - 1] ?? 0 : 0;
            const award = { id: `${next.matchId}:${player.id}`, userId: player.id, matchId: next.matchId, tokens, xp, themes: Object.fromEntries([...themes.keys()].map(id => [id, progress.themes[id] - (previousThemes[id] ?? 0)])) };
            next.awards[player.id] = award;
            db.prepare("INSERT OR IGNORE INTO quiz_rewards VALUES(?,?,?,'pending',?)").run(award.id, player.id, tokens, JSON.stringify(award));
          }
          distinctions.settle(next);
          db.prepare("INSERT INTO quiz_settlements VALUES(?,?)").run(next.matchId, new Date().toISOString());
        }
        historyStore.append(previous, next, at, operation);
        historyStore.archive(next);
        db.prepare("INSERT INTO quiz_rooms VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET revision=excluded.revision,status=excluded.status,data=excluded.data").run(next.code, next.id, next.revision, next.status, JSON.stringify(next));
        return next;
      });
    },
    pendingRewards: () => db.prepare("SELECT data FROM quiz_rewards WHERE state='pending' LIMIT 32").all().map(row => JSON.parse(row.data)),
    rewardDelivered: id => db.prepare("UPDATE quiz_rewards SET state='delivered' WHERE id=?").run(id),
    reportQuestion(userId, questionId, description, revision) {
      const text = quizText(description, 2000); if (text.length < 10 || !question(questionId)) error("Décris le problème en au moins dix caractères.");
      db.prepare("INSERT OR IGNORE INTO quiz_question_reports VALUES(?,?,?,?)").run(randomUUID(), userId, questionId, JSON.stringify({ userId, questionId, revision, description: text, at: new Date().toISOString() }));
      return { ok: true };
    },
    reports: () => db.prepare("SELECT id,data FROM quiz_question_reports ORDER BY rowid DESC LIMIT 200").all().map(row => ({ id: row.id, ...JSON.parse(row.data) })),
    updateSettings(input, actor) {
      objectInput(input);
      const current = settings();
      for (const key of ["enabled", "maintenance"]) if (Object.hasOwn(input, key)) { if (typeof input[key] !== "boolean") error("Réglage invalide."); current[key] = input[key]; }
      if (Object.hasOwn(input, "formatDefinitions")) current.formatDefinitions = normalizeQuizFormatDefinitions(input.formatDefinitions, current.formatDefinitions);
      if (Object.hasOwn(input, "rules")) current.rules = normalizeQuizRules(input.rules, current.rules);
      if (Object.hasOwn(input, "presentation")) current.presentation = normalizeQuizPresentation(input.presentation, current.presentation);
      if (Object.hasOwn(input, "rewards")) { if (!Array.isArray(input.rewards) || input.rewards.length !== 16 || input.rewards.some(value => !Number.isSafeInteger(value) || value < 0 || value > 10000)) error("Récompenses de classement invalides."); current.rewards = input.rewards; }
      return transaction(() => { db.prepare("UPDATE quiz_meta SET value=? WHERE key='settings'").run(JSON.stringify(current)); event(actor, "settings.updated", "settings"); return current; });
    },
    roles: id => JSON.parse(db.prepare("SELECT roles FROM quiz_roles WHERE user_id=?").get(id)?.roles ?? "[]"),
    roleAssignments: () => db.prepare("SELECT user_id AS userId,roles,updated_at AS updatedAt FROM quiz_roles ORDER BY user_id").all().map(row => ({ ...row, roles: JSON.parse(row.roles) })),
    setRoles(id, roles, actor) {
      if (!Array.isArray(roles) || roles.length > quizRoleIds.length || roles.some(role => !quizRoleIds.includes(role))) error("Rôle Quiz invalide.");
      return transaction(() => { db.prepare("INSERT INTO quiz_roles VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET roles=excluded.roles,updated_by=excluded.updated_by,updated_at=excluded.updated_at").run(id, JSON.stringify([...new Set(roles)]), actor, new Date().toISOString()); event(actor, "roles.updated", id, { roles }); return roles; });
    },
    saveCategory(input, actor, id = randomUUID()) {
      objectInput(input);
      const previous = categories().find(row => row.id === id), parentId = Object.hasOwn(input, "parentId") ? input.parentId || null : previous?.parentId ?? null;
      const name = quizText(input.name ?? previous?.name, 80), enabled = input.enabled ?? previous?.enabled ?? true;
      if (!name || typeof enabled !== "boolean") error("Nom ou état de catégorie invalide.");
      if (parentId) {
        const all = new Map(categories().map(row => [row.id, row]));
        if (!all.has(parentId)) error("Catégorie parente introuvable.");
        for (let cursor = parentId; cursor; cursor = all.get(cursor)?.parentId) if (cursor === id) error("Une catégorie ne peut pas contenir un cycle.");
      }
      return transaction(() => { const now = new Date().toISOString(); db.prepare("INSERT INTO quiz_categories VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET parent_id=excluded.parent_id,name=excluded.name,enabled=excluded.enabled,updated_at=excluded.updated_at").run(id, parentId, name, Number(enabled), now); event(actor, "category.saved", id); return categories().find(row => row.id === id); });
    },
    questions({ status = "", search = "" } = {}) {
      if (typeof status !== "string" || status && !quizQuestionStatuses.includes(status)) error("État de question invalide.");
      const rows = db.prepare("SELECT data FROM quiz_questions WHERE (?='' OR status=?) ORDER BY updated_at DESC,id").all(status, status).map(row => JSON.parse(row.data));
      const term = quizText(search, 200).toLocaleLowerCase("fr");
      return term ? rows.filter(row => row.id.toLowerCase().includes(term) || row.prompt.toLocaleLowerCase("fr").includes(term)) : rows;
    },
    saveQuestion(input, actor, id, validation) {
      objectInput(input);
      const previous = id ? question(id) : null;
      if (id && !previous) error("Question introuvable.", 404);
      if (previous && input.revision !== previous.revision) error("La question a changé. Recharge-la avant d'enregistrer.", 409);
      const row = normalizeQuizQuestion(input, previous, actor, validation), category = categories().find(category => category.id === row.categoryId);
      if (row.categoryId && !category || row.status === "published" && !category?.enabled) error("Choisis une catégorie active pour publier.");
      const taxonomy = categories();
      for (const id of row.subcategoryIds) {
        const path = quizCategoryPath(taxonomy, id);
        if (!path.length || !path.some(node => node.id === row.categoryId)) error("Les sous-catégories doivent appartenir à la catégorie principale.");
        if (["published", "pending"].includes(row.status) && !quizCategoryActive(taxonomy, id)) error("Choisis des sous-catégories actives.");
      }
      row.revision = (previous?.revision ?? 0) + 1; row.updatedAt = new Date().toISOString();
      return transaction(() => { db.prepare("INSERT INTO quiz_questions VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,status=excluded.status,category_id=excluded.category_id,format=excluded.format,data=excluded.data,updated_at=excluded.updated_at").run(row.id, row.revision, row.status, row.categoryId || null, row.format, JSON.stringify(row), row.updatedAt); db.prepare("INSERT INTO quiz_question_versions VALUES(?,?,?,?)").run(row.id, row.revision, JSON.stringify(row), row.updatedAt); event(actor, "question.saved", row.id, { revision: row.revision, status: row.status }); return row; });
    },
    questionVersion(id, revision) { const row = db.prepare("SELECT data FROM quiz_question_versions WHERE question_id=? AND revision=?").get(id, revision); return row ? JSON.parse(row.data) : null; },
    deleteForUser(id) {
      return transaction(() => {
        historyStore.deleteForUser(id);
        distinctions.deleteUser(id);
        statisticsMaintenance.deleteUser(id);
        for (const record of db.prepare("SELECT code,data FROM quiz_rooms WHERE EXISTS(SELECT 1 FROM json_each(json_extract(data,'$.players')) p WHERE json_extract(p.value,'$.id')=?)").all(id)) {
          const value = JSON.parse(record.data), anonymous = `deleted-${randomUUID()}`;
          for (const player of [...value.players, ...(value.ranking ?? []), ...(value.session?.players ?? []), ...value.summaries.flatMap(row => row.players)]) if (player.id === id) player.pseudo = "Joueur supprimé";
          for (const row of value.history) for (const result of row.results) if (result.playerId === id) result.answer = null;
          if (value.session?.answers?.[id]) value.session.answers[id].value = null;
          for (const key of Object.keys(value.receipts)) if (key.startsWith(`${id}:`)) delete value.receipts[key];
          const redact = input => Array.isArray(input) ? input.map(redact) : input && typeof input === "object" ? Object.fromEntries(Object.entries(input).map(([key, entry]) => [key === id ? anonymous : key, redact(entry)])) : input === id ? anonymous : input;
          db.prepare("UPDATE quiz_rooms SET data=? WHERE code=?").run(JSON.stringify(redact(value)), record.code);
        }
        db.prepare("DELETE FROM quiz_roles WHERE user_id=?").run(id);
        db.prepare("DELETE FROM quiz_profiles WHERE user_id=?").run(id);
        db.prepare("DELETE FROM quiz_question_reports WHERE user_id=?").run(id);
        db.prepare("DELETE FROM quiz_rewards WHERE user_id=?").run(id);
        db.prepare("UPDATE quiz_roles SET updated_by='deleted-user' WHERE updated_by=?").run(id);
        // Keep the published content and its revisions while removing the account reference.
        for (const table of ["quiz_questions", "quiz_question_versions"]) db.prepare(`UPDATE ${table} SET data=json_set(data,'$.authorId','deleted-user') WHERE json_extract(data,'$.authorId')=?`).run(id);
        db.prepare("UPDATE quiz_events SET actor_id='deleted-user' WHERE actor_id=?").run(id);
        db.prepare("UPDATE quiz_events SET target_id='deleted-user' WHERE type='roles.updated' AND target_id=?").run(id);
      });
    },
    summary() { return { questions: db.prepare("SELECT count(*) AS count FROM quiz_questions").get().count, published: db.prepare("SELECT count(*) AS count FROM quiz_questions WHERE status='published'").get().count, pending: db.prepare("SELECT count(*) AS count FROM quiz_questions WHERE status='pending'").get().count }; }
  };
}
