export function quizQuestionCount(data, formats, categories) {
  return (data.coverage ?? []).reduce((total, row) =>
    formats.includes(row.format) && categories.includes(row.categoryId) ? total + row.count : total, 0);
}

export function quizRoomDuration(configuration) {
  const { rules, options } = configuration;
  const duration = options.formats.reduce((total, id) => total + rules.durations[id], 0) / Math.max(1, options.formats.length);
  const draft = rules.powersEnabled !== false ? rules.draftMs : 0;
  return Math.max(1, Math.ceil((rules.totalQuestions * (duration + rules.preparationMs + rules.correctionMs) + rules.rounds * draft) / 60000));
}
