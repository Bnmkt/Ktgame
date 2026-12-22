import { quizFormatDefinitions } from "../../../client/src/features/quiz/format-definitions.js";
import { quizDistinctionMetrics, quizDistinctionOperators } from "./distinction-catalogue.js";
import { evaluateQuizDistinctions } from "./distinctions.js";
import { quizQuestionCategoryIds } from "../../../client/src/features/quiz/quiz-categories.js";
import { isQuizLocation, quizLocationMedia } from "../../../client/src/features/quiz/quiz-location.js";
import { buyQuizItem, equipQuizItem, quizShopView } from "./shop.js";
import { quizQcmFreeReference } from "./questions.js";
import { quizAvatarRoleOptions } from "./avatar-conditions.js";
import express from "express";
import rateLimit from "express-rate-limit";
import { quizCan, quizPermissions, quizRoleIds, quizAccountTerm } from "./permissions.js";
import { quizFormats, quizVersion } from "../../../client/src/features/quiz/catalog.js";
import { mediaUploadLimit } from "../services/media-library.js";
import { normalizeQuizQuestion } from "./questions.js";
import { activeQuizCategories, quizQuestionReserve, quizAmbienceAvailability } from "./ambiences.js";

export function registerQuizRoutes({ app, auth, getUser, searchAccounts = () => [], store: loadStore, mediaLibrary, mediaLimit = () => 5, publicationAccess = () => ({ allowed: true }), roomsEnabled = false, mutateQuizUser, shopAccess = () => true }) {
  const store = () => typeof loadStore === "function" ? loadStore() : loadStore;
  const actor = req => getUser(req.auth?.id);
  const wrap = handler => (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(error => {
    if (res.headersSent) return next(error);
    const status = error.status ?? (String(error.code).startsWith("ERR_SQLITE") ? 400 : 500);
    res.status(status).json({ error: status === 500 ? "KT Quiz ne peut pas traiter cette demande pour le moment." : error.message, ...(error.code?.startsWith("MEDIA_")?{code:error.code}:{}) });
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
    if (["POST", "PUT", "PATCH"].includes(req.method) && !["/media", "/presentation-media"].includes(req.path) && !req.is("application/json")) return res.status(415).json({ error: "Une requête JSON est requise." });
    if (["POST", "PUT", "PATCH"].includes(req.method) && req.is("application/json") && (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) return res.status(400).json({ error: "Données invalides." });
    next();
  });
  app.get("/api/quiz/formats", wrap((_req,res)=>{const settings=store().settings();res.json(quizFormatDefinitions(settings.formatDefinitions,settings.rules.durations));}));
  app.get("/api/quiz", wrap((_req, res) => {
    const settings = store().settings();
    const categories = store().categories(), enabled = activeQuizCategories(categories), counts = new Map();
    const publishedQuestions = store().questions({ status: "published" });
    for (const question of publishedQuestions) {
      if (!enabled.has(question.categoryId)) continue;
      const subcategoryIds = quizQuestionCategoryIds(question).filter(id => id !== question.categoryId && enabled.has(id)).sort();
      const key = JSON.stringify([question.categoryId, subcategoryIds, question.format, question.difficulty]);
      counts.set(key, { categoryId: question.categoryId, ...(subcategoryIds.length ? { subcategoryIds } : {}), format: question.format, difficulty: question.difficulty, count: (counts.get(key)?.count ?? 0) + 1, ...(question.format === "qcm" ? { freeCompatibleCount: (counts.get(key)?.freeCompatibleCount ?? 0) + Number(Boolean(quizQcmFreeReference(question))) } : {}) });
    }
    res.json({ version: quizVersion, enabled: settings.enabled, maintenance: settings.maintenance, formats: quizFormatDefinitions(settings.formatDefinitions,settings.rules.durations),
      categories: categories.filter(row => enabled.has(row.id)), published: store().summary().published, coverage: [...counts.values()],
      ambiences: store().ambiences().filter(row => row.enabled).map(row => ({...row, ...quizAmbienceAvailability(row, publishedQuestions, categories)})), rules: settings.rules, presentation: Object.fromEntries(["enabled", "introMs", "roundIntroMs", "questionIntroMs", "suspenseMs", "roundResultsMs", "finaleMs"].map(key => [key, settings.presentation[key]])),
      features: { library: true, rooms: roomsEnabled, ranked: false, leaderboards: true }, defaultRules: { totalQuestions: settings.rules.totalQuestions, rounds: settings.rules.rounds, durations: settings.rules.durations, preparationMs: settings.rules.preparationMs, correctionMs: settings.rules.correctionMs, draftMs: settings.rules.draftMs, themeSelectionMs: settings.rules.themeSelectionMs } });
  }));
  const shopContext = user => ({ themes: store().profile(user.id).themes ?? {}, categories: store().categories(), roles: store().roles(user.id) });
  function shopUser(req) {
    const user = actor(req);
    if (!user || user.guest || user.active === false || !shopAccess(user)) throw Object.assign(new Error("Boutique indisponible pour ce compte."), { status: 403 });
    return user;
  }
  app.get("/api/quiz/shop", auth, wrap((req, res) => { const user = shopUser(req); res.json(quizShopView(store().shopCatalogue(), user, shopContext(user))); }));
  app.post("/api/quiz/shop/purchase", auth, accessIdentity, wrap((req, res) => {
    const user = shopUser(req); if (!mutateQuizUser) return res.sendStatus(503);
    mutateQuizUser(user.id, (current, debit) => buyQuizItem(store().shopCatalogue(), current, req.body, shopContext(current), debit));
    const fresh = actor(req); res.json(quizShopView(store().shopCatalogue(), fresh, shopContext(fresh)));
  }));
  app.post("/api/quiz/shop/equip", auth, accessIdentity, wrap((req, res) => {
    const user = shopUser(req); if (!mutateQuizUser) return res.sendStatus(503);
    mutateQuizUser(user.id, current => equipQuizItem(current, req.body)); res.json(store().quizIdentity(actor(req)));
  }));
  app.get("/api/quiz/admin/shop", auth, access("settings:manage"), wrap((_req, res) => res.json({ ...store().shopCatalogue(), conditionOptions: avatarConditionOptions() })));
  app.put("/api/quiz/admin/shop", auth, access("settings:manage"), wrap((req, res) => res.json(store().saveShopCatalogue(req.body, actor(req).id, id => { const row = mediaLibrary.get(id); return Boolean(row && !row.archived); }))));
  const statisticsLimit=rateLimit({windowMs:60000,limit:120,standardHeaders:"draft-7",legacyHeaders:false,keyGenerator:req=>req.auth.id,message:{error:"Trop de demandes statistiques. Réessaie dans un instant."}});
  app.get("/api/quiz/admin/statistics",auth,access("statistics:manage"),statisticsLimit,wrap((req,res)=>res.json(store().statisticsMaintenance.diagnose({cursor:req.query.cursor??'',limit:Number(req.query.limit??25)}))));
  app.get("/api/quiz/admin/statistics/matches/:id",auth,access("statistics:manage"),statisticsLimit,wrap((req,res)=>{
    const report=store().historyStore.match(req.params.id);if(!report)return res.status(404).json({error:"Partie introuvable."});res.json(report);
  }));
  app.post("/api/quiz/admin/statistics/rebuild",auth,access("statistics:manage"),statisticsLimit,wrap((req,res)=>res.json(store().statisticsMaintenance.start(actor(req).id,req.body.requestId))));
  app.post("/api/quiz/admin/statistics/rebuild/:id",auth,access("statistics:manage"),statisticsLimit,wrap((req,res)=>res.json(store().statisticsMaintenance.step(req.params.id,req.body.version,actor(req).id))));
  app.get("/api/quiz/admin/distinctions",auth,access("distinctions:manage"),wrap((req,res)=>res.json({...store().distinctions.catalogue(),canTest:quizCan(actor(req),store().roles(actor(req).id),"statistics:manage"),metrics:quizDistinctionMetrics,operators:quizDistinctionOperators,shop:store().shopCatalogue().items})));
  app.put("/api/quiz/admin/distinctions",auth,access("distinctions:manage"),wrap((req,res)=>res.json(store().distinctions.saveCatalogue(req.body,actor(req).id,id=>{const row=mediaLibrary.get(id);return Boolean(row&&!row.archived);} ))));
  app.post("/api/quiz/admin/distinctions/test",auth,access("distinctions:manage"),access("statistics:manage"),statisticsLimit,wrap((req,res)=>{
    const report=typeof req.body.matchId==='string'&&store().historyStore.match(req.body.matchId);
    if(!report)return res.status(404).json({error:"Partie introuvable."});
    res.json({awards:evaluateQuizDistinctions(report,store().distinctions.catalogue().items),dryRun:true});
  }));
  app.get("/api/quiz/admin/reactions", auth, access("settings:manage"), wrap((_req, res) => res.json({ ...store().reactionCatalogue(), sounds: store().soundLibrary(), shop: store().shopCatalogue().items, conditionOptions: { ...quizAvatarRoleOptions, categories: store().categories() } })));
  app.put("/api/quiz/admin/reactions", auth, access("settings:manage"), wrap((req, res) => res.json(store().saveReactions(req.body, actor(req).id, id => { const row = mediaLibrary.get(id); return Boolean(row && !row.archived); }))));
  app.get("/api/quiz/admin/sounds", auth, access("settings:manage"), wrap((_req, res) => res.json({ presentation: store().settings().presentation, library: store().soundLibrary() })));
  app.put("/api/quiz/admin/sounds", auth, access("settings:manage"), wrap((req, res) => res.json({ presentation: store().saveSounds(req.body, actor(req).id), library: store().soundLibrary() })));
  app.get("/api/quiz/identity", auth, wrap((req, res) => {
    const user = actor(req); if (!user || user.active === false) return res.sendStatus(403);
    res.json({ ...store().quizIdentity(user), avatars: store().availableQuizAvatars(user) });
  }));
  app.patch("/api/quiz/identity", auth, accessIdentity, wrap((req, res) => {
    store().saveQuizIdentity(actor(req), req.body);
    if (Object.hasOwn(req.body, "avatarId") && mutateQuizUser) mutateQuizUser(actor(req).id, user => equipQuizItem(user, { type: "avatar", itemId: req.body.avatarId.startsWith("shop-") ? req.body.avatarId.slice(5) : "" }));
    res.json(store().quizIdentity(actor(req)));
  }));
  function accessIdentity(req, res, next) { if (!req.is("application/json")) return res.status(415).json({ error: "Une requête JSON est requise." }); if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return res.status(400).json({ error: "Données invalides." }); next(); }
  const avatarConditionOptions = () => ({ ...quizAvatarRoleOptions, categories: store().categories().map(({ id, name }) => ({ id, name })) });
  app.get("/api/quiz/admin/avatars", auth, access("settings:manage"), wrap((_req, res) => res.json({ ...store().avatarCatalogue(), conditionOptions: avatarConditionOptions() })));
  app.put("/api/quiz/admin/avatars", auth, access("settings:manage"), wrap((req, res) => res.json({ ...store().saveAvatarCatalogue(req.body, actor(req).id, id => { const image = mediaLibrary.get(id); return Boolean(image && !image.archived); }), conditionOptions: avatarConditionOptions() })));
  app.get("/api/quiz/admin/ambiences", auth, access("settings:manage"), wrap((_req, res) => {
    const categories = store().categories();
    const questions = store().questions({ status: "published" });
    res.json(store().ambiences().map(row => ({ ...row, ...quizAmbienceAvailability(row, questions, categories) })));
  }));
  function saveAmbience(req, res, id) {
    if (req.body.posterMediaId) { const image = mediaLibrary.get(req.body.posterMediaId); if (!image || image.archived) return res.status(400).json({ error: "Illustration d’ambiance indisponible." }); }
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
    const columns = ["id", "revision", "format", "answerMode", "prompt", "categoryId", "subcategoryIds", "difficulty", "points", "status", "options", "solution", "mediaId", "targetMediaId", "recognitionMediaIds", "explanation", "source", "verifiedAt", "authorId", "updatedAt"];
    res.attachment("kt-quiz-questions.csv").type("text/csv").send("\ufeff" + [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n"));
  }));
  function locationInput(input, previous = {}) {
    const question = { ...previous, ...input };
    const extra=question.recognitionMediaIds ?? [];
    if(!Array.isArray(extra)||extra.length>5||extra.some(id=>typeof id!=="string"||!/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(id)))throw Object.assign(new Error("Images supplémentaires invalides."),{status:400});
    for (const id of [question.mediaId, ...(isQuizLocation(question)?[question.targetMediaId]:[]), ...extra].filter(Boolean)) {
      const image = mediaLibrary.get(id);
      if (!image || image.archived) throw Object.assign(new Error("Image indisponible dans la médiathèque."), { status: 400 });
    }
    if (!isQuizLocation(question)) return input;
    const image = mediaLibrary.get(quizLocationMedia(question));
    return { ...input, solution: { ...(input.solution ?? previous.solution), aspect: image ? image.width / image.height : 1 } };
  }
  app.post("/api/quiz/admin/questions", auth, access("content:write"), wrap((req, res) => {
    if (req.body.status === "published" && !mayPublish(req, res)) return;
    const image = req.body.mediaId ? mediaLibrary.get(req.body.mediaId) : null;
    if (req.body.mediaId && (!image || image.archived)) return res.status(400).json({ error: "Image introuvable dans la médiathèque active." });
    res.status(201).json(store().saveQuestion(locationInput(req.body), actor(req).id, undefined, { requireComplete: true }));
  }));
  app.patch("/api/quiz/admin/questions/:id", auth, access("content:write"), wrap((req, res) => {
    const existing = store().question(req.params.id);
    if ((req.body.status ?? existing?.status) === "published" && !mayPublish(req, res)) return;
    const mediaId = req.body.mediaId ?? existing?.mediaId, image = mediaId ? mediaLibrary.get(mediaId) : null;
    if (mediaId && (!image || image.archived)) return res.status(400).json({ error: "Image introuvable dans la médiathèque active." });
    res.json(store().saveQuestion(locationInput(req.body, existing), actor(req).id, req.params.id, { requireComplete: true }));
  }));
  app.get("/api/quiz/admin/media/limits", auth, access("media:write"), wrap((_req, res) => res.json({ maxMb: mediaUploadLimit(mediaLimit()) })));
  app.get("/api/quiz/admin/media", auth, access("content:read"), wrap((_req, res) => res.json(mediaLibrary.list())));
  app.get("/api/quiz/admin/reports", auth, access("reports:manage"), wrap((_req, res) => res.json(store().reports())));
  app.get("/api/quiz/admin/rooms", auth, access("rooms:observe"), wrap((_req, res) => res.json(store().rooms().map(room => ({ code: room.code, name: room.name, status: room.status, players: room.players.length })))));
  app.get("/api/quiz/contributions", auth, wrap((req, res) => {
    const user = actor(req); if (!user || user.guest) return res.status(403).json({ error: "Un compte permanent est nécessaire." });
    const usedMedia = new Set(store().questions({ status: "published" }).flatMap(row => [row.mediaId, row.targetMediaId, ...(row.recognitionMediaIds??[])]).filter(Boolean));
    res.json({ questions: store().questions().filter(row => row.authorId === user.id), categories: store().categories().filter(row => row.enabled), media: mediaLibrary.list().filter(row => usedMedia.has(row.id)).map(({ id, name }) => ({ id, name })) });
  }));
  const contributions = rateLimit({ windowMs: 86400000, limit: 10, keyGenerator: req => req.auth.id, standardHeaders: "draft-7", legacyHeaders: false });
  app.post("/api/quiz/contributions", auth, contributions, wrap((req, res) => {
    const user = actor(req); if (!user || user.guest) return res.status(403).json({ error: "Un compte permanent est nécessaire." });
    const draft = normalizeQuizQuestion({ ...locationInput(req.body), status: "published" }, null, user.id);
    if (draft.mediaId) { const image = mediaLibrary.get(draft.mediaId); if (!image || image.archived) return res.status(400).json({ error: "Image indisponible." }); }
    res.status(201).json(store().saveQuestion({ ...draft, status: "pending" }, user.id));
  }));
  const uploads = rateLimit({ windowMs: 60000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false });
  app.post("/api/quiz/admin/presentation-media", auth, access("settings:manage"), uploads, express.raw({ type: ["audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg"], limit: 20 * 1024 * 1024 }), wrap((req, res) => {
    const body = req.body, mime = req.get("Content-Type")?.split(";")[0];
    const valid = Buffer.isBuffer(body) && body.length >= 12 && (mime === "audio/mpeg" && (body.subarray(0, 3).toString() === "ID3" || body[0] === 255 && (body[1] & 224) === 224) || ["audio/wav", "audio/x-wav"].includes(mime) && body.subarray(0, 4).toString() === "RIFF" && body.subarray(8, 12).toString() === "WAVE" || mime === "audio/ogg" && body.subarray(0, 4).toString() === "OggS");
    if (!valid) return res.status(400).json({ error: "Fichier audio invalide. Formats acceptés : MP3, WAV, Ogg." });
    res.status(201).json(store().savePresentationMedia(body, mime, req.get("X-File-Name"), actor(req).id));
  }));
  app.get("/api/quiz/presentation-media/:id", wrap((req, res) => {
    if (!/^[a-f0-9-]{36}$/.test(req.params.id)) return res.sendStatus(404);
    const row = store().presentationMedia(req.params.id); if (!row) return res.sendStatus(404);
    res.set({ "Cache-Control": "public,max-age=31536000,immutable", "X-Content-Type-Options": "nosniff" }).type(row.mime).send(Buffer.from(row.body));
  }));
  app.post("/api/quiz/admin/media", auth, access("media:write"), uploads, (req, res, next) => express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: mediaUploadLimit(mediaLimit()) * 1024 * 1024 })(req, res, next), wrap(async (req, res) => {
    res.status(201).json(await mediaLibrary.save(req.body, req.get("Content-Type")?.split(";")[0], req.get("X-File-Name"), actor(req).id));
  }));
}
