import { MediaPicker } from "../../components/admin/MediaLibrary.jsx";
import QuizPoster from "./QuizPoster.jsx";
import { useEffect, useState } from "react";
import { CalendarDays, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "../../api.js";
import { Dialog } from "../../components/common/Dialog.jsx";
import { QuizAmbienceFields, newQuizAmbience } from "./QuizAmbienceFields.jsx";

export function QuizAmbiences({ media }) {
  const [rows, setRows] = useState([]);
  const [pickingPoster, setPickingPoster] = useState(false);
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const [ambiences, catalog] = await Promise.all([api("/api/quiz/admin/ambiences"), api("/api/quiz")]);
    setRows(ambiences);
    setData(catalog);
  }
  useEffect(() => { load().catch(failure => setError(failure.message)); }, []);

  async function mutate(work, done) {
    setBusy(true);
    setError("");
    try { await work(); await load(); done?.(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  function save() {
    const path = draft.id ? `/api/quiz/admin/ambiences/${draft.id}` : "/api/quiz/admin/ambiences";
    mutate(() => api(path, { method: draft.id ? "PUT" : "POST", body: JSON.stringify(draft) }), () => setDraft(null));
  }
  function open(row) {
    setError("");
    const defaults = data.rules;
    const stored = row.rules ?? {};
    setDraft(structuredClone({ ...row, rules: {
      ...defaults, ...stored,
      durations: { ...defaults.durations, ...stored.durations },
      powers: Object.fromEntries(Object.entries(defaults.powers).map(([id, power]) => [id, { ...power, ...stored.powers?.[id] }]))
    } }));
  }
  return <section className="card quiz-surface">
    <div className="admin-section-heading">
      <div><h2>Ambiances</h2><p>Prépare des règles communes ou ouvre une ambiance Event à tous les joueurs.</p></div>
      <button type="button" disabled={!data || busy} onClick={() => open(newQuizAmbience(data))}><Plus size={17}/>Nouvelle ambiance</button>
    </div>
    {!draft && !deleting && error && <p className="error" role="alert">{error}</p>}
    {data && !rows.length && <p>Aucune ambiance enregistrée.</p>}
    <div className="quiz-ambience-list">{rows.map(row => <article key={row.id} className="quiz-control-record">
      <header><h3>{row.name}</h3>{row.type === "event" && <span className="quiz-event-mark"><CalendarDays size={15}/> Event</span>}</header>
      <p>{row.description}</p><small>{row.rules.totalQuestions} questions · {row.rules.rounds} manches · {row.availableQuestions} questions disponibles · {!row.enabled ? "Masquée" : row.playable ? "Disponible" : "Indisponible — questions insuffisantes"}</small>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => open(row)}><Pencil size={15}/>Modifier</button>
        <button type="button" className="secondary" onClick={() => open({ ...row, id: undefined, revision: undefined, name: `${row.name.slice(0, 70)} (copie)`, enabled: false })}><Copy size={15}/>Dupliquer</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => mutate(() => api(`/api/quiz/admin/ambiences/${row.id}/availability`, { method: "PATCH", body: JSON.stringify({ revision: row.revision, enabled: !row.enabled }) }))}>{row.enabled ? "Désactiver" : "Activer"}</button>
        <button type="button" className="danger" onClick={() => { setError(""); setDeleting(row); }}><Trash2 size={15}/>Supprimer</button>
      </div>
    </article>)}</div>
    {draft && <Dialog title={draft.id ? "Modifier l’ambiance" : "Nouvelle ambiance"} className="quiz-question-dialog" onClose={() => setDraft(null)} dismissible={!busy}>
      <form onSubmit={event => { event.preventDefault(); save(); }}>
        <div className="quiz-ambience-poster-preview"><QuizPoster ambience={draft}/></div><div className="actions"><button type="button" className="secondary" onClick={() => setPickingPoster(true)}>Choisir ou importer l’affiche</button>{draft.posterMediaId && <button type="button" className="secondary" onClick={() => setDraft({ ...draft, posterMediaId: "" })}>Rétablir l’illustration intégrée</button>}</div><label>Illustration intégrée<select value={draft.posterStyle || "express"} onChange={event => setDraft({ ...draft, posterStyle: event.target.value })}><option value="express">Chronomètre</option><option value="friends">Les amis</option><option value="challenge">Trophée</option></select></label>
        <label>Décor de l’ambiance<select aria-label="Décor de l’ambiance" value={draft.scenePreset ?? "inherit"} onChange={event => setDraft(current => ({ ...current, scenePreset: event.target.value }))}>{[["inherit","Décor général"],["classic","Saphir et or"],["christmas","Noël"],["halloween","Halloween"],["birthday","Anniversaire"]].map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <div className="quiz-form-grid">
          <label>Nom<input required maxLength={80} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          <label>Type<select aria-label="Type" value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value })}><option value="classic">Classique</option><option value="event">Event</option></select></label>
        </div>
        <label>Description<textarea rows={2} maxLength={500} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })}/></label>
        <label className="quiz-setting-toggle"><input type="checkbox" checked={draft.enabled} onChange={event => setDraft({ ...draft, enabled: event.target.checked })}/>Visible dans le choix d’émission</label>
        <p>Si la réserve est insuffisante, l’émission reste visible en grisé jusqu’à la publication de suffisamment de questions compatibles.</p>
        <QuizAmbienceFields value={draft} onChange={setDraft} data={data} media={media}/>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>Enregistrer l’ambiance</button>
      </form>
    </Dialog>}
    {pickingPoster && draft && <MediaPicker selectionEndpoint="/api/quiz/admin/media" uploadPath="/api/quiz/admin/media" onClose={() => setPickingPoster(false)} onSelect={image => { setDraft(current => ({ ...current, posterMediaId: image.id })); setPickingPoster(false); }}/> }
    {deleting && <Dialog title="Supprimer l’ambiance" onClose={() => setDeleting(null)} dismissible={!busy}>
      <p>Supprimer « {deleting.name} » de la liste des ambiances ? Les salons existants gardent leurs règles.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="danger" disabled={busy} onClick={() => mutate(() => api(`/api/quiz/admin/ambiences/${deleting.id}`, { method: "DELETE" }), () => setDeleting(null))}>Supprimer définitivement</button>
    </Dialog>}
  </section>;
}
