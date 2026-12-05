import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Clock3, Eye, Flag, Globe2, Layers3, Lightbulb, LockKeyhole, MessageSquareText, MoveVertical, Rocket, Sparkles, Target, Trophy, Users, WandSparkles, Zap } from "lucide-react";
import { Dialog } from "../../components/common/Dialog.jsx";
import { api } from "../../api.js";
import { quizFormats } from "./catalog.js";
import { quizQuestionCount, quizRoomDefaults, quizRoomDuration, quizRoomPresets, quizRoomSetupIssue } from "./room-setup.js";
import "./quiz-setup.css";

const steps = ["L’ambiance", "Les questions", "Les règles", "C’est parti"];
const formatInfo = {
  qcm: [Target, "Une seule bonne réponse parmi les propositions."],
  boolean: [CheckCircle2, "Une affirmation : vrai ou faux ?"],
  free: [MessageSquareText, "Une réponse à écrire, puis à valider par l’hôte."],
  order: [MoveVertical, "Remettre les éléments dans le bon ordre."],
  visual: [Eye, "Reconnaître une image, par choix ou réponse écrite."],
  multiple: [Layers3, "Plusieurs bonnes réponses à repérer."]
};
const accessOptions = [["public", "Ouvert à tous", "Ton salon apparaît dans la liste.", Globe2], ["private", "Sur invitation", "À partager avec un lien ou un code.", LockKeyhole], ["friends", "Entre amis", "Réservé aux amis de l’hôte.", Users]];
export default function QuizRoomCreator({ data, onClose, onCreated }) {
  const [options, setOptions] = useState(() => quizRoomDefaults(data));
  const [presetId, setPresetId] = useState("friends"), [step, setStep] = useState(0), [furthest, setFurthest] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [surprise, setSurprise] = useState(0);
  const title = useRef(null);
  useEffect(() => { title.current?.focus(); }, [step]);
  const presets = quizRoomPresets.map(row => row.id === "friends" ? { ...row, questions: data.defaultRules?.totalQuestions ?? row.questions, rounds: data.defaultRules?.rounds ?? row.rounds } : row);
  const themes = data.categories.filter(row => !row.parentId);
  const count = quizQuestionCount(data, options.formats, options.themes), minutes = quizRoomDuration(options, data);
  const manual = options.formats.some(id => ["free", "visual"].includes(id));
  const issue = quizRoomSetupIssue(options, data, step);
  function patch(values) {
    setError("");
    setOptions(current => {
      const next = { ...current, ...values };
      if (!next.themes.includes(next.initialTheme)) next.initialTheme = next.themes[0] ?? "";
      return next;
    });
  }
  function preset(id) {
    setPresetId(id); setError("");
    setOptions(current => ({ ...quizRoomDefaults(data, id), name: current.name, visibility: current.visibility }));
  }
  function surpriseMe() {
    const available = quizRoomPresets.filter(row => quizQuestionCount(data, row.formats, themes.map(theme => theme.id)) > 0);
    const choice = available[Math.floor(Math.random() * available.length)];
    if (!choice) return;
    const defaults = quizRoomDefaults(data, choice.id), candidates = themes.filter(row => quizQuestionCount(data, defaults.formats, [row.id]) > 0);
    const first = candidates[Math.floor(Math.random() * candidates.length)];
    setPresetId(choice.id); setOptions(current => ({ ...defaults, name: current.name, visibility: current.visibility, initialTheme: first?.id ?? defaults.initialTheme, themeChoice: "vote" }));
    setSurprise(value => value + 1);
  }
  function move(next) {
    if (busy) return;
    if (next > step && issue) { setError(issue); return; }
    setError(""); setStep(next); setFurthest(value => Math.max(value, next));
  }
  async function submit(event) {
    event.preventDefault();
    if (step < 3) { move(step + 1); return; }
    const problem = quizRoomSetupIssue(options, data, 3);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try { const room = await api("/api/quiz/rooms", { method: "POST", body: JSON.stringify(options) }); onCreated(room); }
    catch (failure) { setError(failure.message); setBusy(false); }
  }
  const tip = !count ? "Ajoute un thème ou un format avec des questions disponibles pour préparer ta partie." : count < options.totalQuestions ? `Ta sélection contient ${count} questions. La partie pourra être raccourcie : varie les thèmes ou réduis le nombre de questions.` : step === 0 ? "Commence par une proposition, puis ajuste chaque détail. Tes amis pourront te rejoindre dès la création du salon." : step === 1 && manual ? "Les réponses libres et certains visuels attendent la validation de l’hôte. Pour une partie entièrement automatique, préfère QCM, vrai/faux, ordre et réponses multiples." : step === 2 ? "Les pouvoirs se choisissent au début de chaque manche. Une dernière manche en finale peut changer la donne." : "Tout le monde devra être connecté et prêt avant le lancement. Il suffit de deux joueurs pour commencer.";
  return <Dialog title="Créer une partie KT Quiz" className="quiz-setup-dialog" onClose={onClose} dismissible={!busy} hideTitle>
    <form className="quiz-setup" onSubmit={submit}>
      <header className="quiz-setup-heading"><span className="quiz-kicker"><Sparkles size={15}/> À chaque groupe son Quiz</span><h2>Prépare une partie qui vous ressemble.</h2><p>Quelques choix, et le salon est prêt à accueillir tes amis.</p></header>
      <nav className="quiz-setup-steps" aria-label="Étapes de création">{steps.map((label, index) => <button type="button" key={label} disabled={busy || index > furthest} aria-current={step === index ? "step" : undefined} onClick={() => move(index)}><b>{index < step ? <Check size={16}/> : `0${index + 1}`}</b><span>{label}</span></button>)}</nav>
      <div className="quiz-setup-layout"><section className="quiz-setup-stage" key={step}>
        <div className="quiz-setup-section-title"><span>Étape {step + 1} sur 4</span><h3 ref={title} tabIndex={-1}>{["Quelle ambiance ce soir ?", "Qu’est-ce qui vous tente ?", "À vous de fixer les règles.", "Votre prochaine partie vous attend."][step]}</h3></div>
        {step === 0 && <>
          <div className="quiz-setup-presets">{presets.map((row, index) => { const Icon = [Zap, Users, Trophy][index]; return <button type="button" className="quiz-setup-preset" aria-pressed={presetId === row.id} key={row.id} onClick={() => preset(row.id)}><Icon size={24}/><small>{row.minutes}</small><strong>{row.name}</strong><span>{row.detail}</span><b>{row.questions} questions · {row.rounds} manches</b>{presetId === row.id && <Check size={16} className="quiz-setup-choice-mark"/>}</button>; })}</div>
          <button type="button" className="secondary quiz-setup-surprise" onClick={surpriseMe}><WandSparkles size={18}/>Surprends-moi<span>Une suggestion avec vote des thèmes</span></button>
          <label className="quiz-setup-field">Nom du salon <small>Facultatif</small><input aria-label="Nom du salon" maxLength={80} value={options.name} onChange={event => patch({ name: event.target.value })} placeholder="Le Quiz du samedi soir…"/></label>
          <fieldset className="quiz-setup-fieldset"><legend>Qui peut vous rejoindre ?</legend><div className="quiz-setup-access">{accessOptions.map(([id, label, detail, Icon]) => <label key={id}><input type="radio" name="quiz-room-visibility" value={id} checked={options.visibility === id} onChange={() => patch({ visibility: id })}/><span><Icon size={19}/><strong>{label}</strong><small>{detail}</small></span></label>)}</div></fieldset>
          <label className="quiz-setup-field">Places <strong>{options.capacity} joueurs maximum</strong><input type="range" min="2" max="16" value={options.capacity} onChange={event => patch({ capacity: Number(event.target.value) })}/></label><div className="quiz-setup-capacity">{[2, 4, 8, 12, 16].map(value => <button type="button" className="secondary" aria-pressed={options.capacity === value} key={value} onClick={() => patch({ capacity: value })}>{value}</button>)}</div>
        </>}
        {step === 1 && <>
          <fieldset className="quiz-setup-fieldset"><legend>Formats des questions</legend><div className="quiz-setup-formats">{quizFormats.map(row => { const [Icon, detail] = formatInfo[row.id], available = quizQuestionCount(data, [row.id], options.themes); return <label key={row.id}><input aria-label={row.name} type="checkbox" checked={options.formats.includes(row.id)} onChange={event => patch({ formats: event.target.checked ? [...options.formats, row.id] : options.formats.filter(id => id !== row.id) })}/><span><Icon size={21}/><strong>{row.name}</strong><small>{detail}</small><b>{available} question(s)</b></span></label>; })}</div></fieldset>
          <fieldset className="quiz-setup-fieldset"><legend>Thèmes autorisés</legend><p>Plusieurs thèmes donnent plus de variété et une plus grande réserve de questions.</p><div className="quiz-setup-themes">{themes.map(row => <label key={row.id}><input aria-label={row.name} type="checkbox" checked={options.themes.includes(row.id)} onChange={event => patch({ themes: event.target.checked ? [...options.themes, row.id] : options.themes.filter(id => id !== row.id) })}/><span><BookOpen size={18}/><strong>{row.name}</strong><small>{quizQuestionCount(data, options.formats, [row.id])} question(s)</small></span></label>)}</div></fieldset>
        </>}
        {step === 2 && <>
          <div className="quiz-setup-number-grid"><label className="quiz-setup-field">Questions<input aria-label="Questions" type="number" min="1" max="200" required value={options.totalQuestions} onChange={event => patch({ totalQuestions: Number(event.target.value) })}/><small>{count} disponibles dans ta sélection</small></label><label className="quiz-setup-field">Manches<input aria-label="Manches" type="number" min="1" max={Math.min(20, options.totalQuestions)} required value={options.rounds} onChange={event => patch({ rounds: Number(event.target.value) })}/><small>Les questions sont réparties entre les manches.</small></label></div>
          <fieldset className="quiz-setup-fieldset"><legend>Comment gagner ?</legend><div className="quiz-setup-access quiz-setup-two">{[["score", "Score total", "Le plus de points à la fin de la partie.", Trophy], ["rounds", "Domination", "Le plus de manches remportées.", Flag]].map(([id, label, detail, Icon]) => <label key={id}><input type="radio" name="quiz-room-victory" checked={options.victory === id} onChange={() => patch({ victory: id })}/><span><Icon size={20}/><strong>{label}</strong><small>{detail}</small></span></label>)}</div></fieldset>
          <div className="quiz-setup-number-grid"><label className="quiz-setup-field">Premier thème<select value={options.initialTheme} onChange={event => patch({ initialTheme: event.target.value })}>{options.themes.map(id => <option key={id} value={id}>{themes.find(row => row.id === id)?.name}</option>)}</select></label><label className="quiz-setup-field">Thèmes suivants<select value={options.themeChoice} onChange={event => patch({ themeChoice: event.target.value })}><option value="random">Au hasard</option><option value="vote">Vote des joueurs</option><option value="first">Choix du premier de la manche</option><option value="last">Choix du dernier de la manche</option></select></label></div>
          <details className="quiz-setup-advanced"><summary><Sparkles size={18}/>Questions doublées et finale</summary><div className="quiz-setup-number-grid"><label className="quiz-setup-field">Questions doublées<select value={options.doubleMethod} onChange={event => patch({ doubleMethod: event.target.value })}><option value="none">Aucune</option><option value="random">Une au hasard par manche</option><option value="last">La dernière de chaque manche</option><option value="every">Une question sur N</option></select></label>{options.doubleMethod === "every" && <label className="quiz-setup-field">Une sur combien ?<input type="number" min="1" max="200" value={options.doubleEvery} onChange={event => patch({ doubleEvery: Number(event.target.value) })}/></label>}</div><label className="quiz-setting-toggle"><input type="checkbox" checked={options.finale} onChange={event => patch({ finale: event.target.checked })}/>Dernière manche en finale</label>{options.finale && <div className="quiz-setup-number-grid"><label className="quiz-setup-field">Multiplicateur de finale<input type="number" min="1" max="10" value={options.finaleMultiplier} onChange={event => patch({ finaleMultiplier: Number(event.target.value) })}/></label><label className="quiz-setting-toggle"><input type="checkbox" checked={options.finalePowers} onChange={event => patch({ finalePowers: event.target.checked })}/>Pouvoirs autorisés en finale</label></div>}</details>
        </>}
        {step === 3 && <div className="quiz-setup-recap"><div className="quiz-setup-ready-mark"><Rocket size={32}/></div><h4>{options.name.trim() || "Votre salon KT Quiz"}</h4><p>Crée le salon, partage son lien et retrouve tes joueurs autour de la table.</p><dl><div><dt>Accès</dt><dd>{accessOptions.find(row => row[0] === options.visibility)?.[1]}</dd></div><div><dt>La partie</dt><dd>{options.totalQuestions} questions · {options.rounds} manches</dd></div><div><dt>Victoire</dt><dd>{options.victory === "score" ? "Score total" : "Domination"}</dd></div><div><dt>Thèmes suivants</dt><dd>{{ random: "Au hasard", vote: "Vote des joueurs", first: "Choix du premier", last: "Choix du dernier" }[options.themeChoice]}</dd></div></dl><div className="quiz-setup-recap-tags">{options.themes.map(id => <span key={id}>{themes.find(row => row.id === id)?.name}</span>)}</div><ul><li><Check size={16}/>Sans mise d’entrée.</li><li><Check size={16}/>Une partie privée reste accessible par lien ou code.</li><li><Check size={16}/>Les règles seront conservées pendant toute la partie.</li></ul></div>}
      </section><aside className="quiz-setup-preview" aria-label="Aperçu de la partie">
        <div className="quiz-setup-preview-top"><span>Votre prochaine table</span><b><span/> Prête à être créée</b></div>
        <div className="quiz-setup-table" key={surprise}><div className="quiz-setup-table-core"><Sparkles size={25}/><strong>KT Quiz</strong><span>{options.name.trim() || quizRoomPresets.find(row => row.id === presetId)?.name}</span></div><div className="quiz-setup-seats" aria-hidden="true">{Array.from({ length: Math.min(options.capacity, 16) }, (_, index) => <i key={index} style={{ "--seat-index": index, "--seat-count": options.capacity }}>{index === 0 ? <Users size={15}/> : index + 1}</i>)}</div></div>
        <div className="quiz-setup-preview-facts"><span><Users size={17}/><b>2 à {options.capacity}</b> joueurs</span><span><Clock3 size={17}/><b>≈ {minutes} min</b>{manual ? "hors validation" : "estimées"}</span><span><BookOpen size={17}/><b>{count}</b> questions disponibles</span></div>
        <div className="quiz-setup-round-track" aria-label={`${options.rounds || 0} manches prévues`}>{Array.from({ length: Math.min(Math.max(0, options.rounds || 0), 20) }, (_, index) => <span key={index} className={options.finale && index === options.rounds - 1 ? "quiz-setup-final-round" : ""}><b>{options.finale && index === options.rounds - 1 ? <Trophy size={14}/> : index + 1}</b><small>{options.finale && index === options.rounds - 1 ? "Finale" : "Manche"}</small></span>)}</div>
        <div className="quiz-setup-tip" role="note"><Lightbulb size={20}/><div><strong>Le petit conseil</strong><p>{tip}</p></div></div>
      </aside></div>
      <footer className="quiz-setup-footer"><div>{error ? <p className="error" role="alert">{error}</p> : <p>{step === 3 ? "Tu pourras lancer la partie quand tout le monde sera prêt." : "Tes choix restent modifiables avant de créer le salon."}</p>}</div><div className="actions">{step > 0 ? <button type="button" className="secondary" disabled={busy} onClick={() => move(step - 1)}><ArrowLeft size={17}/>Précédent</button> : <button type="button" className="secondary" disabled={busy} onClick={onClose}>Annuler</button>}<button type="submit" disabled={busy}>{step === 3 ? <><Rocket size={18}/>{busy ? "Création du salon…" : "Créer la partie"}</> : <>Continuer<ArrowRight size={17}/></>}</button></div></footer>
    </form>
  </Dialog>;
}
