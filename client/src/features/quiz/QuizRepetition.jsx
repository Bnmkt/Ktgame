import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";

export function QuizRepetitionChoice({ value = "normal", onChange }) {
  const { t } = useLocale();
  return <label>{t("Protection contre les répétitions")}<select aria-label={t("Protection contre les répétitions")} value={value} onChange={event => onChange(event.target.value)}>
    {[["off", "Désactivée"], ["light", "Légère"], ["normal", "Normale"], ["strict", "Stricte"]].map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
  </select><small>{t(value === "strict" ? "Exclut les questions vues depuis 30 jours et celles déjà jouées dans ce salon." : "Une question ne peut jamais revenir dans la même partie.")}</small></label>;
}

export function QuizQuestionStock({ room }) {
  const { t } = useLocale(), [stock, setStock] = useState(null), [error, setError] = useState(""), [refresh, setRefresh] = useState(0);
  const signature = JSON.stringify([room.code, room.lobbyEpoch, room.configuration, room.options, room.players.filter(row => !row.abandoned).map(row => row.id).sort()]);
  useEffect(() => {
    let active = true; setStock(null); setError("");
    api(`/api/quiz/rooms/${room.code}/stock`).then(value => { if (active) setStock(value); }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [signature, refresh]);
  return <details className="quiz-question-stock"><summary>{t("Réserve de questions")}{stock && ` · ${stock.available} / ${stock.needed}`}</summary>
    {error && <p role="alert">{error}</p>}
    {stock && <><dl>{[["Questions nécessaires",stock.needed],["Questions compatibles",stock.compatible],["Sans rencontre enregistrée pour le groupe",stock.novel],["Disponibles avec cette protection",stock.available]].map(([label, count]) => <div key={label}><dt>{t(label)}</dt><dd>{count}</dd></div>)}</dl>
      <p>{t("Risque de répétition")} : {t({low:"Faible",possible:"Possible",high:"Élevé"}[stock.repeatRisk])}</p>
      {!stock.canStart && <p role="alert">{t("Stock insuffisant : réduisez le nombre de questions ou modifiez les réglages avant de lancer.")}</p>}
      {stock.relaxed && <p>{t("Des questions déjà rencontrées pourront revenir. Les catégories, formats et difficultés restent inchangés.")}</p>}
      <small>{t("Estimation fondée sur les rencontres enregistrées ; les anciennes parties peuvent être incomplètes.")}</small></>}
    <button type="button" className="secondary" onClick={() => setRefresh(value => value + 1)}>{t("Actualiser la réserve")}</button>
  </details>;
}
