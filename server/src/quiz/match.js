import { randomInt, randomUUID } from "node:crypto";
import { quizPowers } from "../../../client/src/features/quiz/catalog.js";
import { normalizeQuizRules, distributeQuizQuestions, quizPowerCompatible } from "./settings.js";
import { rankQuizPlayers, quizRoundWinners } from "./scoring.js";
import { createQuizQuestionSession, advanceQuizQuestionSession, confirmQuizQuestionPower, submitQuizQuestionAnswer, validateQuizQuestionAnswer, transferQuizQuestionHost, quizQuestionSessionView, joinQuizQuestionSession } from "./question-session.js";

import { activeQuizCategories, normalizeQuizAmbience, quizFailure, quizQuestionReserve, quizRoomAccess, requireQuizCoverage } from "./ambiences.js";
export { quizFailure } from "./ambiences.js";

export function sampleQuiz(values, count, random = randomInt) {
  const rows = [...values];
  for (let i = rows.length - 1; i > 0; i--) { const j = random(i + 1); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows.slice(0, count);
}
export function createQuizPlayer(user) {
  return { id: user.id, pseudo: user.pseudo || "Joueur", guest: Boolean(user.guest), ready: false, connected: false, abandoned: false,
    score: 0, elapsedMs: 0, roundWins: 0, roundScore: 0, roundElapsedMs: 0, inventory: [], seriesActive: false, seriesLength: 0, silenced: false };
}
function roomConfiguration(user, input, settings, categories, questions, ambience) {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const access = quizRoomAccess(input);
  const legacyClient = input.ambienceId === undefined;
  let snapshot;
  if (input.ambienceId === "custom") {
    snapshot = normalizeQuizAmbience(input.configuration, settings.rules, categories, { custom: true });
  } else if (legacyClient) {
    snapshot = normalizeQuizAmbience({
      rules: { totalQuestions: input.totalQuestions ?? settings.rules.totalQuestions, rounds: input.rounds ?? settings.rules.rounds },
      options: { ...input, themes: input.themes ?? [...activeQuizCategories(categories)] }
    }, settings.rules, categories, { custom: true });
  } else {
    if (!ambience?.enabled) quizFailure("Cette ambiance n’est plus disponible.", 409);
    snapshot = structuredClone(ambience);
  }
  requireQuizCoverage(quizQuestionReserve(questions, categories, snapshot.options), snapshot.rules.totalQuestions);
  return {
    name: name || `Salon de ${user.pseudo || "Joueur"}`,
    options: { ...snapshot.options, totalQuestions: snapshot.rules.totalQuestions, rounds: snapshot.rules.rounds, ...access },
    configuration: snapshot, legacyClient
  };
}

export function createQuizRoom({ user, input, settings, categories, questions, ambience, now = Date.now() }) {
  const configuration = roomConfiguration(user, input, settings, categories, questions, ambience);
  return { id: randomUUID(), code: randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(), revision: 0,
    ...configuration, ownerId: user.id, createdAt: now, status: "waiting", phase: "waiting", until: null,
    players: [createQuizPlayer(user)], history: [], summaries: [], receipts: {}, offlineSince: now };
}

export function configureQuizRoom(room, { user, input, settings, categories, questions, ambience }) {
  if (room.status !== "waiting") quizFailure("La partie a déjà commencé.", 409);
  if (room.ownerId !== user.id) quizFailure("Seul l’hôte peut modifier le salon.", 403);
  let previousAmbience = ambience;
  if (!previousAmbience && room.configuration?.id === input.ambienceId && input.ambienceId !== "custom") {
    previousAmbience = { ...room.configuration, enabled: true };
  }
  const next = roomConfiguration(user, input, settings, categories, questions, previousAmbience);
  if (next.options.capacity < room.players.length) quizFailure("Il y a déjà trop de joueurs pour cette capacité.", 409);
  return { ...room, ...next, players: room.players.map(player => ({ ...player, ready: false })) };
}
const enter = (room, phase, until = null) => { room.phase = phase; room.until = until; };
const active = room => room.players.filter(player => !player.abandoned);
function finish(room, at, cancelled = false) {
  room.status = cancelled ? "cancelled" : "finished"; enter(room, room.status); room.finishedAt = at;
  room.ranking = cancelled ? [] : rankQuizPlayers(room.players, { victory: room.options.victory });
}
function roundPowers(room, questions = room.roundQuestions ?? []) {
  if (room.rules.powersEnabled === false || (room.options.finale && room.roundIndex === room.options.rounds - 1 && !room.options.finalePowers)) return [];
  return quizPowers.filter(power => questions.some(question => question.format ? quizPowerCompatible(power.id, question, room.rules) : room.options.formats.some(format => room.rules.powers[power.id].enabled && room.rules.powers[power.id].formats.includes(format)))).map(power => power.id);
}
function finishDraft(room, at, context) {
  for (const player of active(room)) {
    if (!room.chosen.includes(player.id)) player.inventory = sampleQuiz(room.offers[player.id] ?? [], room.rules.inventorySize, context.random);
  }
  beginQuestion(room, at, context);
}
function beginQuestion(room, at, context) {
  const ref = room.roundQuestions[room.questionIndex], question = context.questionVersion(ref.id, ref.revision);
  if (!question) quizFailure("Une version de question est indisponible.", 503);
  const finale = room.options.finale && room.roundIndex === room.options.rounds - 1;
  let rules = room.rules;
  if (finale && !room.options.finalePowers) rules = { ...rules, powersEnabled: false };
  const doubled = room.doubleIndices.includes(room.questionIndex);
  room.session = createQuizQuestionSession({ question, players: room.players, hostId: room.ownerId, rules, now: at, multipliers: [doubled ? 2 : 1, finale ? room.options.finaleMultiplier : 1],
    showPromptDuringPreparation: Boolean(room.configuration && room.completedQuestions === 0),
    skipPreparation: Boolean(room.configuration && !room.players.some(player => !player.abandoned && player.inventory.some(id => quizPowerCompatible(id, question, rules)))) });
  enter(room, "question", room.session.until);
}
function beginRound(room, themeId, at, context) {
  const size = room.roundSizes[room.roundIndex];
  const remaining = room.reserve.filter(row => !room.usedIds.includes(row.id));
  const candidates = remaining.filter(row => row.themeIds.includes(themeId));
  room.roundQuestions = sampleQuiz(candidates, size, context.random);
  // A preferred theme never causes a short round when the selected library has enough questions.
  if (room.configuration && room.roundQuestions.length < size) {
    room.roundQuestions.push(...sampleQuiz(remaining.filter(row => !row.themeIds.includes(themeId)), size - room.roundQuestions.length, context.random));
  }
  room.themeId = room.roundQuestions.every(row => row.themeIds.includes(themeId)) ? themeId : null;
  room.usedIds.push(...room.roundQuestions.map(row => row.id)); room.questionIndex = 0;
  for (const player of room.players) { player.roundScore = 0; player.roundElapsedMs = 0; player.roundAppearances = 0; }
  if (!room.roundQuestions.length) { room.summaries.push({ round: room.roundIndex + 1, themeId, skipped: true, players: [] }); return nextRound(room, at, context); }
  room.doubleIndices = room.options.doubleMethod === "random" ? [sampleQuiz(room.roundQuestions.map((_, i) => i), 1, context.random)[0]] : room.options.doubleMethod === "last" ? [room.roundQuestions.length - 1] : room.options.doubleMethod === "every" ? room.roundQuestions.map((_, i) => i).filter(i => (room.completedQuestions + i + 1) % room.options.doubleEvery === 0) : [];
  const available = roundPowers(room);
  if (!available.length) {
    for (const player of room.players) player.inventory = [];
    beginQuestion(room, at, context);
    return;
  }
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
  const room = structuredClone(previous);
  room.rules = normalizeQuizRules(room.configuration?.rules ?? settings.rules);
  room.rules.totalQuestions = room.options.totalQuestions;
  room.rules.rounds = room.options.rounds;
  room.reserve = quizQuestionReserve(questions, categories, room.options, Boolean(room.configuration));
  if (room.configuration) requireQuizCoverage(room.reserve, room.rules.totalQuestions);
  else if (!room.reserve.length) quizFailure("Aucune question publiée ne correspond à ces réglages.");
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
      finishDraft(room, at, context);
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
    if (room.configuration && !room.legacyClient && input.round !== room.roundIndex + 1) quizFailure("La sélection de cette manche est terminée.", 409);
    const ids = input.cards, offers = room.offers[userId] ?? [], count = Math.min(room.rules.inventorySize, offers.length);
    if (room.chosen.includes(userId) || !Array.isArray(ids) || ids.length !== count || new Set(ids).size !== count || ids.some(id => !offers.includes(id))) quizFailure("Choix de cartes invalide.");
    player.inventory = [...ids]; room.chosen.push(userId);
    if (active(room).every(row => room.chosen.includes(row.id))) finishDraft(room, now, context);
    return room;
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
export function leaveQuizRoom(previous, id, now, context) {
  const room = quizRoomPresence(previous, id, false, now), player = room.players.find(row => row.id === id);
  if (!player) return room;
  if (room.status === "waiting") room.players = room.players.filter(row => row.id !== id);
  else if (room.status === "playing") {
    player.abandoned = true;
    if (room.session) { const local = room.session.players.find(row => row.id === id); if (local) local.abandoned = true; }
    if (active(room).length <= 1) finish(room, now, active(room).length === 0);
  }
  if (!active(room).some(row => row.id === room.ownerId)) room.ownerId = active(room).find(row => row.connected)?.id ?? active(room)[0]?.id ?? room.ownerId;
  if (room.phase === "draft" && active(room).every(row => room.chosen.includes(row.id)) && context) finishDraft(room, now, context);
  if (!room.players.length) { room.status = "closed"; enter(room, "closed"); }
  return room;
}
export function joinQuizRoom(previous, user, now, context) {
  const room = advanceQuizRoom(previous, now, context), existing = room.players.find(player => player.id === user.id);
  if (existing?.abandoned) quizFailure("Tu as abandonné cette partie. Tu peux toujours l’observer.", 403);
  if (existing) return room;
  if (!["waiting", "playing"].includes(room.status) || room.players.length >= room.options.capacity) quizFailure("Ce salon ne peut plus accueillir de joueur.", 409);
  const player = createQuizPlayer(user);
  if (room.rules) player.inventory = sampleQuiz(roundPowers(room), room.rules.inventorySize, context.random);
  room.players.push(player);
  if (room.phase === "draft") room.offers[player.id] = sampleQuiz(roundPowers(room), room.rules.offeredCards, context.random);
  if (room.phase === "question" && ["preparation", "answer", "validation"].includes(room.session.phase)) room.session = joinQuizQuestionSession(room.session, player);
  return room;
}
export function quizRoomView(room, userId, now) {
  const me = room.players.find(row => row.id === userId);
  return { id: room.id, code: room.code, revision: room.revision, name: room.name, ownerId: room.ownerId, status: room.status, phase: room.phase, until: room.until, serverTime: now,
    options: room.options,
    ambience: room.configuration ? { id: room.configuration.id, name: room.configuration.name, type: room.configuration.type } : null,
    ...(room.status === "waiting" && userId === room.ownerId && room.configuration ? { configuration: room.configuration } : {}),
    round: (room.roundIndex ?? 0) + 1, themeId: room.themeId, completedQuestions: room.completedQuestions ?? 0,
    players: room.players.map(({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned }) => ({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned,
      ...(room.phase === "draft" ? { selectionReady: room.chosen.includes(id) } : {})
    })),
    summaries: structuredClone(room.summaries), history: structuredClone(room.history), ranking: room.ranking?.map(({ id, pseudo, score, elapsedMs, roundWins, rank, winner }) => ({ id, pseudo, score, elapsedMs, roundWins, rank, winner })),
    ...(room.phase === "question" ? { session: quizQuestionSessionView(room.session, userId, now) } : {}),
    ...(room.phase === "theme" ? { themeChooser: room.themeChooser, votesCount: Object.keys(room.votes).length, myVote: room.votes[userId] } : {}),
    ...(me ? { me: { id: me.id, abandoned: me.abandoned, award: room.awards?.[userId], cards: room.phase === "draft" ? room.offers[userId] ?? [] : [], chosen: room.chosen?.includes(userId) ?? false, chooseCount: Math.min(room.rules?.inventorySize ?? 0, room.offers?.[userId]?.length ?? 0) } } : {}),
    ...(room.rules ? { powers: room.rules.powers } : {}) };
}
