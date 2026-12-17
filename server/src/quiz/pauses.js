import { randomUUID } from 'node:crypto';

const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
export const quizPauseDefaults = { pausesEnabled: true, pauseMaxMs: 300000, pauseLimit: 3, pauseRoomTypes: ['public', 'private', 'friends'], pauseHostDisconnect: 'transfer' };
export function quizPausePolicy(rules) {
  return Object.fromEntries(Object.entries(quizPauseDefaults).map(([key, fallback]) => [key, structuredClone(rules?.[key] ?? fallback)]));
}
export function quizRequestPause(room, actorId, input, now) {
  if (room.ownerId !== actorId) fail('Seul l’hôte peut demander une pause.', 403);
  const policy = room.pausePolicy ?? quizPausePolicy(room.rules);
  if (room.status !== 'playing' || !policy.pausesEnabled || !policy.pauseRoomTypes.includes(room.options.visibility) || (room.pauseCount ?? 0) >= policy.pauseLimit) fail('La pause n’est pas disponible pour cette partie.');
  if (room.pause) fail('Une pause est déjà demandée.');
  if (input.reason != null && (typeof input.reason !== 'string' || input.reason.length > 200)) fail('Motif de pause invalide.', 400);
  room.pause = { id: randomUUID(), requestedAt: now, actorId, reason: input.reason?.trim() ?? '', startedAt: null, resumeAt: null };
  if (room.phase !== 'question') quizBeginPause(room, now);
  return room;
}
export function quizBeginPause(room, at) {
  if (!room.pause || room.pause.startedAt != null) return false;
  const policy = room.pausePolicy ?? quizPausePolicy(room.rules);
  room.pause.startedAt = at;
  room.pause.automaticResumeAt = at + policy.pauseMaxMs;
  room.pauseCount = (room.pauseCount ?? 0) + 1;
  return true;
}
export function quizResumePause(room, actorId, now) {
  if (room.ownerId !== actorId) fail('Seul l’hôte peut reprendre la partie.', 403);
  if (!room.pause) fail('Aucune pause en cours.');
  if (room.pause.startedAt == null) { room.pause = null; return room; }
  room.pause.resumeAt ??= now + 3000;
  return room;
}
// Persist all deadlines. Restarting a process cannot reset a pause or grant more answer time.
export function quizAdvancePause(room, now) {
  const pause = room.pause;
  if (pause?.startedAt == null) return false;
  const policy = room.pausePolicy ?? quizPausePolicy(room.rules);
  if (pause.resumeAt == null) {
    if (now >= pause.automaticResumeAt) pause.resumeAt = pause.automaticResumeAt + 3000;
    else if (policy.pauseHostDisconnect === 'resume' && !room.players.some(row => row.id === pause.actorId && row.connected && !row.abandoned)) pause.resumeAt = now + 3000;
  }
  if (pause.resumeAt == null || now < pause.resumeAt) return true;
  const elapsed = pause.resumeAt - pause.startedAt;
  room.pausedMs = (room.pausedMs ?? 0) + elapsed;
  if (room.until != null) room.until += elapsed;
  if (room.phaseStartedAt != null) room.phaseStartedAt += elapsed;
  if (room.session?.phase === 'complete') room.session.completedAt += elapsed;
  room.pauseHistory ??= [];
  room.pauseHistory.push({ ...pause, endedAt: pause.resumeAt });
  room.pause = null;
  return false;
}
