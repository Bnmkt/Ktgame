import { useQuizFormats } from "./useQuizFormats.js";
import { useQuizImmersive } from "./quiz-immersive.js";
import { QuizCategoryPicker } from "./QuizCategoryPicker.jsx";
import { QuizLocationRegionEditor } from "./QuizLocation.jsx";
import { isQuizLocation } from "./quiz-location.js";
import { useState, useId } from "react";
import { QuizQuestionPreview } from "./QuizQuestionPreview.jsx";
import "./quiz-question-editor.css";
import { ImagePlus } from "lucide-react";
import { API_URL } from "../../api.js";
import { MediaPicker } from "../../components/admin/MediaLibrary.jsx";
import { Dialog } from "../../components/common/Dialog.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { quizAnswerKind, quizDifficultyPoints } from "./catalog.js";
import { quizQuestionIssue } from "./question-validation.js";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
export function QuizQuestionEditor({ question, categories, questionCounts = new Map(), media, onSave, onClose, contribution = false, canImportMedia = false, onMediaImported }) {
  const quizFormats = useQuizFormats();
  useQuizImmersive(true);
  const { t } = useLocale();
  const [tab, setTab] = useState("edit");
  const tabId = useId();
  const [draft, setDraft] = useState(() => question ? { ...structuredClone(question), options: question.format === "order" && question.solution.optionIds?.length ? [...question.solution.optionIds.map(id => question.options.find(option => option.id === id)).filter(Boolean), ...question.options.filter(option => !question.solution.optionIds.includes(option.id))] : structuredClone(question.options) } : { format: "qcm", status: "draft", prompt: quizFormats.find(row=>row.id==="qcm")?.prompt ?? "", explanation: "", source: "", verifiedAt: "", categoryId: categories.find(row => row.enabled)?.id ?? "", difficulty: "medium", points: quizDifficultyPoints.medium, answerMode: "qcm", mediaId: "", options: ["a", "b", "c", "d"].map(id => ({ id, text: "" })), solution: { optionIds: [] } });
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const [picking, setPicking] = useState(false), [selectedImage, setSelectedImage] = useState(null);
  const image = selectedImage?.id === draft.mediaId ? selectedImage : media.find(row => row.id === draft.mediaId);
  const set = (key, value) => { setError(""); setDraft(current => ({ ...current, [key]: value, ...(key === "difficulty" ? { points: quizDifficultyPoints[value] } : {}) })); };
  const kind = quizAnswerKind(draft);
  const formatDefinition = quizFormats.find(row=>row.id===draft.format), proposedPrompt = formatDefinition?.prompt;
  const solution = kind === "order" ? { optionIds: draft.options.map(option => option.id) } : draft.solution;
  const questionData = { ...draft, solution: draft.format === "locate" ? { ...solution, recognitionWeight: solution.recognitionWeight ?? .5 } : solution };
  const blankOption = (option, index) => ({ ...option, text: option.text || `Proposition ${index + 1}` });
  const previewOptions = (kind === "order" ? [...draft.options.slice(1), ...draft.options.slice(0, 1)] : draft.options).map(blankOption);
  const preview = { ...questionData, id: undefined, options: previewOptions };
  async function save(status) {
    const issue = quizQuestionIssue(questionData, { publication: status !== "draft" });
    if (issue) { setError(issue); setTab("edit"); return; }
    setSaving(true); setError("");
    try { await onSave({ ...questionData, status }); onClose(); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }
  function removeOption(id) { setDraft(current => ({ ...current, options: current.options.filter(option => option.id !== id), solution: { ...current.solution, optionIds: current.solution.optionIds?.filter(value => value !== id) ?? [] } })); }
  function moveOption(index, delta) { const options = [...draft.options]; [options[index], options[index + delta]] = [options[index + delta], options[index]]; set("options", options); }
  function changeKind(next) { setDraft(current => ({ ...current, ...next, prompt: next.format && (!current.prompt.trim() || current.prompt === quizFormats.find(row=>row.id===current.format)?.prompt) ? quizFormats.find(row=>row.id===next.format)?.prompt ?? "" : current.prompt, solution: ["pinpoint", "locate"].includes(next.format ?? current.format) ? { region: null, aspect: 1, falloff: .25, ...((next.format ?? current.format) === "locate" ? { reference: "", variants: [], recognitionWeight: .5 } : {}) } : { optionIds: [], reference: "", value: null } })); }
  return <><Dialog title={`${t(question ? "Modifier la question" : "Nouvelle question")}${!contribution && draft.format === "locate" && draft.solution?.reference ? ` · ${draft.solution.reference}` : ""}`} className="quiz-question-dialog quiz-question-workbench" layerClassName="quiz-editor-layer" onClose={onClose} dismissible={!saving && !picking}><form onSubmit={event => { event.preventDefault(); save(draft.status); }}><div className="quiz-editor-toolbar"><div className="quiz-editor-tabs" role="tablist" aria-label="Éditeur de question">{[["edit", "Édition"], ["preview", "Prévisualisation"]].map(([id, label]) => <button key={id} type="button" role="tab" id={`${tabId}-${id}`} aria-selected={tab === id} aria-controls={`${tabId}-${id}-panel`} tabIndex={tab === id ? 0 : -1} className={tab === id ? "" : "secondary"} onClick={() => setTab(id)} onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "edit" : event.key === "End" ? "preview" : tab === "edit" ? "preview" : "edit"; setTab(next); document.getElementById(`${tabId}-${next}`)?.focus(); } }}>{label}</button>)}</div><QuizQuestionReference id={question?.id} revision={question?.revision}/></div><div className="quiz-editor-scroll"><div role="tabpanel" id={`${tabId}-edit-panel`} aria-labelledby={`${tabId}-edit`} hidden={tab !== "edit"}><div className="quiz-question-fields">
    <section className="quiz-editor-section"><h3>Question</h3>
    {formatDefinition?.description && <p className="quiz-format-note">{t(formatDefinition.description)}</p>}
    <label>{t("Énoncé")}<textarea aria-label={t("Énoncé")} rows={3} maxLength={2000} value={draft.prompt} onChange={event => set("prompt", event.target.value)}/></label>
    {proposedPrompt && draft.prompt !== proposedPrompt && <button type="button" className="secondary" onClick={() => set("prompt", proposedPrompt)}>{t("Utiliser l’énoncé proposé")}</button>}
    <div className="quiz-form-grid"><label>{t("Format")}<select aria-label={t("Format")} value={draft.format} onChange={event => changeKind({ format: event.target.value })}>{quizFormats.map(format => <option value={format.id} key={format.id}>{t(format.name)}</option>)}</select></label><label>{t("Difficulté")}<select value={draft.difficulty} onChange={event => set("difficulty", event.target.value)}>{[["easy", "Facile"], ["medium", "Moyen"], ["hard", "Difficile"]].map(([value, name]) => <option value={value} key={value}>{t(name)}</option>)}</select></label><label>{t("Points")}<input type="number" min="1" max="1000000" value={draft.points} onChange={event => set("points", Number(event.target.value))}/></label></div>
    <QuizCategoryPicker categories={categories} categoryId={draft.categoryId} subcategoryIds={draft.subcategoryIds ?? []} onChange={(categoryId, subcategoryIds) => { setError(""); setDraft(current => ({ ...current, categoryId, subcategoryIds })); }}/>
    {(draft.format === "visual" || isQuizLocation(draft)) && (contribution ? <label>{t("Image")}<select value={draft.mediaId} onChange={event => set("mediaId", event.target.value)}><option value="">{t("Choisir une image")}</option>{media.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label> : <div className="quiz-editor-image">
      <strong>{draft.format === "locate" ? "Image à reconnaître" : "Image de la question"}</strong>
      {draft.mediaId && <div>
        <img src={`${API_URL}/api/media/${draft.mediaId}`} alt=""/>
        <span>{image?.name ?? "Image sélectionnée"}</span>
      </div>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setPicking("mediaId")}><ImagePlus size={16}/>{draft.mediaId ? "Changer d’image" : "Choisir dans la médiathèque"}</button>
        {draft.mediaId && <button type="button" className="secondary" onClick={() => set("mediaId", "")}>Retirer</button>}
      </div>
    </div>)}
    {["visual","locate"].includes(draft.format)&&<fieldset className="quiz-recognition-editor"><legend>{t("Images supplémentaires")}</legend><p>{t("Jusqu’à six images au total. Les panoramas conservent leurs proportions et peuvent être explorés au zoom.")}</p>
      {(draft.recognitionMediaIds??[]).map((id,index)=><div className="quiz-recognition-editor-row" key={id}><img src={`${API_URL}/api/media/${id}`} alt={`${t("Image")} ${index+2}`}/><span>{media.find(row=>row.id===id)?.name??`${t("Image")} ${index+2}`}</span><button type="button" className="secondary" disabled={index===0} aria-label={`${t("Monter l’image")} ${index+2}`} onClick={()=>{const ids=[...draft.recognitionMediaIds];[ids[index-1],ids[index]]=[ids[index],ids[index-1]];set("recognitionMediaIds",ids);}}>↑</button><button type="button" className="secondary" aria-label={`${t("Retirer l’image")} ${index+2}`} onClick={()=>set("recognitionMediaIds",draft.recognitionMediaIds.filter(value=>value!==id))}>×</button></div>)}
      {contribution?<label>{t("Ajouter une image")}<select value="" disabled={!draft.mediaId||(draft.recognitionMediaIds??[]).length>=5} onChange={event=>{if(event.target.value)set("recognitionMediaIds",[...(draft.recognitionMediaIds??[]),event.target.value]);}}><option value="">{t("Choisir une image")}</option>{media.filter(row=>row.id!==draft.mediaId&&!(draft.recognitionMediaIds??[]).includes(row.id)).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>:<button type="button" className="secondary" disabled={!draft.mediaId||(draft.recognitionMediaIds??[]).length>=5} onClick={()=>setPicking("recognitionMediaIds")}>{t("Ajouter une image")}</button>}
    </fieldset>}
    {draft.format === "locate" && <div className="quiz-editor-image"><strong>Carte / image de localisation</strong>{draft.targetMediaId && <img src={`${API_URL}/api/media/${draft.targetMediaId}`} alt="Carte sélectionnée"/>}{contribution ? <label>Carte de localisation<select value={draft.targetMediaId ?? ""} onChange={event => { set("targetMediaId", event.target.value); set("solution", { ...draft.solution, region: null }); }}><option value="">Choisir une image</option>{media.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label> : <button type="button" className="secondary" onClick={() => setPicking("targetMediaId")}>Choisir la carte dans la médiathèque</button>}</div>}
    </section>
    <section className="quiz-editor-section"><h3>Réponses</h3>
    {isQuizLocation(draft) && <QuizLocationRegionEditor key={`${draft.format}:${draft.targetMediaId}:${draft.mediaId}`} question={draft} onChange={value => set("solution", value)}/>}

    {draft.format === "visual" && <>
      <label>{t("Mode de réponse")}<select value={draft.answerMode} onChange={event => changeKind({ answerMode: event.target.value })}><option value="qcm">{t(quizFormats.find(row=>row.id==="qcm")?.name)}</option><option value="free">{t(quizFormats.find(row=>row.id==="free")?.name)}</option></select></label>
    </>}
    {["qcm", "multiple"].includes(kind) && <p className="quiz-editor-hint">{kind === "qcm" ? "Coche la bonne réponse." : "Coche toutes les bonnes réponses."}</p>}
    {["qcm", "multiple", "order"].includes(kind) && <fieldset><legend>{t(kind === "order" ? "Éléments dans l’ordre attendu" : "Propositions")}</legend>{draft.options.map((option, index) => <div className="quiz-option-editor" key={option.id}>{kind !== "order" && <input aria-label={t("Bonne réponse {number}", { number: index + 1 })} type={kind === "qcm" ? "radio" : "checkbox"} name="quiz-correct" checked={draft.solution.optionIds?.includes(option.id) ?? false} onChange={event => set("solution", { optionIds: kind === "qcm" ? [option.id] : event.target.checked ? [...(draft.solution.optionIds ?? []), option.id] : draft.solution.optionIds.filter(id => id !== option.id) })}/>}<span aria-hidden="true">{index + 1}</span><input aria-label={t("Proposition {number}", { number: index + 1 })} maxLength={500} value={option.text} onChange={event => set("options", draft.options.map((row, i) => i === index ? { ...row, text: event.target.value } : row))}/>{kind === "order" && <><button type="button" className="secondary" aria-label={t("Monter l’élément {number}", { number: index + 1 })} disabled={index === 0} onClick={() => moveOption(index, -1)}>↑</button><button type="button" className="secondary" aria-label={t("Descendre l’élément {number}", { number: index + 1 })} disabled={index === draft.options.length - 1} onClick={() => moveOption(index, 1)}>↓</button></>}<button type="button" className="secondary" aria-label={t("Supprimer la proposition {number}", { number: index + 1 })} onClick={() => removeOption(option.id)}>×</button></div>)}<button type="button" className="secondary" disabled={draft.options.length >= 20} onClick={() => set("options", [...draft.options, { id: crypto.randomUUID(), text: "" }])}>{t("Ajouter une proposition")}</button></fieldset>}
    {(kind === "free" || draft.format === "locate") && <>
      <label>{t(draft.format === "locate" ? "Nom du jeu attendu" : "Réponse officielle")}<input maxLength={1500} value={draft.solution.reference ?? ""} onChange={event => set("solution", { ...draft.solution, reference: event.target.value })}/></label>
      {draft.format === "locate" && <label>Part des points pour le nom (%)<input aria-label="Part des points pour le nom (%)" type="number" min="1" max="99" value={Math.round((draft.solution.recognitionWeight ?? .5) * 100)} onChange={event => set("solution", { ...draft.solution, recognitionWeight: Number(event.target.value) / 100 })}/><small>Le reste récompense la proximité du repère.</small></label>}
      <fieldset><legend>Variantes acceptées</legend><p>{draft.format === "locate" ? "Le nom et ses variantes sont acceptés automatiquement. Les autres noms suivent la validation par l’hôte ou les joueurs du salon." : "La réponse officielle et ces variantes seront acceptées automatiquement. Les autres réponses restent à valider par l’hôte."}</p>
        {(draft.solution.variants ?? []).map((variant, index) => <div className="quiz-option-editor" key={index}><input aria-label={`Variante ${index + 1}`} value={variant} maxLength={1500} onChange={event => set("solution", { ...draft.solution, variants: draft.solution.variants.map((value, i) => i === index ? event.target.value : value) })}/><button type="button" className="secondary" aria-label={`Supprimer la variante ${index + 1}`} onClick={() => set("solution", { ...draft.solution, variants: draft.solution.variants.filter((_, i) => i !== index) })}>×</button></div>)}
        <button type="button" className="secondary" disabled={(draft.solution.variants?.length ?? 0) >= 20} onClick={() => set("solution", { ...draft.solution, variants: [...(draft.solution.variants ?? []), ""] })}>Ajouter une variante</button>
      </fieldset>
    </>}
    {kind === "boolean" && <label>{t("Réponse officielle")}<select aria-label={t("Réponse officielle")} value={draft.solution.value == null ? "" : String(draft.solution.value)} onChange={event => set("solution", { value: event.target.value === "" ? null : event.target.value === "true" })}><option value="">Choisir vrai ou faux</option><option value="true">{t("Vrai")}</option><option value="false">{t("Faux")}</option></select></label>}
    </section>
    <section className="quiz-editor-section"><h3>Correction et vérification</h3>
    <label>{t("Explication")}<textarea aria-label={t("Explication")} rows={3} maxLength={4000} value={draft.explanation} onChange={event => set("explanation", event.target.value)}/></label><div className="quiz-form-grid"><label>{t("Source de vérification")}<input maxLength={1000} value={draft.source} onChange={event => set("source", event.target.value)}/></label><label>{t("Date de vérification")}<input type="date" value={draft.verifiedAt} onChange={event => set("verifiedAt", event.target.value)}/></label></div>
    </section>
    </div></div><div role="tabpanel" id={`${tabId}-preview-panel`} aria-labelledby={`${tabId}-preview`} hidden={tab !== "preview"}>{tab === "preview" && <QuizQuestionPreview question={preview} category={categories.find(row => row.id === draft.categoryId)?.name}/>}</div></div>
    {error && <p role="alert" className="error quiz-editor-feedback">{error}</p>}<footer className="quiz-editor-actions">{!contribution && <button type="button" className="secondary" disabled={saving} onClick={() => save("draft")}>{t("Enregistrer le brouillon")}</button>}<button type="button" disabled={saving} onClick={() => save(contribution ? "pending" : "published")}>{t(contribution ? "Soumettre à la validation" : draft.status === "published" ? "Enregistrer et publier" : "Publier")}</button><button type="button" className="secondary" disabled={saving} onClick={onClose}>{t("Annuler")}</button></footer>
  </form></Dialog>
  {picking && <MediaPicker selectionEndpoint="/api/quiz/admin/media" uploadPath={canImportMedia ? "/api/quiz/admin/media" : undefined} onImported={onMediaImported} onClose={() => setPicking(false)} onSelect={image => {
    if(picking==="recognitionMediaIds"){
      if(image.id!==draft.mediaId&&!(draft.recognitionMediaIds??[]).includes(image.id))set("recognitionMediaIds",[...(draft.recognitionMediaIds??[]),image.id]);
      setPicking(false);return;
    }
    setSelectedImage(image);
    if (isQuizLocation(draft) && (picking==="targetMediaId" || draft.format==="pinpoint")) set("solution", { ...draft.solution, region: null, aspect: image.width / image.height });
    set(picking, image.id);
    setPicking(false);
  }}/>}</>;
}
