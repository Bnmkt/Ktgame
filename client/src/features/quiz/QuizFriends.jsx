import { useQuizFormats } from "./useQuizFormats.js";
import { DoorOpen, UserRound, UserMinus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api.js";
import { Dialog } from "../../components/common/Dialog.jsx";
import { ConfirmActionButton } from "../../components/common/ConfirmAction.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizIdentityFrame } from "./QuizAvatar.jsx";
import "./quiz-friends.css";

export default function QuizFriends({ user, onClose, onNavigate }) {
  const quizFormats = useQuizFormats();
  const { t } = useLocale();
  const [data, setData] = useState(null), [tab, setTab] = useState("friends");
  const [query, setQuery] = useState(""), [results, setResults] = useState([]);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false), [searching, setSearching] = useState(false), [revision, setRevision] = useState(0);
  const [profile, setProfile] = useState(null);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const [connections, identities] = await Promise.all([api("/api/friends", { deduplicate: false }), api("/api/quiz/friends", { deduplicate: false })]);
    const byId = new Map(identities.map(row => [row.id, row]));
    const merge = rows => (rows ?? []).map(row => ({ ...row, activeRoom: null, ...byId.get(row.id), online: row.online || byId.get(row.id)?.online }));
    if (request === generation.current) setData({ friends: merge(connections.friends).sort((a,b) => Number(Boolean(b.online))-Number(Boolean(a.online))), incoming: merge(connections.incoming), outgoing: merge(connections.outgoing) });
  }, []);
  useEffect(() => {
    const update = () => refresh().catch(failure => setError(failure.message));
    update();
    const timer = setInterval(() => { if (document.visibilityState === "visible") update(); }, 10000);
    window.addEventListener("focus", update); window.addEventListener("ktga-connections-updated", update);
    return () => { ++generation.current; clearInterval(timer); window.removeEventListener("focus", update); window.removeEventListener("ktga-connections-updated", update); };
  }, [refresh]);
  useEffect(() => {
    let active = true; setResults([]); setSearching(query.trim().length >= 2);
    if (query.trim().length < 2) return;
    const timer = setTimeout(() => api(`/api/users/search?q=${encodeURIComponent(query.trim())}`).then(rows => { if (active) setResults(rows); }).catch(failure => { if (active) setError(failure.message); }).finally(() => { if (active) setSearching(false); }), 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, revision]);
  async function act(path, method = "POST", body) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await api(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }); await refresh(); setRevision(value => value + 1); window.dispatchEvent(new Event("ktga-connections-updated")); window.dispatchEvent(new Event("ktga-inbox-updated")); setMessage(t("Modification enregistrée.")); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function join(room) {
    setBusy(true); setError("");
    try { await api(`/api/quiz/rooms/${encodeURIComponent(room.code)}/join`, { method: "POST", body: "{}" }); onNavigate("quiz-room", room.code); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  const incomingCount = data?.incoming.length ?? 0;
  useEffect(() => { if (data && !incomingCount && tab === "requests") setTab("friends"); }, [data, incomingCount, tab]);
  function identity(row) {
    return row.identity ? <QuizIdentityFrame identity={row.identity} name={row.identity.displayName || row.pseudo}/> : <strong>{row.pseudo}</strong>;
  }
  function profileButton(row) {
    return row.identity && <button type="button" className="secondary icon-toggle" title={t("Profil")} aria-label={`${t("Profil")} : ${row.identity.displayName || row.pseudo}`} onClick={() => setProfile(row)}><UserRound size={18}/></button>;
  }
  function joinButton(row) {
    return <button type="button" className="secondary icon-toggle" title={t(row.activeRoom ? "Rejoindre" : "Aucune partie accessible")} aria-label={t("Rejoindre")} disabled={busy || !row.activeRoom} onClick={() => join(row.activeRoom)}><DoorOpen size={18}/></button>;
  }
  return <Dialog title={t("Amis")} className="quiz-friends-dialog" onClose={onClose}>
    <nav className="quiz-friends-tabs" aria-label={t("Amis")}><button type="button" className={tab==="friends" ? "" : "secondary"} aria-pressed={tab==="friends"} onClick={() => setTab("friends")}>{t("Amis")}</button><button type="button" className={tab==="requests" ? "" : "secondary"} aria-pressed={tab==="requests"} disabled={!incomingCount} onClick={() => setTab("requests")}>{t("Demandes")} ({incomingCount})</button></nav>
    {error && <p role="alert" className="error">{t(error)} <button type="button" onClick={() => refresh().then(() => setError("")).catch(failure => setError(failure.message))}>{t("Réessayer")}</button></p>}
    {message && <p role="status">{message}</p>}
    {!data && !error && <p role="status">{t("Chargement…")}</p>}
    {tab==="requests" ? <section><h3>{t("Demandes reçues")}</h3><ul className="quiz-friends-list">{data?.incoming.map(row => <li key={row.id}>{identity(row)}<div className="quiz-friend-actions">{profileButton(row)}<button disabled={busy} onClick={() => act(`/api/friends/${encodeURIComponent(row.id)}/accept`)}>{t("Accepter")}</button><button className="secondary" disabled={busy} onClick={() => act(`/api/friends/${encodeURIComponent(row.id)}/decline`)}>{t("Refuser")}</button></div></li>)}</ul></section> : <section>
      <label>{t("Rechercher ou ajouter un joueur")}<input autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("Pseudo ou code ami")}/></label>
      {query.trim().length>=2 ? <>{searching && <p role="status">{t("Chargement…")}</p>}<ul className="quiz-friends-list">{results.map(row => { const known=data?.friends.find(friend=>friend.id===row.id) ?? data?.incoming.find(friend=>friend.id===row.id) ?? data?.outgoing.find(friend=>friend.id===row.id); return <li key={row.id}>{identity(known || row)}<div className="quiz-friend-actions">{known && profileButton(known)}{row.isFriend ? <span>{t("Ami")}</span> : row.requested ? <span>{t("En attente")}</span> : <button disabled={busy} onClick={() => row.incoming ? act(`/api/friends/${encodeURIComponent(row.id)}/accept`) : act("/api/friends/request", "POST", { userId: row.id })}>{t(row.incoming ? "Accepter" : "Ajouter")}</button>}</div></li>;})}</ul>{!searching && !results.length && <p>{t("Aucun résultat pour cette recherche.")}</p>}</> : <>
      <ul className="quiz-friends-list">{data?.friends.map(row => <li key={row.id}><div>{identity(row)}<small>{t(row.online ? "En ligne" : "Hors ligne")}{row.activeRoom ? ` · ${row.activeRoom.name}` : ""}</small></div><div className="quiz-friend-actions">{profileButton(row)}{joinButton(row)}<ConfirmActionButton className="secondary icon-toggle" title={t("Retirer cet ami")} aria-label={t("Retirer")} disabled={busy} dialogTitle={t("Retirer cet ami ?")} message={t("Retirer {value0} de ta liste d’amis ?", { value0: row.pseudo })} confirmLabel={t("Retirer")} danger onConfirm={() => act(`/api/friends/${encodeURIComponent(row.id)}`, "DELETE")}><UserMinus size={18}/></ConfirmActionButton></div></li>)}{data && !data.friends.length && <li>{t("Aucun ami pour le moment.")}</li>}</ul>
      {data?.outgoing.length>0 && <><h3>{t("Demandes envoyées")}</h3><ul className="quiz-friends-list">{data.outgoing.map(row=><li key={row.id}>{identity(row)}<span>{t("En attente")}</span>{profileButton(row)}</li>)}</ul></>}
      </>}
    </section>}
    {profile && <Dialog title={t("Profil public")} className="quiz-friend-detail" onClose={() => setProfile(null)}><QuizIdentityFrame identity={profile.identity} name={profile.identity.displayName || profile.pseudo}/>
      {profile.identity.sharedBio && <section><h3>{t("Bio")}</h3><p className="quiz-profile-biography">{profile.identity.sharedBio}</p></section>}
      {profile.identity.bio && <section><h3>{t("Présentation publique")}</h3><p>{profile.identity.bio}</p></section>}
      {profile.identity.favoriteTopics && <section><h3>{t("Thèmes favoris")}</h3><p>{profile.identity.favoriteTopics}</p></section>}
      {profile.identity.favoriteFormats?.length>0 && <section><h3>{t("Formats préférés")}</h3><ul>{profile.identity.favoriteFormats.map(id=><li key={id}>{t(quizFormats.find(row=>row.id===id)?.name || id)}</li>)}</ul></section>}
      <div className="quiz-friend-actions"><button onClick={() => onNavigate("quiz-stats", profile.id)}>{t("Statistiques")}</button>{joinButton(profile)}</div>{error && <p role="alert">{t(error)}</p>}</Dialog>}
  </Dialog>;
}
