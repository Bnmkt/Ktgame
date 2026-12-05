import { randomInt, randomUUID } from "node:crypto";
import { quizFormats, quizPowers } from "../../../client/src/features/quiz/catalog.js";
import { normalizeQuizRules, distributeQuizQuestions } from "./settings.js";
import { rankQuizPlayers, quizRoundWinners } from "./scoring.js";
import { createQuizQuestionSession, advanceQuizQuestionSession, confirmQuizQuestionPower, submitQuizQuestionAnswer, validateQuizQuestionAnswer, transferQuizQuestionHost, quizQuestionSessionView, joinQuizQuestionSession } from "./question-session.js";

export const quizFailure = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
export function sampleQuiz(values, count, random = randomInt) {
  const rows = [...values];
  for (let i = rows.length - 1; i > 0; i--) { const j = random(i + 1); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows.slice(0, count);
}
export function quizRoomOptions(input = {}, rules, categories) {
  const totalQuestions = input.totalQuestions ?? rules.totalQuestions, rounds = input.rounds ?? rules.rounds;
  const capacity = input.capacity ?? 8, visibility = input.visibility ?? "public", victory = input.victory ?? "score", themeChoice = input.themeChoice ?? "random";
  if (!integer(totalQuestions, 1, 200) || !integer(rounds, 1, Math.min(20, totalQuestions)) || !integer(capacity, 2, 16)) quizFailure("Nombre de places, de questions ou de manches invalide.");
  if (!["public", "private", "friends"].includes(visibility) || !["score", "rounds"].includes(victory) || !["random", "vote", "first", "last"].includes(themeChoice)) quizFailure("Option de salon invalide.");
  const formats = input.formats ?? quizFormats.map(row => row.id), themes = input.themes ?? categories.filter(row => row.enabled && !row.parentId).map(row => row.id);
  if (!Array.isArray(formats) || !formats.length || formats.some(id => !quizFormats.some(row => row.id === id)) || !Array.isArray(themes) || !themes.length || themes.some(id => !categories.some(row => row.id === id && row.enabled))) quizFailure("Choisis au moins un format et un thème actif.");
  const doubleMethod = input.doubleMethod ?? "none", doubleEvery = input.doubleEvery ?? 5, finaleMultiplier = input.finaleMultiplier ?? 1;
  if (!["none", "random", "last", "every"].includes(doubleMethod) || !integer(doubleEvery, 1, 200) || !integer(finaleMultiplier, 1, 10)) quizFailure("Réglages de finale invalides.");
  if (input.finale !== undefined && typeof input.finale !== "boolean" || input.finalePowers !== undefined && typeof input.finalePowers !== "boolean") quizFailure("Réglages de finale invalides.");
  return { totalQuestions, rounds, capacity, visibility, victory, themeChoice, formats: [...new Set(formats)], themes: [...new Set(themes)], initialTheme: themes.includes(input.initialTheme) ? input.initialTheme : themes[0], doubleMethod, doubleEvery, finale: input.finale === true, finaleMultiplier, finalePowers: input.finalePowers !== false };
}
export function createQuizPlayer(user) {
  return { id: user.id, pseudo: user.pseudo || "Joueur", guest: Boolean(user.guest), ready: false, connected: false, abandoned: false,
    score: 0, elapsedMs: 0, roundWins: 0, roundScore: 0, roundElapsedMs: 0, inventory: [], seriesActive: false, seriesLength: 0, silenced: false };
}
export function createQuizRoom({ user, input, settings, categories, now = Date.now() }) {
  return { id: randomUUID(), code: randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(), revision: 0,
    name: String(input.name || `Quiz de ${user.pseudo || "Milo"}`).trim().slice(0, 80), ownerId: user.id, createdAt: now,
    status: "waiting", phase: "waiting", until: null, options: quizRoomOptions(input, settings.rules, categories), players: [createQuizPlayer(user)], history: [], summaries: [], receipts: {}, offlineSince: now };
}
const enter = (room, phase, until = null) => { room.phase = phase; room.until = until; };
const active = room => room.players.filter(player => !player.abandoned);
function finish(room, at, cancelled = false) {
  room.status = cancelled ? "cancelled" : "finished"; enter(room, room.status); room.finishedAt = at;
  room.ranking = cancelled ? [] : rankQuizPlayers(room.players, { victory: room.options.victory });
}
function beginQuestion(room, at, context) {
  const ref = room.roundQuestions[room.questionIndex], question = context.questionVersion(ref.id, ref.revision);
  if (!question) quizFailure("Une version de question est indisponible.", 503);
  const finale = room.options.finale && room.roundIndex === room.options.rounds - 1;
  let rules = room.rules;
  if (finale && !room.options.finalePowers) { rules = structuredClone(rules); for (const power of Object.values(rules.powers)) power.enabled = false; }
  const doubled = room.doubleIndices.includes(room.questionIndex);
  room.session = createQuizQuestionSession({ question, players: room.players, hostId: room.ownerId, rules, now: at, multipliers: [doubled ? 2 : 1, finale ? room.options.finaleMultiplier : 1] });
  enter(room, "question", room.session.until);
}
function beginRound(room, themeId, at, context) {
  room.themeId = themeId;
  const candidates = room.reserve.filter(row => row.themeIds.includes(themeId) && !room.usedIds.includes(row.id));
  room.roundQuestions = sampleQuiz(candidates, room.roundSizes[room.roundIndex], context.random);
  room.usedIds.push(...room.roundQuestions.map(row => row.id)); room.questionIndex = 0;
  for (const player of room.players) { player.roundScore = 0; player.roundElapsedMs = 0; player.roundAppearances = 0; }
  if (!room.roundQuestions.length) { room.summaries.push({ round: room.roundIndex + 1, themeId, skipped: true, players: [] }); return nextRound(room, at, context); }
  room.doubleIndices = room.options.doubleMethod === "random" ? [sampleQuiz(room.roundQuestions.map((_, i) => i), 1, context.random)[0]] : room.options.doubleMethod === "last" ? [room.roundQuestions.length - 1] : room.options.doubleMethod === "every" ? room.roundQuestions.map((_, i) => i).filter(i => (room.completedQuestions + i + 1) % room.options.doubleEvery === 0) : [];
  const available = quizPowers.filter(power => room.rules.powers[power.id].enabled && room.options.formats.some(format => room.rules.powers[power.id].formats.includes(format))).map(power => power.id);
  room.offers = Object.fromEntries(active(room).map(player => [player.id, sampleQuiz(available, room.rules.offeredCards, context.random)]));
  room.chosen = [];
  enter(room, "draft", at + room.rules.draftMs);
}
function nextRound(room, at, context) {
  room.session = null; room.roundIndex++;
  if (room.roundIndex >= room.options.rounds || room.reserve.every(row => room.usedIds.includes(row.id))) return finish(room, at);
  if (room.options.themeChoice === "random") return beginRound(room, sampleQuiz(room.options.themes, 1, context.random)[0], at, context);
  room.votes = {};
  const previous = room.summaries.at(-1)?.players ?? [];
  const sorted = [...previous].filter(row => active(room).some(player => player.id === row.id)).sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs);
  room.themeChooser = room.options.themeChoice === "first" ? sorted[0]?.id : room.options.themeChoice === "last" ? sorted.at(-1)?.id : null;
  enter(room, "theme", at + room.rules.themeSelectionMs);
}
function collectResult(room) {
  const session = room.session;
  if (!session?.results || room.history.some(row => row.sessionId === session.id)) return;
  room.history.push({ sessionId: session.id, round: room.roundIndex + 1, question: structuredClone(session.question), results: session.results.map(({ playerId, accuracy, elapsedMs, delta, total, answer }) => ({ playerId, accuracy, elapsedMs, delta, total, answer: structuredClone(answer) })) });
  room.completedQuestions++;
  for (const result of session.results) {
    const player = room.players.find(row => row.id === result.playerId);
    if (!player || player.abandoned || result.participated === false) continue;
    player.score = result.total; player.elapsedMs += result.elapsedMs; player.roundScore += result.delta; player.roundElapsedMs += result.elapsedMs; player.roundAppearances = (player.roundAppearances ?? 0) + 1;
    player.seriesActive = result.seriesActive; player.seriesLength = result.seriesLength; player.silenced = result.silenceNext;
    player.inventory = [...session.players.find(row => row.id === player.id).inventory];
  }
}
function completeRound(room, at) {
  const rows = active(room).filter(player => player.roundAppearances > 0).map(player => ({ id: player.id, pseudo: player.pseudo, score: player.roundScore, elapsedMs: player.roundElapsedMs }));
  const winners = quizRoundWinners(rows);
  for (const player of room.players) if (winners.includes(player.id)) player.roundWins++;
  room.summaries.push({ round: room.roundIndex + 1, themeId: room.themeId, players: rows, winners });
  enter(room, "summary", at + room.rules.preparationMs);
}
export function startQuizRoom(previous, settings, questions, categories, now = Date.now(), context) {
  if (previous.status !== "waiting" || active(previous).length < 2 || active(previous).some(player => !player.ready || !player.connected)) quizFailure("Il faut au moins deux joueurs connectés, tous prêts.");
  const room = structuredClone(previous); room.rules = normalizeQuizRules(settings.rules); room.rules.totalQuestions = room.options.totalQuestions; room.rules.rounds = room.options.rounds;
  const enabled = new Set(categories.filter(row => row.enabled).map(row => row.id));
  const parents = new Map(categories.map(row => [row.id, row.parentId]));
  room.reserve = questions.filter(question => question.status === "published" && enabled.has(question.categoryId) && room.options.formats.includes(question.format)).map(question => {
    const ancestors = []; for (let id = question.categoryId; id; id = parents.get(id)) ancestors.push(id);
    return { id: question.id, revision: question.revision, categoryId: question.categoryId, rootId: ancestors.at(-1), themeIds: ancestors.every(id => enabled.has(id)) ? room.options.themes.filter(id => ancestors.includes(id)) : [] };
  }).filter(row => row.themeIds.length);
  if (!room.reserve.length) quizFailure("Aucune question publiée ne correspond à ces réglages.");
  room.matchId = randomUUID(); room.status = "playing"; room.startedAt = now; room.roundIndex = 0; room.usedIds = []; room.completedQuestions = 0;
  room.roundSizes = distributeQuizQuestions(room.options.totalQuestions, room.options.rounds); room.history = []; room.summaries = [];
  beginRound(room, room.options.initialTheme, now, context); return room;
}
export function advanceQuizRoom(previous, now, context) {
  const room = structuredClone(previous);
  for (let step = 0; step < 1000 && room.status === "playing"; step++) {
    const cancelAt = room.offlineSince !== null ? room.offlineSince + room.rules.offlineGraceMs : Infinity;
    if (now >= cancelAt && (room.until === null || cancelAt <= room.until)) { finish(room, cancelAt, true); break; }
    if (room.phase === "question") {
      const oldPhase = room.session.phaseNumber;
      room.session = advanceQuizQuestionSession(room.session, Math.min(now, cancelAt)); collectResult(room); room.until = room.session.until;
      if (room.session.phase !== "complete") { if (oldPhase === room.session.phaseNumber) break; continue; }
      const at = room.session.startedAt + Math.max(...Object.values(room.session.effects).map(row => row.durationMs)) + room.rules.correctionMs;
      // Human validation may finish much later than the original answer deadline.
      const nextAt = Math.max(at, room.session.correctionAt ?? 0);
      room.questionIndex++;
      if (room.questionIndex < room.roundQuestions.length) beginQuestion(room, nextAt, context); else completeRound(room, nextAt);
      continue;
    }
    if (room.until === null || now < room.until) break;
    const at = room.until;
    if (room.phase === "draft") {
      for (const player of active(room)) if (!room.chosen.includes(player.id)) player.inventory = sampleQuiz(room.offers[player.id] ?? [], room.rules.inventorySize, context.random);
      beginQuestion(room, at, context);
    } else if (room.phase === "summary") nextRound(room, at, context);
    else if (room.phase === "theme") {
      const votes = Object.values(room.votes); const counts = room.options.themes.map(id => [id, votes.filter(value => value === id).length]);
      const max = Math.max(...counts.map(([, count]) => count));
      beginRound(room, sampleQuiz(counts.filter(([, count]) => count === max).map(([id]) => id), 1, context.random)[0], at, context);
    } else break;
  }
  return room;
}
export function quizRoomAction(previous, userId, input, now, context) {
  const room = advanceQuizRoom(previous, now, context), player = room.players.find(row => row.id === userId);
  if (!player || player.abandoned) quizFailure("Tu ne participes pas à cette partie.", 403);
  if (input.type === "ready" && room.status === "waiting") { player.ready = !player.ready; return room; }
  if (input.type === "draft" && room.phase === "draft") {
    const ids = input.cards, offers = room.offers[userId] ?? [], count = Math.min(room.rules.inventorySize, offers.length);
    if (room.chosen.includes(userId) || !Array.isArray(ids) || ids.length !== count || new Set(ids).size !== count || ids.some(id => !offers.includes(id))) quizFailure("Choix de cartes invalide.");
    player.inventory = [...ids]; room.chosen.push(userId); return room;
  }
  if (input.type === "theme" && room.phase === "theme") {
    if (!player.connected || room.options.themeChoice !== "vote" && room.themeChooser !== userId || !room.options.themes.includes(input.themeId)) quizFailure("Choix de thème non autorisé.", 403);
    room.votes[userId] = input.themeId;
    if (room.options.themeChoice !== "vote") beginRound(room, input.themeId, now, context);
    return room;
  }
  if (room.phase !== "question") quizFailure("Cette action n’est pas disponible maintenant.", 409);
  const command = { ...input, playerId: userId };
  if (input.type === "answer") room.session = submitQuizQuestionAnswer(room.session, command, now);
  else if (input.type === "power") room.session = confirmQuizQuestionPower(room.session, command, now);
  else if (input.type === "validate") room.session = validateQuizQuestionAnswer(room.session, command, now);
  else quizFailure("Action inconnue.");
  if (input.type === "validate") { room.validationLog ??= []; room.validationLog.push({ actorId: userId, subjectId: input.subjectId, correct: input.correct, questionId: room.session.question.id, at: now }); }
  if (room.session.phase === "correction") room.session.correctionAt = room.session.until;
  player.inventory = [...room.session.players.find(row => row.id === userId).inventory]; collectResult(room); room.until = room.session.until; return room;
}
export function quizRoomPresence(previous, id, connected, now) {
  const room = structuredClone(previous), player = room.players.find(row => row.id === id);
  if (!player || player.abandoned) return room;
  player.connected = connected;
  if (!connected && room.ownerId === id) room.ownerId = active(room).find(row => row.connected)?.id ?? room.ownerId;
  if (room.session && room.session.hostId !== room.ownerId && room.session.players.some(row => row.id === room.ownerId)) room.session = transferQuizQuestionHost(room.session, room.ownerId);
  room.offlineSince = active(room).some(row => row.connected) ? null : room.offlineSince ?? now;
  return room;
}
export function leaveQuizRoom(previous, id, now) {
  const room = quizRoomPresence(previous, id, false, now), player = room.players.find(row => row.id === id);
  if (!player) return room;
  if (room.status === "waiting") room.players = room.players.filter(row => row.id !== id);
  else if (room.status === "playing") {
    player.abandoned = true;
    if (room.session) { const local = room.session.players.find(row => row.id === id); if (local) local.abandoned = true; }
    if (active(room).length <= 1) finish(room, now, active(room).length === 0);
  }
  if (!active(room).some(row => row.id === room.ownerId)) room.ownerId = active(room).find(row => row.connected)?.id ?? active(room)[0]?.id ?? room.ownerId;
  if (!room.players.length) { room.status = "closed"; enter(room, "closed"); }
  return room;
}
export function joinQuizRoom(previous, user, now, context) {
  const room = advanceQuizRoom(previous, now, context), existing = room.players.find(player => player.id === user.id);
  if (existing?.abandoned) quizFailure("Tu as abandonné cette partie. Tu peux toujours l’observer.", 403);
  if (existing) return room;
  if (!["waiting", "playing"].includes(room.status) || room.players.length >= room.options.capacity) quizFailure("Ce salon ne peut plus accueillir de joueur.", 409);
  const player = createQuizPlayer(user);
  if (room.rules) player.inventory = sampleQuiz(quizPowers.filter(power => room.rules.powers[power.id].enabled).map(power => power.id), room.rules.inventorySize, context.random);
  room.players.push(player);
  if (room.phase === "draft") room.offers[player.id] = sampleQuiz(quizPowers.filter(power => room.rules.powers[power.id].enabled).map(power => power.id), room.rules.offeredCards, context.random);
  if (room.phase === "question" && ["preparation", "answer", "validation"].includes(room.session.phase)) room.session = joinQuizQuestionSession(room.session, player);
  return room;
}
export function quizRoomView(room, userId, now) {
  const me = room.players.find(row => row.id === userId);
  return { id: room.id, code: room.code, revision: room.revision, name: room.name, ownerId: room.ownerId, status: room.status, phase: room.phase, until: room.until, serverTime: now,
    options: room.options, round: (room.roundIndex ?? 0) + 1, themeId: room.themeId, completedQuestions: room.completedQuestions ?? 0,
    players: room.players.map(({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned }) => ({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned })),
    summaries: structuredClone(room.summaries), history: structuredClone(room.history), ranking: room.ranking?.map(({ id, pseudo, score, elapsedMs, roundWins, rank, winner }) => ({ id, pseudo, score, elapsedMs, roundWins, rank, winner })),
    ...(room.phase === "question" ? { session: quizQuestionSessionView(room.session, userId, now) } : {}),
    ...(room.phase === "theme" ? { themeChooser: room.themeChooser, votesCount: Object.keys(room.votes).length, myVote: room.votes[userId] } : {}),
    ...(me ? { me: { id: me.id, abandoned: me.abandoned, award: room.awards?.[userId], cards: room.phase === "draft" ? room.offers[userId] ?? [] : [], chosen: room.chosen?.includes(userId) ?? false, chooseCount: Math.min(room.rules?.inventorySize ?? 0, room.offers?.[userId]?.length ?? 0) } } : {}),
    ...(room.rules ? { powers: room.rules.powers } : {}) };
}
