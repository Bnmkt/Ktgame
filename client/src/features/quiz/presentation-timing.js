// Resolve the timing once for new matches; active matches retain their snapshot.
export function quizPresentationTiming(value) {
  if (!value || value.compactTransitions === false) return value;
  return {...value, compactTransitions:true, introMs:Math.min(value.introMs ?? 3000,3000), roundIntroMs:0, questionIntroMs:0};
}
