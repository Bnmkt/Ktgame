// Describe the existing calculation; never use this ledger to change a score.
export function quizScoreLedger(result, before, sources = {}) {
  const entries = []; let score = before;
  const add = (origin, amount, details = {}) => {
    if (!Number.isSafeInteger(amount)) throw new Error('Non-integral Quiz score variation');
    if (!amount) return;
    entries.push({ origin, amount, before: score, after: score + amount, ...details }); score += amount;
  };
  add('answer', result.exactnessPoints);
  add('speed', result.speedPoints);
  add('difficulty', result.basePoints - result.exactnessPoints - result.speedPoints);
  const baseline = sources.baseMultiplier == null ? result.multiplier : Math.max(1, sources.baseMultiplier);
  const baselinePoints = Math.round(result.basePoints * Math.min(result.multiplier, baseline));
  add('multiplier', baselinePoints - result.basePoints, { multiplier: Math.min(result.multiplier, baseline) });
  add('multiplier', result.multipliedPoints - baselinePoints, { multiplier: result.multiplier, ...(sources.riskPower ?? {}) });
  const bonuses = sources.bonuses ?? [{ amount: result.bonusPoints }];
  const penalties = sources.penalties ?? [{ amount: result.penaltyPoints }];
  for (const { amount, ...details } of bonuses) add('bonus', Math.round(amount), details);
  for (const { amount, ...details } of penalties) add('penalty', -Math.round(amount), details);
  if (score !== before + result.rawDelta) throw new Error('Quiz score sources do not reconcile');
  add('floor', result.total - score);
  if (score !== result.total || entries.reduce((sum, row) => sum + row.amount, 0) !== result.delta) throw new Error('Quiz score ledger mismatch');
  return entries;
}
