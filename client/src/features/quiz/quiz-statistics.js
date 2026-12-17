// Attribute score-floor relief to the latest penalties first, in ledger order.
// This describes realized losses; it never changes the server calculation.
export function quizEffectiveLedger(ledger = []) {
  const rows = ledger.map(row => ({...row, realizedAmount: row.origin === 'floor' ? 0 : row.amount}));
  let relief = ledger.filter(row => row.origin === 'floor').reduce((sum,row) => sum + Math.max(0,row.amount),0);
  for (let i=rows.length-1;i>=0&&relief>0;i--) if(rows[i].amount<0) {
    const restored=Math.min(relief,-rows[i].amount);rows[i].realizedAmount+=restored;relief-=restored;
  }
  return rows;
}
export const quizMedian = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
export const quizOutcome = result => result.answer == null ? 'absent' : result.accuracy === 1 ? 'correct' : result.accuracy > 0 ? 'partial' : 'incorrect';

export function quizPlayerStatistics(history, playerId) {
  const rows = history.flatMap(record => {
    const result = record.results.find(row => row.playerId === playerId);
    // Unknown eligibility must not silently change a denominator.
    return result?.participated === true ? [{ ...result, question: record.question, round: record.round, sessionId: record.sessionId, powers: record.powers ?? [], effects: record.effects?.[playerId] ?? null }] : [];
  });
  const counts = { correct: 0, incorrect: 0, partial: 0, absent: 0 };
  let currentStreak = 0, bestStreak = 0; const roundStreaks = {}, milestones = {};
  for (const row of rows) {
    const outcome = quizOutcome(row); counts[outcome]++;
    currentStreak = outcome === 'correct' ? currentStreak + 1 : 0;
    bestStreak = Math.max(bestStreak, currentStreak);
    const round = roundStreaks[row.round] ??= { current: 0, best: 0 };
    round.current = outcome === 'correct' ? round.current + 1 : 0; round.best = Math.max(round.best, round.current);
    if ([3, 5, 10, 15, 20].includes(currentStreak)) milestones[currentStreak] = (milestones[currentStreak] ?? 0) + 1;
  }
  const times = rows.filter(row => row.answer !== null && Number.isFinite(row.elapsedMs)).map(row => row.elapsedMs);
  const correctTimes = rows.filter(row => row.accuracy === 1 && Number.isFinite(row.elapsedMs)).map(row => row.elapsedMs);
  const ledger = rows.flatMap(row => quizEffectiveLedger(row.ledger).map(entry => ({ ...entry, sessionId: row.sessionId, round: row.round })));
  return { playerId, questions: rows.length, ...counts, currentStreak, bestStreak, roundStreaks, milestones,
    successRate: rows.length ? counts.correct / rows.length : null,
    meanMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    medianMs: quizMedian(times), fastestMs: correctTimes.length ? Math.min(...correctTimes) : null,
    powersUsed: rows.reduce((sum, row) => sum + row.powers.filter(play => play.playerId === playerId).length, 0),
    attacksReceived: rows.reduce((sum, row) => sum + (row.effects?.attacks?.length ?? 0), 0),
    blocked: rows.reduce((sum, row) => sum + (row.effects?.attacks?.filter(attack => attack.blocked).length ?? 0), 0),
    powerGains: ledger.filter(row => row.powerId && row.realizedAmount > 0).reduce((sum, row) => sum + row.realizedAmount, 0),
    powerLosses: -ledger.filter(row => row.powerId && row.realizedAmount < 0).reduce((sum, row) => sum + row.realizedAmount, 0),
    rows, ledger, incomplete: history.some(record => record.results.some(row => row.playerId === playerId && row.participated === undefined)),
  };
}

export function quizCorrectionStatistics(session) {
  if (!session?.results || !['correction', 'complete'].includes(session.phase)) return null;
  const rows = session.results.filter(row => row.participated === true);
  const counts = { correct: 0, incorrect: 0, partial: 0, absent: 0 };
  for (const row of rows) counts[quizOutcome(row)]++;
  const options = ['qcm', 'visual', 'multiple'].includes(session.question.format) ? (session.question.options ?? []).map(option => ({ id: option.id, text: option.text, count: rows.filter(row => row.answer?.optionIds?.includes(option.id)).length })) : [];
  return { total: rows.length, counts, options };
}
