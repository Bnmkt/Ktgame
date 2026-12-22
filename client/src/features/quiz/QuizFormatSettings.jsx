import { useState } from "react";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { defaultQuizFormatDefinitions } from "./format-definitions.js";
import { quizFormats } from "./catalog.js";
import { updateQuizFormats } from "./useQuizFormats.js";
import "./quiz-format-settings.css";

export default function QuizFormatSettings({ settings,onSave }) {
  const {t}=useLocale();
  const [definitions,setDefinitions]=useState(()=>structuredClone(settings.formatDefinitions ?? defaultQuizFormatDefinitions));
  const [durations,setDurations]=useState(()=>({...settings.rules.durations}));
  const [selected,setSelected]=useState("qcm"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(false);
  const row=definitions[selected];
  function patch(values){setDefinitions(current=>({...current,[selected]:{...current[selected],...values}}));setSaved(false);}
  async function save(event){event.preventDefault();setBusy(true);setError("");setSaved(false);try{const next=await onSave({formatDefinitions:definitions,rules:{durations}});setDefinitions(next.formatDefinitions);setDurations(next.rules.durations);updateQuizFormats(next.formatDefinitions,next.rules.durations);setSaved(true);}catch(failure){setError(failure.message);}finally{setBusy(false);}}
  return <section className="card quiz-surface quiz-format-settings"><h2>{t("Formats de questions")}</h2><p>{t("Personnalise leur nom et prépare les valeurs proposées aux créateurs.")}</p>
    <div className="quiz-format-layout"><nav aria-label={t("Formats de questions")}>{quizFormats.map(format=><button type="button" key={format.id} aria-pressed={selected===format.id} onClick={()=>setSelected(format.id)}>{definitions[format.id].name}<small>{durations[format.id]/1000} s</small></button>)}</nav>
    <form onSubmit={save}><fieldset disabled={busy}><legend>{t(quizFormats.find(format=>format.id===selected).name)}</legend><label>{t("Nom affiché")}<input aria-label={t("Nom affiché")} required maxLength={80} value={row.name} onChange={event=>patch({name:event.target.value})}/></label><label>{t("Description du format")}<textarea aria-label={t("Description du format")} rows={2} maxLength={400} value={row.description} onChange={event=>patch({description:event.target.value})}/></label><label>{t("Durée par défaut (secondes)")}<input aria-label={t("Durée par défaut (secondes)")} type="number" min="5" max="180" step="1" required value={durations[selected]/1000} onChange={event=>{setDurations({...durations,[selected]:Number(event.target.value)*1000});setSaved(false);}}/></label><p className="quiz-format-note">{t("Cette durée s’applique aux nouvelles ambiances. Chaque ambiance conserve ses propres durées, et les parties en cours ne changent pas.")}</p><label>{t("Consigne proposée")}<textarea aria-label={t("Consigne proposée")} rows={3} maxLength={2000} value={row.prompt} onChange={event=>patch({prompt:event.target.value})}/></label><p className="quiz-format-note">{t("Utilisée pour une nouvelle question sans énoncé. Un texte déjà rédigé reste conservé.")}</p><button type="button" className="secondary" onClick={()=>patch(defaultQuizFormatDefinitions[selected])}>{t("Rétablir les textes d’origine")}</button></fieldset>
      <aside className="quiz-format-preview" aria-label={t("Aperçu du format")}><strong>{row.name}</strong><p>{row.description}</p><span>{durations[selected]/1000} s</span>{row.prompt&&<blockquote>{row.prompt}</blockquote>}</aside>
      {error&&<p role="alert">{error}</p>}{saved&&<p role="status">{t("Formats enregistrés.")}</p>}<button type="submit" disabled={busy}>{t("Enregistrer les formats")}</button>
    </form></div>
  </section>;
}
