import { useState } from "react";
import { quizFormats, quizPowers, quizPowerFamilies } from "./catalog.js";

const fields = [
  ["totalQuestions", "Nombre de questions", 1], ["rounds", "Nombre de manches", 1],
  ["preparationMs", "Préparation (secondes)", 1000], ["correctionMs", "Correction (secondes)", 1000],
  ["themeSelectionMs", "Choix du thème (secondes)", 1000], ["offlineGraceMs", "Réservation si tous déconnectés (secondes)", 1000],
  ["draftMs", "Choix des cartes (secondes)", 1000], ["offeredCards", "Cartes proposées", 1], ["inventorySize", "Cartes à choisir", 1], ["speedWeight", "Part de rapidité (%)", 0.01]
];
export function QuizRuleFields({ rules, set, media = [], player = false, hideLength = false }) {
  return <>
    <div className="quiz-form-grid">{fields.filter(([id]) => !hideLength || !["totalQuestions", "rounds"].includes(id)).map(([id, label, unit]) => <label key={id}>{label}<input type="number" min={id === "speedWeight" ? 0 : 1} step="1" required value={Math.round(rules[id] / unit)} onChange={event => set(id, Number(event.target.value) * unit)}/></label>)}</div>
    <label className="quiz-setting-toggle"><input type="checkbox" checked={rules.allowNegative} onChange={event => set("allowNegative", event.target.checked)}/>Autoriser les scores négatifs</label>
    <details><summary>Durées des six formats</summary><div className="quiz-form-grid">{quizFormats.map(format => <label key={format.id}>{format.name} (secondes)<input type="number" min="5" max="180" required value={rules.durations[format.id] / 1000} onChange={event => set("durations", { ...rules.durations, [format.id]: Number(event.target.value) * 1000 })}/></label>)}</div></details>
    <label className="quiz-setting-toggle"><input type="checkbox" checked={rules.powersEnabled !== false} onChange={event => set("powersEnabled", event.target.checked)}/>Activer les pouvoirs</label>
    {rules.powersEnabled !== false && <details><summary>Quinze pouvoirs</summary><div className="quiz-power-settings">{quizPowers.map(definition => {
      const power = rules.powers[definition.id];
      const patch = values => set("powers", { ...rules.powers, [definition.id]: { ...power, ...values } });
      return <fieldset key={definition.id}><legend>{definition.name} · {quizPowerFamilies[definition.family]}</legend><label className="quiz-setting-toggle"><input type="checkbox" checked={power.enabled} onChange={event => patch({ enabled: event.target.checked })}/>Activer {definition.name}</label>{!player && <><div className="quiz-form-grid"><label>Nom du pouvoir<input maxLength={120} required value={power.name} onChange={event => patch({ name: event.target.value })}/></label><label>Illustration<select value={power.mediaId} onChange={event => patch({ mediaId: event.target.value })}><option value="">Illustration par défaut</option>{media.map(image => <option key={image.id} value={image.id}>{image.name}</option>)}</select></label></div><label>Description<textarea maxLength={2000} value={power.description} onChange={event => patch({ description: event.target.value })}/></label></>}<div className="quiz-form-grid">{[["ratio", "Proportion (%)", 0.01], ["points", "Points", 1], ["milliseconds", "Temps ajouté (secondes)", 1000], ["intervalMs", "Intervalle de mélange (secondes)", 1000]].filter(([key]) => Object.hasOwn(power, key)).map(([key, label, unit]) => <label key={key}>{label}<input type="number" min="0" step={unit === 1000 ? "0.5" : "1"} value={power[key] / unit} onChange={event => patch({ [key]: Number(event.target.value) * unit })}/></label>)}</div><div className="quiz-format-choices">{quizFormats.map(format => <label key={format.id}><input type="checkbox" checked={power.formats.includes(format.id)} onChange={event => patch({ formats: event.target.checked ? [...power.formats, format.id] : power.formats.filter(id => id !== format.id) })}/>{format.name}</label>)}</div></fieldset>;
    })}</div></details>}
  </>;
}

export function QuizSettings({ settings, media, onSave }) {
  const [rules, setRules] = useState(() => structuredClone(settings.rules));
  const [rewards, setRewards] = useState(() => settings.rewards ?? Array(16).fill(0));
  const [saving, setSaving] = useState(false), [error, setError] = useState(""), [saved, setSaved] = useState(false);
  const set = (key, value) => { setSaved(false); setRules(current => ({ ...current, [key]: value })); };
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(""); setSaved(false);
    try { await onSave({ rules, rewards }); setSaved(true); } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  return <form className="quiz-rules-form" onSubmit={save}><h2>Règles par défaut</h2><p>Ces valeurs servent de point de départ aux nouvelles ambiances. Les récompenses en Jetons restent communes à KT Quiz.</p>
    <QuizRuleFields rules={rules} set={set} media={media}/>
    <details><summary>Récompenses de classement en Jetons</summary><p>Aucune mise d’entrée. Les montants nuls désactivent la récompense ; les égalités reçoivent le montant de leur rang partagé.</p><div className="quiz-form-grid">{rewards.map((value, index) => <label key={index}>Rang {index + 1}<input type="number" min="0" max="10000" value={value} onChange={event => { setSaved(false); setRewards(current => current.map((amount, i) => i === index ? Number(event.target.value) : amount)); }}/></label>)}</div></details>
    {error && <p className="error" role="alert">{error}</p>}{saved && <p role="status">Réglages Quiz enregistrés.</p>}<button type="submit" disabled={saving}>Enregistrer les règles Quiz</button>
  </form>;
}
