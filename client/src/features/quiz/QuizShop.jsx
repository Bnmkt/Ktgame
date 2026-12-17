import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { QuizAvatar } from "./QuizAvatar.jsx";
import { QuizNameplate } from "./QuizNameplate.jsx";
export const quizItemLabels = { avatar: "Avatars", nameplate: "Plaques de pseudo", title: "Titres" };
export function QuizItemPreview({ item, name = "Votre pseudo" }) {
  return <div className="quiz-item-preview">{item.type === "avatar" ? <QuizAvatar avatar={item}/> : item.type === "nameplate" ? <QuizNameplate plate={item}><strong>{name}</strong></QuizNameplate> : <strong className="quiz-item-title">{item.title}</strong>}</div>;
}
export default function QuizShop({ user, setUser }) {
  const [data, setData] = useState(null), [type, setType] = useState("avatar"), [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState(""), [confirm, setConfirm] = useState(null);
  const load = () => api("/api/quiz/shop", { deduplicate: false }).then(setData);
  useEffect(() => { load().catch(failure => setError(failure.message)); }, [user.id, user.tokens]);
  async function act(route, body) {
    setBusy(true); setError(""); setMessage("");
    try { await api(`/api/quiz/shop/${route}`, { method: "POST", body: JSON.stringify(body) }); setConfirm(null); await load(); setUser(await api("/api/me", { deduplicate: false })); window.dispatchEvent(new Event("quiz-identity-updated")); setMessage(route === "purchase" ? "Article ajouté à votre collection Quiz." : "Équipement Quiz enregistré."); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const owned = data?.inventory?.owned ?? [], equipped = data?.inventory?.equipped ?? {};
  const items = data ? [...data.items, ...owned.filter(item => !data.items.some(row => row.id === item.id)).map(item => ({ ...item, owned: true }))].filter(item => item.type === type) : [];
  return <main className="app-shell quiz-shop-page"><header className="page-heading"><div><h1>Boutique KT Quiz</h1></div></header>
    {error && <p className="error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <nav className="quiz-shop-tabs" aria-label="Types d’articles">{Object.entries(quizItemLabels).map(([id,label]) => <button key={id} type="button" className={id === type ? "" : "secondary"} aria-pressed={id === type} onClick={() => { setType(id); setConfirm(null); }}>{label}</button>)}</nav>
    {equipped[type] && <button type="button" className="secondary" disabled={busy} onClick={() => act("equip", { type, itemId: "" })}>Retirer l’équipement</button>}
    {!data ? <p>Chargement de la boutique…</p> : !items.length ? <p>Aucun article disponible.</p> : <div className="quiz-shop-grid">{items.map(item => <article className="quiz-shop-item" key={item.id}>{item.type !== "title" && <QuizItemPreview item={item} name={user.pseudo}/>}<h2 className={item.type === "title" ? "quiz-item-title" : undefined}>{item.type === "title" ? item.title : item.name}</h2>{item.type === "title" && item.name !== item.title && <small>{item.name}</small>}{item.description && <details className="quiz-shop-description"><summary>Détails</summary><p>{item.description}</p></details>}{!item.owned && <><strong>{item.price.toLocaleString("fr-FR")} jetons</strong>{!item.unlocked && <ul>{item.requirements?.map((row,i) => <li key={i}>{typeof row === "string" ? row : row.label}</li>)}</ul>}</>}
      {item.owned ? <button type="button" disabled={busy || equipped[type] === item.id} onClick={() => act("equip", { type, itemId: item.id })}>{equipped[type] === item.id ? "Équipé" : "Équiper"}</button> : confirm === item.id ? <div className="quiz-shop-confirm"><p>Confirmer l’achat pour {item.price} jetons ?</p><button disabled={busy} type="button" onClick={() => act("purchase", { itemId: item.id, revision: data.revision })}>Confirmer l’achat</button><button type="button" className="secondary" disabled={busy} onClick={() => setConfirm(null)}>Annuler</button></div> : <button type="button" disabled={busy || !item.unlocked || data.balance < item.price} onClick={() => setConfirm(item.id)}>{!item.unlocked ? "Conditions requises" : data.balance < item.price ? "Jetons insuffisants" : "Acheter"}</button>}
    </article>)}</div>}
  </main>;
}
