import { useQuizFormats } from "./useQuizFormats.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { useId } from "react";
import { Check, CircleAlert, Lock, Minus } from "lucide-react";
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
  return { name: "", description: "", type: "classic", enabled: false, rules, options: { formats, themes, initialTheme: "random", victory: "score", themeChoice: "random", doubleMethod: "none", doubleEvery: 5, finale: false, finalePowers: true, finaleMultiplier: 1 } };
}

function QuestionChoice({ name, count, selected, unavailable = false, onToggle }) {
  const id = useId();
  const Icon = unavailable ? Lock : selected ? Check : Minus;
  return <button type="button" className="quiz-question-choice" aria-pressed={selected}
    aria-labelledby={`${id}-name`} aria-describedby={unavailable || count != null ? `${id}-details` : undefined}
    disabled={unavailable && !selected} onClick={onToggle}>
    <span className="quiz-question-choice-icon"><Icon size={16} aria-hidden="true"/></span>
    <span className="quiz-question-choice-copy">
      <strong id={`${id}-name`}>{name}</strong>
      {(unavailable || count != null) && <small id={`${id}-details`}>{unavailable ? "Catégorie indisponible" : `${count} question${count === 1 ? "" : "s"} compatible${count === 1 ? "" : "s"}`}</small>}
    </span>
    <span className="quiz-question-choice-state" aria-hidden="true">{selected ? "Inclus" : unavailable ? "Fermé" : "Exclu"}</span>
  </button>;
}

function ChoiceGroup({ title, selected, available, onChange, children }) {
  const heading = useId();
  const allIncluded = available.every(id => selected.includes(id));
  return <section className="quiz-choice-group" aria-labelledby={heading}>
    <div className="quiz-choice-heading">
      <h3 id={heading}>{title} <small>{selected.filter(id => available.includes(id)).length}/{available.length}</small></h3>
      <div className="quiz-choice-actions">
        <button type="button" className="secondary" aria-label={`Tout inclure · ${title}`} disabled={allIncluded} onClick={() => onChange([...new Set([...selected, ...available])])}>Tout inclure</button>
        <button type="button" className="secondary" aria-label={`Tout exclure · ${title}`} disabled={!selected.length} onClick={() => onChange([])}>Tout exclure</button>
      </div>
    </div>
    <div className="quiz-choice-grid">{children}</div>
  </section>;
}

export function QuizAmbienceFields({ value, onChange, data, media, player = false }) {
  const quizFormats = useQuizFormats();
  const { t } = useLocale();
  const { rules, options } = value;
  const difficulties = options.difficulties ?? ["easy", "medium", "hard"];
  const availableThemes = data.categories.filter(row => row.enabled !== false).map(row => row.id);
  const formatIds = quizFormats.map(row => row.id);
  const count = quizQuestionCount(data, options.formats, options.themes, difficulties);
  const shortfall = Math.max(0, rules.totalQuestions - count);
  const canPlay = !shortfall;
  const ReserveIcon = canPlay ? Check : CircleAlert;
  const changeRule = (key, next) => onChange({ ...value, rules: { ...rules, [key]: next } });
  const changeOption = (key, next) => onChange({ ...value, options: { ...options, [key]: next } });
  function toggle(key, id) {
    const selected = options[key];
    changeOption(key, selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  }
  return <div className="quiz-ambience-fields">
    <fieldset className="quiz-question-selection"><legend>Questions et catégories</legend>
      <ChoiceGroup title="Formats de réponse" selected={options.formats} available={formatIds} onChange={next => changeOption("formats", next)}>
        {quizFormats.map(row => <QuestionChoice key={row.id} name={row.name} selected={options.formats.includes(row.id)} onToggle={() => toggle("formats", row.id)}/>)}
      </ChoiceGroup>
      {!options.formats.includes("qcm") && options.formats.includes("free") && <p>Les QCM sont aussi proposés en réponse libre, sans les choix. La bonne réponse sert de référence ; les autres réponses sont soumises à la validation de l’hôte.</p>}
      <ChoiceGroup title={t("Difficultés")} selected={difficulties} available={["easy", "medium", "hard"]} onChange={next => changeOption("difficulties", next)}>
        {[["easy", "Facile"], ["medium", "Moyen"], ["hard", "Difficile"]].map(([id, label]) => <QuestionChoice key={id} name={t(label)} selected={difficulties.includes(id)} onToggle={() => changeOption("difficulties", difficulties.includes(id) ? difficulties.filter(value => value !== id) : [...difficulties, id])}/>)}
      </ChoiceGroup>
      <ChoiceGroup title="Catégories" selected={options.themes} available={availableThemes} onChange={next => changeOption("themes", next)}>
        {data.categories.map(row => <QuestionChoice key={row.id}
          name={row.parentId ? `${data.categories.find(parent => parent.id === row.parentId)?.name ?? "Sous-catégorie"} / ${row.name}` : row.name}
          count={quizQuestionCount(data, options.formats, [row.id], difficulties)}
          selected={options.themes.includes(row.id)} unavailable={row.enabled === false}
          onToggle={() => toggle("themes", row.id)}/>)}
      </ChoiceGroup>
      <div className={`quiz-question-reserve ${canPlay ? "quiz-question-reserve-ready" : ""}`} role="status">
        <ReserveIcon size={20} aria-hidden="true"/>
        <div>
          <strong>{count} question{count === 1 ? "" : "s"} compatible{count === 1 ? "" : "s"} · {rules.totalQuestions} requise{rules.totalQuestions === 1 ? "" : "s"}</strong>
          <small>{canPlay ? "La réserve est suffisante." : !options.formats.length || !options.themes.length
            ? "Inclus au moins un format et une catégorie."
            : `Il manque ${shortfall} question${shortfall === 1 ? "" : "s"}. Inclus plus de formats ou de catégories, ou réduis la taille de la partie.`}</small>
        </div>
      </div>
    </fieldset>
    <fieldset><legend>Déroulement et score</legend>
      <div className="quiz-form-grid">
        <label>Mode de victoire<select value={options.victory} onChange={event => changeOption("victory", event.target.value)}><option value="score">Score total</option><option value="rounds">Manches gagnées</option></select></label>
        <label>Premier thème<select aria-label="Premier thème" value={options.themes.includes(options.initialTheme) ? options.initialTheme : "random"} onChange={event => changeOption("initialTheme", event.target.value)}><option value="random">Aléatoire</option>{options.themes.map(id => <option key={id} value={id}>{data.categories.find(row => row.id === id)?.name ?? id}</option>)}</select></label>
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
