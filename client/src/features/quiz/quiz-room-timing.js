import { quizPresentationTiming } from "./presentation-timing.js";
const duration = value => Math.max(0, Number(value) || 0);
export function quizDurationEstimate(configuration, presentation = configuration?.presentation) {
  presentation = quizPresentationTiming(presentation);
  const rules = configuration?.rules ?? {}, options = configuration?.options ?? {};
  const total = rules.totalQuestions ?? options.totalQuestions ?? 0, rounds = rules.rounds ?? options.rounds ?? 1;
  const formats = options.formats ?? Object.keys(rules.durations ?? {});
  const times = formats.map(id => duration(rules.durations?.[id] ?? 30000));
  const lowAnswer = times.length ? Math.min(...times) : 30000, highAnswer = times.length ? Math.max(...times) : 30000;
  const show = presentation?.enabled !== false && Boolean(presentation);
  const perQuestion = duration(rules.correctionMs) + (rules.powersEnabled !== false ? duration(rules.preparationMs) : 0)
    + (show ? duration(presentation.questionIntroMs) + duration(presentation.suspenseMs) : 0);
  const validationShare = formats.length ? formats.filter(id => ['free', 'visual', 'locate'].includes(id)).length / formats.length : 0;
  const validationLow = validationShare * 3000;
  const validationHigh = validationShare * (rules.validationMode === 'players' ? duration(rules.validationVoteMs ?? 30000) : duration(rules.hostValidationEstimateMs ?? 30000));
  const perRound = (rules.powersEnabled !== false ? duration(rules.draftMs) : 0) + (show ? duration(presentation.roundIntroMs) + duration(presentation.roundResultsMs) : duration(rules.preparationMs));
  const theme = options.themeChoice && options.themeChoice !== 'random' ? duration(rules.themeSelectionMs) : 0;
  const fixed = (show ? duration(presentation.introMs) + duration(presentation.finaleMs) : 0) + Math.max(0, rounds - 1) * theme;
  const minMs = total * (lowAnswer + perQuestion + validationLow) + rounds * perRound + fixed;
  const maxMs = total * (highAnswer + perQuestion + validationHigh) + rounds * perRound + fixed + (configuration?.finalReview ? 120000 : 0);
  return { hostAdvance:options.hostAdvance===true, minMs, maxMs: Math.max(minMs, maxMs), approximate: true, hostValidation: validationShare > 0 && rules.validationMode !== 'players' };
}
export function quizRemainingEstimate(room, now) {
  const configuration = { ...(room.configuration ?? {}), rules: room.rules ?? room.configuration?.rules, options: room.options, finalReview: room.resultReviewVersion === 1 };
  const total = room.options.totalQuestions, completed = room.completedQuestions ?? 0;
  const full = quizDurationEstimate(configuration, room.presentation ?? room.estimatePresentation);
  if (['finished', 'cancelled', 'closed'].includes(room.status)) return { ...full, minMs: 0, maxMs: 0 };
  if (room.status === 'waiting') return full;
  const remaining = Math.max(0, total - completed), fraction = total ? remaining / total : 0;
  const at = room.pause?.startedAt ?? now;
  const elapsedQuestion = room.session?.phase === 'answer' ? Math.max(0, at - room.session.startedAt) : 0;
  const currentCorrection = room.session?.phase === 'correction' ? Math.max(0, room.session.until - at) : 0;
  if (room.phase === 'adjustment') return { ...full, minMs: 0, maxMs: Math.max(0, room.until - at) };
  return { ...full, minMs: Math.max(0, full.minMs * fraction - elapsedQuestion) + currentCorrection,
    maxMs: Math.max(0, full.maxMs * fraction - elapsedQuestion) + currentCorrection };
}
export function quizDurationLabel(estimate) {
  const low = Math.max(1, Math.ceil((estimate?.minMs ?? 0) / 60000)), high = Math.max(low, Math.ceil((estimate?.maxMs ?? 0) / 60000));
  if(estimate?.hostAdvance)return `${low} min + pauses de l’hôte`;
  return low === high ? `${low} min` : `${low}–${high} min`;
}
