import { useState } from "react";
import { CheckCircle2, CircleMinus, Target, Trophy, XCircle, ArrowRight } from "lucide-react";
import { Dialog } from "../../components/common/Dialog.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizLocationCorrection, QuizRecognitionImages } from "./QuizLocation.jsx";
import { isQuizLocation, quizUnitPoint, quizLocationAccuracy, quizMarkerColour } from "./quiz-location.js";
import { quizOutcome } from "./quiz-statistics.js";
import "./quiz-result-summary.css";

const verdicts = { correct: [CheckCircle2, "Bonne réponse"], partial: [Target, "Réponse partielle"], incorrect: [XCircle, "Réponse incorrecte"], absent: [CircleMinus, "Sans réponse"], excluded: [CircleMinus, "Hors participation"] };
const points = value => `${value > 0 ? "+" : ""}${value ?? 0}`;

export function quizAnswerText(question, answer) {
  if (!answer) return "Sans réponse";
  if (isQuizLocation(question)) return answer.text || (quizUnitPoint(answer) ? "Repère placé" : "Aucun repère");
  if (answer.text !== undefined) return answer.text || "Sans réponse";
  if (answer.value !== undefined) return answer.value ? "Vrai" : "Faux";
  return answer.optionIds?.map(id => question.options?.find(option => option.id === id)?.text ?? "?").join(question.format === "order" ? " → " : " · ") || "Sans réponse";
}

function OfficialAnswer({ question }) {
  const { t } = useLocale();
  const solution = question.solution;
  const text = solution.reference ?? (isQuizLocation(question) ? "Zone verte sur la carte" : quizAnswerText(question, solution));
  return <header className="quiz-result-solution"><span><CheckCircle2 size={22} aria-hidden="true"/>{t("Bonne réponse")}</span><h2>{t(text)}</h2>{question.explanation && <p>{question.explanation}</p>}</header>;
}

function ScoreDetails({ result }) {
  const { t } = useLocale();
  const labels = { answer: "Précision", speed: "Rapidité", difficulty: "Difficulté et arrondi", multiplier: "Multiplicateur", bonus: "Bonus", penalty: "Pénalités", floor: "Plancher de score", adjustment: "Ajustement" };
  const entries = result.ledger?.filter(row => row.amount !== 0);
  return <details className="quiz-result-calculation"><summary>{t("Détail des points")}</summary><dl>{entries?.length ? entries.map((row, i) => <div key={i}><dt>{t(labels[row.origin] ?? row.origin)}</dt><dd>{points(row.amount)}</dd></div>) : [["Précision",result.exactnessPoints],["Rapidité",result.speedPoints],["Bonus",result.bonusPoints],["Pénalités",result.penaltyPoints]].filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>{result.multiplier !== 1 && result.multiplier != null && <small>{t("Multiplicateur")} ×{result.multiplier}</small>}{!entries?.length && !result.delta && <p>{t("Aucun point gagné.")}</p>}</details>;
}

export function QuizQuestionResults({ session, userId }) {
  const { t } = useLocale();
  const [selected, setSelected] = useState(session.results?.find(row=>row.playerId===userId)?.playerId ?? session.results?.[0]?.playerId);
  const { question } = session, location = isQuizLocation(question);
  const rows = session.results ?? [], result = rows.find(row=>row.playerId===selected);
  const playerName = id => session.players.find(player=>player.id===id)?.pseudo ?? t("Joueur supprimé");
  const markers = rows.map((row,index)=>({id:row.playerId,number:index+1,name:playerName(row.playerId),delta:row.delta,point:row.answer})).filter(row=>quizUnitPoint(row.point));
  return <section className="quiz-question-results" aria-label={t("Résultats de la question")}>
    <p className="quiz-result-question">{question.prompt}</p><OfficialAnswer question={question}/>
    <div className="quiz-result-grid" data-quiz-map={location}>
      <section className="quiz-result-answers"><h2>{t("Réponses des joueurs")}</h2><ul className="quiz-result-player-list">{rows.map((row,index)=>{
        const outcome = row.participated === false ? "excluded" : quizOutcome(row), [Icon,label] = verdicts[outcome];
        const accuracy = location && quizUnitPoint(row.answer) ? Math.round(quizLocationAccuracy(question.solution,row.answer)*100) : null;
        return <li key={row.playerId} style={location?{"--quiz-pin-colour":quizMarkerColour(index+1)}:undefined} data-quiz-outcome={outcome} data-quiz-selected={location && selected===row.playerId}>
          <div className="quiz-result-player-line">{location ? <button type="button" className="quiz-result-map-select" aria-pressed={selected===row.playerId} aria-label={`${t("Voir le placement de")} ${playerName(row.playerId)}`} onClick={()=>setSelected(row.playerId)}><span>{index+1}</span>{playerName(row.playerId)}{row.playerId===userId && <small>{t("Toi")}</small>}</button> : <strong>{playerName(row.playerId)}{row.playerId===userId && <small> · {t("Toi")}</small>}</strong>}<b className="quiz-result-points">{points(row.delta)} <small>pts</small></b></div>
          <p className="quiz-result-answer-text">{t(quizAnswerText(question,row.answer))}</p>
          <div className="quiz-result-verdict"><Icon size={17} aria-hidden="true"/><span>{t(label)}</span>{location && <span>{accuracy===null ? t("Aucun repère") : `${t("Placement")} : ${accuracy} %`}</span>}</div>
          <ScoreDetails result={row}/>
        </li>;
      })}</ul></section>
      {location && <section className="quiz-result-map" aria-label={t("Comparaison des placements")}><h2>{t("La carte et les repères")}</h2><p>{t("Zone verte : emplacement attendu. Sélectionne un joueur pour repérer sa réponse.")}</p><QuizLocationCorrection question={question} answer={result?.answer} markers={markers} selectedPlayer={selected} onSelectPlayer={setSelected} compact/><p className="quiz-result-selected" role="status">{playerName(selected)} · {quizUnitPoint(result?.answer) ? `${t("Placement")} : ${Math.round(quizLocationAccuracy(question.solution,result.answer)*100)} %` : t("Aucun repère")}</p></section>}
    </div>
    <details className="quiz-result-reference"><summary>{t("Revoir la question et ses sources")}</summary>{question.mediaId && (question.format==="visual" || question.format==="locate") && <QuizRecognitionImages question={question}/>}<p>{question.source}</p>{question.solution.variants?.length>0 && <p>{t("Variantes acceptées")} : {question.solution.variants.join(" · ")}</p>}</details>
  </section>;
}

export function QuizRoundResults({ room }) {
  const { t } = useLocale(), summary=room.summaries.at(-1);
  const records = room.history.filter(row=>row.round===room.round);
  const players = [...(summary?.players ?? [])].sort((a,b)=>b.score-a.score || a.elapsedMs-b.elapsedMs);
  const max = Math.max(1,...players.map(row=>Math.abs(row.score)));
  return <section className="quiz-round-results"><header><span className="quiz-kicker">{t("Bilan de manche")}</span><h1>{t("Manche")} {room.round} {t("terminée")}</h1><p>{summary?.winners?.map(id=>players.find(row=>row.id===id)?.pseudo).filter(Boolean).join(" · ")} · {t("Manche gagnée")}</p></header>
    <ul className="quiz-round-player-list">{players.map(player=>{
      const results=records.flatMap(record=>record.results.filter(row=>row.playerId===player.id && row.participated!==false));
      const correct=results.filter(row=>quizOutcome(row)==="correct").length,partial=results.filter(row=>quizOutcome(row)==="partial").length;
      return <li key={player.id} data-quiz-winner={summary.winners?.includes(player.id)}><div className="quiz-result-player-line"><strong>{summary.winners?.includes(player.id) && <Trophy size={20} aria-label={t("Manche gagnée")}/>} {player.pseudo}</strong><b>{points(player.score)} <small>{t("pts cette manche")}</small></b></div><div className="quiz-round-score-track" aria-hidden="true"><span style={{width:`${Math.abs(player.score)/max*100}%`}}/></div><div className="quiz-round-player-facts"><span>{correct}/{results.length} {t("bonnes réponses")}{partial>0 && ` · ${partial} ${t("partielles")}`}</span><span>{t("Total partie")} : <b>{room.players.find(row=>row.id===player.id)?.score ?? 0} pts</b></span></div></li>;
    })}</ul>
    <details className="quiz-round-recap"><summary>{t("Revoir les réponses de la manche")} ({records.length})</summary>{records.map((record,index)=><article key={record.sessionId}><h3>{index+1}. {record.question.prompt}</h3><OfficialAnswer question={record.question}/><ul>{record.results.map(row=><li key={row.playerId} data-quiz-outcome={quizOutcome(row)}><strong>{room.players.find(player=>player.id===row.playerId)?.pseudo}</strong><span>{t(quizAnswerText(record.question,row.answer))}</span><b>{points(row.delta)} pts</b></li>)}</ul></article>)}</details>
  </section>;
}

export function QuizHostContinue({ room, host, connected, action }) {
  const { t } = useLocale(), [confirmation,setConfirmation]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const session=room.session;
  const label=session?.phase==="correction" ? room.questionInRound<room.questionsInRound ? "Question suivante" : "Voir le bilan de manche" : room.round<room.options.rounds ? "Manche suivante" : "Voir le classement final";
  const disabled=!connected || room.pause?.startedAt!=null || busy;
  async function proceed() {
    if(disabled)return;
    setBusy(true);setError("");
    try {await action("next",{round:room.round,phase:room.phase,sessionId:session?.id,phaseNumber:session?.phaseNumber});setConfirmation(false);} catch(failure){setError(failure.message);} finally{setBusy(false);}
  }
  return <section className="quiz-result-continue">{host ? <button type="button" disabled={disabled} onClick={()=>setConfirmation(true)}>{t(label)}<ArrowRight size={19} aria-hidden="true"/></button> : <p role="status">{t("L’hôte vous laisse consulter les résultats.")}</p>}
    {confirmation && host && <Dialog title={t("Passer à la suite ?")} onClose={()=>setConfirmation(false)} dismissible={!busy} layerClassName="quiz-statistics-layer"><p>{t("Tout le monde a pu consulter les réponses et les points ?")}</p><p><strong>{t(label)}</strong></p>{error&&<p role="alert">{error}</p>}<div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setConfirmation(false)}>{t("Rester sur les résultats")}</button><button type="button" disabled={disabled} onClick={proceed}>{t("Confirmer et continuer")}</button></div></Dialog>}
  </section>;
}
