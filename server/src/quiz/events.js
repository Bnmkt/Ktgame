import { createHash } from 'node:crypto';

export const quizEventId = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// Text edits are coalesced into bursts; never retain the stream of keystrokes.
// Discrete choices retain at most 32 useful changes. This metadata never sets scores.
export function recordQuizAnswerTelemetry(record, answer, at, changed) {
  const telemetry = record.telemetry ??= { version: 1, firstAt: null, initial: null, finalAt: null, changes: 0, checkpoints: [], truncated: false };
  if (!changed) return;
  if (telemetry.firstAt === null) {
    telemetry.firstAt = at; telemetry.initial = structuredClone(answer);
    telemetry.initialSettled = false;
  } else {
    const text = answer && Object.hasOwn(answer, 'text');
    if (!text || at - telemetry.finalAt >= 1500) {
      telemetry.changes++;
      telemetry.initialSettled = true;
      if (!text) {
        if (telemetry.checkpoints.length < 32) telemetry.checkpoints.push({ at, value: structuredClone(answer) });
        else telemetry.truncated = true;
      }
    } else if (!telemetry.initialSettled) telemetry.initial = structuredClone(answer);
  }
  telemetry.finalAt = at;
}

export function quizTransitionEvents(previous, next, at, operation = null) {
  const rows = [];
  const add = (key, type, data = {}, playerId = null, sessionId = null, time = at) => rows.push({
    id: quizEventId(next.id, key), type, data, playerId, sessionId, at: time,
    roomId: next.id, matchId: next.matchId ?? null,
  });
  if (!previous) add('created', 'room.created', { code: next.code }, next.ownerId);
  if (next.matchId && previous?.matchId !== next.matchId) add(['start', next.matchId], 'match.started', { options: next.options }, next.ownerId, null, next.startedAt);
  for (const player of next.players) {
    const old = previous?.players.find(row => row.id === player.id);
    if (!old) add(['join', next.revision, player.id], 'player.joined', {}, player.id);
    if (old && old.connected !== player.connected) add(['presence', next.revision, player.id], player.connected ? 'player.connected' : 'player.disconnected', {}, player.id);
    if (player.abandoned && !old?.abandoned) add(['abandon', next.matchId, player.id], 'player.abandoned', {}, player.id);
  }
  for (const old of previous?.players ?? []) if (!next.players.some(player => player.id === old.id)) add(['leave', next.revision, old.id], 'player.left', {}, old.id);
  if (previous && previous.ownerId !== next.ownerId) add(['host', next.revision], 'room.host-changed', { previousId: previous.ownerId }, next.ownerId);
  const known = new Set((previous?.history ?? []).map(row => row.sessionId));
  for (const record of next.history ?? []) if (!known.has(record.sessionId)) {
    add(['correction', record.sessionId], 'question.corrected', record, null, record.sessionId, record.correctedAt ?? at);
  }
  for (const item of next.adjustments ?? []) if (!(previous?.adjustments ?? []).some(row => row.id === item.id)) add(['adjustment', next.matchId, item.id], 'score.adjusted', item, item.subjectId);
  if (operation && ['power', 'validate', 'draft', 'theme', 'ready', 'pause', 'resume', 'return-lobby', 'replay', 'cancel-start'].includes(operation.type)) {
    add(['command', next.matchId, operation.actorId, operation.requestId], `action.${operation.type}`, operation.data ?? {}, operation.actorId, next.session?.id ?? null);
  }
  if (next.pause?.startedAt != null && previous?.pause?.startedAt == null) add(['pause-start', next.pause.id], 'match.paused', next.pause, next.pause.actorId, null, next.pause.startedAt);
  for (const pause of next.pauseHistory ?? []) if (!(previous?.pauseHistory ?? []).some(row => row.id === pause.id)) add(['pause-end', pause.id], 'match.resumed', pause, pause.actorId, null, pause.endedAt);
  if (next.matchId && ['finished', 'cancelled'].includes(next.status) && previous?.status !== next.status) add(['end', next.matchId], 'match.finished', { status: next.status, ranking: next.ranking }, null, null, next.finishedAt ?? at);
  return rows;
}
