import { QuizDistinctionCollection } from "./QuizDistinctions.jsx";
import { appPath } from "../../navigation/routes.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizHistory } from "./QuizHistory.jsx";
import { QuizInventory } from "./QuizInventory.jsx";
import { lazy, Suspense, useEffect, useState } from "react";
import { api } from "../../api.js";
import { QuizIdentityFrame } from "./QuizAvatar.jsx";
const Account = lazy(() => import("../../pages/ProfilePage.jsx").then(module => ({ default: module.Profile })));
export default function QuizProfile({ user, setUser, onAchievements, onOpenShop }) {
  const { t } = useLocale();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [data, setData] = useState(null), [draft, setDraft] = useState(null), [career, setCareer] = useState(null), [privateAccount, setPrivateAccount] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { let active = true; Promise.all([api("/api/quiz/identity"), api("/api/quiz/profile")]).then(([identity, progress]) => { if (active) { setData(identity); setDraft({ displayName: identity.displayName, bio: identity.bio }); setCareer(progress); } }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [user.id]);
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const result = await api("/api/quiz/identity", { method: "PATCH", body: JSON.stringify(draft) }); setData(current => ({ ...current, ...result })); window.dispatchEvent(new Event("quiz-identity-updated")); setMessage("Profil public Quiz enregistré."); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return <main className="app-shell quiz-profile-page"><h1>Mon profil KT Quiz</h1><a href={appPath("quiz-stats",user.id)}>{t("Statistiques KT Quiz")}</a><nav className="quiz-profile-tabs" aria-label="Profil Quiz"><button type="button" className={!privateAccount && !historyOpen ? "active" : "secondary"} onClick={() => {setPrivateAccount(false);setHistoryOpen(false);}}>Profil public Quiz</button><button type="button" className={privateAccount ? "active" : "secondary"} onClick={() => {setPrivateAccount(true);setHistoryOpen(false);}}>Compte privé KTGA</button><button type="button" className={historyOpen ? "active" : "secondary"} onClick={() => {setPrivateAccount(false);setHistoryOpen(true);}}>{t("Historique KT Quiz")}</button></nav>
    {historyOpen ? <QuizHistory userId={user.id}/> : privateAccount ? <Suspense fallback={<p>Chargement du compte…</p>}><Account user={user} setUser={setUser} onAchievements={onAchievements} onOpenShop={onOpenShop}/></Suspense> : <>

      {error && <p role="alert" className="error">{error}</p>}{message && <p role="status">{message}</p>}
      {!draft && !error && <p role="status">Chargement du profil…</p>}
      {draft && <div className="quiz-profile-layout"><form className="quiz-surface" onSubmit={save}><fieldset disabled={busy || user.guest}><legend className="sr-only">Profil public</legend><label>Nom affiché dans Quiz<input maxLength={40} value={draft.displayName} onChange={event => setDraft({ ...draft, displayName: event.target.value })}/></label><label>Présentation publique<input maxLength={300} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })}/></label><button type="submit">{busy ? "Enregistrement…" : "Enregistrer le profil Quiz"}</button></fieldset>{user.guest && <p>Un compte permanent est nécessaire pour enregistrer un profil.</p>}</form>
      <aside className="quiz-surface quiz-profile-preview" aria-label="Aperçu du profil public"><QuizIdentityFrame identity={data} name={draft.displayName || user.pseudo} className="quiz-profile-identity"/><p>{draft.bio}</p><dl><div><dt>XP Quiz</dt><dd>{career?.xp ?? 0}</dd></div><div><dt>Parties</dt><dd>{career?.games ?? 0}</dd></div><div><dt>Victoires</dt><dd>{career?.wins ?? 0}</dd></div></dl></aside></div>}
      {data && <QuizDistinctionCollection playerId={user.id} userId={user.id} featuredOnly/>}
      {data && <QuizInventory user={user} identity={data} onIdentityChange={result => setData(current => ({ ...current, ...result }))}/>}
    </>}
  </main>;
}
