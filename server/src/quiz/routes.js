import express from "express";
import rateLimit from "express-rate-limit";
import { quizCan, quizPermissions, quizRoleIds, quizAccountTerm } from "./permissions.js";
import { quizFormats, quizVersion } from "../../../client/src/features/quiz/catalog.js";
import { mediaUploadLimit } from "../services/media-library.js";
import { normalizeQuizQuestion } from "./questions.js";
import { activeQuizCategories, quizQuestionReserve } from "./ambiences.js";

export function registerQuizRoutes({ app, auth, getUser, searchAccounts = () => [], store: loadStore, mediaLibrary, mediaLimit = () => 5, publicationAccess = () => ({ allowed: true }), roomsEnabled = false }) {
  const store = () => typeof loadStore === "function" ? loadStore() : loadStore;
  const actor = req => getUser(req.auth?.id);
  const wrap = handler => (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(error => {
    if (res.headersSent) return next(error);
    const status = error.status ?? (String(error.code).startsWith("ERR_SQLITE") ? 400 : 500);
    res.status(status).json({ error: status === 500 ? "KT Quiz ne peut pas traiter cette demande pour le moment." : error.message });
  });
  const access = capability => (req, res, next) => {
    const user = actor(req);
    if (!quizCan(user, store().roles(user?.id ?? ""), capability)) return res.status(403).json({ error: "Tu ne disposes pas de ce droit dans KT Quiz." });
    next();
  };
  const mayPublish = (req, res) => {
    const user = actor(req);
    if (!quizCan(user, store().roles(user.id), "content:publish")) { res.status(403).json({ error: "Droit de publication requis." }); return false; }
    const permission = publicationAccess(user);
    if (!permission.allowed) { res.status(403).json({ ...permission, error: permission.error || "La publication de contenu est temporairement restreinte pour ce compte." }); return false; }
    return true;
  };
  app.use("/api/quiz", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  app.use("/api/quiz/admin", (req, res, next) => {
    if (["POST", "PUT", "PATCH"].includes(req.method) && req.path !== "/media" && !req.is("application/json")) return res.status(415).json({ error: "Une requête JSON est requise." });
    if (["POST", "PUT", "PATCH"].includes(req.method) && req.is("application/json") && (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) return res.status(400).json({ error: "Données invalides." });
    next();
  });
  app.get("/api/quiz", wrap((_req, res) => {
    const settings = store().settings();
    const categories = store().categories(), enabled = activeQuizCategories(categories), counts = new Map();
    for (const question of store().questions({ status: "published" })) {
      if (!enabled.has(question.categoryId)) continue;
      const key = `${question.categoryId}:${question.format}`;
      counts.set(key, { categoryId: question.categoryId, format: question.format, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    res.json({ version: quizVersion, enabled: settings.enabled, maintenance: settings.maintenance, formats: quizFormats,
      categories: categories.filter(row => enabled.has(row.id)), published: store().summary().published, coverage: [...counts.values()],
      ambiences: store().ambiences().filter(row => row.enabled), rules: settings.rules,
      features: { library: true, rooms: roomsEnabled, ranked: false, leaderboards: false }, defaultRules: { totalQuestions: settings.rules.totalQuestions, rounds: settings.rules.rounds, durations: settings.rules.durations, preparationMs: settings.rules.preparationMs, correctionMs: settings.rules.correctionMs, draftMs: settings.rules.draftMs, themeSelectionMs: settings.rules.themeSelectionMs } });
  }));
  app.get("/api/quiz/admin/ambiences", auth, access("settings:manage"), wrap((_req, res) => {
    const categories = store().categories();
    const questions = store().questions({ status: "published" });
    res.json(store().ambiences().map(row => ({ ...row, availableQuestions: quizQuestionReserve(questions, categories, row.options).length })));
  }));
  function saveAmbience(req, res, id) {
    for (const power of Object.values(req.body.rules?.powers ?? {})) {
      if (power?.mediaId) {
        const image = mediaLibrary.get(power.mediaId);
        if (!image || image.archived) return res.status(400).json({ error: "Illustration de pouvoir introuvable." });
      }
    }
    res.status(id ? 200 : 201).json(store().saveAmbience(req.body, actor(req).id, id));
  }
  app.post("/api/quiz/admin/ambiences", auth, access("settings:manage"), wrap((req, res) => saveAmbience(req, res)));
  app.put("/api/quiz/admin/ambiences/:id", auth, access("settings:manage"), wrap((req, res) => saveAmbience(req, res, req.params.id)));
  app.patch("/api/quiz/admin/ambiences/:id/availability", auth, access("settings:manage"), wrap((req, res) => res.json(store().setAmbienceAvailability(req.params.id, req.body, actor(req).id))));
  app.delete("/api/quiz/admin/ambiences/:id", auth, access("settings:manage"), wrap((req, res) => {
    store().deleteAmbience(req.params.id, actor(req).id);
    res.json({ ok: true });
  }));
  app.get("/api/quiz/me", auth, wrap((req, res) => {
    const user = actor(req);
    if (!user) return res.status(403).json({ error: "Compte KTGA introuvable." });
    const roles = store().roles(user.id);
    res.json({ roles, permissions: quizPermissions(user, roles) });
  }));
  app.get("/api/quiz/admin", auth, access("content:read"), wrap((req, res) => {
    const user = actor(req), roles = store().roles(user.id);
    res.json({ version: quizVersion, settings: store().settings(), categories: store().categories(), summary: store().summary(), permissions: quizPermissions(user, roles) });
  }));
  app.patch("/api/quiz/admin/settings", auth, access("settings:manage"), wrap((req, res) => {
    for (const power of Object.values(req.body.rules?.powers ?? {})) {
      if (power?.mediaId) { const image = mediaLibrary.get(power.mediaId); if (!image || image.archived) return res.status(400).json({ error: "Illustration de pouvoir introuvable." }); }
    }
    res.json(store().updateSettings(req.body, actor(req).id));
  }));
  app.get("/api/quiz/admin/accounts", auth, access("roles:manage"), wrap((req, res) => res.json(searchAccounts(typeof req.query.q === "string" ? req.query.q : "").map(row => ({ ...row, roles: store().roles(row.id) })))));
  app.get("/api/quiz/admin/roles", auth, access("roles:manage"), wrap((_req, res) => res.json(store().roleAssignments().map(row => ({ ...row, pseudo: getUser(row.userId)?.pseudo ?? row.userId })))));
  app.put("/api/quiz/admin/roles/:id", auth, access("roles:manage"), wrap((req, res) => {
    let target = getUser(req.params.id);
    if (!target) {
      const matches = searchAccounts(req.params.id).filter(row => quizAccountTerm(row.pseudo) === quizAccountTerm(req.params.id));
      if (matches.length > 1) return res.status(409).json({ error: "Plusieurs comptes portent ce pseudo. Choisis leur identifiant dans les suggestions." });
      target = matches.length === 1 ? getUser(matches[0].id) : null;
    }
    if (!target || target.guest || target.active === false) return res.status(404).json({ error: "Compte permanent actif introuvable." });
    if (!Array.isArray(req.body.roles) || req.body.roles.some(role => !quizRoleIds.includes(role))) return res.status(400).json({ error: "Rôle Quiz invalide." });
    res.json({ userId: target.id, roles: store().setRoles(target.id, req.body.roles, actor(req).id) });
  }));
  app.post("/api/quiz/admin/categories", auth, access("content:write"), wrap((req, res) => res.status(201).json(store().saveCategory(req.body, actor(req).id))));
  app.patch("/api/quiz/admin/categories/:id", auth, access("content:write"), wrap((req, res) => {
    if (!store().categories().some(row => row.id === req.params.id)) return res.status(404).json({ error: "Catégorie introuvable." });
    res.json(store().saveCategory(req.body, actor(req).id, req.params.id));
  }));
  app.get("/api/quiz/admin/questions", auth, access("content:read"), wrap((req, res) => res.json(store().questions({ search: req.query.search, status: req.query.status }))));
  app.get("/api/quiz/admin/questions/export", auth, access("content:read"), wrap((req, res) => {
    const rows = store().questions({ search: req.query.search, status: req.query.status });
    if (req.query.format !== "csv") return res.attachment("kt-quiz-questions.json").json({ version: quizVersion, questions: rows });
    const cell = value => `"${(typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "")).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;
    const columns = ["id", "revision", "format", "answerMode", "prompt", "categoryId", "difficulty", "points", "status", "options", "solution", "mediaId", "explanation", "source", "verifiedAt", "authorId", "updatedAt"];
    res.attachment("kt-quiz-questions.csv").type("text/csv").send("\ufeff" + [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n"));
  }));
  app.post("/api/quiz/admin/questions", auth, access("content:write"), wrap((req, res) => {
    if (req.body.status === "published" && !mayPublish(req, res)) return;
    const image = req.body.mediaId ? mediaLibrary.get(req.body.mediaId) : null;
    if (req.body.mediaId && (!image || image.archived)) return res.status(400).json({ error: "Image introuvable dans la médiathèque active." });
    res.status(201).json(store().saveQuestion(req.body, actor(req).id, undefined, { requireComplete: true }));
  }));
  app.patch("/api/quiz/admin/questions/:id", auth, access("content:write"), wrap((req, res) => {
    const existing = store().question(req.params.id);
    if ((req.body.status ?? existing?.status) === "published" && !mayPublish(req, res)) return;
    const mediaId = req.body.mediaId ?? existing?.mediaId, image = mediaId ? mediaLibrary.get(mediaId) : null;
    if (mediaId && (!image || image.archived)) return res.status(400).json({ error: "Image introuvable dans la médiathèque active." });
    res.json(store().saveQuestion(req.body, actor(req).id, req.params.id, { requireComplete: true }));
  }));
  app.get("/api/quiz/admin/media", auth, access("content:read"), wrap((_req, res) => res.json(mediaLibrary.list())));
  app.get("/api/quiz/admin/reports", auth, access("reports:manage"), wrap((_req, res) => res.json(store().reports())));
  app.get("/api/quiz/admin/rooms", auth, access("rooms:observe"), wrap((_req, res) => res.json(store().rooms().map(room => ({ code: room.code, name: room.name, status: room.status, players: room.players.length })))));
  app.get("/api/quiz/contributions", auth, wrap((req, res) => {
    const user = actor(req); if (!user || user.guest) return res.status(403).json({ error: "Un compte permanent est nécessaire." });
    const usedMedia = new Set(store().questions({ status: "published" }).map(row => row.mediaId).filter(Boolean));
    res.json({ questions: store().questions().filter(row => row.authorId === user.id), categories: store().categories().filter(row => row.enabled), media: mediaLibrary.list().filter(row => usedMedia.has(row.id)).map(({ id, name }) => ({ id, name })) });
  }));
  const contributions = rateLimit({ windowMs: 86400000, limit: 10, keyGenerator: req => req.auth.id, standardHeaders: "draft-7", legacyHeaders: false });
  app.post("/api/quiz/contributions", auth, contributions, wrap((req, res) => {
    const user = actor(req); if (!user || user.guest) return res.status(403).json({ error: "Un compte permanent est nécessaire." });
    const draft = normalizeQuizQuestion({ ...req.body, status: "published" }, null, user.id);
    if (draft.mediaId) { const image = mediaLibrary.get(draft.mediaId); if (!image || image.archived) return res.status(400).json({ error: "Image indisponible." }); }
    res.status(201).json(store().saveQuestion({ ...draft, status: "pending" }, user.id));
  }));
  const uploads = rateLimit({ windowMs: 60000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });
  app.post("/api/quiz/admin/media", auth, access("media:write"), uploads, (req, res, next) => express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: mediaUploadLimit(mediaLimit()) * 1024 * 1024 })(req, res, next), wrap(async (req, res) => {
    res.status(201).json(await mediaLibrary.save(req.body, req.get("Content-Type")?.split(";")[0], req.get("X-File-Name"), actor(req).id));
  }));
}
