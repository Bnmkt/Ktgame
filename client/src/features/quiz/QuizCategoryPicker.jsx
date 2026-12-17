import { useState } from "react";
import { quizCategoryPath, quizCategoryActive } from "./quiz-categories.js";

export function QuizCategoryPicker({ categories, categoryId, subcategoryIds = [], onChange }) {
  const [search, setSearch] = useState("");
  const term = search.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  const paths = new Map(categories.map(row => [row.id, quizCategoryPath(categories, row.id)]));
  const matches = row => paths.get(row.id).map(node => node.name).join(" ").normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").includes(term);
  const main = categories.find(row => row.id === categoryId);
  const children = categories.filter(row => row.id !== categoryId && paths.get(row.id).some(node => node.id === categoryId));
  const label = row => paths.get(row.id).map(node => node.name).join(" › ");
  return <fieldset className="quiz-category-picker"><legend>Catégories</legend>
    <label>Rechercher une catégorie<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nom ou chemin de catégorie"/></label>
    {main && <div className="quiz-category-chips"><span>Principale : <strong>{label(main)}</strong></span>{subcategoryIds.map(id => <button key={id} type="button" className="secondary" aria-label={`Retirer la sous-catégorie ${categories.find(row => row.id === id)?.name ?? id}`} onClick={() => onChange(categoryId, subcategoryIds.filter(value => value !== id))}>{categories.find(row => row.id === id)?.name ?? id} ×</button>)}</div>}
    <div role="group" aria-label="Catégorie principale" className="quiz-category-grid">{categories.filter(matches).map(row => <button key={row.id} type="button" aria-label={`Catégorie principale : ${label(row)}`} aria-pressed={categoryId === row.id} disabled={!quizCategoryActive(categories, row.id)} onClick={() => onChange(row.id, subcategoryIds.filter(id => id !== row.id && paths.get(id)?.some(node => node.id === row.id)))}><strong>{row.name}</strong>{paths.get(row.id).length > 1 && <small>{label(row)}</small>}</button>)}</div>
    {!categories.some(matches) && <p>Aucune catégorie correspondante.</p>}
    {main && <><strong>Sous-catégories · plusieurs choix possibles</strong>{children.length ? <div role="group" aria-label="Sous-catégories" className="quiz-category-grid">{children.filter(matches).map(row => <button key={row.id} type="button" aria-label={`Sous-catégorie : ${label(row)}`} aria-pressed={subcategoryIds.includes(row.id)} disabled={!quizCategoryActive(categories, row.id) || !subcategoryIds.includes(row.id) && subcategoryIds.length >= 32} onClick={() => onChange(categoryId, subcategoryIds.includes(row.id) ? subcategoryIds.filter(id => id !== row.id) : [...subcategoryIds, row.id])}><strong>{row.name}</strong>{paths.get(row.id).length > 1 && <small>{label(row)}</small>}</button>)}</div> : <p>Cette catégorie ne contient pas de sous-catégorie.</p>}</>}
  </fieldset>;
}
