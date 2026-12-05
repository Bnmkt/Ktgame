import { useEffect, useState } from "react";
import { Plus, Users, ArrowRight, Eye, Trophy } from "lucide-react";
import { api } from "../../api.js";
import QuizRoomCreator from "./QuizRoomCreator.jsx";
import { QuizContributions } from "./QuizContributions.jsx";


export default function QuizLobby({ user, data, onNavigate }) {
  const [rooms, setRooms] = useState([]), [profile, setProfile] = useState(null), [error, setError] = useState(""), [creating, setCreating] = useState(null), [loadingSetup, setLoadingSetup] = useState(false), [code, setCode] = useState("");
  useEffect(() => { let current = true; const load = () => Promise.all([api("/api/quiz/rooms", { background: true }), api("/api/quiz/profile", { background: true })]).then(([rows, progress]) => { if (current) { setRooms(rows); setProfile(progress); } }).catch(failure => { if (current) setError(failure.message); }); load(); const timer = setInterval(load, 5000); return () => { current = false; clearInterval(timer); }; }, []);
  async function openCreator() {
    setLoadingSetup(true);
    setError("");
    try { setCreating(await api("/api/quiz")); }
    catch (failure) { setError(failure.message); }
    finally { setLoadingSetup(false); }
  }
  return <><section className="quiz-surface quiz-lobby"><div className="quiz-library-tools"><div><h1><Users size={25}/>Salons de KT Quiz</h1><p>De 2 à 16 joueurs · sans mise · six formats et quinze pouvoirs</p></div><button type="button" disabled={!data.enabled || data.maintenance || loadingSetup} onClick={openCreator}><Plus size={18}/>Créer un salon</button></div>
    {(!data.enabled || data.maintenance) && <p role="status">Les nouveaux salons sont temporairement fermés. Les parties en cours restent accessibles.</p>}
    <form className="quiz-join-code" onSubmit={event => { event.preventDefault(); if (code.trim()) onNavigate("quiz-room", code.trim().toUpperCase()); }}><label>Rejoindre par code<input value={code} maxLength={16} onChange={event => setCode(event.target.value)} placeholder="Code du salon" autoComplete="off"/></label><button type="submit"><ArrowRight size={18}/>Rejoindre</button></form>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="quiz-room-directory">{rooms.map(room => <article key={room.code}><div><strong>{room.name}</strong><small>{room.players}/{room.capacity} joueurs · {room.status === "waiting" ? "En attente" : "Partie en cours"} · {room.visibility === "friends" ? "Entre amis" : room.visibility === "private" ? "Sur invitation" : "Public"}</small></div><div className="actions"><button type="button" disabled={!room.mine && room.players >= room.capacity} onClick={() => onNavigate("quiz-room", room.code)}>{room.mine ? "Retrouver ma partie" : "Rejoindre"}</button><button type="button" className="secondary" onClick={() => onNavigate("quiz-observer", room.code)}><Eye size={16}/>Observer</button></div></article>)}{!rooms.length && <p>Aucun salon ouvert. Crée le tien et invite un ami avec son lien.</p>}</div>
  </section>{profile && <section className="quiz-surface quiz-career"><h2><Trophy size={22}/>Ta carrière KT Quiz</h2><div className="quiz-library-summary"><span>{profile.xp} XP</span><span>{profile.games} parties terminées</span><span>{profile.wins} victoires</span></div><div className="quiz-theme-progress">{Object.entries(profile.themes).map(([id, xp]) => <span key={id}>{data.categories.find(row => row.id === id)?.name ?? "Thème"} <b>{xp} XP</b></span>)}</div><p>Ton XP et tes maîtrises thématiques sont conservées à la fin d’une partie. Un abandon ne donne pas de récompense.</p></section>}
    <QuizContributions/>
    {creating && <QuizRoomCreator user={user} data={creating} onClose={() => setCreating(null)} onCreated={room => onNavigate("quiz-room", room.code)}/>}
  </>;
}
