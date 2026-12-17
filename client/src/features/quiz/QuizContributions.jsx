import { useState } from "react";
import { api } from "../../api.js";
import { QuizQuestionEditor } from "./QuizQuestionEditor.jsx";
import { quizStatusLabels } from "./catalog.js";
export function QuizContributions() {
  const [data, setData] = useState(null), [editing, setEditing] = useState(false), [error, setError] = useState("");
  async function load() { setError(""); try { setData(await api("/api/quiz/contributions")); } catch (failure) { setError(failure.message); } }
  return <section className="quiz-surface quiz-career"><p>Ajoute une réponse, une explication et une source. Chaque proposition est vérifiée avant publication.</p><div className="actions"><button type="button" className="secondary" onClick={async () => { await load(); setEditing(true); }}>Proposer une question</button><button type="button" className="secondary" onClick={load}>Mes propositions</button></div>{error && <p className="error" role="alert">{error}</p>}{data && <ul>{data.questions.map(row => <li key={row.id}>{row.prompt} · {quizStatusLabels[row.status]}</li>)}</ul>}{data && editing && <QuizQuestionEditor categories={data.categories} media={data.media} contribution onClose={() => setEditing(false)} onSave={async row => { await api("/api/quiz/contributions", { method: "POST", body: JSON.stringify(row) }); await load(); }}/>}</section>;
}
