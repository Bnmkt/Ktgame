import { useEffect, useState, lazy, Suspense } from "react";
import { BrainCircuit, ArrowRight, Spade, Gamepad2 } from "lucide-react";
import { api } from "../../api.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import "./quiz.css";
import "./quiz-room.css";

const QuizAdmin = lazy(() => import("./QuizAdmin.jsx"));
const QuizLobby = lazy(() => import("./QuizLobby.jsx"));
export function UniverseSelector({ onNavigate, quizAvailable = true, minigamesAvailable = false }) {
  const { t } = useLocale();
  function choose(view) { onNavigate(view); }
  return <main className="app-shell quiz-universes"><header className="quiz-page-title"><span>KTGA</span><h1>{t("Choisis ton univers")}</h1><p>{t("Un compte KTGA, plusieurs univers à découvrir.")}</p></header><div className="quiz-universe-grid">
    <button type="button" className="quiz-universe-card" onClick={() => choose("lobby")}><Mascot character="lucky" pose="cards" size="large"/><span><Spade size={25}/><strong>KT Game</strong><small>{t("Le Casino · cartes et dés")}</small></span><b>{t("Entrer au Casino")}<ArrowRight size={19}/></b></button>
    {quizAvailable && <button type="button" className="quiz-universe-card" onClick={() => choose("quiz")}><Mascot character="milo" size="large"/><span><BrainCircuit size={25}/><strong>KT Quiz</strong><small>{t("Connaissances, stratégie et compétition")}</small></span><b>{t("Découvrir KT Quiz")}<ArrowRight size={19}/></b></button>}
    {minigamesAvailable && <button type="button" className="quiz-universe-card" onClick={() => choose("minigames")}><Gamepad2 size={100}/><span><strong>KT Minigames</strong><small>Des jeux à lancer dans ton navigateur</small></span><b>Découvrir KT Minigames<ArrowRight size={19}/></b></button>}
  </div></main>;
}
export function QuizPages({ user, view, onNavigate }) {
  const { t } = useLocale();
  const [data, setData] = useState(null), [error, setError] = useState("");
  useEffect(() => { let current = true; const load=()=>api("/api/quiz",{background:true}).then(info=>{if(current){setData(info);setError("");}}).catch(failure=>{if(current)setError(failure.message);});load();const timer=setInterval(load,10000);window.addEventListener("focus",load);return()=>{current=false;clearInterval(timer);window.removeEventListener("focus",load);}; }, [user.id,view]);
  if (view === "quiz-admin") return <Suspense fallback={<main className="app-shell" role="status">{t("Chargement…")}</main>}><QuizAdmin user={user} onBack={() => onNavigate("quiz")} onObserve={code => onNavigate("quiz-observer", code)}/></Suspense>;
  return <main className="app-shell quiz-home" aria-label="KT Quiz">
    {error && <p className="error" role="alert">{error}</p>}
    {!data && !error && <p role="status">{t("Chargement…")}</p>}
    {data && <Suspense fallback={<p role="status">Chargement des salons…</p>}><QuizLobby user={user} data={data} onNavigate={onNavigate}/></Suspense>}
  </main>;
}
