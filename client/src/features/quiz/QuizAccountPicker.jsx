import { useEffect, useId, useRef, useState } from "react";
import { Check, Search, UserRound, X } from "lucide-react";
import { api } from "../../api.js";

export function QuizAccountPicker({ value, onChange }) {
  const [query, setQuery] = useState(""), [rows, setRows] = useState([]), [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false), [error, setError] = useState(""), [cursor, setCursor] = useState(-1);
  const listId = useId(), input = useRef(null);
  useEffect(() => { if (value) setQuery(value.pseudo); }, [value?.id]);
  useEffect(() => {
    setRows([]); setCursor(-1); setError("");
    if (value || query.trim().length < 2) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => api(`/api/quiz/admin/accounts?q=${encodeURIComponent(query.trim())}`, { background: true })
      .then(result => { if (active) setRows(result); })
      .catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); }), 200);
    return () => { active = false; clearTimeout(timer); };
  }, [query, value?.id]);
  function choose(row) { setQuery(row.pseudo); onChange(row); setOpen(false); }
  function keys(event) {
    if (event.key === "Escape") { event.stopPropagation(); setOpen(false); return; }
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault(); setOpen(true);
      setCursor(current => rows.length ? (current + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length : -1);
    }
    if (event.key === "Enter" && open && rows.length) { event.preventDefault(); choose(rows[Math.max(0, cursor)]); }
  }
  return <div className="quiz-account-picker" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <label htmlFor={`${listId}-input`}>Compte KTGA <small>Pseudo ou identifiant</small></label>
    <div className="quiz-account-input"><Search size={18}/><input ref={input} id={`${listId}-input`} role="combobox" aria-autocomplete="list" aria-expanded={open && !value} aria-controls={listId} aria-activedescendant={open && cursor >= 0 ? `${listId}-${cursor}` : undefined} autoComplete="off" maxLength={80} placeholder="Rechercher un compte…" value={query} onFocus={() => setOpen(true)} onKeyDown={keys} onChange={event => { setQuery(event.target.value); onChange(null); setOpen(true); }}/>{value && <button type="button" className="secondary icon-toggle" aria-label="Changer de compte" onClick={() => { onChange(null); setQuery(""); input.current.focus(); }}><X size={16}/></button>}</div>
    {open && !value && query.trim().length >= 2 && <div className="quiz-account-results"><div id={listId} role="listbox" aria-label="Comptes correspondants">{rows.map((row, index) => <button type="button" role="option" id={`${listId}-${index}`} aria-selected={cursor === index} key={row.id} onMouseDown={event => event.preventDefault()} onClick={() => choose(row)}><span className="quiz-account-initial">{row.pseudo?.slice(0, 1).toUpperCase() || <UserRound size={18}/>}</span><span><strong>{row.pseudo}</strong><small>{row.id}</small></span>{row.administrator && <small>Admin KTGA</small>}</button>)}</div>{loading && <p role="status">Recherche des comptes…</p>}{error && <p role="alert">{error}</p>}{!loading && !error && !rows.length && <p role="status">Aucun compte actif ne correspond.</p>}</div>}
    {value ? <p className="quiz-account-selected"><Check size={16}/><span><strong>{value.pseudo}</strong><small>{value.id}</small></span></p> : <small>Saisis au moins deux caractères, puis choisis un compte. Les invités sont exclus.</small>}
  </div>;
}
