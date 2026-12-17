import test from 'node:test';
import assert from 'node:assert/strict';
import { quizPlayerStatistics, quizCorrectionStatistics } from '../src/features/quiz/quiz-statistics.js';

test('statistics separate partial and absent answers, count only eligible players, and preserve streaks across rounds', () => {
  const history = [1, 1, 1, .5, 1, 0].map((accuracy, i) => ({ sessionId: String(i), round: i < 2 ? 1 : 2, question: { format: 'boolean' }, results: [{ playerId: 'a', accuracy, participated: true, elapsedMs: 1000 + i * 1000, answer: i === 5 ? null : { value: true } }] }));
  history.splice(2, 0, { sessionId: 'spectator', round: 1, question: {}, results: [{ playerId: 'a', participated: false, accuracy: 0, answer: null }] });
  const stats = quizPlayerStatistics(history, 'a');
  assert.equal(stats.questions, 6); assert.equal(stats.correct, 4); assert.equal(stats.partial, 1); assert.equal(stats.absent, 1);
  assert.equal(stats.bestStreak, 3); assert.equal(stats.currentStreak, 0); assert.equal(stats.milestones[3], 1);
  assert.equal(stats.meanMs, 3000); assert.equal(stats.medianMs, 3000); assert.equal(stats.fastestMs, 1000);
  const session = { phase: 'answer', question: { format: 'multiple', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] }, results: [
    { playerId: 'p0', participated: true, accuracy: .5, answer: { optionIds: ['a', 'b'] } },
    { playerId: 'p1', participated: true, accuracy: 0, answer: null },
    { playerId: 'late', participated: false, accuracy: 1, answer: { optionIds: ['a'] } },
  ] };
  assert.equal(quizCorrectionStatistics(session), null);
  session.phase = 'validation'; assert.equal(quizCorrectionStatistics(session), null);
  session.phase = 'correction'; const distribution = quizCorrectionStatistics(session);
  assert.equal(distribution.total, 2); assert.equal(distribution.counts.partial, 1); assert.equal(distribution.counts.absent, 1);
  assert.deepEqual(distribution.options.map(row => row.count), [1, 1]);
});

test('incomplete historical eligibility is reported rather than inferred', () => {
  const stats = quizPlayerStatistics([{ question: {}, results: [{ playerId: 'p', accuracy: 1 }] }], 'p');
  assert.equal(stats.incomplete, true); assert.equal(stats.questions, 0); assert.equal(stats.meanMs, null);
});


test('realized power losses exclude score-floor relief without changing ledger amounts', async () => {
  const { quizEffectiveLedger } = await import('../src/features/quiz/quiz-statistics.js');
  const ledger=[{origin:'penalty',amount:-20},{origin:'penalty',powerId:'curse',amount:-50},{origin:'floor',amount:60}];
  const realized=quizEffectiveLedger(ledger);
  assert.equal(realized[1].realizedAmount,0);assert.equal(realized[0].realizedAmount,-10);
  assert.equal(realized.reduce((sum,row)=>sum+row.realizedAmount,0),ledger.reduce((sum,row)=>sum+row.amount,0));
  assert.equal(ledger[1].amount,-50);assert.equal(ledger[1].realizedAmount,undefined);
});
