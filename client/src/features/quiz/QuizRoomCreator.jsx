import { QuizRepetitionChoice } from "./QuizRepetition.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { quizDurationEstimate, quizDurationLabel } from "./quiz-room-timing.js";
import "./quiz-comfort.css";
import "./quiz-review.css";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, Clock3, Globe2, LockKeyhole, Rocket, Settings, Sparkles, Trophy, Users, WandSparkles } from "lucide-react";
import { Dialog } from "../../components/common/Dialog.jsx";
import { api } from "../../api.js";
import { QuizAmbienceFields, newQuizAmbience } from "./QuizAmbienceFields.jsx";
import { quizQuestionCount, quizRoomDuration } from "./room-setup.js";
import "./quiz-setup.css";
import QuizRoundTrack from "./QuizRoundTrack.jsx";

const steps = ["Le salon", "L’ambiance", "Les règles", "Récapitulatif"];
const accessOptions = [["public", "Ouvert à tous", "Ton salon apparaît dans la liste.", Globe2], ["private", "Sur invitation", "À partager avec un lien ou un code.", LockKeyhole], ["friends", "Entre amis", "Réservé aux amis de l’hôte.", Users]];
export default function QuizRoomCreator({ data, user, room, initialAmbienceId, onClose, onCreated }) {
  const { t } = useLocale();
  const saved = room?.configuration;
  const presets = data.ambiences ?? [];
  const savedPreset = saved?.id && !presets.some(row => row.id === saved.id) ? saved : null;
  const choices = savedPreset ? [...presets, savedPreset] : presets;
  const [name, setName] = useState(room?.name ?? `Salon de ${user.pseudo || "Joueur"}`);
  const [capacity, setCapacity] = useState(room?.options.capacity ?? 8);
  const [visibility, setVisibility] = useState(room?.options.visibility ?? "public");
  const [presetId, setPresetId] = useState(saved?.id ?? (saved?.type === "custom" || room && !saved ? "custom" : presets.find(row => row.id === initialAmbienceId && row.playable !== false)?.id ?? presets.find(row => row.playable !== false)?.id ?? "custom"));
  const [repetitionMode, setRepetitionMode] = useState(saved?.rules.repetitionMode ?? data.rules?.repetitionMode ?? "normal");
  const [hostAdvance,setHostAdvance]=useState(room?.options.hostAdvance ?? true);
  const [autoStart, setAutoStart] = useState(saved?.rules.autoStart ?? data.rules?.autoStart ?? false);
  const [autoStartSeconds, setAutoStartSeconds] = useState(saved?.rules.autoStartSeconds ?? data.rules?.autoStartSeconds ?? 5);
  const [validationOverride, setValidationOverride] = useState(null);
  const [custom, setCustom] = useState(() => {
    if (saved?.type === "custom") return structuredClone(saved);
    const defaults = newQuizAmbience(data);
    defaults.name = "Personnalisée";
    return room && !saved ? { ...defaults, rules: { ...defaults.rules, totalQuestions: room.options.totalQuestions, rounds: room.options.rounds }, options: { ...defaults.options, ...room.options } } : defaults;
  });
  const [step, setStep] = useState(0), [furthest, setFurthest] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const title = useRef(null);
  const layout = useRef(null);
  useEffect(() => { layout.current?.scrollTo(0, 0); title.current?.focus({ preventScroll: true }); }, [step]);
  const configuration = presetId === "custom" ? custom : choices.find(row => row.id === presetId) ?? custom;
  const { rules, options } = configuration;
  const validationMode = validationOverride ?? rules.validationMode ?? "host";
  const count = quizQuestionCount(data, options.formats, options.themes, options.difficulties);
  const minutes = quizDurationLabel(quizDurationEstimate({ ...configuration, rules: { ...rules, validationMode }, finalReview: true }, data.presentation));
  const manual = options.formats.some(id => ["free", "visual"].includes(id));
  function choose(id) { setPresetId(id); setError(""); }
  function surpriseMe() {
    const available = presets.filter(row => row.id !== presetId && quizQuestionCount(data, row.options.formats, row.options.themes, row.options.difficulties) >= row.rules.totalQuestions);
    if (available.length) choose(available[Math.floor(Math.random() * available.length)].id);
  }
  function issue() {
    if (step === 0 && capacity < (room?.players.length ?? 2)) return "La capacité est inférieure au nombre de joueurs déjà présents.";
    if (step < 2) return "";
    if (!options.formats.length || !options.themes.length) return "Choisis au moins un format et une catégorie.";
    if (rules.rounds > rules.totalQuestions) return "Chaque manche doit contenir au moins une question.";
    if (rules.inventorySize > rules.offeredCards) return "Le nombre de cartes à choisir dépasse le nombre de cartes proposées.";
    if (count < rules.totalQuestions) return `Il faut ${rules.totalQuestions} questions compatibles. La réserve en contient ${count}.`;
    return "";
  }
  function move(next) {
    if (busy) return;
    if (next > step && issue()) { setError(issue()); return; }
    setError(""); setStep(next); setFurthest(value => Math.max(value, next));
  }
  async function submit(event) {
    event.preventDefault();
    if (step < 3) { move(step + 1); return; }
    if (issue()) { setError(issue()); return; }
    setBusy(true); setError("");
    try {
      const payload = { name, hostAdvance, capacity, visibility, validationMode, repetitionMode, autoStart, autoStartSeconds, finalReview: true, ambienceId: presetId, ...(presetId === "custom" ? { configuration } : {}) };
      const next = await api(room ? `/api/quiz/rooms/${room.code}` : "/api/quiz/rooms", { method: room ? "PATCH" : "POST", body: JSON.stringify(payload) });
      onCreated(next);
    } catch (failure) { setError(failure.message); setBusy(false); }
  }
  return <Dialog title={room ? "Configurer le salon" : "Créer une partie"} className="quiz-setup-dialog" onClose={onClose} dismissible={!busy} hideTitle>
    <form className="quiz-setup" onSubmit={submit}>
      <header className="quiz-setup-heading"><h2>{room ? "Configurer le salon" : "Créer une partie"}</h2></header>
      <nav className="quiz-setup-steps" aria-label="Étapes de création">{steps.map((label, index) => <button type="button" key={label} disabled={busy || index > furthest || index > step + 1} aria-current={step === index ? "step" : undefined} onClick={() => move(index)}><b>{index < step ? <Check size={16}/> : index + 1}</b><span>{label}</span></button>)}</nav>
      <div className="quiz-setup-layout" ref={layout}><section className="quiz-setup-stage" key={step}>
        <div className="quiz-setup-section-title"><h3 ref={title} tabIndex={-1}>{["Qui peut rejoindre le salon ?", "Choisis une ambiance", "Règles de la partie", "Récapitulatif du salon"][step]}</h3></div>
        {step === 0 && <>
          <label className="quiz-setup-field">Nom du salon<input maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder={`Salon de ${user.pseudo || "Joueur"}`}/></label>
          <fieldset className="quiz-setup-fieldset"><legend>Visibilité</legend><div className="quiz-setup-access">{accessOptions.map(([id, label, detail, Icon]) => <label key={id}><input type="radio" name="quiz-room-visibility" value={id} checked={visibility === id} onChange={() => setVisibility(id)}/><span><Icon size={19}/><strong>{label}</strong><small>{detail}</small></span></label>)}</div></fieldset>
          <label className="quiz-setup-field"><input type="checkbox" checked={hostAdvance} onChange={event=>setHostAdvance(event.target.checked)}/>L’hôte lance la suite après chaque correction et bilan de manche</label>
          <label className="quiz-setup-field">Places <strong>{capacity} joueurs maximum</strong><input type="range" min="2" max="16" value={capacity} onChange={event => setCapacity(Number(event.target.value))}/></label>
          <div className="quiz-setup-capacity">{[2, 4, 8, 12, 16].map(value => <button type="button" className="secondary" aria-pressed={capacity === value} key={value} onClick={() => setCapacity(value)}>{value}</button>)}</div>
        </>}
        {step === 1 && <>
          <div className="quiz-setup-presets">{choices.map(row => {
            const Icon = row.type === "event" ? CalendarDays : Trophy;
            return <button type="button" className="quiz-setup-preset" disabled={quizQuestionCount(data, row.options.formats, row.options.themes, row.options.difficulties) < row.rules.totalQuestions} aria-pressed={presetId === row.id} key={row.id} onClick={() => choose(row.id)}>
              <Icon size={23}/>{row.type === "event" && <span className="quiz-event-mark">Event</span>}
              <strong>{row.name}</strong><span>{row.description}</span>
              <b>{row.rules.totalQuestions} questions · {row.rules.rounds} manches</b>{quizQuestionCount(data, row.options.formats, row.options.themes, row.options.difficulties) < row.rules.totalQuestions && <small>{t("Indisponible — questions insuffisantes")}</small>}
            </button>;
          })}
          <button type="button" className="quiz-setup-preset" aria-pressed={presetId === "custom"} onClick={() => choose("custom")}><Settings size={23}/><strong>Personnalisée</strong><span>Choisis les catégories, les pouvoirs, les durées et les scores.</span></button></div>
          {presets.length > 1 && <button type="button" className="secondary quiz-setup-surprise" onClick={surpriseMe}><WandSparkles size={18}/>Surprends-moi</button>}
        </>}
        {step === 2 && (presetId === "custom"
          ? <QuizAmbienceFields value={custom} onChange={setCustom} data={data} player/>
          : <div className="quiz-setup-recap"><h4>{configuration.name}</h4><p>{configuration.description}</p><p>{rules.totalQuestions} questions · {rules.rounds} manches · {rules.powersEnabled === false ? "sans pouvoirs" : "avec pouvoirs"}</p><p>Pour modifier ces règles, choisis « Personnalisée ».</p></div>)}
        {step === 2 && <QuizRepetitionChoice value={repetitionMode} onChange={setRepetitionMode}/>}
        {step === 2 && <div className="quiz-auto-setting"><label><input type="checkbox" checked={autoStart} onChange={event => setAutoStart(event.target.checked)}/>{t("Démarrage automatique lorsque tous les joueurs sont prêts")}</label>{autoStart && <label>{t("Décompte de lancement (secondes)")}<input aria-label={t("Décompte de lancement (secondes)")} type="number" min="3" max="15" value={autoStartSeconds} onChange={event => setAutoStartSeconds(Number(event.target.value))}/></label>}</div>}
        {step === 2 && <div className="quiz-verdict-setting"><label>Validation des réponses<select aria-label="Validation des réponses" value={validationMode} onChange={event => setValidationOverride(event.target.value)}><option value="host">Validation par hôte</option><option value="players">Validation par joueurs</option></select></label><p>{validationMode === "players" ? "Un vote par joueur, uniquement sur les réponses des autres." : "L’hôte tranche les réponses non reconnues automatiquement."}</p>{validationMode === "players" && <details><summary>Règles du vote</summary><p>Accepter : +1, refuser : −1. En cas d’égalité, le vote de l’hôte compte double. Pour sa réponse, un arbitre tiré au sort le remplace. Sans vote décisif, la réponse est refusée.</p></details>}<p>En fin de partie, l’hôte a deux minutes pour ajuster les points.</p></div>}
        {step === 3 && <div className="quiz-setup-recap"><div className="quiz-setup-ready-mark"><Rocket size={30}/></div>
          <h4>{name.trim() || `Salon de ${user.pseudo || "Joueur"}`}</h4>
          <dl><div><dt>Accès</dt><dd>{accessOptions.find(row => row[0] === visibility)?.[1]}</dd></div><div><dt>Ambiance</dt><dd>{configuration.name || "Personnalisée"}</dd></div><div><dt>La partie</dt><dd>{rules.totalQuestions} questions · {rules.rounds} manches</dd></div><div><dt>Victoire</dt><dd>{options.victory === "score" ? "Score total" : "Manches gagnées"}</dd></div></dl>
          <div className="quiz-setup-recap-tags">{options.themes.map(id => <span key={id}>{data.categories.find(row => row.id === id)?.name ?? id}</span>)}</div>
        </div>}
      </section><aside className="quiz-setup-preview" aria-label="Aperçu de la partie">

        <div className="quiz-setup-table" key={presetId}><div className="quiz-setup-table-core"><Sparkles size={25}/><strong>{name.trim() || configuration.name}</strong></div><div className="quiz-setup-seats" aria-hidden="true">{Array.from({ length: Math.min(capacity, 16) }, (_, index) => <i key={index} style={{ "--seat-index": index, "--seat-count": capacity }}>{index === 0 ? <Users size={15}/> : index + 1}</i>)}</div></div>
        <div className="quiz-setup-preview-facts"><span><Users size={17}/><b>2 à {capacity}</b> joueurs</span><span><Clock3 size={17}/><b>≈ {minutes}</b>estimées</span><span><BookOpen size={17}/><b>{count}</b> questions disponibles</span></div>
        <QuizRoundTrack total={rules.totalQuestions} rounds={rules.rounds} finale={options.finale}/>

      </aside></div>
      <footer className="quiz-setup-footer"><div>{error ? <p className="error" role="alert">{error}</p> : <p>{step === 3 ? "Tu pourras lancer la partie quand tout le monde sera prêt." : ""}</p>}</div><div className="actions">{step > 0 ? <button type="button" className="secondary" disabled={busy} onClick={() => move(step - 1)}><ArrowLeft size={17}/>Précédent</button> : <button type="button" className="secondary" disabled={busy} onClick={onClose}>Annuler</button>}<button type="submit" disabled={busy}>{step === 3 ? <><Rocket size={18}/>{busy ? "Enregistrement…" : room ? "Enregistrer le salon" : "Créer la partie"}</> : <>Continuer<ArrowRight size={17}/></>}</button></div></footer>
    </form>
  </Dialog>;
}
