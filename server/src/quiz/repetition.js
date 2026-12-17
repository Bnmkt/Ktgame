import { quizFailure } from './ambiences.js';

const day = 86400000;
export const quizRepetitionModes = ['off', 'light', 'normal', 'strict'];

// Only counts and priorities leave this module. Personal encounters and future IDs stay server-side.
export function quizRepetitionPlan(reserve, { mode = 'normal', encounters = [], roomUsedIds = [], playerCount = 1, needed, at }) {
  if (!quizRepetitionModes.includes(mode)) quizFailure('Mode anti-répétition invalide.');
  const grouped = new Map(encounters.map(row => [row.questionId, row])), roomSeen = new Set(roomUsedIds);
  const unique = new Map();
  for (const row of reserve) if (!unique.has(row.id) || unique.get(row.id).revision < row.revision) unique.set(row.id, row);
  let novel = 0, recent = 0, evening = 0;
  const pool = [];
  for (const question of unique.values()) {
    const history = grouped.get(question.id), seen = history?.players ?? 0, lastAt = history?.lastAt ?? null;
    const age = lastAt == null ? Infinity : Math.max(0, at - lastAt), used = roomSeen.has(question.id);
    if (!seen && !used) novel++;
    if (seen && age < 30 * day) recent++;
    if (used) evening++;
    if (mode === 'strict' && (used || seen && age < 30 * day)) continue;
    let tier = used ? 5 : !seen ? 0 : age >= 90 * day ? 1 : age >= 30 * day ? 2 : seen < playerCount / 2 ? 3 : 4;
    if (mode === 'light') tier = used ? 2 : seen && age < 7 * day ? 1 : 0;
    const priority = mode === 'off' ? [0, 0, 0, 0] : [tier, seen, history?.count ?? 0, lastAt ?? 0];
    pool.push({ ...question, repetitionPriority: priority });
  }
  const compatible = unique.size, available = pool.length;
  const summary = { mode, needed, compatible, available, novel, recent, evening,
    canStart: available >= needed, repeatRisk: novel >= needed ? 'low' : novel > 0 ? 'possible' : 'high',
    relaxed: mode !== 'strict' && mode !== 'off' && novel < needed,
    historyBasis: 'recorded-encounters' };
  return { pool, summary };
}
export function requireQuizRepetition(plan) {
  if (!plan.summary.canStart) quizFailure(`Il faut ${plan.summary.needed} questions compatibles avec ce mode. ${plan.summary.available} sont disponibles (${plan.summary.compatible} avant protection anti-répétition).`, 409);
}
export function compareQuizRepetition(left, right) {
  for (let i = 0; i < 4; i++) { const difference = (left.repetitionPriority?.[i] ?? 0) - (right.repetitionPriority?.[i] ?? 0); if (difference) return difference; }
  return 0;
}
