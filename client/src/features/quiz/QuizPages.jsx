import { useEffect, useState, lazy, Suspense } from "react";
import { BrainCircuit, ArrowRight, BookOpen, Settings, Spade, Users } from "lucide-react";
import { api } from "../../api.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import "./quiz.css";
import "./quiz-room.css";

const QuizAdmin = lazy(() => import("./QuizAdmin.jsx"));
const QuizLobby = lazy(() => import("./QuizLobby.jsx"));
export function UniverseSelector({ onNavigate }) {
  const { t } = useLocale();
  function choose(view) { try { sessionStorage.setItem("ktga-universe", view); } catch {} onNavigate(view); }
  return <main className="app-shell quiz-universes"><header className="quiz-page-title"><span>KTGA</span><h1>{t("Choisis ton univers")}</h1><p>{t("Un compte, deux univers. Tes amis et tes portefeuilles te suivent.")}</p></header><div className="quiz-universe-grid">
    <button type="button" className="quiz-universe-card" onClick={() => choose("lobby")}><Mascot character="lucky" pose="cards" size="large"/><span><Spade size={25}/><strong>KT Game</strong><small>{t("Le Casino · cartes et dés")}</small></span><b>{t("Entrer au Casino")}<ArrowRight size={19}/></b></button>
    <button type="button" className="quiz-universe-card" onClick={() => choose("quiz")}><Mascot character="milo" size="large"/><span><BrainCircuit size={25}/><strong>KT Quiz</strong><small>{t("Connaissances, stratégie et compétition")}</small></span><b>{t("Découvrir KT Quiz")}<ArrowRight size={19}/></b></button>
  </div></main>;
}
export function QuizPages({ user, view, onNavigate }) {
  const { t } = useLocale();
  const [data, setData] = useState(null), [access, setAccess] = useState(null), [error, setError] = useState("");
  useEffect(() => { let current = true; Promise.all([api("/api/quiz"), api("/api/quiz/me")]).then(([info, rights]) => { if (current) { setData(info); setAccess(rights); } }).catch(failure => { if (current) setError(failure.message); }); return () => { current = false; }; }, [user.id]);
  if (view === "quiz-admin") return <Suspense fallback={<main className="app-shell" role="status">{t("Chargement…")}</main>}><QuizAdmin user={user} onBack={() => onNavigate("quiz")} onObserve={code => onNavigate("quiz-observer", code)}/></Suspense>;
  const mayAdmin = access?.permissions.some(permission => ["*", "content:read"].includes(permission));
  return <main className="app-shell quiz-home"><section className="quiz-welcome"><div><span className="quiz-kicker">KT Quiz</span><h1>{t("À toi de jouer avec Milo")}</h1><p>{t("Culture générale, connaissance et stratégie dans le même univers KTGA.")}</p><div className="actions"><button type="button" className="secondary" onClick={() => onNavigate("universes")}>{t("Changer d’univers")}</button>{mayAdmin && <button type="button" onClick={() => onNavigate("quiz-admin")}><Settings size={17}/>{t("Administration Quiz")}</button>}</div></div><Mascot character="milo" pose="welcome" size="large" priority/></section>
    {error && <p className="error" role="alert">{error}</p>}
    {!data && !error && <p role="status">{t("Chargement…")}</p>}
    {data && <Suspense fallback={<p role="status">Chargement des salons…</p>}><QuizLobby data={data} onNavigate={onNavigate}/></Suspense>}
  </main>;
}
