import { useQuizFormats } from "./useQuizFormats.js";
import { QuizDistinctionCollection } from "./QuizDistinctions.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizHistory } from "./QuizHistory.jsx";
import { QuizInventory } from "./QuizInventory.jsx";
import { lazy, Suspense, useEffect, useState } from "react";
import { api } from "../../api.js";
import { QuizIdentityFrame } from "./QuizAvatar.jsx";
const Account = lazy(() => import("./QuizAccount.jsx"));
const Statistics = lazy(() => import("./QuizStatistics.jsx"));
export default function QuizProfile({ user, setUser }) {
  const quizFormats = useQuizFormats();
  const { t } = useLocale();
  const [tab, setTab] = useState("public");
  const [data, setData] = useState(null), [draft, setDraft] = useState(null), [career, setCareer] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { let active = true; Promise.all([api("/api/quiz/identity"), api("/api/quiz/profile")]).then(([identity, progress]) => { if (active) { setData(identity); setDraft({ displayName: identity.displayName, bio: identity.bio, favoriteTopics: identity.favoriteTopics || "", favoriteFormats: identity.favoriteFormats || [] }); setCareer(progress); } }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [user.id]);
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const result = await api("/api/quiz/identity", { method: "PATCH", body: JSON.stringify(draft) }); setData(current => ({ ...current, ...result })); window.dispatchEvent(new Event("quiz-identity-updated")); setMessage("Profil public enregistré."); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const tabs = [["public","Profil public"],["security","Connexion et sécurité"],["statistics","Statistiques"],["history","Historique"]];
  return <main className="app-shell quiz-profile-page"><h1>{t("Mon profil")}</h1><nav role="tablist" className="quiz-profile-tabs" aria-label={t("Profil")} onKeyDown={event=>{const index=tabs.findIndex(([id])=>id===tab);const next=event.key==="ArrowRight"?(index+1)%tabs.length:event.key==="ArrowLeft"?(index+tabs.length-1)%tabs.length:event.key==="Home"?0:event.key==="End"?tabs.length-1:null;if(next!==null){event.preventDefault();setTab(tabs[next][0]);event.currentTarget.children[next].focus();}}}>{tabs.map(([id,label])=><button type="button" role="tab" key={id} id={`quiz-profile-tab-${id}`} aria-controls="quiz-profile-panel" aria-selected={tab===id} tabIndex={tab===id?0:-1} className={tab===id?"active":"secondary"} onClick={()=>setTab(id)}>{t(label)}</button>)}</nav>
    <section id="quiz-profile-panel" role="tabpanel" aria-labelledby={`quiz-profile-tab-${tab}`}>
    {tab==="history" ? <QuizHistory userId={user.id}/> : tab==="security" ? <Suspense fallback={<p>{t("Chargement…")}</p>}><Account user={user} setUser={setUser}/></Suspense> : tab==="statistics" ? <Suspense fallback={<p>{t("Chargement…")}</p>}><Statistics user={user} playerId={user.id} embedded/></Suspense> : <>

      {error && <p role="alert" className="error">{error}</p>}{message && <p role="status">{message}</p>}
      {!draft && !error && <p role="status">Chargement du profil…</p>}
      {draft && <div className="quiz-profile-layout"><form className="quiz-surface" onSubmit={save}><fieldset disabled={busy || user.guest}><legend className="sr-only">Profil public</legend><label>Nom affiché<input maxLength={40} value={draft.displayName} onChange={event => setDraft({ ...draft, displayName: event.target.value })}/></label><label>Présentation publique<input maxLength={300} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })}/></label><label>{t("Thèmes favoris")}<input maxLength={140} value={draft.favoriteTopics} placeholder={t("Sciences, cinéma, jeux vidéo…")} onChange={event=>setDraft({...draft,favoriteTopics:event.target.value})}/></label><fieldset className="quiz-profile-format-choices"><legend>{t("Formats préférés")}</legend>{quizFormats.map(format=><label key={format.id}><input type="checkbox" checked={draft.favoriteFormats.includes(format.id)} onChange={event=>setDraft({...draft,favoriteFormats:event.target.checked?[...draft.favoriteFormats,format.id]:draft.favoriteFormats.filter(id=>id!==format.id)})}/>{t(format.name)}</label>)}</fieldset><button type="submit">{busy ? "Enregistrement…" : "Enregistrer le profil"}</button></fieldset>{user.guest && <p>Un compte permanent est nécessaire pour enregistrer un profil.</p>}</form>
      <aside className="quiz-surface quiz-profile-preview" aria-label="Aperçu du profil public"><QuizIdentityFrame identity={data} name={draft.displayName || user.pseudo} className="quiz-profile-identity"/><p>{draft.bio}</p><p>{draft.favoriteTopics}</p><p>{draft.favoriteFormats.map(id=>t(quizFormats.find(row=>row.id===id)?.name || id)).join(" · ")}</p><dl><div><dt>XP</dt><dd>{career?.xp ?? 0}</dd></div><div><dt>Parties</dt><dd>{career?.games ?? 0}</dd></div><div><dt>Victoires</dt><dd>{career?.wins ?? 0}</dd></div></dl></aside></div>}
      <QuizSharedBio user={user} setUser={setUser}/>
      {data && <QuizDistinctionCollection playerId={user.id} userId={user.id} featuredOnly/>}
      {data && <QuizInventory user={user} identity={data} onIdentityChange={result => setData(current => ({ ...current, ...result }))}/>}
    </>}
  </section></main>;
}

function QuizSharedBio({user,setUser}) {
  const {t}=useLocale();
  const [bio,setBio]=useState(user.profile?.bio || ""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  useEffect(()=>{let active=true;api("/api/me").then(current=>{if(active)setBio(current.profile?.bio || "");}).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[user.id]);
  async function save(event){event.preventDefault();setBusy(true);setError("");setMessage("");try{
    const current=await api("/api/me",{deduplicate:false});
    const updated=await api("/api/me",{method:"PATCH",body:JSON.stringify({bio,customAchievementIds:current.profileStats?.customAchievementIds ?? [current.profileStats?.customAchievementId || "",""]})});
    setUser(updated);setBio(updated.profile?.bio || "");setMessage(t("Bio enregistrée."));window.dispatchEvent(new Event("quiz-identity-updated"));
  }catch(failure){setError(failure.message);}finally{setBusy(false);}}
  return <form className="quiz-surface quiz-profile-shared" onSubmit={save}><h2>{t("Bio commune KTGA")}</h2><p>{t("Cette bio publique est partagée avec ton profil KTGA.")}</p><label>{t("Bio")}<textarea rows={3} maxLength={180} value={bio} disabled={busy || user.guest} onChange={event=>setBio(event.target.value)}/></label><button disabled={busy || user.guest}>{t("Enregistrer la bio")}</button>{error&&<p role="alert">{t(error)}</p>}{message&&<p role="status">{message}</p>}</form>;
}
