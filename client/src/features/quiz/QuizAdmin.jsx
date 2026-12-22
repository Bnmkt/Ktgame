import QuizFormatSettings from "./QuizFormatSettings.jsx";
import { useQuizFormats } from "./useQuizFormats.js";
import QuizDistinctionEditor from "./QuizDistinctionEditor.jsx";
import QuizStatisticsMaintenance from "./QuizStatisticsMaintenance.jsx";
import QuizReactionEditor from "./QuizReactionEditor.jsx";
import { quizQuestionCategoryIds } from "./quiz-categories.js";
import QuizShopEditor from "./QuizShopEditor.jsx";
import QuizSoundEditor from "./QuizSoundEditor.jsx";
import QuizAvatarLibrary from "./QuizAvatarLibrary.jsx";
import QuizPresentationEditor from "./QuizPresentationEditor.jsx";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, Download, FolderTree, LayoutDashboard, Plus, RefreshCw, Search, Settings, Shield, Users } from "lucide-react";
import { api, API_URL, getToken } from "../../api.js";
import { quizStatusLabels, quizRoles } from "./catalog.js";
import { QuizAmbiences } from "./QuizAmbiences.jsx";
import { QuizSettings } from "./QuizSettings.jsx";
import { QuizQuestionEditor } from "./QuizQuestionEditor.jsx";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
import { QuizAccountPicker } from "./QuizAccountPicker.jsx";
import "./quiz-control.css";

const ThemeEditor = lazy(() => import("../../components/admin/ThemeEditor.jsx").then(module => ({ default: module.ThemeEditor })));
const roleDetails = { analyst: "Consulter les archives, diagnostiquer et reconstruire les statistiques Quiz.", distinctions: "Gérer les distinctions et leurs récompenses, sans accès aux archives privées.", creator: "Créer, vérifier et publier des questions.", moderator: "Examiner les signalements et superviser les salons.", administrator: "Gérer l’ensemble de KT Quiz et ses permissions." };
export default function QuizAdmin({ onBack, onObserve }) {
  const quizFormats = useQuizFormats();
  const [data, setData] = useState(null), [questions, setQuestions] = useState([]), [media, setMedia] = useState([]);
  const [tab, setTab] = useState("overview"), [editing, setEditing] = useState(null);
  const [search, setSearch] = useState(""), [status, setStatus] = useState("all"), [format, setFormat] = useState("all");
  const [category, setCategory] = useState("all");
  const [categoryName, setCategoryName] = useState(""), [parentId, setParentId] = useState("");
  const [reports, setReports] = useState([]), [rooms, setRooms] = useState([]), [assignments, setAssignments] = useState([]);
  const [account, setAccount] = useState(null), [roles, setRoles] = useState([]);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const can = capability => data?.permissions.some(value => value === "*" || value === capability);
  const refresh = useCallback(async () => {
    const [info, rows, images] = await Promise.all([api("/api/quiz/admin"), api("/api/quiz/admin/questions"), api("/api/quiz/admin/media")]);
    setData(info); setQuestions(rows); setMedia(images);
    if (info.permissions.some(value => value === "*" || value === "roles:manage")) setAssignments(await api("/api/quiz/admin/roles"));
  }, []);
  useEffect(() => { refresh().catch(failure => setError(failure.message)).finally(() => setLoading(false)); }, [refresh]);
  useEffect(() => {
    let active = true;
    if (!["reports", "rooms"].includes(tab)) return;
    api(`/api/quiz/admin/${tab}`).then(rows => { if (active) (tab === "reports" ? setReports : setRooms)(rows); }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [tab]);
  async function perform(work, message = "Modifications enregistrées.") {
    setBusy(true); setError(""); setNotice("");
    try { await work(); await refresh(); setNotice(message); window.dispatchEvent(new Event("ktga-quiz-access-updated")); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function saveQuestion(row) {
    await api(`/api/quiz/admin/questions${row.id ? `/${row.id}` : ""}`, { method: row.id ? "PATCH" : "POST", body: JSON.stringify(row) });
    await refresh(); setNotice("Question enregistrée.");
  }
  async function download(type) {
    try {
      const response = await fetch(`${API_URL}/api/quiz/admin/questions/export?format=${type}`, { credentials: "include", headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {} });
      if (!response.ok) throw new Error("Impossible d’exporter les questions.");
      const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
      link.href = url; link.download = `kt-quiz-questions.${type}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setError(failure.message); }
  }
  function changeAvailability(key, value) {
    setData(current => ({ ...current, settings: { ...current.settings, [key]: value } }));
    perform(async () => {
      try { await api("/api/quiz/admin/settings", { method: "PATCH", body: JSON.stringify({ [key]: value }) }); }
      catch (failure) { await refresh(); throw failure; }
    });
  }
  function selectAccount(next) { setAccount(next); setRoles(next?.roles ?? []); }
  const groups = [
    { label: "Pilotage", items: [["overview", "Vue d’ensemble", LayoutDashboard], ...(can("rooms:observe") ? [["rooms", "Salons actifs", Users]] : []), ...(can("reports:manage") ? [["reports", "Signalements", Shield]] : [])] },
    { label: "Contenu", items: [["library", "Bibliothèque", BookOpen, data?.summary.questions], ["contributions", "Contributions", BookOpen, data?.summary.pending], ["categories", "Catégories", FolderTree]] },
    { label: "Administration", items: [...(can("distinctions:manage") ? [["distinctions", "Distinctions", Settings]] : []), ...(can("statistics:manage") ? [["statistics", "Statistiques", LayoutDashboard]] : []), ...(can("roles:manage") ? [["roles", "Permissions Quiz", Shield]] : []), ...(can("settings:manage") ? [["ambiences", "Ambiances", LayoutDashboard], ["settings", "Paramètres", Settings], ["formats", "Formats de questions", Settings], ["themes", "Thèmes", Settings], ["presentation", "Mise en scène", Settings], ["avatars", "Avatars Quiz", Users], ["sounds", "Sons Quiz", Settings], ["reactions", "Réactions", Users], ["shop", "Boutique Quiz", Settings]] : [])] }
  ].filter(group => group.items.length);
  const activeLabel = groups.flatMap(group => group.items).find(row => row[0] === tab)?.[1];
  const term = search.trim().toLocaleLowerCase("fr");
  const visible = questions.filter(row =>
    (tab === "contributions" ? row.status === "pending" : status === "all" || row.status === status) &&
    (format === "all" || row.format === format) &&
    (category === "all" || quizQuestionCategoryIds(row).includes(category)) &&
    (row.id.toLowerCase().includes(term) || (row.prompt + (row.format === "locate" ? " " + (row.solution?.reference || "") : "")).toLocaleLowerCase("fr").includes(term))
  );
  const questionCountsByCategory = new Map();
  for (const question of questions) {
    for (const id of quizQuestionCategoryIds(question)) {
      const counts = questionCountsByCategory.get(id) ?? { total: 0, published: 0 };
      counts.total += 1;
      if (question.status === "published") counts.published += 1;
      questionCountsByCategory.set(id, counts);
    }
  }
  const categoryCounts = row => questionCountsByCategory.get(row.id) ?? { total: 0, published: 0 };
  const publishedQuestionLabel = count => `${count} publiée${count === 1 ? "" : "s"}`;
  const opening = data?.settings.enabled && !data?.settings.maintenance;
  return <main className="app-shell admin-shell quiz-control">
    <header className="page-heading admin-topbar"><div><h1>Administration</h1></div><div className="admin-topbar-actions"><span className={`status-badge ${opening ? "status-active" : ""}`}>{opening ? "Salons ouverts" : "Salons fermés"}</span><button type="button" className="secondary" disabled={loading || busy} onClick={() => perform(async () => {}, "Données actualisées.")}><RefreshCw size={17}/>Actualiser</button></div></header>
    {error && <p className="error admin-feedback" role="alert">{error}</p>}{notice && <p className="success admin-feedback" role="status"><CheckCircle2 size={18}/>{notice}</p>}
    {loading ? <section className="card admin-loading" role="status"><RefreshCw className="spinning"/>Chargement de l’administration Quiz…</section> : data && <>
      <label className="admin-mobile-nav">Section<select value={tab} onChange={event => setTab(event.target.value)}>{groups.map(group => <optgroup key={group.label} label={group.label}>{group.items.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>)}</select></label>
      <div className="admin-workspace"><aside className="admin-sidebar"><nav aria-label="Sections Quiz">{groups.map(group => <section key={group.label}><h2>{group.label}</h2>{group.items.map(([id, label, Icon, count]) => <button type="button" key={id} aria-label={label} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); setNotice(""); }}><Icon size={18}/><span>{label}</span>{count !== undefined && <b>{count}</b>}</button>)}</section>)}</nav><button type="button" className="admin-sidebar-back" onClick={onBack}><ArrowLeft size={17}/>Retour au Quiz</button></aside>
      <section className="admin-content quiz-control-content" aria-label={activeLabel}>
        {tab === "overview" && <><div className="quiz-control-metrics">{[["Questions publiées", data.summary.published, BookOpen], ["Propositions à vérifier", data.summary.pending, CheckCircle2], ["Catégories", data.categories.length, FolderTree]].map(([label, count, Icon]) => <article className="card" key={label}><Icon size={21}/><span>{label}</span><strong>{count}</strong></article>)}</div><section className="card quiz-surface"><div className="admin-section-heading"><div><h2>Accès rapides</h2></div></div><div className="quiz-control-shortcuts"><button type="button" className="secondary" onClick={() => setTab("library")}><BookOpen/>Gérer la bibliothèque<span>Vérifier, publier et corriger les questions.</span></button><button type="button" className="secondary" onClick={() => setTab("contributions")}><CheckCircle2/>Examiner les contributions<span>{data.summary.pending} proposition(s) en attente.</span></button>{can("settings:manage") && <button type="button" className="secondary" onClick={() => setTab("settings")}><Settings/>Régler les parties<span>Disponibilité, délais, pouvoirs et récompenses.</span></button>}</div></section></>}
        {["library", "contributions"].includes(tab) && <section className="card quiz-surface"><div className="admin-section-heading"><div><span className="eyebrow">Contenu</span><h2>{tab === "contributions" ? "Contributions à vérifier" : "Bibliothèque officielle"}</h2><small>{visible.length} question(s) affichée(s)</small></div>{can("content:write") && <button type="button" onClick={() => setEditing({})}><Plus size={17}/>Nouvelle question</button>}</div>
          <div className="quiz-control-toolbar"><label><span>Rechercher une question</span><span className="quiz-control-search"><Search size={17}/><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Énoncé ou identifiant…"/></span></label><label>Catégorie<select aria-label="Catégorie" value={category} onChange={event => setCategory(event.target.value)}><option value="all">Toutes les catégories</option>{data.categories.map(row => { const counts = categoryCounts(row); return <option key={row.id} value={row.id}>{row.name} · {publishedQuestionLabel(counts.published)} / {counts.total} total</option>; })}</select></label><label>Format<select aria-label="Format" value={format} onChange={event => setFormat(event.target.value)}><option value="all">Tous les formats</option>{quizFormats.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>{tab !== "contributions" && <label>État<select aria-label="État" value={status} onChange={event => setStatus(event.target.value)}><option value="all">Tous les états</option>{Object.entries(quizStatusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}</div>
          <div className="quiz-control-table"><table><thead><tr><th>Question</th><th>Format</th><th>État</th><th>Points</th><th>Actions</th></tr></thead><tbody>{visible.map(row => <tr key={row.id}><td><strong>{row.format === "locate" && row.solution?.reference ? `${row.solution.reference} · ${row.prompt || "Sans énoncé"}` : row.prompt || "Sans énoncé"}</strong><small>{quizQuestionCategoryIds(row).map(id => data.categories.find(category => category.id === id)?.name).filter(Boolean).join(" · ")}</small><QuizQuestionReference id={row.id} revision={row.revision}/></td><td>{quizFormats.find(format => format.id === row.format)?.name}</td><td><span className="status-badge">{quizStatusLabels[row.status]}</span></td><td>{row.points} points</td><td>{can("content:write") && <div className="actions"><button type="button" className="secondary" onClick={() => setEditing(row)}>Modifier</button>{row.status === "published" && <button type="button" className="secondary" disabled={busy} onClick={() => perform(() => saveQuestion({ ...row, status: "disabled" }))}>Désactiver</button>}</div>}</td></tr>)}</tbody></table>{!visible.length && <p className="quiz-control-empty">Aucune question ne correspond à cette recherche.</p>}</div>
          <footer className="quiz-control-tools"><div className="actions"><button type="button" className="secondary" onClick={() => download("json")}><Download size={15}/>Exporter JSON</button><button type="button" className="secondary" onClick={() => download("csv")}>Exporter CSV</button></div>{can("media:write") && <label>Ajouter une image originale KTGA<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { const file = event.target.files?.[0]; if (file) perform(() => api("/api/quiz/admin/media", { method: "POST", headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) }, body: file })); }}/></label>}</footer>
        </section>}
        {tab === "categories" && <section className="card quiz-surface"><div className="admin-section-heading"><div><span className="eyebrow">Organisation du contenu</span><h2>Catégories et sous-catégories</h2></div></div>{can("content:write") && <form className="quiz-form-grid" onSubmit={event => { event.preventDefault(); perform(async () => { await api("/api/quiz/admin/categories", { method: "POST", body: JSON.stringify({ name: categoryName, parentId: parentId || null }) }); setCategoryName(""); }); }}><label>Nom<input required maxLength={80} value={categoryName} onChange={event => setCategoryName(event.target.value)}/></label><label>Catégorie parente<select value={parentId} onChange={event => setParentId(event.target.value)}><option value="">Catégorie principale</option>{data.categories.map(row => { const counts = categoryCounts(row); return <option key={row.id} value={row.id}>{row.name} · {publishedQuestionLabel(counts.published)} / {counts.total} total</option>; })}</select></label><button type="submit" disabled={busy}>Créer la catégorie</button></form>}<ul className="quiz-category-list">{data.categories.map(row => { const counts = categoryCounts(row); return <li key={row.id}><span>{row.name}<small>{row.parentId ? data.categories.find(parent => parent.id === row.parentId)?.name : "Maîtrise thématique"}</small><small className="quiz-category-count">{publishedQuestionLabel(counts.published)} · {counts.total} au total</small></span>{can("content:write") && <button type="button" className="secondary" disabled={busy} onClick={() => perform(() => api(`/api/quiz/admin/categories/${row.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !row.enabled }) }))}>{row.enabled ? "Désactiver" : "Activer"}</button>}</li>; })}</ul></section>}
        {tab === "roles" && can("roles:manage") && <section className="card quiz-surface"><div className="admin-section-heading"><div><span className="eyebrow">Comptes joueurs</span><h2>Permissions Quiz</h2><small>Ces rôles donnent uniquement des droits dans KT Quiz.</small></div></div><form className="quiz-control-role-form" onSubmit={event => { event.preventDefault(); if (account) perform(() => api(`/api/quiz/admin/roles/${encodeURIComponent(account.id)}`, { method: "PUT", body: JSON.stringify({ roles }) }), "Permissions Quiz enregistrées."); }}><QuizAccountPicker value={account} onChange={selectAccount}/>{account?.administrator && <p role="status">Ce compte est administrateur KTGA : il possède déjà tous les droits Quiz.</p>}<fieldset className="quiz-role-options" disabled={!account || account.administrator || busy}><legend>Rôles du compte</legend>{quizRoles.map(role => <label key={role.id}><input type="checkbox" checked={roles.includes(role.id)} onChange={event => setRoles(current => event.target.checked ? [...current, role.id] : current.filter(value => value !== role.id))}/><span><strong>{role.name}</strong><small>{roleDetails[role.id]}</small></span></label>)}</fieldset><button type="submit" disabled={!account || account.administrator || busy}>Enregistrer les permissions</button></form><h3>Comptes avec des rôles Quiz</h3><div className="quiz-control-assignments">{assignments.map(row => <button type="button" className="secondary" key={row.userId} onClick={() => selectAccount({ id: row.userId, pseudo: row.pseudo, roles: row.roles })}><span><strong>{row.pseudo}</strong><small>{row.userId}</small></span><span>{row.roles.map(id => quizRoles.find(role => role.id === id)?.name).join(" · ") || "Aucun rôle"}</span></button>)}{!assignments.length && <p>Aucun rôle spécifique attribué pour le moment.</p>}</div></section>}
        {tab === "formats" && can("settings:manage") && <QuizFormatSettings settings={data.settings} onSave={async values=>{const next=await api("/api/quiz/admin/settings",{method:"PATCH",body:JSON.stringify(values)});await refresh();return next;}}/>}
        {tab === "ambiences" && can("settings:manage") && <QuizAmbiences media={media}/>}
        {tab === "distinctions" && can("distinctions:manage") && <QuizDistinctionEditor/>}
        {tab === "statistics" && can("statistics:manage") && <QuizStatisticsMaintenance/>}
        {tab === "reactions" && can("settings:manage") && <QuizReactionEditor/>}
        {tab === "sounds" && can("settings:manage") && <QuizSoundEditor/>}
        {tab === "shop" && can("settings:manage") && <QuizShopEditor/>}
        {tab === "avatars" && can("settings:manage") && <QuizAvatarLibrary/>}
        {tab === "presentation" && can("settings:manage") && <QuizPresentationEditor settings={data.settings} onSave={async values => { await api("/api/quiz/admin/settings", { method: "PATCH", body: JSON.stringify(values) }); await refresh(); }}/>}
        {tab === "themes" && can("settings:manage") && <Suspense fallback={<p>Chargement des thèmes…</p>}><ThemeEditor universe="quiz"/></Suspense>}
      {tab === "settings" && can("settings:manage") && <section className="card quiz-surface"><div className="admin-section-heading"><div><span className="eyebrow">Configuration</span><h2>Disponibilité de KT Quiz</h2><small>La fermeture masque le choix d’univers. Les parties déjà en cours restent accessibles.</small></div></div>{[["enabled", "Ouvrir KT Quiz"], ["maintenance", "Maintenance Quiz"]].map(([key, label]) => <label className="quiz-setting-toggle" key={key}><input type="checkbox" disabled={busy} checked={data.settings[key]} onChange={event => changeAvailability(key, event.target.checked)}/>{label}</label>)}<QuizSettings settings={data.settings} media={media} onSave={async values => { await api("/api/quiz/admin/settings", { method: "PATCH", body: JSON.stringify(values) }); await refresh(); }}/></section>}
        {tab === "reports" && <section className="card quiz-surface"><div className="admin-section-heading"><h2>Signalements de questions</h2></div>{reports.map(row => <article className="quiz-control-record" key={row.id}><strong>{questions.find(question => question.id === row.questionId)?.prompt ?? "Question"}</strong><QuizQuestionReference id={row.questionId} revision={row.revision}/><p>{row.description}</p>{can("content:write") && <button type="button" className="secondary" onClick={() => setEditing(questions.find(question => question.id === row.questionId))}>Examiner la question</button>}</article>)}{!reports.length && <p>Aucun signalement.</p>}</section>}
        {tab === "rooms" && <section className="card quiz-surface"><div className="admin-section-heading"><h2>Salons actifs</h2></div>{rooms.map(row => <article className="quiz-control-record" key={row.code}><h3>{row.name}</h3><p>{row.code} · {row.players} joueurs · {row.status === "waiting" ? "En attente" : "Partie en cours"}</p><div className="actions"><button type="button" className="secondary" onClick={() => onObserve?.(row.code)}>Observer</button>{can("rooms:close") && <button type="button" className="danger" disabled={busy} onClick={() => perform(async () => { await api(`/api/quiz/rooms/${row.code}/close`, { method: "POST", body: "{}" }); setRooms(await api("/api/quiz/admin/rooms")); })}>Annuler ce salon</button>}</div></article>)}{!rooms.length && <p>Aucun salon actif.</p>}</section>}
      </section></div></>}
    {editing && <QuizQuestionEditor question={editing.id ? editing : null} canImportMedia={can("media:write")} onMediaImported={() => refresh().catch(failure => setError(failure.message))} categories={data.categories} questionCounts={questionCountsByCategory} media={media} onSave={saveQuestion} onClose={() => setEditing(null)}/>}
  </main>;
}
