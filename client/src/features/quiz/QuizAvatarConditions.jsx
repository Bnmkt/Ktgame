export function QuizAvatarConditions({ avatar, options = {}, onChange }) {
  const conditions = { categoryXp: [], ktgaRoles: [], quizRoles: [], ...avatar.conditions };
  const patch = value => onChange({ ...conditions, ...value });
  const categories = options.categories ?? [];
  const remaining = categories.filter(category => !conditions.categoryXp.some(row => row.categoryId === category.id));
  return <details className="quiz-avatar-conditions"><summary>Conditions d’accès · {avatar.name}</summary>
    <p>Tous les critères doivent être remplis. Pour chaque groupe de rôles, un des rôles cochés suffit. Sans condition, cet élément est accessible à tous.</p>
    <fieldset><legend>XP par catégorie</legend>{conditions.categoryXp.map((row, index) => <div className="quiz-avatar-xp-rule" key={index}>
      <label>Catégorie<select value={row.categoryId} onChange={event => patch({ categoryXp: conditions.categoryXp.map((item, i) => i === index ? { ...item, categoryId: event.target.value } : item) })}>
        {categories.filter(category => category.id === row.categoryId || !conditions.categoryXp.some(item => item.categoryId === category.id)).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select></label>
      <label>XP minimum<input type="number" min="1" max="1000000000" step="1" value={row.minXp} onChange={event => patch({ categoryXp: conditions.categoryXp.map((item, i) => i === index ? { ...item, minXp: event.target.value === "" ? "" : Number(event.target.value) } : item) })}/></label>
      <button type="button" className="secondary" onClick={() => patch({ categoryXp: conditions.categoryXp.filter((_, i) => i !== index) })}>Retirer la condition d’XP</button>
    </div>)}<button type="button" className="secondary" disabled={!remaining.length || conditions.categoryXp.length >= 100} onClick={() => patch({ categoryXp: [...conditions.categoryXp, { categoryId: remaining[0].id, minXp: 100 }] })}>Ajouter une condition d’XP</button></fieldset>
    {[["ktgaRoles", "Rôles KTGA"], ["quizRoles", "Rôles KT Quiz"]].map(([key, title]) => <fieldset key={key}><legend>{title}</legend>{(options[key] ?? []).map(role => <label key={role.id}>
      <input type="checkbox" checked={conditions[key].includes(role.id)} onChange={event => patch({ [key]: event.target.checked ? [...conditions[key], role.id] : conditions[key].filter(id => id !== role.id) })}/>{role.name}
    </label>)}</fieldset>)}
  </details>;
}
