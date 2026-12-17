import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateQuizScore } from '../src/quiz/scoring.js';
import { quizScoreLedger } from '../src/quiz/score-ledger.js';
import { scoreQuizPowerQuestion, resolveQuizPowers } from '../src/quiz/powers.js';
import { normalizeQuizRules } from '../src/quiz/settings.js';

test('score ledger exactly reconciles rounding, modifiers, negative totals and score floors', () => {
  for (const allowNegative of [false, true]) for (const accuracy of [0, .125, .5, .99, 1]) for (const points of [1, 17, 100]) for (const before of [0, 7, 1000]) {
    const result = calculateQuizScore({ points, accuracy, elapsedMs: 2345, normalDurationMs: 10000, speedWeight: .13,
      difficultyMultiplier: 1.3, multipliers: [1, 2, 3], bonuses: [2.4, 3.8], penalties: [99.2], totalBefore: before, allowNegative });
    const ledger = quizScoreLedger(result, before, { bonuses: [{ amount: 2.4 }, { amount: 3.8 }], penalties: [{ amount: 99.2 }] });
    assert.equal(ledger.reduce((sum, row) => sum + row.amount, 0), result.delta);
    let score = before;
    for (const row of ledger) { assert.equal(row.before, score); score += row.amount; assert.equal(row.after, score); }
    assert.equal(score, result.total);
  }
});

test('power attribution reports counterattacks once and distinguishes blocked effects', () => {
  const rules = normalizeQuizRules({});
  const question = { format: 'qcm', points: 100 };
  const players = [0, 1, 2].map(i => ({ id: `p${i}`, score: 100, accuracy: 0, elapsedMs: 5000 }));
  const plays = [{ playerId: 'p0', powerId: 'curse', targetId: 'p1' }, { playerId: 'p1', powerId: 'counter' }, { playerId: 'p2', powerId: 'shield' }];
  const effects = resolveQuizPowers({ players, plays, question, rules, normalDurationMs: 10000 });
  const results = scoreQuizPowerQuestion({ question, players, effects, rules, normalDurationMs: 10000 });
  assert.equal(results[0].ledger.filter(row => row.powerId === 'counter').length, 1);
  assert.equal(results[0].ledger.find(row => row.powerId === 'counter').responsibleId, 'p1');
  assert.equal(results[1].ledger.find(row => row.powerId === 'curse').amount, -Math.round(100 * rules.powers.curse.ratio));
  const blocked = resolveQuizPowers({ players, plays: [{ playerId: 'p0', powerId: 'curse', targetId: 'p2' }, { playerId: 'p2', powerId: 'shield' }], question, rules, normalDurationMs: 10000 });
  const defended = scoreQuizPowerQuestion({ question, players, effects: blocked, rules, normalDurationMs: 10000 });
  assert.equal(blocked.p2.attacks[0].blocked, true);
  assert.equal(defended[2].ledger.some(row => row.powerId === 'curse'), false);
});

test('risk powers receive only their incremental multiplier contribution', () => {
  const rules = normalizeQuizRules({ speedWeight: 0 });
  const question = { format: 'qcm', points: 100 };
  const players = ['a', 'b'].map(id => ({ id, score: 0, accuracy: 1, elapsedMs: 2000 }));
  const effects = resolveQuizPowers({ players, plays: [{ playerId: 'a', powerId: 'all-in' }], question, rules, normalDurationMs: 10000 });
  const result = scoreQuizPowerQuestion({ question, players, effects, rules, normalDurationMs: 10000, multipliers: [2] })[0];
  assert.equal(result.total, 300);
  assert.equal(result.ledger.filter(row => row.powerId === 'all-in').reduce((sum, row) => sum + row.amount, 0), 100);
});
