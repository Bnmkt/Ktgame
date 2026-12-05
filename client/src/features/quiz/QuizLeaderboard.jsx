import { useEffect, useState } from "react";
import { Medal, RefreshCw, Trophy } from "lucide-react";
import { api } from "../../api.js";
import { CompactNumber } from "../../utils/presentation.jsx";
import "./quiz-leaderboard.css";

export function QuizLeaderboard({ user }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    api("/api/quiz/leaderboard").then(result => { if (active) setData(result); })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [revision, user.id]);

  const rows = data?.rows ?? [];
  const selfOutside = data?.self && !rows.some(row => row.id === data.self.id);
  const row = (entry, pinned = false) => <tr key={pinned ? "self" : entry.id} className={entry.id === user.id ? "quiz-rank-self" : ""}>
    <td className="quiz-rank-place">{entry.rank <= 3 && <Medal size={17} aria-hidden="true"/>}<span>{entry.rank}</span></td>
    <th scope="row"><strong>{entry.displayName || entry.pseudo}</strong>{entry.id === user.id && <small>{pinned ? "Ta position · hors du top 100" : "Toi"}</small>}</th>
    <td><CompactNumber value={entry.games}/></td>
    <td><CompactNumber value={entry.wins}/></td>
    <td><CompactNumber value={entry.xp} suffix=" XP"/></td>
  </tr>;

  return <main className="app-shell quiz-leaderboard-page">
    <header className="page-heading"><div><span className="eyebrow"><Trophy size={16}/> Classement KT Quiz</span><h1>Les joueurs Quiz</h1><p>Un classement fondé sur l’XP gagnée dans KT Quiz, indépendant des résultats du Casino.</p></div><button type="button" className="secondary icon-toggle" title="Actualiser le classement" aria-label="Actualiser le classement" disabled={busy} onClick={() => setRevision(value => value + 1)}><RefreshCw size={18}/></button></header>
    {error ? <div className="error" role="alert">{error}<button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}>Réessayer</button></div> : busy ? <p className="quiz-rank-status" role="status">Chargement du classement…</p> : <section className="quiz-surface quiz-rank-panel" aria-label="Classement KT Quiz">
      <div className="quiz-rank-summary"><strong>{data?.total ?? 0} joueur{data?.total === 1 ? "" : "s"}</strong><span>Tri : XP, puis victoires et parties terminées</span></div>
      {rows.length ? <div className="quiz-rank-table-scroll"><table className="quiz-rank-table"><thead><tr><th scope="col">Rang</th><th scope="col">Joueur</th><th scope="col">Parties</th><th scope="col">Victoires</th><th scope="col">XP Quiz</th></tr></thead><tbody>{rows.map(entry => row(entry))}</tbody>{selfOutside && <tfoot>{row(data.self, true)}</tfoot>}</table></div> : <p className="quiz-rank-status">Les premiers classements apparaîtront après des parties terminées.</p>}
    </section>}
  </main>;
}
