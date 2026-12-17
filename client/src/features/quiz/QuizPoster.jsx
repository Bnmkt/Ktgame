import { useId, useState } from "react";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import { API_URL } from "../../api.js";
export default function QuizPoster({ ambience, index = 0 }) {
  const id = useId().replace(/:/g, ""), [failed, setFailed] = useState("");
  const source = ambience.posterMediaId ? `${API_URL}/api/media/${encodeURIComponent(ambience.posterMediaId)}` : "";
  const kind = ambience.posterStyle || ({ quick: "express", friends: "friends", challenge: "challenge" })[ambience.id] || ["express", "friends", "challenge"][index % 3];
  return <span className="quiz-poster-art" data-quiz-art={kind} aria-hidden="true">
    <svg viewBox="0 0 480 280" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id={`${id}-gold`} x2=".5" y2="1"><stop stopColor="#fff4bc"/><stop offset=".4" stopColor="#ffce48"/><stop offset=".7" stopColor="#c97e15"/><stop offset="1" stopColor="#fff1a1"/></linearGradient><radialGradient id={`${id}-sky`}><stop stopColor={kind === "friends" ? "#9b37ec" : kind === "challenge" ? "#a7550d" : "#176aff"}/><stop offset="1" stopColor="#051341"/></radialGradient></defs><rect width="480" height="280" fill={`url(#${id}-sky)`}/>
      {Array.from({ length: 16 }, (_, i) => <path key={i} d="M240 290L180-40H220Z" transform={`rotate(${i * 22.5} 240 160)`} fill="#fff" opacity=".055"/>)}
      {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={(i * 83 + 20) % 480} cy={(i * 47 + 15) % 260} r={i % 3 + 1} fill="#ffe8a0"/>)}
      {kind === "express" && <g stroke="#08153d" strokeWidth="6" strokeLinejoin="round"><path d="M130 30L80 145H140L112 240L224 110H166L202 30Z" fill={`url(#${id}-gold)`}/><g transform="rotate(12 290 150)"><rect x="271" y="22" width="40" height="30" rx="8" fill={`url(#${id}-gold)`}/><circle cx="290" cy="154" r="100" fill={`url(#${id}-gold)`}/><circle cx="290" cy="154" r="84" fill="#fff8df"/>{Array.from({ length: 12 }, (_, i) => <path key={i} d="M290 80V91" transform={`rotate(${i * 30} 290 154)`} strokeWidth="4"/>)}<path d="M290 103V154L332 177" fill="none" strokeLinecap="round"/><circle cx="290" cy="154" r="8" fill="#ed764b"/></g></g>}
      {kind === "challenge" && <g stroke="#5d310e" strokeWidth="6" fill={`url(#${id}-gold)`}><path d="M173 60H133V95Q133 155 193 159M307 60H347V95Q347 155 287 159" fill="none" stroke="#ffd65b" strokeWidth="18"/><path d="M169 38H311L299 120Q292 160 252 174V220H290V242H190V220H228V174Q188 160 181 120Z"/><path d="M190 58L200 112" stroke="#fff8d0" strokeWidth="9" strokeLinecap="round"/>{[0,1].map(side => <g key={side} transform={side ? "translate(480 0) scale(-1 1)" : ""}><path d="M168 238Q83 190 96 114" fill="none" stroke="#ffd65b"/>{[0,1,2,3,4].map(i => <ellipse key={i} cx={110+i*8} cy={141+i*18} rx="10" ry="21" transform={`rotate(-40 ${110+i*8} ${141+i*18})`}/>)}</g>)}</g>}
    </svg>
    {kind === "friends" && <span className="quiz-poster-cast">{["midnight", "milo", "jacky"].map(character => <Mascot key={character} character={character} pose="victory" size="large"/>)}</span>}
    {source && failed !== source && <img src={source} alt="" decoding="async" onError={() => setFailed(source)}/>}
  </span>;
}
