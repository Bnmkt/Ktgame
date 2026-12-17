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
  const [subjectId, setSubjectId] = useState(""), [delta, setDelta] = useState(""), [reason, setReason] = useState("");
  const [round, setRound] = useState(""), [busy, setBusy] = useState(false);
  const editing = room.phase === "adjustment", host = room.ownerId === userId && !spectator;
  const rows = room.players.filter(row => !row.abandoned), selected = subjectId || rows[0]?.id;
  const rounds = room.summaries.filter(row => row.players.some(player => player.id === selected));
  const chosenRound = rounds.some(row => row.round === Number(round)) ? Number(round) : rounds.at(-1)?.round;
  async function send(type) {
    setBusy(true);
    try {
      await action(type, { subjectId: selected, delta: Number(delta), reason, round: chosenRound, adjustmentVersion: room.adjustments.length });
      if (type === "adjust-score") { setDelta(""); setReason(""); }
    } catch {} finally { setBusy(false); }
  }
  return <section className="quiz-final-adjustments">
    <h1>{editing ? "Ajustement" : "Ajustements du classement"}</h1>
    {editing && <><p>Les ajustements modifient le classement final et les récompenses. Confirmation automatique dans {Math.max(0, Math.ceil((room.until - now) / 1000))} s.</p>
      {host ? <><form onSubmit={event => { event.preventDefault(); send("adjust-score"); }}>
        <label>Joueur à ajuster<select aria-label="Joueur à ajuster" value={selected} onChange={event => setSubjectId(event.target.value)}>{rows.map(player => <option key={player.id} value={player.id}>{player.pseudo} · {player.score} pts</option>)}</select></label>
        {room.options.victory === "rounds" && <><label>Manche à ajuster<select aria-label="Manche à ajuster" value={chosenRound} onChange={event => setRound(event.target.value)}>{rounds.map(row => <option key={row.round} value={row.round}>Manche {row.round}</option>)}</select></label><p>Les vainqueurs de la manche seront recalculés pour le classement par manches gagnées.</p></>}
        <label>Points à ajouter ou retirer<input type="number" step="1" min="-1000000" max="1000000" required value={delta} onChange={event => setDelta(event.target.value)} placeholder="Ex. 10 ou -10"/></label>
        <label>Motif de l’ajustement<input maxLength={200} required value={reason} onChange={event => setReason(event.target.value)}/></label>
        <small>Le plancher de score configuré pour la partie reste appliqué.</small>
        <button type="submit" disabled={busy || !connected || !Number(delta) || !reason.trim()}>Appliquer l’ajustement</button>
      </form><button type="button" disabled={busy || !connected} onClick={() => send("finalize-results")}>Confirmer le classement final</button></> : <p>L’hôte vérifie les résultats.</p>}
    </>}
    {room.adjustments.length > 0 ? <ol>{room.adjustments.map(row => <li key={row.id}><strong>{room.players.find(player => player.id === row.subjectId)?.pseudo} : {row.delta > 0 ? "+" : ""}{row.delta} pts</strong><span>{row.before} → {row.after} pts{row.round ? ` · Manche ${row.round}` : ""} · {row.reason}</span><small>Par {room.players.find(player => player.id === row.actorId)?.pseudo}</small></li>)}</ol> : <p>Aucun ajustement.</p>}
  </section>;
}
