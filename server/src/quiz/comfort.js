import { randomUUID } from 'node:crypto';

export const quizCanStart = room => room.status === 'waiting' && room.players.filter(row => !row.abandoned).length >= 2 && room.players.filter(row => !row.abandoned).every(row => row.ready && row.connected);

export function synchronizeQuizCountdown(previous, at, coverageValid = true, reason = '') {
  const room = structuredClone(previous);
  if (room.status !== 'waiting') return room;
  const rules = room.configuration?.rules ?? room.rules ?? {};
  if (!rules.autoStart || !quizCanStart(room) || !coverageValid || room.autoStartSuppressed) {
    room.autoStartAt = null;
    room.startIssue = coverageValid ? room.autoStartSuppressed ? room.startIssue ?? '' : '' : reason;
    return room;
  }
  room.startIssue = '';
  if (room.autoStartAt == null) {
    room.autoStartId = randomUUID(); room.autoStartAt = at + (rules.autoStartSeconds ?? 5) * 1000;
  }
  return room;
}

export function quizReturnToLobby(room, userId, now, resetPlayer) {
  if (!['finished', 'cancelled'].includes(room.status)) throw Object.assign(new Error('Le bilan n’est pas encore définitif.'), { status: 409 });
  if (!room.players.some(row => row.id === userId && !row.abandoned)) throw Object.assign(new Error('Tu ne participes plus à ce salon.'), { status: 403 });
  const players = room.players.filter(row => !row.abandoned).map(player => ({ ...resetPlayer(player), connected: player.connected }));
  return {
    id: room.id, code: room.code, revision: room.revision, createdAt: room.createdAt, name: room.name,
    ownerId: players.some(row => row.id === room.ownerId) ? room.ownerId : players.find(row => row.connected)?.id ?? players[0].id,
    options: structuredClone(room.options), configuration: structuredClone(room.configuration), legacyClient: room.legacyClient,
    resultReviewVersion: room.resultReviewVersion, status: 'waiting', phase: 'waiting', until: null,
    players, history: [], summaries: [], receipts: structuredClone(room.receipts), offlineSince: players.some(row => row.connected) ? null : now,
    lastMatchId: room.matchId, matchNumber: (room.matchNumber ?? 1) + 1,
    lobbyEpoch: randomUUID(), roomUsedIds: [...new Set([...(room.roomUsedIds ?? []), ...(room.usedIds ?? []), ...room.history.map(row => row.question.id)])],
    reactionsEnabled: room.reactionsEnabled, reactionReceipts: room.reactionReceipts,
    autoStartAt: null, autoStartSuppressed: false, estimatePresentation: room.estimatePresentation,
  };
}
