import { quizQuestionCount } from "./room-setup.js";
import { appPath } from "../../navigation/routes.js";
import { quizDurationLabel } from "./quiz-room-timing.js";
import { QuizAvatar } from "./QuizAvatar.jsx";
import { useEffect, useState } from "react";
import { Users, Eye, Trophy } from "lucide-react";
import { api } from "../../api.js";
import QuizStudio from "./QuizStudio.jsx";
import { newQuizAmbience } from "./QuizAmbienceFields.jsx";
import QuizRoomCreator from "./QuizRoomCreator.jsx";
import { QuizContributions } from "./QuizContributions.jsx";


export default function QuizLobby({ user, data, onNavigate }) {
  const [rooms, setRooms] = useState([]), [profile, setProfile] = useState(null), [error, setError] = useState(""), [creating, setCreating] = useState(null), [loadingSetup, setLoadingSetup] = useState(false), [code, setCode] = useState("");
  const [selected, setSelected] = useState("");
  const presets = (data.ambiences ?? []).map(row=>{const availableQuestions=quizQuestionCount(data,row.options.formats,row.options.themes,row.options.difficulties);return {...row,availableQuestions,playable:row.playable!==false&&availableQuestions>=row.rules.totalQuestions};});
  const configuration = presets.find(row => row.id === selected) ?? presets.find(row => row.playable !== false) ?? presets[0] ?? newQuizAmbience(data);
  useEffect(() => { let current = true; const load = () => Promise.all([api("/api/quiz/rooms", { background: true }), api("/api/quiz/profile", { background: true })]).then(([rows, progress]) => { if (current) { setRooms(rows); setProfile(progress); } }).catch(failure => { if (current) setError(failure.message); }); load(); const timer = setInterval(load, 5000); return () => { current = false; clearInterval(timer); }; }, []);
  async function openCreator() {
    setLoadingSetup(true);
    setError("");
    try { setCreating(await api("/api/quiz")); }
    catch (failure) { setError(failure.message); }
    finally { setLoadingSetup(false); }
  }
  return <><QuizStudio presentation={data.presentation} configuration={configuration} presets={presets} onSelect={setSelected} onCreate={openCreator} disabled={!data.enabled || data.maintenance || configuration.playable === false} loading={loadingSetup} />
  <div className="quiz-studio-desk"><section className="quiz-surface quiz-lobby"><div className="quiz-library-tools"><h2><Users size={25}/>Salons ouverts</h2></div>
    {(!data.enabled || data.maintenance) && <p role="status">Les nouveaux salons sont temporairement fermés. Les parties en cours restent accessibles.</p>}

    {error && <p className="error" role="alert">{error}</p>}
    <div className="quiz-room-directory">{rooms.map(room => <article key={room.code}><div className="quiz-room-host"><QuizAvatar avatar={room.host?.avatar}/><div><strong>{room.name}</strong><small>{room.players}/{room.capacity} joueurs · {room.status === "waiting" ? "En attente" : "Partie en cours"} · {room.visibility === "friends" ? "Entre amis" : room.visibility === "private" ? "Sur invitation" : "Public"} · ≈ {quizDurationLabel(room.estimate)}</small></div></div><div className="actions"><button type="button" disabled={!room.mine && room.players >= room.capacity} onClick={() => onNavigate("quiz-room", room.code)}>{room.mine ? "Retrouver ma partie" : "Rejoindre"}</button><button type="button" className="secondary" onClick={() => onNavigate("quiz-observer", room.code)}><Eye size={16}/>Observer</button></div></article>)}{!rooms.length && <p>Aucun salon ouvert pour le moment.</p>}</div>
  </section><section className="quiz-surface quiz-studio-ticket"><h2>Rejoindre par code</h2><form className="quiz-join-code" onSubmit={event => { event.preventDefault(); if(code.trim()) onNavigate("quiz-room", code.trim().toUpperCase()); }}><label><span className="sr-only">Code du salon</span><input aria-label="Code du salon" value={code} maxLength={16} onChange={event => setCode(event.target.value)} placeholder="Code du salon" autoComplete="off" required/></label><button type="submit">Rejoindre</button></form></section></div>{profile && <section className="quiz-surface quiz-career"><h2><Trophy size={22}/>Ta carrière</h2><a href={appPath("quiz-stats",user.id)}>Statistiques</a><div className="quiz-studio-records"><div><strong>{profile.xp}</strong><span>XP</span></div><div><strong>{profile.games}</strong><span>parties</span></div><div><strong>{profile.wins}</strong><span>victoires</span></div></div><div className="quiz-theme-progress">{Object.entries(profile.themes).map(([id, xp]) => <span key={id}>{data.categories.find(row => row.id === id)?.name ?? "Thème"} <b>{xp} XP</b></span>)}</div><details><summary>Récompenses</summary><p>L’XP et les maîtrises sont attribuées à la fin de la partie. Un abandon ne donne pas de récompense.</p></details></section>}
    <details className="quiz-contribute"><summary>Contribuer aux questions</summary><QuizContributions/></details>
    {creating && <QuizRoomCreator user={user} data={creating} initialAmbienceId={configuration.id} onClose={() => setCreating(null)} onCreated={room => onNavigate("quiz-room", room.code)}/>}
  </>;
}
