import { useState } from "react";
import { Trophy } from "lucide-react";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { appPath } from "../../navigation/routes.js";
import "./quiz-career.css";

const count = value => Math.max(0, Number(value) || 0);

export default function QuizCareer({ profile, categories, userId }) {
  const { t } = useLocale();
  const [mode, setMode] = useState("themes"), [selected, setSelected] = useState(null), [hovered, setHovered] = useState(null);
  const games = count(profile.games), wins = count(profile.wins);
  const rows = mode === "themes"
    ? Object.entries(profile.themes ?? {}).map(([id, value]) => ({ id, label: categories.find(row => row.id === id)?.name ?? t("Thème archivé"), value: count(value) })).sort((a,b) => b.value-a.value || a.label.localeCompare(b.label))
    : [{ id: "wins", label: t("Victoires"), value: wins }, { id: "other", label: t("Autres parties"), value: Math.max(0, games-wins) }];
  const maximum = Math.max(1, ...rows.map(row => row.value));
  const active = rows.find(row => row.id === (hovered ?? selected)) ?? rows[0];
  const unit = mode === "themes" ? "XP" : t("parties");
  const format = value => value.toLocaleString();
  function changeMode(value) { setMode(value); setSelected(null); setHovered(null); }
  return <section className="quiz-surface quiz-career">
    <div className="quiz-career-heading"><h2><Trophy size={22}/>{t("Ta carrière")}</h2><a href={appPath("quiz-stats", userId)}>{t("Statistiques")}</a></div>
    <dl className="quiz-career-totals">{[["XP", profile.xp], ["Parties", games], ["Victoires", wins]].map(([label,value]) => <div key={label}><dt>{t(label)}</dt><dd>{format(count(value))}</dd></div>)}</dl>
    <div className="quiz-career-switch" role="group" aria-label={t("Graphique de carrière")}>
      <button type="button" className={mode==="themes" ? "" : "secondary"} aria-pressed={mode==="themes"} onClick={() => changeMode("themes")}>{t("XP par thème")}</button>
      <button type="button" className={mode==="results" ? "" : "secondary"} aria-pressed={mode==="results"} onClick={() => changeMode("results")}>{t("Résultats")}</button>
    </div>
    {rows.length ? <>
      <div className="quiz-career-scale" aria-hidden="true"><span>0</span><span>{format(maximum)} {unit}</span></div>
      <ul className="quiz-career-bars" aria-label={t(mode==="themes" ? "XP par thème" : "Résultats")} onMouseLeave={() => setHovered(null)}>
        {rows.map(row => <li key={row.id}><button type="button" className="quiz-career-bar" aria-pressed={selected===row.id} aria-label={`${row.label} : ${format(row.value)} ${unit}`} data-quiz-highlighted={active?.id===row.id} onMouseEnter={() => setHovered(row.id)} onFocus={() => setHovered(row.id)} onBlur={() => setHovered(null)} onClick={() => { setSelected(row.id); setHovered(null); }}>
          <span className="quiz-career-bar-label">{row.label}</span><span className="quiz-career-bar-track" aria-hidden="true"><span style={{ width: `${row.value/maximum*100}%` }}/></span><strong>{format(row.value)}</strong>
        </button></li>)}
      </ul>
      <div className="quiz-career-detail" role="status" aria-live="polite" aria-atomic="true"><strong>{active?.label}</strong><span>{format(active?.value ?? 0)} {unit}{mode==="results" && games>0 ? ` · ${Math.round((active?.value ?? 0)/games*100)} %` : ""}</span></div>
      {mode==="results" && <p>{t("Les autres parties regroupent les parties sans victoire.")}</p>}
    </> : <p className="quiz-career-empty">{t("Joue une partie pour commencer à remplir ton graphique par thème.")}</p>}
    <details><summary>{t("Récompenses")}</summary><p>{t("L’XP et les maîtrises sont attribuées à la fin de la partie. Un abandon ne donne pas de récompense.")}</p></details>
  </section>;
}
