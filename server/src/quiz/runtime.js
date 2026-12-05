import { randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import { quizCan, quizPermissions } from "./permissions.js";
import { configureQuizRoom, createQuizRoom, joinQuizRoom, startQuizRoom, advanceQuizRoom, quizRoomAction, quizRoomPresence, leaveQuizRoom, quizRoomView, quizFailure } from "./match.js";

export function createQuizRuntime({ app, io, auth, store, getUser, featureAccess = () => ({ allowed: true }), accountAllowed = user => user?.active !== false, xpRules = () => ({ completionXp: 20, victoryXp: 25, completionParticipantXp: 10, victoryParticipantXp: 5 }), creditTokens = () => {}, now = Date.now, autoTick = true }) {
  const namespace = io?.of("/quiz"), watchers = new Map(), tickets = new Map();
  const context = { questionVersion: (id, revision) => store.questionVersion(id, revision) };
  const wrap = handler => (req, res) => { try { const result = handler(req, res, now()); if (result !== undefined && !res.headersSent) res.json(result); } catch (error) { res.status(error.status ?? 500).json({ error: error.status ? error.message : "Le salon Quiz ne peut pas traiter cette demande." }); } };
  const userFor = req => { const user = getUser(req.auth.id); if (!user || !accountAllowed(user)) quizFailure("Compte indisponible.", 403); return user; };
  function access(user, room, spectator = false) {
    if (!user || !accountAllowed(user)) quizFailure("Compte indisponible.", 403);
    for (const key of ["game:kt-quiz", spectator ? "rooms:spectate" : !room || room.ownerId === user.id ? "rooms:create" : "rooms:join"]) {
      const permission = featureAccess(user, key); if (!permission.allowed) quizFailure(permission.reason || "Cet accès est temporairement restreint.", 403);
    }
    if (room && !room.players.some(row => row.id === user.id) && room.options.visibility === "friends" && !getUser(room.ownerId)?.friends?.includes(user.id) && !quizCan(user, store.roles(user.id), "rooms:observe")) quizFailure("Ce salon est réservé aux amis de l’hôte.", 403);
  }
  const find = code => { if (!/^[A-Z0-9]{8,16}$/.test(code)) quizFailure("Code de salon invalide.", 404); const room = store.room(code); if (!room) quizFailure("Salon introuvable.", 404); return room; };
  function update(room) { return store.saveRoom(room); }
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
  function commit(room, at) { const result = update(room); send(result, at); return result; }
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
    for (const reward of store.pendingRewards()) {
      try { creditTokens(reward); store.rewardDelivered(reward.id); } catch (error) { console.error("Quiz reward pending:", reward.id, error.message); break; }
    }
  }
  const mutationLimit = rateLimit({ windowMs: 1000, limit: 12, keyGenerator: req => req.auth.id, standardHeaders: "draft-7", legacyHeaders: false });
  app.get("/api/quiz/access", auth, wrap(req => {
    const user = getUser(req.auth.id), settings = store.settings();
    const permissions = quizPermissions(user, store.roles(user?.id ?? ""));
    const allowed = Boolean(user && accountAllowed(user) && featureAccess(user, "game:kt-quiz").allowed && (featureAccess(user, "rooms:create").allowed || featureAccess(user, "rooms:join").allowed));
    return { available: Boolean(settings.enabled && !settings.maintenance && allowed), canManage: permissions.includes("*") || permissions.includes("content:read") };
  }));
  app.use("/api/quiz/rooms", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); }, auth, (req, res, next) => ["POST", "PATCH", "DELETE"].includes(req.method) ? mutationLimit(req, res, next) : next());
  app.use("/api/quiz/rooms", (req, res, next) => { if (["POST", "PATCH"].includes(req.method) && (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) return res.status(400).json({ error: "Données invalides." }); next(); });
  app.get("/api/quiz/profile", auth, wrap(req => store.profile(userFor(req).id)));
  app.get("/api/quiz/leaderboard", auth, wrap(req => {
    const viewer = userFor(req), result = store.leaderboard(100, viewer.id);
    const entries = result.rows.map(row => {
      const account = getUser(row.userId);
      return account ? { id: row.userId, pseudo: account.pseudo || "Joueur", displayName: account.profile?.displayName || account.pseudo || "Joueur", rank: row.rank, xp: row.xp, games: row.games, wins: row.wins } : null;
    }).filter(Boolean);
    return { total: result.total, rows: entries.filter(row => row.rank <= 100), self: entries.find(row => row.id === viewer.id) ?? null };
  }));
  app.get("/api/quiz/rooms", wrap(req => {
    const user = userFor(req);
    return store.rooms().filter(room => room.options.visibility === "public" || room.players.some(row => row.id === user.id) || room.options.visibility === "friends" && getUser(room.ownerId)?.friends?.includes(user.id)).map(room => ({ code: room.code, name: room.name, status: room.status, visibility: room.options.visibility, players: room.players.filter(row => !row.abandoned).length, capacity: room.options.capacity, mine: room.players.some(row => row.id === user.id && !row.abandoned) }));
  }));
  app.post("/api/quiz/rooms", wrap((req, _res, at) => {
    const user = userFor(req), settings = openSettings(); access(user, null); eligible(user);
    if (store.rooms().length >= Number(process.env.QUIZ_MAX_ROOMS || 256)) quizFailure("Tous les salons Quiz sont occupés. Réessaie dans un instant.", 503);
    const room = createQuizRoom({ user, input: req.body, settings, categories: store.categories(), questions: store.questions({ status: "published" }), ambience: selectedAmbience(req.body.ambienceId), now: at });
    return quizRoomView(commit(room, at), user.id, at);
  }));
  app.patch("/api/quiz/rooms/:code", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code); access(user, room);
    const next = configureQuizRoom(room, { user, input: req.body, settings: openSettings(), categories: store.categories(),
      questions: store.questions({ status: "published" }), ambience: selectedAmbience(req.body.ambienceId) });
    return quizRoomView(commit(next, at), user.id, at);
  }));
  app.get("/api/quiz/rooms/:code", wrap((req, _res, at) => {
    const user = userFor(req), room = find(req.params.code);
    const spectator = req.query.spectator === "1" || !room.players.some(row => row.id === user.id && !row.abandoned);
    access(user, room, spectator);
    return quizRoomView(room, spectator ? null : user.id, at);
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
    const next = startQuizRoom(room, openSettings(), store.questions({ status: "published" }), store.categories(), at, context);
    next.xpRules = xpRules(); next.rewardRules = [...store.settings().rewards];
    return quizRoomView(commit(next, at), user.id, at);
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
    return quizRoomView(commit(next, at), user.id, at);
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
    room.offlineSince = now(); update(room);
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
      } catch (error) { console.error("Quiz room tick:", room.code, error.message); }
    }
    lastSecond = Math.floor(at / 1000); drainRewards();
    if (at - lastPurge >= 3600000) { store.purgeRooms(at); lastPurge = at; }
  }
  const timer = autoTick ? setInterval(tick, 500).unref() : null;
  return { tick, close: () => { clearInterval(timer); namespace?.disconnectSockets(true); }, context };
}
