import { useLocale } from "../../locales/LocaleProvider.jsx";
import { hasQuizRecognition } from "./quiz-location.js";
import { useState } from "react";
import "./quiz-review.css";

export function QuizAnswerValidation({ session, userId, spectator, connected, now, action, readableAnswer }) {
  const [pending, setPending] = useState(null);
  const voting = session.validationMode === "players", validating = session.phase === "validation";
  async function submit(subjectId, correct) {
    setPending(subjectId);
    try { await action("validate", { subjectId, correct }); } catch {} finally { setPending(null); }
  }
  return <section className="quiz-verdicts">
    {validating && hasQuizRecognition(session.question) && <p>Validez le nom du jeu uniquement. La proximité du repère est calculée automatiquement.</p>}
    {validating && voting && <><p>Accepter : +1 · Refuser : −1 · Vote définitif. {Math.max(0, Math.ceil((session.until - now) / 1000))} s restantes.</p><details><summary>Départage des votes</summary><p>Aucun auto-vote. En cas d’égalité, le vote de l’hôte compte double ; pour sa réponse, celui de l’arbitre {session.players.find(row => row.id === session.arbiterId)?.pseudo ?? "indisponible"}. Sans vote décisif, la réponse est refusée.</p></details></>}
    <div className="quiz-corrections">{session.players.map(player => {
      const ballot = session.ballots?.find(row => row.subjectId === player.id);
      const unresolved = player.answer && !player.validated;
      const permitted = !spectator && (voting ? ballot?.canVote : session.hostId === userId);
      return <article key={player.id} data-quiz-verdict={player.id}>
        <strong>{player.pseudo}</strong><span>{readableAnswer(session.question, player.answer)}</span>
        {validating ? unresolved ? <>
          {voting && <small>{ballot?.cast ?? 0} / {ballot?.expected ?? 0} votes reçus</small>}
          {permitted ? <div className="actions"><button type="button" disabled={!connected || pending !== null} onClick={() => submit(player.id, true)}>Accepter</button><button type="button" className="danger" disabled={!connected || pending !== null} onClick={() => submit(player.id, false)}>Refuser</button></div>
            : <small>{voting ? player.id === userId ? "Ta réponse · vote des autres joueurs" : ballot?.myVote !== null && ballot?.myVote !== undefined ? `Ton vote : ${ballot.myVote ? "accepter" : "refuser"}` : "En attente des votes" : "En attente de l’hôte"}</small>}
        </> : player.answer ? <small>{player.verdict ? "Acceptée" : "Refusée"}</small> : null : <b>{session.results.find(row => row.playerId === player.id)?.delta ?? 0} pts</b>}
      </article>;
    })}</div>
  </section>;
}

export function QuizFinalAdjustments({ room, userId, spectator, connected, now, action }) {
  const { t } = useLocale();
  const [drafts, setDrafts] = useState({}), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const editing = room.phase === "adjustment", host = room.ownerId === userId && !spectator;
  const update = (id, patch) => setDrafts(current => ({...current, [id]: {...current[id], ...patch}}));
  async function send(type, player, round) {
    setBusy(true); setError("");
    try {
      await action(type, { ...(player ? {subjectId: player.id, delta: Number(drafts[player.id]?.delta), round} : {}), adjustmentVersion: room.adjustments.length });
      if (player) update(player.id, {delta: ""});
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return <section className="quiz-final-adjustments">
    <h1>{t(editing ? "Ajustement" : "Ajustements du classement")}</h1>
    {editing && <><p>{t("Les ajustements modifient le classement final et les récompenses.")} {t("Confirmation automatique dans")} {Math.max(0, Math.ceil((room.until - now) / 1000))} s.</p>
      {host ? <><div className="quiz-adjustment-players">{room.players.map(player => {
        const draft = drafts[player.id] ?? {}, rounds = room.summaries.filter(row => row.players.some(member => member.id === player.id));
        const round = rounds.some(row => row.round === Number(draft.round)) ? Number(draft.round) : rounds.at(-1)?.round;
        return <form key={player.id} data-quiz-adjust-player={player.id} aria-label={`${t("Ajustement pour")} ${player.pseudo}`} onSubmit={event => {event.preventDefault(); send("adjust-score", player, round);}}>
          <div className="quiz-adjustment-identity"><strong>{player.pseudo}</strong><span>{player.score} pts</span>{player.abandoned && <small>{t("Abandon")}</small>}</div>
          {room.options.victory === "rounds" && <label>{t("Manche à ajuster")}<select aria-label={t("Manche à ajuster")} value={round ?? ""} disabled={busy || player.abandoned} onChange={event => update(player.id, {round: event.target.value})}>{rounds.map(row => <option key={row.round} value={row.round}>{t("Manche")} {row.round}</option>)}</select></label>}
          <label>{t("Points à ajouter ou retirer")}<input aria-label={t("Points à ajouter ou retirer")} type="number" step="1" min="-1000000" max="1000000" required disabled={busy || player.abandoned} value={draft.delta ?? ""} onChange={event => update(player.id, {delta: event.target.value})} placeholder="+10 / -10"/></label>
          <button type="submit" disabled={busy || !connected || player.abandoned || !Number(draft.delta)}>{t("Appliquer l’ajustement")}</button>
        </form>;
      })}</div><small>{t("Le plancher de score configuré pour la partie reste appliqué.")}</small>{room.options.victory === "rounds" && <p>{t("Les vainqueurs de la manche seront recalculés pour le classement par manches gagnées.")}</p>}
      {error && <p role="alert">{error}</p>}<button type="button" disabled={busy || !connected} onClick={() => send("finalize-results")}>{t("Confirmer le classement final")}</button></> : <p>{t("L’hôte vérifie les résultats.")}</p>}
    </>}
    {room.adjustments.length > 0 ? <ol>{room.adjustments.map(row => <li key={row.id}><strong>{room.players.find(player => player.id === row.subjectId)?.pseudo} : {row.delta > 0 ? "+" : ""}{row.delta} pts</strong><span>{row.before} → {row.after} pts{row.round ? ` · ${t("Manche")} ${row.round}` : ""}</span><small>{t("Par")} {room.players.find(player => player.id === row.actorId)?.pseudo}</small></li>)}</ol> : <p>{t("Aucun ajustement.")}</p>}
  </section>;
}
