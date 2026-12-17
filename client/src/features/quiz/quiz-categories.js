export function quizCategoryPath(categories, id) {
  const rows = new Map(categories.map(row => [row.id, row])), seen = new Set(), path = [];
  for (let row = rows.get(id); row && !seen.has(row.id); row = rows.get(row.parentId)) { seen.add(row.id); path.unshift(row); }
  return path;
}
export function quizCategoryActive(categories, id) {
  const path = quizCategoryPath(categories, id);
  return path.length > 0 && !path[0].parentId && path.every(row => row.enabled);
}
export function quizQuestionCategoryIds(question) {
  return [...new Set([question.categoryId, ...(question.subcategoryIds ?? [])].filter(Boolean))];
}
