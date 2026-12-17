import { useEffect, useState } from "react";
import { Check, ChevronRight, Search } from "lucide-react";
import { api } from "../../api.js";
import { Dialog } from "../../components/common/Dialog.jsx";
import { QuizItemPreview } from "./QuizShop.jsx";

const categories = [
  { type: "avatar", label: "Avatars", action: "Choisir un avatar" },
  { type: "nameplate", label: "Plaques de pseudo", action: "Choisir une plaque de pseudo" },
  { type: "title", label: "Titres", action: "Choisir un titre" },
];

export function QuizInventory({ user, identity, onIdentityChange }) {
  const [inventory, setInventory] = useState(null), [selected, setSelected] = useState(null), [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    if (!user.guest) api("/api/quiz/shop", { deduplicate: false }).then(result => { if (active) setInventory(result.inventory); }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [user.id, user.guest]);

  const collection = type => type === "avatar"
    ? identity.avatars.filter(item => item.unlocked !== false).map(item => ({ ...item, type }))
    : (inventory?.owned ?? []).filter(item => item.type === type);
  const equippedId = type => type === "avatar" ? identity.avatar.id : inventory?.equipped?.[type] || "";
  const choices = selected ? collection(selected.type) : [];
  const visible = choices.filter(item => item.name.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")));
  const locked = selected?.type === "avatar" ? identity.avatars.filter(item => item.unlocked === false) : [];

  async function equip(itemId) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = selected.type === "avatar"
        ? await api("/api/quiz/identity", { method: "PATCH", body: JSON.stringify({ avatarId: itemId }) })
        : await api("/api/quiz/shop/equip", { method: "POST", body: JSON.stringify({ type: selected.type, itemId }) });
      setInventory(current => current ? { ...current, equipped: { ...current.equipped, [selected.type]: selected.type === "avatar" ? itemId.startsWith("shop-") ? itemId.slice(5) : "" : itemId } } : current);
      onIdentityChange(result);
      window.dispatchEvent(new Event("quiz-identity-updated"));
      setMessage(itemId ? "Équipement Quiz enregistré." : "Équipement Quiz retiré.");
      setSelected(null);
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  return <section className="quiz-inventory" aria-label="Inventaire Quiz">
    <div className="quiz-inventory-heading"><h2>Mon inventaire Quiz</h2></div>
    {message && <p role="status">{message}</p>}{error && !selected && <p role="alert" className="error">{error}</p>}
    {user.guest ? <p>Un compte permanent est nécessaire pour équiper des objets.</p> : <div className="quiz-inventory-slots">{categories.map(category => {
      const owned = collection(category.type), equipped = owned.find(item => item.id === equippedId(category.type));
      return <section className="quiz-inventory-slot" key={category.type} aria-label={category.label}>
        <button type="button" className="secondary quiz-inventory-open" aria-haspopup="dialog" disabled={category.type !== "avatar" && !inventory} onClick={() => { setSelected(category); setQuery(""); setError(""); }}><span>{category.action}</span><ChevronRight size={17}/></button>
        {equipped ? <QuizItemPreview item={equipped} name={identity.displayName}/> : <div className="quiz-item-preview"><span>{inventory ? "Aucun équipement" : "Chargement…"}</span></div>}
        {!(equipped?.type === "title" && equipped.name === equipped.title) && <strong>{equipped?.name || category.label}</strong>}<small>{equipped && <><Check size={14}/> Équipé · </>}{owned.length} disponible{owned.length > 1 ? "s" : ""}</small>
      </section>;
    })}</div>}
    {selected && <Dialog title={selected.action} className="quiz-inventory-dialog" dismissible={!busy} onClose={() => setSelected(null)}>
      <label className="quiz-inventory-search"><Search size={18}/><span className="sr-only">Rechercher dans ma collection Quiz</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher dans ma collection Quiz"/></label>
      {error && <p role="alert" className="error">{error}</p>}
      {selected.type !== "avatar" && equippedId(selected.type) && <button type="button" className="secondary" disabled={busy} onClick={() => equip("")}>Retirer l’équipement</button>}
      <div className="quiz-inventory-choices">{visible.map(item => {
        const equipped = equippedId(selected.type) === item.id;
        return <button type="button" className="secondary quiz-inventory-choice" key={item.id} aria-pressed={equipped} disabled={busy || equipped} aria-label={`${equipped ? "Équipé" : "Équiper"} : ${item.name}`} onClick={() => equip(item.id)}><QuizItemPreview item={item} name={identity.displayName}/>{!(item.type === "title" && item.name === item.title) && <strong>{item.name}</strong>}<small>{equipped ? <><Check size={14}/> Équipé</> : "Équiper"}</small></button>;
      })}</div>
      {!visible.length && <p>{choices.length ? "Aucun objet ne correspond à la recherche." : "Vous ne possédez pas encore d’objet dans cette collection."}</p>}
      {!!locked.length && <details className="quiz-inventory-locked"><summary>Avatars à débloquer ({locked.length})</summary>{locked.map(item => <div key={item.id}><strong>{item.name}</strong>{item.requirements?.map((row, index) => <p key={index}>{row.met ? "✓" : "○"} {row.label}</p>)}</div>)}</details>}
      <div className="quiz-inventory-footer"><small>{visible.length} objet{visible.length > 1 ? "s" : ""}</small></div>
    </Dialog>}
  </section>;
}
