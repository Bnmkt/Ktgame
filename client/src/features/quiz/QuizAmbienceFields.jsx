import { quizFormats } from "./catalog.js";
import { QuizRuleFields } from "./QuizSettings.jsx";
import { quizQuestionCount } from "./room-setup.js";
import "./quiz.css";

export function newQuizAmbience(data) {
  const rules = structuredClone(data.rules);
  rules.inventorySize = 1;
  const formats = quizFormats.map(row => row.id);
  const themes = data.categories.filter(row => row.enabled !== false && quizQuestionCount(data, formats, [row.id]) > 0).map(row => row.id);
  rules.totalQuestions = Math.min(rules.totalQuestions, Math.max(1, quizQuestionCount(data, formats, themes)));
  rules.rounds = Math.min(rules.rounds, rules.totalQuestions);
  return { name: "", description: "", type: "classic", enabled: false, rules, options: { formats, themes, victory: "score", themeChoice: "random", doubleMethod: "none", doubleEvery: 5, finale: false, finalePowers: true, finaleMultiplier: 1 } };
}

export function QuizAmbienceFields({ value, onChange, data, media, player = false }) {
  const { rules, options } = value;
  const count = quizQuestionCount(data, options.formats, options.themes);
  const changeRule = (key, next) => onChange({ ...value, rules: { ...rules, [key]: next } });
  const changeOption = (key, next) => onChange({ ...value, options: { ...options, [key]: next } });
  function toggle(key, id, checked) {
    changeOption(key, checked ? [...options[key], id] : options[key].filter(item => item !== id));
  }
  return <div className="quiz-ambience-fields">
    <fieldset><legend>Questions et catégories</legend>
      <div className="quiz-format-choices">{quizFormats.map(row => <label key={row.id}><input type="checkbox" checked={options.formats.includes(row.id)} onChange={event => toggle("formats", row.id, event.target.checked)}/>{row.name}</label>)}</div>
      <div className="quiz-ambience-categories">{data.categories.map(row => <label key={row.id}>
        <input type="checkbox" checked={options.themes.includes(row.id)} disabled={row.enabled === false && !options.themes.includes(row.id)} onChange={event => toggle("themes", row.id, event.target.checked)}/>
        <span>{row.parentId ? `${data.categories.find(parent => parent.id === row.parentId)?.name ?? "Sous-catégorie"} / ` : ""}{row.name}</span>
        <small>{row.enabled === false ? "Désactivée" : `${quizQuestionCount(data, options.formats, [row.id])} disponibles`}</small>
      </label>)}</div>
      <p role="status">{count} question(s) compatible(s) pour {rules.totalQuestions} prévue(s). {count < rules.totalQuestions ? "Ajoute des catégories ou réduis le nombre de questions." : "La réserve est suffisante."}</p>
    </fieldset>
    <fieldset><legend>Déroulement et score</legend>
      <div className="quiz-form-grid">
        <label>Mode de victoire<select value={options.victory} onChange={event => changeOption("victory", event.target.value)}><option value="score">Score total</option><option value="rounds">Manches gagnées</option></select></label>
        <label>Premier thème<select value={options.themes.includes(options.initialTheme) ? options.initialTheme : options.themes[0] ?? ""} onChange={event => changeOption("initialTheme", event.target.value)}>{options.themes.map(id => <option key={id} value={id}>{data.categories.find(row => row.id === id)?.name ?? id}</option>)}</select></label>
        <label>Thèmes suivants<select value={options.themeChoice} onChange={event => changeOption("themeChoice", event.target.value)}><option value="random">Au hasard</option><option value="vote">Vote des joueurs</option><option value="first">Choix du premier</option><option value="last">Choix du dernier</option></select></label>
        <label>Questions doublées<select value={options.doubleMethod} onChange={event => changeOption("doubleMethod", event.target.value)}><option value="none">Aucune</option><option value="random">Une par manche</option><option value="last">Dernière de chaque manche</option><option value="every">Une question sur N</option></select></label>
        {options.doubleMethod === "every" && <label>Une sur combien ?<input type="number" min="1" max="200" value={options.doubleEvery} onChange={event => changeOption("doubleEvery", Number(event.target.value))}/></label>}
      </div>
      <label className="quiz-setting-toggle"><input type="checkbox" checked={options.finale} onChange={event => changeOption("finale", event.target.checked)}/>Dernière manche en finale</label>
      {options.finale && <div className="quiz-form-grid">
        <label>Multiplicateur de finale<input type="number" min="1" max="10" value={options.finaleMultiplier} onChange={event => changeOption("finaleMultiplier", Number(event.target.value))}/></label>
        {rules.powersEnabled !== false && <label className="quiz-setting-toggle"><input type="checkbox" checked={options.finalePowers} onChange={event => changeOption("finalePowers", event.target.checked)}/>Pouvoirs autorisés en finale</label>}
      </div>}
      <QuizRuleFields rules={rules} set={changeRule} media={media} player={player}/>
    </fieldset>
  </div>;
}
