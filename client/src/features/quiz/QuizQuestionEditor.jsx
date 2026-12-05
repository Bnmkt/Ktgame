import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { API_URL } from "../../api.js";
import { MediaPicker } from "../../components/admin/MediaLibrary.jsx";
import { Dialog } from "../../components/common/Dialog.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { quizFormats, quizAnswerKind } from "./catalog.js";
import { quizQuestionIssue } from "./question-validation.js";
import { QuizAnswerEditor, QuizQuestionMeta, QuizQuestionPrompt } from "./QuizQuestionSurface.jsx";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
export function QuizQuestionEditor({ question, categories, questionCounts = new Map(), media, onSave, onClose, contribution = false }) {
  const { t } = useLocale();
  const [draft, setDraft] = useState(() => question ? { ...structuredClone(question), options: question.format === "order" && question.solution.optionIds?.length ? [...question.solution.optionIds.map(id => question.options.find(option => option.id === id)).filter(Boolean), ...question.options.filter(option => !question.solution.optionIds.includes(option.id))] : structuredClone(question.options) } : { format: "qcm", status: "draft", prompt: "", explanation: "", source: "", verifiedAt: "", categoryId: categories.find(row => row.enabled)?.id ?? "", difficulty: "medium", points: 100, answerMode: "qcm", mediaId: "", options: ["a", "b", "c", "d"].map(id => ({ id, text: "" })), solution: { optionIds: [] } });
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const [picking, setPicking] = useState(false), [selectedImage, setSelectedImage] = useState(null);
  const image = selectedImage?.id === draft.mediaId ? selectedImage : media.find(row => row.id === draft.mediaId);
  const set = (key, value) => { setError(""); setDraft(current => ({ ...current, [key]: value })); };
  const kind = quizAnswerKind(draft);
  const solution = kind === "order" ? { optionIds: draft.options.map(option => option.id) } : draft.solution;
  const questionData = { ...draft, solution };
  const blankOption = (option, index) => ({ ...option, text: option.text || `Proposition ${index + 1}` });
  const previewOptions = (kind === "order" ? [...draft.options.slice(1), ...draft.options.slice(0, 1)] : draft.options).map(blankOption);
  const preview = { ...questionData, id: undefined, options: previewOptions };
  async function save(status) {
    const issue = quizQuestionIssue(questionData, { publication: status !== "draft" });
    if (issue) { setError(issue); return; }
    setSaving(true); setError("");
    try { await onSave({ ...questionData, status }); onClose(); }
    catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  }
  function removeOption(id) { setDraft(current => ({ ...current, options: current.options.filter(option => option.id !== id), solution: { ...current.solution, optionIds: current.solution.optionIds?.filter(value => value !== id) ?? [] } })); }
  function moveOption(index, delta) { const options = [...draft.options]; [options[index], options[index + delta]] = [options[index + delta], options[index]]; set("options", options); }
  function changeKind(next) { setDraft(current => ({ ...current, ...next, solution: { optionIds: [], reference: "", value: null } })); }
  return <><Dialog title={t(question ? "Modifier la question" : "Nouvelle question")} className="quiz-question-dialog quiz-question-workbench" onClose={onClose} dismissible={!saving && !picking}><form onSubmit={event => { event.preventDefault(); save(draft.status); }}><QuizQuestionReference id={question?.id} revision={question?.revision}/><div className="quiz-question-workbench-layout"><div className="quiz-question-fields">
    <section className="quiz-editor-section"><h3>Question</h3>
    <label>{t("Énoncé")}<textarea rows={3} maxLength={2000} value={draft.prompt} onChange={event => set("prompt", event.target.value)}/></label>
    <div className="quiz-form-grid"><label>{t("Format")}<select aria-label={t("Format")} value={draft.format} onChange={event => changeKind({ format: event.target.value })}>{quizFormats.map(format => <option value={format.id} key={format.id}>{t(format.name)}</option>)}</select></label><label>{t("Catégorie")}<select aria-label={t("Catégorie")} value={draft.categoryId} onChange={event => set("categoryId", event.target.value)}><option value="">{t("Choisir une catégorie")}</option>{categories.map(row => { const counts = questionCounts.get(row.id) ?? { total: 0, published: 0 }; return <option key={row.id} value={row.id} disabled={!row.enabled}>{row.name} · {counts.published} publiées / {counts.total} total</option>; })}</select></label><label>{t("Difficulté")}<select value={draft.difficulty} onChange={event => set("difficulty", event.target.value)}>{[["easy", "Facile"], ["medium", "Moyen"], ["hard", "Difficile"]].map(([value, name]) => <option value={value} key={value}>{t(name)}</option>)}</select></label><label>{t("Points")}<input type="number" min="1" max="1000000" value={draft.points} onChange={event => set("points", Number(event.target.value))}/></label></div>
    {draft.format === "visual" && (contribution ? <label>{t("Image")}<select value={draft.mediaId} onChange={event => set("mediaId", event.target.value)}><option value="">{t("Choisir une image")}</option>{media.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label> : <div className="quiz-editor-image">
      <strong>Image de la question</strong>
      {draft.mediaId && <div>
        <img src={`${API_URL}/api/media/${draft.mediaId}`} alt=""/>
        <span>{image?.name ?? "Image sélectionnée"}</span>
      </div>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setPicking(true)}><ImagePlus size={16}/>{draft.mediaId ? "Changer d’image" : "Choisir dans la médiathèque"}</button>
        {draft.mediaId && <button type="button" className="secondary" onClick={() => set("mediaId", "")}>Retirer</button>}
      </div>
    </div>)}
    </section>
    <section className="quiz-editor-section"><h3>Réponses</h3>
    {draft.format === "visual" && <>
      <label>{t("Mode de réponse")}<select value={draft.answerMode} onChange={event => changeKind({ answerMode: event.target.value })}><option value="qcm">{t("QCM classique")}</option><option value="free">{t("Réponse libre")}</option></select></label>
    </>}
    {["qcm", "multiple"].includes(kind) && <p className="quiz-editor-hint">{kind === "qcm" ? "Coche la bonne réponse." : "Coche toutes les bonnes réponses."}</p>}
    {["qcm", "multiple", "order"].includes(kind) && <fieldset><legend>{t(kind === "order" ? "Éléments dans l’ordre attendu" : "Propositions")}</legend>{draft.options.map((option, index) => <div className="quiz-option-editor" key={option.id}>{kind !== "order" && <input aria-label={t("Bonne réponse {number}", { number: index + 1 })} type={kind === "qcm" ? "radio" : "checkbox"} name="quiz-correct" checked={draft.solution.optionIds?.includes(option.id) ?? false} onChange={event => set("solution", { optionIds: kind === "qcm" ? [option.id] : event.target.checked ? [...(draft.solution.optionIds ?? []), option.id] : draft.solution.optionIds.filter(id => id !== option.id) })}/>}<span aria-hidden="true">{index + 1}</span><input aria-label={t("Proposition {number}", { number: index + 1 })} maxLength={500} value={option.text} onChange={event => set("options", draft.options.map((row, i) => i === index ? { ...row, text: event.target.value } : row))}/>{kind === "order" && <><button type="button" className="secondary" aria-label={t("Monter l’élément {number}", { number: index + 1 })} disabled={index === 0} onClick={() => moveOption(index, -1)}>↑</button><button type="button" className="secondary" aria-label={t("Descendre l’élément {number}", { number: index + 1 })} disabled={index === draft.options.length - 1} onClick={() => moveOption(index, 1)}>↓</button></>}<button type="button" className="secondary" aria-label={t("Supprimer la proposition {number}", { number: index + 1 })} onClick={() => removeOption(option.id)}>×</button></div>)}<button type="button" className="secondary" disabled={draft.options.length >= 20} onClick={() => set("options", [...draft.options, { id: crypto.randomUUID(), text: "" }])}>{t("Ajouter une proposition")}</button></fieldset>}
    {kind === "free" && <>
      <label>{t("Réponse officielle")}<input maxLength={1500} value={draft.solution.reference ?? ""} onChange={event => set("solution", { ...draft.solution, reference: event.target.value })}/></label>
      <fieldset><legend>Variantes acceptées</legend><p>La réponse officielle et ces variantes seront acceptées automatiquement. Les autres réponses restent à valider par l’hôte.</p>
        {(draft.solution.variants ?? []).map((variant, index) => <div className="quiz-option-editor" key={index}><input aria-label={`Variante ${index + 1}`} value={variant} maxLength={1500} onChange={event => set("solution", { ...draft.solution, variants: draft.solution.variants.map((value, i) => i === index ? event.target.value : value) })}/><button type="button" className="secondary" aria-label={`Supprimer la variante ${index + 1}`} onClick={() => set("solution", { ...draft.solution, variants: draft.solution.variants.filter((_, i) => i !== index) })}>×</button></div>)}
        <button type="button" className="secondary" disabled={(draft.solution.variants?.length ?? 0) >= 20} onClick={() => set("solution", { ...draft.solution, variants: [...(draft.solution.variants ?? []), ""] })}>Ajouter une variante</button>
      </fieldset>
    </>}
    {kind === "boolean" && <label>{t("Réponse officielle")}<select aria-label={t("Réponse officielle")} value={draft.solution.value == null ? "" : String(draft.solution.value)} onChange={event => set("solution", { value: event.target.value === "" ? null : event.target.value === "true" })}><option value="">Choisir vrai ou faux</option><option value="true">{t("Vrai")}</option><option value="false">{t("Faux")}</option></select></label>}
    </section>
    <section className="quiz-editor-section"><h3>Correction et vérification</h3>
    <label>{t("Explication")}<textarea rows={3} maxLength={4000} value={draft.explanation} onChange={event => set("explanation", event.target.value)}/></label><div className="quiz-form-grid"><label>{t("Source de vérification")}<input maxLength={1000} value={draft.source} onChange={event => set("source", event.target.value)}/></label><label>{t("Date de vérification")}<input type="date" value={draft.verifiedAt} onChange={event => set("verifiedAt", event.target.value)}/></label></div>
    </section>
    </div><aside className="quiz-question-preview" aria-label="Aperçu de la question">
      <h3>Aperçu joueur</h3>
      <div className="quiz-play-surface"><QuizQuestionMeta question={preview} category={categories.find(row => row.id === draft.categoryId)?.name}/>
        <QuizQuestionPrompt question={preview} level="h4"/>
        <QuizAnswerEditor key={`${kind}:${previewOptions.map(option => option.id).join(",")}`} session={{ question: preview }}/>
      </div>
    </aside></div>
    {error && <p role="alert" className="error">{error}</p>}<footer className="quiz-editor-actions">{!contribution && <button type="button" className="secondary" disabled={saving} onClick={() => save("draft")}>{t("Enregistrer le brouillon")}</button>}<button type="button" disabled={saving} onClick={() => save(contribution ? "pending" : "published")}>{t(contribution ? "Soumettre à la validation" : draft.status === "published" ? "Enregistrer et publier" : "Publier")}</button><button type="button" className="secondary" disabled={saving} onClick={onClose}>{t("Annuler")}</button></footer>
  </form></Dialog>
  {picking && <MediaPicker selectionEndpoint="/api/quiz/admin/media" onClose={() => setPicking(false)} onSelect={image => {
    setSelectedImage(image);
    set("mediaId", image.id);
    setPicking(false);
  }}/>}</>;
}
