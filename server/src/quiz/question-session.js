import { recordQuizAnswerTelemetry } from "./events.js";
import { hasQuizRecognition } from "../../../client/src/features/quiz/quiz-location.js";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { quizAnswerKind } from "../../../client/src/features/quiz/catalog.js";
import { normalizeQuizRules, quizPowerCompatible } from "./settings.js";
import { normalizeQuizAnswer, quizAnswerAccuracy, sameQuizAnswer } from "./formats.js";
import { normalizeQuizQuestion, publicQuizQuestion } from "./questions.js";
import { confirmQuizPower, resolveQuizPowers, scoreQuizPowerQuestion } from "./powers.js";
import { quizAnswerKey } from "../../../client/src/features/quiz/question-validation.js";

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const timestamp = now => { if (!Number.isSafeInteger(now) || now < 0) fail("Horodatage serveur invalide."); return now; };
const participant = (session, id) => session.players.find(player => player.id === id);
const reveal = session => ["validation", "correction", "complete"].includes(session.phase);
const stamp = (session, phase, until) => { session.phase = phase; session.phaseNumber++; session.until = until; };

export function createQuizQuestionSession({ question, players, hostId, arbiterId = null, rules, now, multipliers = [], showPromptDuringPreparation = false, skipPreparation = false, presentation }) {
  timestamp(now);
  if (players.length < 2 || players.length > 16 || new Set(players.map(player => player.id)).size !== players.length || !players.some(player => player.id === hostId)) fail("Participants invalides.");
  if (question.status !== "published") fail("Cette question n’est pas publiée.");
  const config = normalizeQuizRules(rules);
  const session = {
    id: randomUUID(), seed: randomBytes(24).toString("hex"), question: normalizeQuizQuestion(question, question, question.authorId, { historical: true }), rules: config,
    hostId, arbiterId, phase: "preparation", phaseNumber: 1, until: now + (skipPreparation ? 0 : config.preparationMs), createdAt: now, showPromptDuringPreparation,
    normalDurationMs: config.durations[question.format], startedAt: null, collectiveDeadline: null,
    presentation: presentation ? { questionIntroMs: presentation.questionIntroMs, suspenseMs: presentation.suspenseMs } : null, phaseStartedAt: now,
    players: players.map(player => ({ id: player.id, pseudo: player.pseudo, score: player.score ?? 0,
      connectionInterrupted: player.connected === false, availablePowers: (player.inventory ?? []).filter(id => quizPowerCompatible(id, question, config)), eligible: !player.abandoned, inventory: [...(player.inventory ?? [])], silenced: Boolean(player.silenced), abandoned: Boolean(player.abandoned),
      seriesActive: Boolean(player.seriesActive), seriesLength: player.seriesLength ?? 0 })),
    plays: [], answers: Object.fromEntries(players.map(player => [player.id, { value: null, sequence: 0, effectiveAt: null }])),
    verdicts: Object.fromEntries(players.map(player => [player.id, null])), effects: null, results: null, multipliers: [...multipliers]
  };
  return skipPreparation ? advance(session, now) : session;
}

function correct(session, at) {
  const players = session.players.map(player => {
    const record = session.answers[player.id];
    const accuracy = quizAnswerAccuracy(session.question, record.value, session.verdicts[player.id] ?? undefined);
    if (accuracy === null) throw new Error("Validation humaine incomplète.");
    return { ...player, accuracy, elapsedMs: player.joinedAfterLock ? 0 : record.value === null ? session.collectiveDeadline - session.startedAt : record.effectiveAt - session.startedAt };
  });
  const scores = scoreQuizPowerQuestion({ question: session.question, players, effects: session.effects, rules: session.rules, normalDurationMs: session.normalDurationMs, multipliers: session.multipliers });
  session.results = players.map(player => ({ ...scores.find(row => row.playerId === player.id), participated: !player.joinedAfterLock && player.eligible !== false, accuracy: player.accuracy, elapsedMs: player.elapsedMs, answer: session.answers[player.id].value }));
  for (const player of session.players) {
    const result = session.results.find(row => row.playerId === player.id);
    player.score = result.total; player.seriesActive = result.seriesActive; player.seriesLength = result.seriesLength;
  }
  session.correctedAt = at;
  session.phaseStartedAt = at;
  stamp(session, "correction", session.hostAdvance ? null : at + session.rules.correctionMs);
}

function advance(session, now) {
  for (let transitions = 0; session.until !== null && now >= session.until && transitions < 8; transitions++) {
    const at = session.until;
    if (session.phase === "preparation" && session.presentation) {
      session.phaseStartedAt = at; stamp(session, "question-intro", at + session.presentation.questionIntroMs);
    } else if (session.phase === "preparation" || session.phase === "question-intro") {
      session.phaseStartedAt = at;
      session.startedAt = at;
      session.effects = resolveQuizPowers({ players: session.players, plays: session.plays, question: session.question, rules: session.rules, normalDurationMs: session.normalDurationMs });
      session.collectiveDeadline = at + Math.max(...Object.values(session.effects).map(effect => effect.durationMs));
      stamp(session, "answer", session.collectiveDeadline);
    } else if (session.phase === "answer" && session.presentation) {
      session.phaseStartedAt = at; stamp(session, "locked", at + session.presentation.suspenseMs);
    } else if (session.phase === "answer" || session.phase === "locked") {
      const { reference, variants } = session.question.solution;
      const recognition = hasQuizRecognition(session.question);
      if (quizAnswerKind(session.question) === "free" || recognition) {
        const accepted = new Set(recognition || variants?.length ? [reference, ...(variants ?? [])].map(quizAnswerKey) : []);
        for (const player of session.players) {
          if (recognition && !session.answers[player.id].value?.text) session.verdicts[player.id] = false;
          else if (accepted.has(quizAnswerKey(session.answers[player.id].value?.text))) session.verdicts[player.id] = true;
        }
        if (session.players.some(player => session.answers[player.id].value !== null && session.verdicts[player.id] === null)) {
          session.validationHostId = session.hostId;
          session.validationArbiterId = session.arbiterId;
          session.validationElectorate = session.players.filter(row => !row.abandoned && !row.joinedAfterLock).map(row => row.id);
          session.validationVotes = {};
          session.phaseStartedAt = at;
          stamp(session, "validation", session.rules.validationMode === "players" ? at + session.rules.validationVoteMs : null);
          continue;
        }
      }
      correct(session, at);
    } else if (session.phase === "validation" && session.rules.validationMode === "players") {
      resolveVotes(session, at, true);
    } else if (session.phase === "correction") { session.completedAt = at; stamp(session, "complete", null); }
    else break;
  }
  return session;
}

export function advanceQuizQuestionSession(previous, now) {
  return advance(structuredClone(previous), timestamp(now));
}

function commandSession(previous, command, now, phase) {
  const session = advanceQuizQuestionSession(previous, now);
  if (session.phase !== phase || command.sessionId !== session.id || command.phaseNumber !== session.phaseNumber) fail("Cet écran n’est plus à jour. Actualise la partie.", 409);
  const player = participant(session, command.playerId);
  if (!player || player.abandoned) fail("Tu ne participes pas à cette question.", 403);
  return { session, player };
}

export function confirmQuizQuestionPower(previous, command, receivedAt) {
  const { session, player } = commandSession(previous, command, receivedAt, "preparation");
  const { inventory, play } = confirmQuizPower({ player, powerId: command.powerId, targetId: command.targetId,
    players: session.players, question: session.question, rules: session.rules, existingPlay: session.plays.find(row => row.playerId === player.id) });
  player.inventory = inventory; session.plays.push({ ...play, confirmedAt: receivedAt });
  return session;
}

export function submitQuizQuestionAnswer(previous, command, receivedAt) {
  const { session, player } = commandSession(previous, command, receivedAt, "answer");
  if (receivedAt >= session.startedAt + session.effects[player.id].durationMs) fail("Ton temps de réponse est écoulé.", 409);
  const answer = normalizeQuizAnswer(session.question, command.answer), record = session.answers[player.id];
  if (!Number.isSafeInteger(command.sequence) || command.sequence <= record.sequence) fail("Une réponse plus récente a déjà été reçue.", 409);
  const changed = !sameQuizAnswer(record.value, answer);
  recordQuizAnswerTelemetry(record, answer, receivedAt, changed);
  if (changed) { record.value = answer; record.effectiveAt = receivedAt; }
  record.sequence = command.sequence;
  return session;
}

function resolveVotes(session, at, expired = false) {
  for (const subject of session.players) {
    if (session.answers[subject.id].value === null || session.verdicts[subject.id] !== null) continue;
    const eligible = session.validationElectorate.filter(id => id !== subject.id);
    const votes = session.validationVotes[subject.id] ?? {};
    if (!expired && !eligible.every(id => Object.hasOwn(votes, id))) continue;
    let total = Object.values(votes).reduce((sum, value) => sum + (value ? 1 : -1), 0);
    const tieBreaker = subject.id === session.validationHostId ? session.validationArbiterId : session.validationHostId;
    if (total === 0 && tieBreaker !== subject.id && Object.hasOwn(votes, tieBreaker)) total += votes[tieBreaker] ? 1 : -1;
    session.verdicts[subject.id] = total > 0;
  }
  if (session.players.every(row => session.answers[row.id].value === null || session.verdicts[row.id] !== null)) correct(session, at);
}

export function validateQuizQuestionAnswer(previous, command, receivedAt) {
  const { session, player } = commandSession(previous, command, receivedAt, "validation");
  if (!participant(session, command.subjectId) || session.answers[command.subjectId].value === null || typeof command.correct !== "boolean") fail("Validation invalide.");
  if (session.verdicts[command.subjectId] !== null) fail("Cette réponse a déjà été validée.", 409);
  if (session.rules.validationMode === "players") {
    if (player.id === command.subjectId || !session.validationElectorate.includes(player.id)) fail("Tu ne peux pas voter pour cette réponse.", 403);
    const votes = session.validationVotes[command.subjectId] ??= {};
    if (Object.hasOwn(votes, player.id)) fail("Ton vote est déjà enregistré.", 409);
    votes[player.id] = command.correct;
    resolveVotes(session, receivedAt);
  } else {
    if (player.id !== session.hostId) fail("Seul l’hôte valide les réponses libres.", 403);
    session.verdicts[command.subjectId] = command.correct;
    if (session.players.every(row => session.answers[row.id].value === null || session.verdicts[row.id] !== null)) correct(session, receivedAt);
  }
  return session;
}

export function transferQuizQuestionHost(previous, hostId) {
  if (!participant(previous, hostId) || participant(previous, hostId).abandoned) fail("Nouvel hôte invalide.");
  return { ...structuredClone(previous), hostId };
}

function shuffledOptions(session, id, now) {
  const options = structuredClone(session.question.options);
  const shuffled = session.phase === "answer" && session.effects?.[id]?.shuffled;
  const bucket = shuffled ? Math.floor(Math.max(0, now - session.startedAt) / session.rules.powers.shuffle.intervalMs) : 0;
  const digest = createHash("sha256").update(`${session.seed}:${shuffled ? id : "common"}:${bucket}`).digest();
  for (let i = options.length - 1; i > 0; i--) { const j = digest[i % digest.length] % (i + 1); [options[i], options[j]] = [options[j], options[i]]; }
  return options;
}

export function joinQuizQuestionSession(previous, player) {
  if (participant(previous, player.id)) return structuredClone(previous);
  const session = structuredClone(previous);
  if (session.players.length >= 16) fail("La question est complète.");
  session.players.push({ id: player.id, pseudo: player.pseudo, score: player.score, inventory: [...player.inventory],
    connectionInterrupted: false, availablePowers: [], abandoned: false, silenced: false, powerEligible: false, seriesActive: false, seriesLength: 0,
    joinedAfterLock: !["preparation", "question-intro", "answer"].includes(session.phase) });
  session.answers[player.id] = { value: null, sequence: 0, effectiveAt: null }; session.verdicts[player.id] = null;
  if (session.effects) session.effects[player.id] = { attacks: [], blocked: [], powerId: null, targetId: null, silenceNext: false,
    sabotage: false, shuffled: false, cursed: false, counterPenalty: 0, shieldType: null, durationMs: session.collectiveDeadline - session.startedAt };
  return session;
}

// Socket/HTTP adapters must use this projection, never serialize the private session.
export function quizQuestionSessionView(session, playerId, now) {
  timestamp(now);
  const me = participant(session, playerId), revealed = reveal(session), phaseAnswer = session.phase === "answer";
  const question = session.phase === "preparation"
    ? { id: session.question.id, format: session.question.format, categoryId: session.question.categoryId, difficulty: session.question.difficulty, points: session.question.points,
      ...(session.showPromptDuringPreparation ? { prompt: session.question.prompt, mediaId: session.question.mediaId, recognitionMediaIds: session.question.recognitionMediaIds ?? [] } : {}) }
    : structuredClone(publicQuizQuestion(session.question, { correction: revealed }));
  if (!revealed && Array.isArray(question.options)) question.options = shuffledOptions(session, playerId, now);
  const view = { id: session.id, phase: session.phase, phaseNumber: session.phaseNumber, serverTime: now, until: session.until,
    startedAt: session.startedAt, phaseStartedAt: session.phaseStartedAt, hostId: session.hostId, question,
    validationMode: session.rules.validationMode ?? "host",
    ...(revealed && session.rules.validationMode === "players" ? {
      validationHostId: session.validationHostId, arbiterId: session.validationArbiterId,
      ballots: session.players.map(subject => {
        const votes = session.validationVotes?.[subject.id] ?? {};
        return { subjectId: subject.id, cast: Object.keys(votes).length,
          expected: session.validationElectorate?.filter(id => id !== subject.id).length ?? 0,
          myVote: votes[playerId] ?? null,
          canVote: session.phase === "validation" && !me?.abandoned && subject.id !== playerId && session.validationElectorate?.includes(playerId) && !Object.hasOwn(votes, playerId) && session.verdicts[subject.id] === null && session.answers[subject.id].value !== null };
      })
    } : {}),
    players: session.players.map(player => ({ id: player.id, pseudo: player.pseudo, score: player.score, abandoned: player.abandoned, answered: session.answers[player.id].value !== null,
      ...(revealed ? { answer: session.answers[player.id].value, validated: session.verdicts[player.id] !== null, verdict: session.verdicts[player.id] } : {}) })),
    ...(session.results ? { results: session.results.map(({ participated, ledger, playerId: id, accuracy, elapsedMs, answer, delta, total, bonusPoints, penaltyPoints, exactnessPoints, speedPoints, basePoints, multiplier }) => ({ participated, ledger: structuredClone(ledger ?? null), playerId: id, accuracy, elapsedMs, answer: structuredClone(answer), delta, total, bonusPoints, penaltyPoints, exactnessPoints, speedPoints, basePoints, multiplier })) } : {}) };
  if (me) {
    const effect = session.effects?.[me.id];
    view.me = { inventory: [...me.inventory], silenced: me.silenced, powerEligible: me.powerEligible !== false, answer: structuredClone(session.answers[me.id]),
      ...(session.phase === "preparation" ? { availablePowers: me.inventory.filter(id => quizPowerCompatible(id, session.question, session.rules)) } : {}),
      play: structuredClone(session.plays.find(play => play.playerId === me.id) ?? null),
      deadline: effect ? session.startedAt + effect.durationMs : null,
      canAnswer: phaseAnswer && !me.abandoned && now < session.startedAt + effect.durationMs,
      attacks: effect ? structuredClone(effect.attacks) : [],
      shuffled: Boolean(effect?.shuffled), silenceNext: Boolean(effect?.silenceNext),
      ...(session.results ? { result: structuredClone(session.results.find(result => result.playerId === me.id)) } : {}) };
  }
  return view;
}
