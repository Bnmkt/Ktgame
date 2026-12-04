import { useEffect, useState, lazy, Suspense } from "react";
import { BrainCircuit, ArrowRight, BookOpen, Settings, Spade, Users } from "lucide-react";
import { api } from "../../api.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import "./quiz.css";

const QuizAdmin = lazy(() => import("./QuizAdmin.jsx"));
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
  if (view === "quiz-admin") return <Suspense fallback={<main className="app-shell" role="status">{t("Chargement…")}</main>}><QuizAdmin user={user} onBack={() => onNavigate("quiz")}/></Suspense>;
  const mayAdmin = access?.permissions.some(permission => ["*", "content:read"].includes(permission));
  return <main className="app-shell quiz-home"><section className="quiz-welcome"><div><span className="quiz-kicker">KT Quiz</span><h1>{t("À toi de jouer avec Milo")}</h1><p>{t("Culture générale, connaissance et stratégie dans le même univers KTGA.")}</p><div className="actions"><button type="button" className="secondary" onClick={() => onNavigate("universes")}>{t("Changer d’univers")}</button>{mayAdmin && <button type="button" onClick={() => onNavigate("quiz-admin")}><Settings size={17}/>{t("Administration Quiz")}</button>}</div></div><Mascot character="milo" pose="welcome" size="large" priority/></section>
    {error && <p className="error" role="alert">{error}</p>}
    {!data && !error && <p role="status">{t("Chargement…")}</p>}
    {data && <><section className="quiz-opening"><Users size={27}/><div><h2>{t(data.maintenance ? "KT Quiz est en maintenance" : "Les salons arrivent avec la bêta")}</h2><p>{t("Retrouve bientôt des parties de 2 à 16 joueurs, six épreuves et quinze pouvoirs.")}</p></div></section><div className="quiz-home-grid"><section className="quiz-surface"><h2><BookOpen size={22}/>{t("Les thèmes du Quiz")}</h2>{data.categories.length ? <ul className="quiz-theme-list">{data.categories.filter(category => !category.parentId).map(category => <li key={category.id}>{category.name}</li>)}</ul> : <p>{t("La bibliothèque de questions se prépare.")}</p>}<small>{data.published} {t("questions publiées")}</small></section><section className="quiz-surface"><h2>{t("Tes repères KTGA")}</h2><p>{t("Un seul compte pour retrouver tes amis, tes cosmétiques et tes portefeuilles.")}</p><div className="actions"><button type="button" className="secondary" onClick={() => onNavigate("profile")}>{t("Profil")}</button><button type="button" className="secondary" onClick={() => onNavigate("shop")}>{t("Boutique")}</button></div></section></div></>}
  </main>;
}
