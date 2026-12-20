import { quizHistoryFilters } from "./history-index.js";
import { quizRepetitionPlan, requireQuizRepetition } from "./repetition.js";
import { synchronizeQuizCountdown, quizCanStart } from "./comfort.js";
import { quizQuestionReserve, requireQuizCoverage } from "./ambiences.js";
import { quizRemainingEstimate } from "../../../client/src/features/quiz/quiz-room-timing.js";
import { randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import { quizCan, quizPermissions } from "./permissions.js";
import { configureQuizRoom, createQuizRoom, joinQuizRoom, startQuizRoom, advanceQuizRoom, quizRoomAction, quizRoomPresence, leaveQuizRoom, quizRoomView, quizFailure } from "./match.js";

export function createQuizRuntime({ app, io, auth, store, getUser, featureAccess = () => ({ allowed: true }), accountAllowed = user => user?.active !== false, xpRules = () => ({ completionXp: 20, victoryXp: 25, completionParticipantXp: 10, victoryParticipantXp: 5 }), creditTokens = () => {}, grantCosmetic = null, now = Date.now, autoTick = true }) {
  const namespace = io?.of("/quiz"), watchers = new Map(), tickets = new Map(), coverageRetry = new Map();
  const context = { encounters: ids => store.historyStore.groupEncounters(ids), questionVersion: (id, revision) => store.questionVersion(id, revision) };
  const wrap = handler => (req, res) => { try { const result = handler(req, res, now()); if (result !== undefined && !res.headersSent) res.json(result); } catch (error) { res.status(error.status ?? 500).json({ error: error.status ? error.message : "Le salon Quiz ne peut pas traiter cette demande." }); } };
  const userFor = req => { const user = getUser(req.auth.id); if (!user || !accountAllowed(user)) quizFailure("Compte indisponible.", 403); return { ...user, quizIdentity: store.quizIdentity(user) }; };
  function access(user, room, spectator = false) {
    if (!user || !accountAllowed(user)) quizFailure("Compte indisponible.", 403);
    for (const key of ["game:kt-quiz", spectator ? "rooms:spectate" : !room || room.ownerId === user.id ? "rooms:create" : "rooms:join"]) {
      const permission = featureAccess(user, key); if (!permission.allowed) quizFailure(permission.reason || "Cet accès est temporairement restreint.", 403);
    }
    if (room && !room.players.some(row => row.id === user.id) && room.options.visibility === "friends" && !getUser(room.ownerId)?.friends?.includes(user.id) && !quizCan(user, store.roles(user.id), "rooms:observe")) quizFailure("Ce salon est réservé aux amis de l’hôte.", 403);
  }
  const find = code => { if (!/^[A-Z0-9]{8,16}$/.test(code)) quizFailure("Code de salon invalide.", 404); const room = store.room(code); if (!room) quizFailure("Salon introuvable.", 404); return room; };
  function update(room, at = now(), operation = null) { return store.saveRoom(room, { at, operation }); }
  function send(room, at) {
    for (const socket of watchers.get(room.code)?.values() ?? []) {
      const user = getUser(socket.data.userId);
      try {
        if ((Number(user?.sessionVersion) || 0) !== socket.data.sessionVersion) quizFailure("Session expirée.", 401);
        access(user, room, socket.data.spectator);
        socket.emit("quiz-room", quizRoomView(room, socket.data.spectator ? null : user.id, at));
      } catch { socket.emit("quiz-error", { error: "Ton accès au salon a changé." }); socket.disconnect(true); }
    }
  }
  function stock(room, at) {
    const players = room.players.filter(row => !row.abandoned), reserve = quizQuestionReserve(store.selectionQuestions(), store.categories(), room.options, Boolean(room.configuration));
    return quizRepetitionPlan(reserve, { mode: room.configuration?.rules.repetitionMode ?? room.rules?.repetitionMode ?? "normal", encounters: store.historyStore.groupEncounters(players.map(row => row.id)), roomUsedIds: room.roomUsedIds ?? [], playerCount: players.length, needed: room.options.totalQuestions, at });
  }
  function prepareCountdown(room, at) {
    if (room.status !== "waiting" || !room.configuration?.rules?.autoStart) return room;
    if (!quizCanStart(room) || room.autoStartSuppressed) return synchronizeQuizCountdown(room, at);
    if (room.autoStartAt != null && room.autoStartAt > at) return room;
    if (room.autoStartAt == null && (coverageRetry.get(room.code) ?? 0) > at) return room;
    try {
      openSettings();
      for (const player of room.players.filter(row => !row.abandoned)) access(getUser(player.id), room);
      const plan = stock(room, at); requireQuizRepetition(plan); room = { ...room, repetitionSummary: plan.summary };
      coverageRetry.delete(room.code);
      return synchronizeQuizCountdown(room, at);
    } catch (error) { if (coverageRetry.size >= 4096) coverageRetry.clear(); coverageRetry.set(room.code, at + 5000); return synchronizeQuizCountdown(room, at, false, error.status ? error.message : "Lancement temporairement indisponible."); }
  }
  function commit(room, at, operation = null) { const result = update(prepareCountdown(room, at), at, operation); send(result, at); return result; }
  function start(room, at) {
    for (const player of room.players.filter(row => !row.abandoned)) access(getUser(player.id), room);
    const next = startQuizRoom(room, openSettings(), store.selectionQuestions(), store.categories(), at, context);
    next.xpRules = xpRules(); next.rewardRules = [...store.settings().rewards]; return next;
  }
  function eligible(user, except = "") {
    if (store.rooms().some(room => room.code !== except && room.players.some(player => player.id === user.id && !player.abandoned))) quizFailure("Quitte ton autre salon Quiz avant d’en rejoindre un nouveau.", 409);
  }
  function openSettings() { const settings = store.settings(); if (!settings.enabled || settings.maintenance) quizFailure("KT Quiz n’accueille pas de nouveaux salons pour le moment.", 503); return settings; }
  function selectedAmbience(id) {
    if (id === undefined) return null;
    if (typeof id !== "string" || id.length > 80) quizFailure("Ambiance invalide.");
    return store.ambience(id);
  }
  function drainRewards() {
    if (grantCosmetic) for (const grant of store.distinctions.pendingGrants()) {
      try { grantCosmetic(grant); store.distinctions.delivered(grant.id); } catch (error) { console.error("Quiz distinction grant pending:", grant.id, error.message); break; }
    }
    for (const reward of store.pendingRewards()) {
      try { creditTokens(reward); store.rewardDelivered(reward.id); } catch (error) { console.error("Quiz reward pending:", reward.id, error.message); break; }
    }
  }
  const mutationLimit = rateLimit({ windowMs: 1000, limit: 12, message: { error: "Trop d’actions rapprochées. Réessaie dans un instant." }, keyGenerator: req => req.auth.id, standardHeaders: "draft-7", legacyHeaders: false });
  app.get("/api/quiz/access", auth, wrap(req => {
    const user = getUser(req.auth.id), settings = store.settings();
    const permissions = quizPermissions(user, store.roles(user?.id ?? ""));
    const allowed = Boolean(user && accountAllowed(user) && featureAccess(user, "game:kt-quiz").allowed && (featureAccess(user, "rooms:create").allowed || featureAccess(user, "rooms:join").allowed));
    return { available: Boolean(settings.enabled && !settings.maintenance && allowed), canManage: permissions.includes("*") || permissions.includes("content:read") };
  }));
  app.use("/api/quiz/rooms", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); }, auth, (req, res, next) => ["POST", "PATCH", "DELETE"].includes(req.method) ? mutationLimit(req, res, next) : next());
  app.use("/api/quiz/rooms", (req, res, next) => { if (["POST", "PATCH"].includes(req.method) && (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) return res.status(400).json({ error: "Données invalides." }); next(); });
  app.get("/api/quiz/profile", auth, wrap(req => store.profile(userFor(req).id)));
  app.get("/api/quiz/friends", auth, wrap((req, res) => {
    res.set("Cache-Control", "no-store");
    const user = historyUser(req);
    const ids = [...new Set([...(user.friends ?? []), ...(user.friendRequests?.incoming ?? []), ...(user.friendRequests?.outgoing ?? [])])];
    const rooms = store.rooms();
    return ids.map(id => getUser(id)).filter(friend => friend && accountAllowed(friend) && !user.blockedUsers?.includes(friend.id) && !friend.blockedUsers?.includes(user.id)).map(friend => {
      const room = user.friends?.includes(friend.id) ? rooms.find(room => ["waiting", "playing"].includes(room.status) && room.players.some(player => player.id === friend.id && !player.abandoned) && (room.options.visibility === "public" || room.players.some(player => player.id === user.id && !player.abandoned) || room.options.visibility === "friends" && getUser(room.ownerId)?.friends?.includes(user.id))) : null;
      let activeRoom = null;
      if (room) { try { access(user, room); activeRoom = { code: room.code, name: room.name, status: room.status }; } catch {} }
      const online = [...watchers.values()].some(sockets => [...sockets.values()].some(socket => socket.data.userId === friend.id));
      return { id: friend.id, identity: store.quizIdentity(friend), online, activeRoom };
    });
  }));
  function historyUser(req) {
    const user = userFor(req);
    if (!featureAccess(user, "game:kt-quiz").allowed) quizFailure("Cet accès est temporairement restreint.", 403);
    return user;
  }
  function statisticsOwner(viewer, id) {
    if (typeof id !== "string" || id.length > 100) quizFailure("Statistiques introuvables.",404);
    const owner=getUser(id);if(!owner || !accountAllowed(owner))quizFailure("Statistiques introuvables.",404);
    const visibility=store.quizStatisticsVisibility(id);
    if(viewer.id!==id && (visibility==="private" || visibility==="friends" && !owner.friends?.includes(viewer.id)))quizFailure("Ces statistiques sont privées.",403);
    return owner;
  }
  function statisticsPeriod(query, at) {
    const period=query.period??"all";
    if(!["7","30","90","365","all","custom"].includes(period))quizFailure("Période invalide.");
    if(period==="custom")return quizHistoryFilters(query);
    return period==="all"?{}:{from:Math.floor(at/86400000)*86400000-(Number(period)-1)*86400000,to:Math.floor(at/86400000)*86400000+86399999};
  }
  app.patch("/api/quiz/distinctions/preferences",auth,mutationLimit,wrap(req=>store.distinctions.savePreferences(historyUser(req),req.body)));
  app.get("/api/quiz/statistics/:id/distinctions",auth,wrap(req=>{
    const viewer=historyUser(req),owner=statisticsOwner(viewer,req.params.id);
    return store.distinctions.collection(owner.id,viewer.id);
  }));
  app.get("/api/quiz/statistics/privacy",auth,wrap(req=>({visibility:store.quizStatisticsVisibility(historyUser(req).id)})));
  app.patch("/api/quiz/statistics/privacy",auth,mutationLimit,wrap(req=>store.saveQuizStatisticsPrivacy(historyUser(req),req.body)));
  app.get("/api/quiz/statistics/:id/compare/:other",auth,wrap((req,_res,at)=>{
    const viewer=historyUser(req),owner=statisticsOwner(viewer,req.params.id),other=statisticsOwner(viewer,req.params.other),period=statisticsPeriod(req.query,at);
    const firstMetrics=store.historyStore.statistics.get(owner.id,viewer.id,period),secondMetrics=store.historyStore.statistics.get(other.id,viewer.id,period);
    delete firstMetrics.opponents; delete secondMetrics.opponents;
    return {first:{id:owner.id,...store.quizIdentity(owner),metrics:firstMetrics},second:{id:other.id,...store.quizIdentity(other),metrics:secondMetrics},categories:store.categories().map(({id,name})=>({id,name})),headToHead:store.historyStore.statistics.compare(owner.id,other.id,viewer.id,period)};
  }));
  app.get("/api/quiz/statistics/:id",auth,wrap((req,_res,at)=>{
    const viewer=historyUser(req),owner=statisticsOwner(viewer,req.params.id),period=statisticsPeriod(req.query,at),metrics=store.historyStore.statistics.get(owner.id,viewer.id,period);
    const opponents=Object.entries(metrics.opponents).flatMap(([id,stats])=>{const account=getUser(id);return account&&accountAllowed(account)?[{id,...store.quizIdentity(account),...stats}]:[];});
    delete metrics.opponents;
    return {id:owner.id,identity:store.quizIdentity(owner),visibility:store.quizStatisticsVisibility(owner.id),metrics,opponents,categories:store.categories().map(({id,name,parentId})=>({id,name,parentId})),progress:viewer.id===owner.id?store.profile(owner.id):null,scope:viewer.id===owner.id?"own":"accessible-matches"};
  }));
  app.get("/api/quiz/history", auth, wrap(req => {
    const user = historyUser(req);
    return store.historyStore.list(user.id, quizHistoryFilters(req.query));
  }));
  app.get("/api/quiz/history/filters", auth, wrap(req => {
    const user = historyUser(req);
    const choices = store.historyStore.choices(user.id), categories = new Map(store.categories().map(row => [row.id, row.name]));
    return { ...choices, categories: choices.categories.map(row => ({...row,name:categories.get(row.id) ?? row.id})) };
  }));
  app.get("/api/quiz/history/:id", auth, wrap(req => {
    const user = historyUser(req);
    const report = store.historyStore.match(req.params.id);
    if (!report || !report.players.some(row => row.id === user.id)) quizFailure("Bilan introuvable ou inaccessible.", 404);
    return report;
  }));
  app.get("/api/quiz/leaderboard", auth, wrap(req => {
    const viewer = userFor(req), result = store.leaderboard(100, viewer.id);
    const entries = result.rows.map(row => {
      const account = getUser(row.userId);
      return account ? { id: row.userId, pseudo: account.pseudo || "Joueur", displayName: store.quizIdentity(account).displayName, avatar: store.quizIdentity(account).avatar, title: store.quizIdentity(account).title, nameplate: store.quizIdentity(account).nameplate, rank: row.rank, xp: row.xp, games: row.games, wins: row.wins } : null;
    }).filter(Boolean);
    return { total: result.total, rows: entries.filter(row => row.rank <= 100), self: entries.find(row => row.id === viewer.id) ?? null };
  }));
  app.get("/api/quiz/rooms", wrap(req => {
    const user = userFor(req);
    return store.rooms().filter(room => room.options.visibility === "public" || room.players.some(row => row.id === user.id) || room.options.visibility === "friends" && getUser(room.ownerId)?.friends?.includes(user.id)).map(room => ({ code: room.code, name: room.name, status: room.status, visibility: room.options.visibility, players: room.players.filter(row => !row.abandoned).length, capacity: room.options.capacity, estimate: quizRemainingEstimate(room, now()), mine: room.players.some(row => row.id === user.id && !row.abandoned), host: getUser(room.ownerId) ? store.quizIdentity(getUser(room.ownerId)) : null }));
  }));
  app.post("/api/quiz/rooms", wrap((req, _res, at) => {
    const user = userFor(req), settings = openSettings(); access(user, null); eligible(user);
    if (store.rooms().length >= Number(process.env.QUIZ_MAX_ROOMS || 256)) quizFailure("Tous les salons Quiz sont occupés. Réessaie dans un instant.", 503);
    const room = createQuizRoom({ user, input: req.body, settings, categories: store.categories(), questions: store.selectionQuestions(), ambience: selectedAmbience(req.body.ambienceId), now: at });
    return quizRoomView(commit(room, at), user.id, at);
  }));
  app.patch("/api/quiz/rooms/:code", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    const next = configureQuizRoom(room, { user, input: req.body, settings: openSettings(), categories: store.categories(),
      questions: store.selectionQuestions(), ambience: selectedAmbience(req.body.ambienceId) });
    return quizRoomView(commit(next, at), user.id, at);
  }));
  app.get("/api/quiz/rooms/:code", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code);
    const spectator = req.query.spectator === "1" || !room.players.some(row => row.id === user.id && !row.abandoned);
    access(user, room, spectator);
    return quizRoomView(room, spectator ? null : user.id, at);
  }));
  app.get("/api/quiz/rooms/:code/stock", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    if (!room.players.some(row => row.id === user.id && !row.abandoned) || room.status !== "waiting") quizFailure("Cette réserve est accessible aux participants du salon en attente.", 403);
    return stock(room, at).summary;
  }));
  app.get("/api/quiz/rooms/:code/reactions", wrap(req => {
    const user = userFor(req), room = find(req.params.code); access(user, room, !room.players.some(row => row.id === user.id && !row.abandoned));
    return { items: store.reactionsFor(user) };
  }));
  app.post("/api/quiz/rooms/:code/reactions", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    const next = advanceQuizRoom(room, at, context), reaction = store.sendReaction(next, user, req.body, at);
    if (!reaction) return { ok: true, duplicate: true };
    if (JSON.stringify(room) === JSON.stringify({ ...next, reactionReceipts: room.reactionReceipts, receipts: room.receipts })) update(next, at);
    else commit(next, at);
    for (const socket of watchers.get(room.code)?.values() ?? []) {
      try { const viewer = getUser(socket.data.userId); if ((Number(viewer?.sessionVersion) || 0) !== socket.data.sessionVersion) continue; access(viewer, next, socket.data.spectator); socket.emit("quiz-reaction", reaction); } catch {}
    }
    return { ok: true, availableAt: next.reactionReceipts[user.id].availableAt };
  }));
  app.get("/api/quiz/rooms/:code/participation", wrap(req => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    let canSpectate = true; try { access(user, room, true); } catch { canSpectate = false; }
    return { canSpectate };
  }));
  app.get("/api/quiz/rooms/:code/previous", wrap(req => {
    const user = userFor(req), room = find(req.params.code), previous = store.historyStore.match(room.lastMatchId ?? "");
    if (!previous || !previous.players.some(player => player.id === user.id)) quizFailure("Bilan indisponible.", 404);
    return previous;
  }));
  app.post("/api/quiz/rooms/:code/join", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room); eligible(user, room.code);
    if (!room.players.some(row => row.id === user.id)) openSettings();
    return quizRoomView(commit(joinQuizRoom(room, user, at, context), at), user.id, at);
  }));
  app.post("/api/quiz/rooms/:code/stream", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code), spectator = req.body.spectator === true || !room.players.some(row => row.id === user.id && !row.abandoned);
    access(user, room, spectator);
    for (const [key, value] of tickets) if (value.expires < at) tickets.delete(key);
    if (tickets.size >= 4096) quizFailure("Trop de connexions en attente.", 503);
    const ticket = randomBytes(32).toString("hex"); tickets.set(ticket, { userId: user.id, code: room.code, spectator, sessionVersion: Number(user.sessionVersion) || 0, expires: at + 60000 });
    return { ticket };
  }));
  app.post("/api/quiz/rooms/:code/start", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    if (room.ownerId !== user.id) quizFailure("Seul l’hôte lance la partie.", 403);
    return quizRoomView(commit(start(room, at), at), user.id, at);
  }));
  app.post("/api/quiz/rooms/:code/actions", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    const requestId = req.body.requestId;
    if (typeof requestId !== "string" || !/^[a-zA-Z0-9-]{8,80}$/.test(requestId)) quizFailure("Identifiant d’action invalide.");
    const key = `${user.id}:${requestId}`;
    if (Object.hasOwn(room.receipts, key)) return quizRoomView(room, user.id, at);
    const next = quizRoomAction(room, user.id, req.body, at, context);
    next.receipts[key] = at;
    const keys = Object.keys(next.receipts); for (const old of keys.slice(0, Math.max(0, keys.length - 256))) delete next.receipts[old];
    const operation = { type: req.body.type, actorId: user.id, requestId, data: Object.fromEntries(["powerId", "targetId", "subjectId", "correct", "cards", "themeId", "reason"].filter(key => Object.hasOwn(req.body, key)).map(key => [key, req.body[key]])) };
    return quizRoomView(commit(next, at, operation), user.id, at);
  }));
  app.post("/api/quiz/rooms/:code/leave", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code);
    commit(leaveQuizRoom(advanceQuizRoom(room, at, context), user.id, at, context), at); return { ok: true };
  }));
  app.post("/api/quiz/rooms/:code/close", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code), admin = quizCan(user, store.roles(user.id), "rooms:close");
    if (!admin && (room.ownerId !== user.id || room.status === "playing")) quizFailure("Seule l’administration peut annuler une partie en cours.", 403);
    room.status = room.phase = "cancelled"; room.until = null; room.finishedAt = at; commit(room, at); return { ok: true };
  }));
  app.post("/api/quiz/rooms/:code/kick", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code);
    if (room.ownerId !== user.id || room.status !== "waiting" || req.body.userId === user.id) quizFailure("Expulsion non autorisée.", 403);
    commit(leaveQuizRoom(room, req.body.userId, at), at); return { ok: true };
  }));
  app.post("/api/quiz/rooms/:code/report", wrap(req => {
    const user = userFor(req), room = find(req.params.code);
    const played = room.history.find(row => row.question.id === req.body.questionId);
    if (!room.players.some(row => row.id === user.id) || !played) quizFailure("Question non jouée dans ce salon.", 403);
    return store.reportQuestion(user.id, played.question.id, req.body.description, played.question.revision);
  }));
  if (namespace) {
    namespace.use((socket, next) => {
      try {
        const key = socket.handshake.auth?.ticket, ticket = tickets.get(key); tickets.delete(key);
        if (!ticket || ticket.expires < now()) quizFailure("Connexion expirée.", 401);
        const user = getUser(ticket.userId), room = find(ticket.code);
        if ((Number(user?.sessionVersion) || 0) !== ticket.sessionVersion) quizFailure("Session expirée.", 401);
        access(user, room, ticket.spectator); socket.data = ticket; next();
      } catch (error) { next(new Error(error.message)); }
    });
    namespace.on("connection", socket => {
      socket.on("quiz-clock", reply => { if (typeof reply === "function") reply({ serverTime: now() }); });
      const sockets = watchers.get(socket.data.code) ?? new Map(); sockets.set(socket.id, socket); watchers.set(socket.data.code, sockets);
      let room = find(socket.data.code);
      if (!socket.data.spectator) room = commit(quizRoomPresence(room, socket.data.userId, true, now()), now());
      else socket.emit("quiz-room", quizRoomView(room, null, now()));
      socket.on("disconnect", () => {
        sockets.delete(socket.id); if (!sockets.size) watchers.delete(socket.data.code);
        if (socket.data.spectator || [...sockets.values()].some(other => other.data.userId === socket.data.userId && !other.data.spectator)) return;
        const current = store.room(socket.data.code); if (current) commit(quizRoomPresence(current, socket.data.userId, false, now()), now());
      });
    });
  }
  for (const room of store.rooms()) {
    for (const player of room.players) player.connected = false;
    room.offlineSince = now(); room.autoStartAt = null; update(room);
  }
  let lastSecond = -1, lastPurge = 0;
  function tick() {
    const at = now();
    for (const room of store.rooms()) {
      try {
        if (room.status === "playing") {
          const next = advanceQuizRoom(room, at, context);
          if (JSON.stringify(next) !== JSON.stringify(room)) commit(next, at);
          else if (Math.floor(at / 1000) !== lastSecond) send(room, at);
        } else if (room.offlineSince !== null && at - room.offlineSince > 600000) { room.status = room.phase = "closed"; commit(room, at); }
        else if (room.status === "waiting") {
          let next = prepareCountdown(room, at);
          if (next.autoStartAt != null && next.autoStartAt <= at && quizCanStart(next)) {
            try { next = start(next, at); }
            catch (error) { next.autoStartAt = null; next.autoStartSuppressed = true; next.startIssue = error.status ? error.message : "Lancement temporairement indisponible."; }
          }
          if (JSON.stringify(next) !== JSON.stringify(room)) commit(next, at);
          else if (room.autoStartAt != null && Math.floor(at / 1000) !== lastSecond) send(room, at);
        }
      } catch (error) { console.error("Quiz room tick:", room.code, error.message); }
    }
    lastSecond = Math.floor(at / 1000); drainRewards();
    if (at - lastPurge >= 3600000) { store.purgeRooms(at); store.historyStore.purge(at, store.settings().rules.historyRetentionDays); lastPurge = at; }
  }
  const timer = autoTick ? setInterval(tick, 500).unref() : null;
  return { tick, close: () => { clearInterval(timer); namespace?.disconnectSockets(true); }, context };
}
