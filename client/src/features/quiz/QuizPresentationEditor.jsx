import { quizPresentationTiming } from "./presentation-timing.js";
import QuizStagePreview, { quizPreviewRoom } from "./presentation/QuizStagePreview.jsx";
import { quizPowers } from "./catalog.js";
import { useState } from "react";
import { getToken, API_URL } from "../../api.js";
import { MediaLibrary } from "../../components/admin/MediaLibrary.jsx";
import { Dialog } from "../../components/common/Dialog.jsx";
import { QuizStageDecor, QuizSceneOverlay } from "./presentation/QuizStage.jsx";
import { useQuizPresentation } from "./presentation/useQuizPresentation.js";
import { useEffect } from "react";
import { quizStageResources } from "./presentation/QuizStageResource.jsx";

const durations = [["introMs", "Ouverture"], ["roundIntroMs", "Annonce de manche"], ["questionIntroMs", "Introduction de question"], ["suspenseMs", "Suspense"], ["roundResultsMs", "Fin de manche"], ["finaleMs", "Cérémonie"]];
const scenes = ["intro", "round-intro", "draft", "preparation", "question-intro", "answer", "locked", "correction", "summary", "theme", "finale", "results"];
const sceneNames = { intro: "Ouverture", "round-intro": "Annonce de manche", draft: "Distribution", preparation: "Préparation", "question-intro": "Nouvelle question", answer: "Réflexion", locked: "Suspense", correction: "Correction", summary: "Fin de manche", theme: "Choix du thème", finale: "Cérémonie", results: "Résultats" };
const resourceNames = { ...quizStageResources, ...Object.fromEntries(scenes.flatMap(id => [[`music-${id}`, `Musique · ${sceneNames[id]}`], [`sound-${id}`, `Effet · ${sceneNames[id]}`], [`voice-${id}`, `Annonce · ${sceneNames[id]}`]])) };
export default function QuizPresentationEditor({ settings, onSave }) {
  const [value, setValue] = useState(settings.presentation), [preview, setPreview] = useState(null), [now, setNow] = useState(Date.now());
  const [effect, setEffect] = useState("shield");
  const [selecting, setSelecting] = useState(""), [assetKey, setAssetKey] = useState("background"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const { scene, preferences, update, cue } = useQuizPresentation(preview, now);
  useEffect(() => { if (!preview) return; const timer = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(timer); }, [preview]);
  const patch = change => setValue(current => ({ ...current, ...change }));
  async function upload(file) {
    if (!file) return; setBusy(true); setError("");
    try { const response = await fetch(`${API_URL}/api/quiz/admin/presentation-media`, { method: "POST", credentials: "include", headers: { "Content-Type": file.type || "audio/mpeg", "X-File-Name": encodeURIComponent(file.name), ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) }, body: file }); const result = await response.json(); if (!response.ok) throw Error(result.error); patch({ assets: { ...value.assets, [assetKey]: result.url } }); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  function play(id) {
    const time = Date.now(); setNow(time);
    const duration = id === "intro" ? quizPresentationTiming(value).introMs : id === "finale" ? value.finaleMs : 5000;
    setPreview(quizPreviewRoom(id, time, duration, quizPresentationTiming(value), settings.rules?.powers ?? {}, effect));
  }
  return <section className="card quiz-surface"><h2>Mise en scène</h2><p>Modifications appliquées aux nouvelles parties.</p>{error && <p role="alert" className="error">{error}</p>}
    <label><input type="checkbox" checked={value.enabled} onChange={event => patch({ enabled: event.target.checked })}/>Activer les séquences collectives</label>
    <label><input type="checkbox" checked={value.compactTransitions !== false} onChange={event => patch({compactTransitions:event.target.checked})}/>Transitions regroupées</label><p>Ouverture limitée à trois secondes ; annonces de manche et de question intégrées aux écrans précédents.</p>
    <label>Décor par défaut<select aria-label="Décor par défaut" value={value.preset} onChange={event => patch({ preset: event.target.value })}>{[["classic", "Saphir et or"], ["christmas", "Noël"], ["halloween", "Halloween"], ["birthday", "Anniversaire"]].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    <div className="quiz-form-grid">{durations.map(([key, label]) => <label key={key}>{label} (secondes)<input aria-label={`${label} (secondes)`} disabled={value.compactTransitions !== false && ["roundIntroMs","questionIntroMs"].includes(key)} type="number" min="0" max="30" step=".1" value={value[key] / 1000} onChange={event => patch({ [key]: Math.round(Number(event.target.value) * 1000) })}/></label>)}</div>
    {[["lightIntensity", "Lumières"], ["particles", "Particules"]].map(([key, label]) => <label key={key}>{label}<input type="range" min="0" max="1" step=".05" value={value[key]} onChange={event => patch({ [key]: Number(event.target.value) })}/></label>)}
    <div className="quiz-form-grid"><label>Nombre de projecteurs<input type="number" min="2" max="12" value={value.projectorCount ?? 6} onChange={event => patch({ projectorCount: Number(event.target.value) })}/></label><label>Angle de balayage<input type="range" min="0" max="40" value={value.projectorAngle ?? 18} onChange={event => patch({ projectorAngle: Number(event.target.value) })}/></label>{[0, 1].map(index => <label key={index}>Éclairage {index + 1}<input type="color" value={value.lightColors?.[index] ?? ["#FFD276", "#175CFF"][index]} onChange={event => { const colors = [...(value.lightColors?.length ? value.lightColors : ["#FFD276", "#175CFF"])]; colors[index] = event.target.value; patch({ lightColors: colors }); }}/></label>)}<button type="button" className="secondary" onClick={() => patch({ lightColors: [] })}>Utiliser les couleurs du thème</button></div>
    <label><input type="checkbox" checked={value.announcements} onChange={event => patch({ announcements: event.target.checked })}/>Annonces autorisées</label><label><input type="checkbox" checked={value.showDifficulty} onChange={event => patch({ showDifficulty: event.target.checked })}/>Afficher la difficulté</label>
    <h3>Ressources du plateau</h3><label>Élément<select value={assetKey} onChange={event => setAssetKey(event.target.value)}>{Object.entries({ ...resourceNames, ...Object.fromEntries(quizPowers.map(power => [`sound-${power.id}`, `Effet · ${power.name}`])) }).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    {assetKey.startsWith("music-") || assetKey.startsWith("sound-") || assetKey.startsWith("voice-") ? <label>Importer un son original ou autorisé (20 Mio maximum)<input type="file" accept="audio/mpeg,audio/ogg,audio/wav" disabled={busy} onChange={event => upload(event.target.files[0])}/></label> : <button type="button" className="secondary" onClick={() => setSelecting(assetKey)}>Choisir dans la médiathèque</button>}
    {value.assets[assetKey] && <p>Ressource personnalisée sélectionnée <button type="button" className="secondary" onClick={() => patch({ assets: { ...value.assets, [assetKey]: "" } })}>Rétablir la ressource intégrée</button></p>}
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await onSave({ presentation: value }); } catch (failure) { setError(failure.message); } finally { setBusy(false); } }}>Enregistrer la mise en scène</button>
    <h3>Prévisualisation locale</h3><label>Pouvoir à prévisualiser<select value={effect} onChange={event => setEffect(event.target.value)}>{quizPowers.map(power => <option key={power.id} value={power.id}>{power.name}</option>)}</select></label><p>Choisissez « Préparation » pour déclencher son animation ; les illustrations se configurent dans les réglages des pouvoirs.</p><div className="actions">{scenes.map(id => <button key={id} type="button" className="secondary" onClick={() => play(id)}>{sceneNames[id]}</button>)}</div>
    {preview && <><div className="actions"><button type="button" onClick={() => cue(preview.phase === "preparation" ? effect : preview.phase)}>Écouter le son</button><button type="button" onClick={() => update({ speech: !preferences.speech })}>Annonceur : {preferences.speech ? "actif" : "inactif"}</button><button type="button" onClick={() => setPreview(null)}>Arrêter la prévisualisation</button></div><label>Position dans la séquence<input type="range" min="0" max={Math.max(1, preview.until - preview.phaseStartedAt)} step="100" value={Math.min(Math.max(0, now - preview.phaseStartedAt), preview.until - preview.phaseStartedAt)} onChange={event => { const time = Date.now(); const start = time - Number(event.target.value); setNow(time); setPreview(quizPreviewRoom(preview.phase, start, preview.until - preview.phaseStartedAt, value, settings.rules?.powers ?? {}, effect)); }}/></label><QuizStagePreview room={preview} scene={scene} preferences={preferences} now={now} effect={effect}/></>}
    {selecting && <Dialog title="Choisir une illustration" onClose={() => setSelecting("")}><MediaLibrary selectionEndpoint="/api/quiz/admin/media" onSelect={row => { patch({ assets: { ...value.assets, [selecting]: row.image } }); setSelecting(""); }}/></Dialog>}
  </section>;
}
