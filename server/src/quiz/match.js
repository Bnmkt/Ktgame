import { quizPresentationTiming } from "../../../client/src/features/quiz/presentation-timing.js";
import { quizRepetitionPlan, requireQuizRepetition, compareQuizRepetition } from "./repetition.js";
import { quizPausePolicy, quizRequestPause, quizBeginPause, quizAdvancePause, quizResumePause } from "./pauses.js";
import { quizReturnToLobby } from "./comfort.js";
import { quizRemainingEstimate } from "../../../client/src/features/quiz/quiz-room-timing.js";
import { quizPlayerStatistics } from "../../../client/src/features/quiz/quiz-statistics.js";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { quizQcmAsFree } from "./questions.js";
import { normalizeQuizPresentation, enterQuizScene } from "./presentation.js";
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
function tableQuestionDraw(room, values, count, purpose, context) {
  // Persist the algorithm version with the match. In-flight legacy matches keep
  // their original draw. Hash ranking is independent of database ordering and
  // other random draws (powers, player joins), and needs no in-memory RNG state.
  if (room.questionDrawVersion !== 1) return sampleQuiz(values, count, context.random);
  const seed = ["quiz-table-questions-v1", room.code.trim().toUpperCase(), room.roundIndex, purpose];
  if (room.repetitionVersion === 1 && room.matchNumber > 1) seed.push(room.matchNumber);
  return values.map(value => {
    const id = typeof value === "string" ? value : value.id;
    return { value, id, rank: createHash("sha256").update(JSON.stringify([...seed, id])).digest("hex") };
  }).sort((a, b) => (room.repetitionVersion === 1 && purpose.startsWith("questions:") ? compareQuizRepetition(a.value, b.value) : 0) || (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, count).map(row => row.value);
}
export function createQuizPlayer(user) {
  return { id: user.id, pseudo: user.quizIdentity?.displayName || user.pseudo || "Joueur", avatar: user.quizIdentity?.avatar ?? null, guest: Boolean(user.guest), ready: false, connected: false, abandoned: false,
    icon: typeof user.cosmetics?.equipped?.icon === "string" ? user.cosmetics.equipped.icon.slice(0, 120) : null,
    title: user.quizIdentity?.title ?? "", nameplate: user.quizIdentity?.nameplate ?? null,
    score: 0, elapsedMs: 0, roundWins: 0, roundScore: 0, roundElapsedMs: 0, inventory: [], seriesActive: false, seriesLength: 0, silenced: false };
}
function roomConfiguration(user, input, settings, categories, questions, ambience) {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  const access = quizRoomAccess(input);
  const legacyClient = input.ambienceId === undefined;
  if(input.hostAdvance !== undefined && typeof input.hostAdvance !== "boolean") quizFailure("Mode de progression invalide.");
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
  snapshot.rules = normalizeQuizRules(Object.fromEntries(["validationMode", "autoStart", "autoStartSeconds", "repetitionMode"].filter(key => input[key] !== undefined).map(key => [key, input[key]])), snapshot.rules);
  requireQuizCoverage(quizQuestionReserve(questions, categories, snapshot.options), snapshot.rules.totalQuestions);
  return {
    name: name || `Salon de ${user.pseudo || "Joueur"}`,
    options: { ...snapshot.options, totalQuestions: snapshot.rules.totalQuestions, rounds: snapshot.rules.rounds, hostAdvance:input.hostAdvance === true, ...access },
    configuration: snapshot, legacyClient, resultReviewVersion: input.finalReview === true ? 1 : undefined
  };
}

export function createQuizRoom({ user, input, settings, categories, questions, ambience, now = Date.now() }) {
  const configuration = roomConfiguration(user, input, settings, categories, questions, ambience);
  return { id: randomUUID(), code: randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(), revision: 0,
    lobbyEpoch: randomUUID(), matchNumber: 1, roomUsedIds: [], autoStartAt: null, estimatePresentation: structuredClone(settings.presentation ?? { enabled: false }),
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
  return { ...room, ...next, lobbyEpoch: randomUUID(), autoStartAt: null, autoStartSuppressed: false, estimatePresentation: structuredClone(settings.presentation ?? { enabled: false }), players: room.players.map(player => ({ ...player, ready: false })) };
}
const enter = (room, phase, until = null) => { room.phase = phase; room.until = until; };
const active = room => room.players.filter(player => !player.abandoned);
function finish(room, at, cancelled = false, confirmed = false) {
  if (!cancelled && !confirmed && room.resultReviewVersion === 1 && room.history.length) {
    room.session = null; room.phaseStartedAt = at;
    room.adjustments ??= [];
    room.ranking = rankQuizPlayers(room.players, { victory: room.options.victory });
    enter(room, "adjustment", at + 120000);
    return;
  }
  if (room.pause?.startedAt != null) { room.pausedMs = (room.pausedMs ?? 0) + Math.max(0, at - room.pause.startedAt); room.pause = null; }
  room.activeDurationMs = room.startedAt == null ? null : Math.max(0, at - room.startedAt - (room.pausedMs ?? 0));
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
  const ref = room.roundQuestions[room.questionIndex], source = context.questionVersion(ref.id, ref.revision);
  if (!source) quizFailure("Une version de question est indisponible.", 503);
  const question = ref.asFree ? quizQcmAsFree(source) : source;
  const finale = room.options.finale && room.roundIndex === room.options.rounds - 1;
  let rules = room.rules;
  if (finale && !room.options.finalePowers) rules = { ...rules, powersEnabled: false };
  const doubled = room.doubleIndices.includes(room.questionIndex);
  room.session = createQuizQuestionSession({ question, players: room.players, hostId: room.ownerId, arbiterId: room.arbiterId, rules, now: at, presentation: room.presentation, multipliers: [doubled ? 2 : 1, finale ? room.options.finaleMultiplier : 1],
    showPromptDuringPreparation: Boolean(room.configuration && room.completedQuestions === 0),
    skipPreparation: Boolean(room.configuration && !room.players.some(player => !player.abandoned && player.inventory.some(id => quizPowerCompatible(id, question, rules)))) });
  room.session.hostAdvance=room.options.hostAdvance === true;
  enter(room, "question", room.session.until);
}
function beginRound(room, themeId, at, context) {
  const size = room.roundSizes[room.roundIndex];
  const used = new Set(room.usedIds);
  const remaining = room.reserve.filter(row => !used.has(row.id));
  const candidates = remaining.filter(row => row.themeIds.includes(themeId));
  room.roundQuestions = tableQuestionDraw(room, candidates, size, `questions:${themeId}`, context);
  // A preferred theme never causes a short round when the selected library has enough questions.
  if (room.configuration && room.roundQuestions.length < size) {
    room.roundQuestions.push(...tableQuestionDraw(room, remaining.filter(row => !row.themeIds.includes(themeId)), size - room.roundQuestions.length, "questions:fallback", context));
  }
  room.themeId = room.roundQuestions.every(row => row.themeIds.includes(themeId)) ? themeId : null;
  room.usedIds.push(...room.roundQuestions.map(row => row.id)); room.questionIndex = 0;
  for (const player of room.players) { player.roundScore = 0; player.roundElapsedMs = 0; player.roundAppearances = 0; }
  if (!room.roundQuestions.length) { room.summaries.push({ round: room.roundIndex + 1, themeId, skipped: true, players: [] }); return nextRound(room, at, context); }
  room.doubleIndices = room.options.doubleMethod === "random" ? [sampleQuiz(room.roundQuestions.map((_, i) => i), 1, context.random)[0]] : room.options.doubleMethod === "last" ? [room.roundQuestions.length - 1] : room.options.doubleMethod === "every" ? room.roundQuestions.map((_, i) => i).filter(i => (room.completedQuestions + i + 1) % room.options.doubleEvery === 0) : [];
  if (room.presentation?.roundIntroMs > 0) { enterQuizScene(room, "round-intro", at, room.presentation.roundIntroMs); return; }
  openRound(room, at, context);
}
function openRound(room, at, context) {
  const available = roundPowers(room);
  if (!available.length) {
    for (const player of room.players) player.inventory = [];
    beginQuestion(room, at, context);
    return;
  }
  room.offers = Object.fromEntries(active(room).map(player => [player.id, sampleQuiz(available, room.rules.offeredCards, context.random)]));
  room.chosen = [];
  room.phaseStartedAt = at;
  enter(room, "draft", at + room.rules.draftMs);
}
function nextRound(room, at, context) {
  room.session = null; room.roundIndex++;
  if (room.roundIndex >= room.options.rounds || room.reserve.every(row => room.usedIds.includes(row.id))) return finish(room, at);
  if (room.options.themeChoice === "random") return beginRound(room, tableQuestionDraw(room, room.options.themes, 1, "theme", context)[0], at, context);
  room.votes = {};
  const previous = room.summaries.at(-1)?.players ?? [];
  const sorted = [...previous].filter(row => active(room).some(player => player.id === row.id)).sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs);
  room.themeChooser = room.options.themeChoice === "first" ? sorted[0]?.id : room.options.themeChoice === "last" ? sorted.at(-1)?.id : null;
  room.phaseStartedAt = at;
  enter(room, "theme", at + room.rules.themeSelectionMs);
}
function collectResult(room) {
  const session = room.session;
  if (!session?.results || room.history.some(row => row.sessionId === session.id)) return;
  room.history.push({ dataVersion: 1, sessionId: session.id, round: room.roundIndex + 1,
    question: structuredClone(session.question), startedAt: session.startedAt, correctedAt: session.correctedAt ?? session.phaseStartedAt,
    normalDurationMs: session.normalDurationMs, collectiveDeadline: session.collectiveDeadline,
    rankingBefore: rankQuizPlayers(room.players, { victory: room.options.victory }).map(({ id, rank, score }) => ({ id, rank, score })),
    powers: structuredClone(session.plays), effects: structuredClone(session.effects),
    results: session.results.map(result => ({ ...structuredClone(result),
      telemetry: structuredClone(session.answers[result.playerId].telemetry ?? null),
      availablePowers: structuredClone(session.players.find(p => p.id === result.playerId)?.availablePowers ?? null),
      connectionInterrupted: session.players.find(p => p.id === result.playerId)?.connectionInterrupted ?? null,
      availableMs: session.effects[result.playerId].durationMs,
      disconnected: room.players.find(player => player.id === result.playerId)?.connected === false,
    })) });
  room.completedQuestions++;
  for (const result of session.results) {
    const player = room.players.find(row => row.id === result.playerId);
    if (!player || player.abandoned || result.participated === false) continue;
    player.score = result.total; player.elapsedMs += result.elapsedMs; player.roundScore += result.delta; player.roundElapsedMs += result.elapsedMs; player.roundAppearances = (player.roundAppearances ?? 0) + 1;
    player.seriesActive = result.seriesActive; player.seriesLength = result.seriesLength; player.silenced = result.silenceNext;
    player.inventory = [...session.players.find(row => row.id === player.id).inventory];
  }
  for (const result of room.history.at(-1).results) for (const [index, entry] of (result.ledger ?? []).entries()) Object.assign(entry, { id: `${session.id}:${result.playerId}:${index}`, playerId: result.playerId, at: session.correctedAt ?? session.phaseStartedAt, questionId: session.question.id });
  for (const player of room.players) player.statisticalStreak = quizPlayerStatistics(room.history, player.id).currentStreak;
  room.history.at(-1).rankingAfter = rankQuizPlayers(room.players, { victory: room.options.victory }).map(({ id, rank, score }) => ({ id, rank, score }));
}
function completeRound(room, at) {
  const rows = active(room).filter(player => player.roundAppearances > 0).map(player => ({ id: player.id, pseudo: player.pseudo, score: player.roundScore, elapsedMs: player.roundElapsedMs }));
  const winners = quizRoundWinners(rows);
  for (const player of room.players) if (winners.includes(player.id)) player.roundWins++;
  room.summaries.push({ round: room.roundIndex + 1, themeId: room.themeId, players: rows, winners });
  room.phaseStartedAt = at;
  enter(room, "summary", room.options.hostAdvance ? null : at + (room.presentation?.roundResultsMs ?? room.rules.preparationMs));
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
  const plan = quizRepetitionPlan(room.reserve, { mode: room.rules.repetitionMode, encounters: context.encounters?.(active(room).map(row => row.id)) ?? [], roomUsedIds: room.roomUsedIds ?? [], playerCount: active(room).length, needed: room.options.totalQuestions, at: now });
  requireQuizRepetition(plan); room.reserve = plan.pool; room.repetitionSummary = plan.summary; room.repetitionVersion = 1;
  room.pausePolicy = quizPausePolicy(settings.rules); room.pause = null; room.pauseCount = 0; room.pausedMs = 0; room.pauseHistory = [];
  room.autoStartAt = null; room.autoStartSuppressed = false;
  room.matchId = randomUUID(); room.status = "playing"; room.startedAt = now; room.roundIndex = 0; room.usedIds = []; room.completedQuestions = 0;
  room.questionDrawVersion = 1;
  room.arbiterOrder = room.rules.validationMode === "players" ? sampleQuiz(active(room).map(player => player.id), active(room).length, context.random) : [];
  room.arbiterId = room.rules.validationMode === "players" ? room.arbiterOrder.find(id => id !== room.ownerId) ?? null : null;
  if (settings.presentation?.enabled) room.presentation = quizPresentationTiming(normalizeQuizPresentation({ ...settings.presentation, preset: room.configuration?.scenePreset && room.configuration.scenePreset !== "inherit" ? room.configuration.scenePreset : settings.presentation.preset }));
  room.roundSizes = distributeQuizQuestions(room.options.totalQuestions, room.options.rounds); room.history = []; room.summaries = [];
  const initialTheme = room.options.initialTheme === "random"
    ? tableQuestionDraw(room, room.options.themes.filter(id => room.reserve.some(row => row.themeIds.includes(id))), 1, "initial-theme", context)[0]
    : room.options.initialTheme;
  if (room.presentation?.introMs > 0) { room.pendingTheme = initialTheme; enterQuizScene(room, "intro", now, room.presentation.introMs); }
  else beginRound(room, initialTheme, now, context);
  return room;
}
export function advanceQuizRoom(previous, now, context) {
  const room = structuredClone(previous);
  for (let step = 0; step < 1000 && room.status === "playing"; step++) {
    if (quizAdvancePause(room, now)) break;
    if (room.phase === "adjustment") {
      if (now >= room.until) finish(room, room.until, false, true);
      break;
    }
    const cancelAt = room.offlineSince !== null ? room.offlineSince + room.rules.offlineGraceMs : Infinity;
    if (now >= cancelAt && (room.until === null || cancelAt <= room.until)) { finish(room, cancelAt, true); break; }
    if (room.phase === "question") {
      const oldPhase = room.session.phaseNumber;
      room.session = advanceQuizQuestionSession(room.session, Math.min(now, cancelAt)); collectResult(room); room.until = room.session.until;
      if (room.session.phase !== "complete") { if (oldPhase === room.session.phaseNumber) break; continue; }
      const at = room.session.startedAt + Math.max(...Object.values(room.session.effects).map(row => row.durationMs)) + room.rules.correctionMs;
      // Human validation may finish much later than the original answer deadline.
      const nextAt = room.session.completedAt ?? Math.max(at, room.session.correctionAt ?? 0);
      if (quizBeginPause(room, nextAt)) break;
      room.questionIndex++;
      if (room.questionIndex < room.roundQuestions.length) beginQuestion(room, nextAt, context); else completeRound(room, nextAt);
      continue;
    }
    if (room.until === null || now < room.until) break;
    const at = room.until;
    if (room.phase === "intro") { beginRound(room, room.pendingTheme, at, context); delete room.pendingTheme; }
    else if (room.phase === "round-intro") openRound(room, at, context);
    else if (room.phase === "draft") {
      finishDraft(room, at, context);
    } else if (room.phase === "summary") nextRound(room, at, context);
    else if (room.phase === "theme") {
      const votes = Object.values(room.votes); const counts = room.options.themes.map(id => [id, votes.filter(value => value === id).length]);
      const max = Math.max(...counts.map(([, count]) => count));
      beginRound(room, tableQuestionDraw(room, counts.filter(([, count]) => count === max).map(([id]) => id), 1, "theme-tie", context)[0], at, context);
    } else break;
  }
  return room;
}
export function quizRoomAction(previous, userId, input, now, context) {
  const room = advanceQuizRoom(previous, now, context), player = room.players.find(row => row.id === userId);
  if (!player || player.abandoned) quizFailure("Tu ne participes pas à cette partie.", 403);
  if (input.lobbyEpoch !== undefined && input.lobbyEpoch !== room.lobbyEpoch || input.matchId !== undefined && input.matchId !== (room.matchId ?? null)) quizFailure("Cette action appartient à une autre partie.", 409);
  if (input.type === "reactions-toggle") {
    if (userId !== room.ownerId || typeof input.enabled !== "boolean") quizFailure("Réglage des réactions non autorisé.", 403);
    room.reactionsEnabled = input.enabled; return room;
  }
  if (input.type === "pause") return quizRequestPause(room, userId, input, now);
  if (input.type === "resume") return quizResumePause(room, userId, now);
  if (room.pause?.startedAt != null) quizFailure("La partie est en pause.", 409);
  if(input.type === "next") {
    if(userId !== room.ownerId) quizFailure("Seul l’hôte peut lancer la suite.",403);
    if(room.status !== "playing" || !room.options.hostAdvance) quizFailure("La suite n’est pas disponible.",409);
    if(room.phase === "summary") {
      if(input.round !== room.roundIndex+1 || input.phase !== "summary") quizFailure("Cette manche est déjà terminée.",409);
      nextRound(room,now,context);return room;
    }
    if(room.phase !== "question" || room.session?.phase !== "correction" || input.sessionId !== room.session.id || input.phaseNumber !== room.session.phaseNumber) quizFailure("Cette correction est terminée ou indisponible.",409);
    room.session.completedAt=now;room.session.phase="complete";room.session.phaseNumber++;room.session.until=null;
    return advanceQuizRoom(room,now,context);
  }
  if (["return-lobby", "replay"].includes(input.type)) {
    const next = quizReturnToLobby(room, userId, now, row => createQuizPlayer({ ...row, quizIdentity: { displayName: row.pseudo, avatar: row.avatar, nameplate: row.nameplate, title: row.title }, cosmetics: { equipped: { icon: row.icon } } }));
    if (input.type === "replay") next.players.find(row => row.id === userId).ready = true;
    return next;
  }
  if (input.type === "cancel-start") {
    if (room.ownerId !== userId || room.status !== "waiting") quizFailure("Annulation du lancement non autorisée.", 403);
    room.autoStartAt = null; room.autoStartSuppressed = true; return room;
  }
  if (["adjust-score", "finalize-results"].includes(input.type)) {
    if (room.status !== "playing" || room.phase !== "adjustment") quizFailure("Les ajustements sont terminés ou indisponibles.", 409);
    if (room.ownerId !== userId) quizFailure("Seul l’hôte peut ajuster et confirmer les résultats.", 403);
    if (input.adjustmentVersion !== room.adjustments.length) quizFailure("Le classement a changé. Vérifie les points avant de confirmer.", 409);
    if (input.type === "finalize-results") { finish(room, now, false, true); return room; }
    const target = active(room).find(row => row.id === input.subjectId);
    if (!target || !Number.isSafeInteger(input.delta) || input.delta === 0 || Math.abs(input.delta) > 1000000 || input.reason != null && (typeof input.reason !== "string" || input.reason.length > 200)) quizFailure("Joueur ou points d’ajustement invalides.");
    if (room.adjustments.length >= 100) quizFailure("La limite de 100 ajustements est atteinte.");
    const before = target.score, after = room.rules.allowNegative ? before + input.delta : Math.max(0, before + input.delta);
    if (!Number.isSafeInteger(after) || after === before) quizFailure("Cet ajustement ne modifie pas le score.");
    const delta = after - before;
    if (room.options.victory === "rounds") {
      const summary = room.summaries.find(row => row.round === input.round && row.players.some(p => p.id === target.id));
      if (!summary) quizFailure("Choisis une manche disputée par ce joueur.");
      summary.players.find(row => row.id === target.id).score += delta;
      summary.winners = quizRoundWinners(summary.players.filter(row => active(room).some(p => p.id === row.id)));
      for (const row of room.players) row.roundWins = room.summaries.filter(round => round.winners?.includes(row.id)).length;
    }
    target.score = after;
    room.adjustments.push({ id: input.requestId, actorId: userId, subjectId: target.id, delta, before, after, reason: input.reason?.trim() || "Ajustement de l’hôte", at: now, ...(room.options.victory === "rounds" ? { round: input.round } : {}) });
    room.ranking = rankQuizPlayers(room.players, { victory: room.options.victory });
    return room;
  }
  if (input.type === "ready" && room.status === "waiting") { player.ready = !player.ready; room.autoStartAt = null; room.autoStartSuppressed = false; return room; }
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
  if (player.connected !== connected && room.status === "waiting") room.autoStartAt = null;
  player.connected = connected;
  if (!connected && room.session && ['preparation', 'question-intro', 'answer'].includes(room.session.phase)) {
    const participant = room.session.players.find(row => row.id === id); if (participant) participant.connectionInterrupted = true;
  }
  if (!connected && room.ownerId === id) room.ownerId = active(room).find(row => row.connected)?.id ?? room.ownerId;
  if (room.rules?.validationMode === "players") room.arbiterId = room.arbiterOrder?.find(candidate => candidate !== room.ownerId && active(room).some(row => row.id === candidate)) ?? null;
  if (room.session) room.session.arbiterId = room.arbiterId;
  if (room.session && room.session.hostId !== room.ownerId && room.session.players.some(row => row.id === room.ownerId)) room.session = transferQuizQuestionHost(room.session, room.ownerId);
  room.offlineSince = active(room).some(row => row.connected) ? null : room.offlineSince ?? now;
  return room;
}
export function leaveQuizRoom(previous, id, now, context) {
  const room = quizRoomPresence(previous, id, false, now), player = room.players.find(row => row.id === id);
  if (!player) return room;
  if (["waiting", "finished", "cancelled"].includes(room.status)) { room.players = room.players.filter(row => row.id !== id); room.autoStartAt = null; room.autoStartSuppressed = true; }
  else if (room.status === "playing" && room.phase !== "adjustment") {
    player.abandoned = true;
    if (room.session) { const local = room.session.players.find(row => row.id === id); if (local) local.abandoned = true; }
    if (active(room).length <= 1) finish(room, now, active(room).length === 0);
  }
  if (!active(room).some(row => row.id === room.ownerId)) room.ownerId = active(room).find(row => row.connected)?.id ?? active(room)[0]?.id ?? room.ownerId;
  if (room.rules?.validationMode === "players") room.arbiterId = room.arbiterOrder?.find(candidate => candidate !== room.ownerId && active(room).some(row => row.id === candidate)) ?? null;
  if (room.session) room.session.arbiterId = room.arbiterId;
  if (room.pause?.startedAt == null && room.phase === "draft" && active(room).every(row => room.chosen.includes(row.id)) && context) finishDraft(room, now, context);
  if (!room.players.length) { room.status = "closed"; enter(room, "closed"); }
  return room;
}
export function joinQuizRoom(previous, user, now, context) {
  const room = advanceQuizRoom(previous, now, context), existing = room.players.find(player => player.id === user.id);
  if (existing?.abandoned) quizFailure("Tu as abandonné cette partie. Tu peux toujours l’observer.", 403);
  if (existing) return room;
  if (room.phase === "adjustment" || !["waiting", "playing"].includes(room.status) || room.players.length >= room.options.capacity) quizFailure("Ce salon ne peut plus accueillir de joueur.", 409);
  const player = createQuizPlayer(user);
  if (room.rules) player.inventory = sampleQuiz(roundPowers(room), room.rules.inventorySize, context.random);
  room.players.push(player); room.autoStartAt = null;
  if (room.phase === "draft") room.offers[player.id] = sampleQuiz(roundPowers(room), room.rules.offeredCards, context.random);
  if (room.phase === "question" && ["preparation", "question-intro", "answer", "validation", "locked"].includes(room.session.phase)) room.session = joinQuizQuestionSession(room.session, player);
  return room;
}
export function quizRoomView(room, userId, now) {
  const me = room.players.find(row => row.id === userId);
  return { id: room.id, code: room.code, matchId: room.matchId ?? null, lastMatchId: room.lastMatchId ?? null, lobbyEpoch: room.lobbyEpoch,
    autoStartAt: room.autoStartAt ?? null, autoStartId: room.autoStartId ?? null, startIssue: room.startIssue ?? "",
    repetitionSummary: room.repetitionSummary ?? null,
    reactionsEnabled: room.reactionsEnabled ?? room.rules?.reactionsEnabled ?? room.configuration?.rules?.reactionsEnabled ?? true, reactionCooldownMs: room.rules?.reactionCooldownMs ?? room.configuration?.rules?.reactionCooldownMs ?? 3000,
    estimate: quizRemainingEstimate(room, now), pause: room.pause ?? null, pausePolicy: room.pausePolicy ?? quizPausePolicy(room.configuration?.rules), pauseCount: room.pauseCount ?? 0,
    revision: room.revision, name: room.name, ownerId: room.ownerId, status: room.status, phase: room.phase, until: room.until, serverTime: now,
    options: room.options,
    validationMode: room.rules?.validationMode ?? room.configuration?.rules?.validationMode ?? "host",
    arbiterId: room.arbiterId ?? null,
    adjustments: structuredClone(room.adjustments ?? []),
    presentation: room.presentation, phaseStartedAt: room.phaseStartedAt, startedAt: room.startedAt, finishedAt: room.finishedAt,
    questionInRound: (room.questionIndex ?? 0) + 1, questionsInRound: room.roundSizes?.[room.roundIndex],
    ambience: room.configuration ? { id: room.configuration.id, name: room.configuration.name, type: room.configuration.type } : null,
    ...(room.status === "waiting" && userId === room.ownerId && room.configuration ? { configuration: room.configuration } : {}),
    round: Math.min((room.roundIndex ?? 0) + 1, room.options.rounds), themeId: room.themeId, completedQuestions: room.completedQuestions ?? 0,
    players: room.players.map(({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned, icon, title, avatar, nameplate }) => ({ id, pseudo, guest, score, elapsedMs, roundWins, ready, connected, abandoned, icon, title, avatar, nameplate,
      streak: room.players.find(player => player.id === id)?.statisticalStreak ?? 0,
      ...(room.phase === "draft" ? { selectionReady: room.chosen.includes(id) } : {})
    })),
    summaries: structuredClone(room.summaries), history: room.history.map(record => ({ ...structuredClone(record), results: record.results.map(({availablePowers, ...result}) => structuredClone(result)) })), distinctions: room.status === "finished" ? structuredClone(room.distinctions ?? {}) : {}, ranking: room.ranking?.map(({ id, pseudo, score, elapsedMs, roundWins, rank, winner }) => ({ id, pseudo, score, elapsedMs, roundWins, rank, winner, avatar: room.players.find(player => player.id === id)?.avatar ?? null })),
    ...(room.phase === "question" ? { session: quizQuestionSessionView(room.session, userId, room.pause?.startedAt ?? now) } : {}),
    ...(room.phase === "theme" ? { themeChooser: room.themeChooser, votesCount: Object.keys(room.votes).length, myVote: room.votes[userId] } : {}),
    ...(me ? { me: { id: me.id, abandoned: me.abandoned, award: room.awards?.[userId], cards: room.phase === "draft" ? room.offers[userId] ?? [] : [], chosen: room.chosen?.includes(userId) ?? false, chooseCount: Math.min(room.rules?.inventorySize ?? 0, room.offers?.[userId]?.length ?? 0) } } : {}),
    ...(room.rules ? { powers: room.rules.powers, powersEnabled: room.rules.powersEnabled !== false } : {}) };
}
