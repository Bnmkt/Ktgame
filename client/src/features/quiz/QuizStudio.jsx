import { quizDurationEstimate, quizDurationLabel } from "./quiz-room-timing.js";
import { Check, Play } from "lucide-react";
import QuizRoundTrack from "./QuizRoundTrack.jsx";
import QuizPoster from "./QuizPoster.jsx";
import { quizRoundQuestions, quizRoomDuration } from "./room-setup.js";
import "./quiz-studio.css";
export default function QuizStudio({ configuration, presets, onSelect, onCreate, disabled, loading, presentation }) {
  const { rules, options } = configuration;
  const counts = quizRoundQuestions(rules.totalQuestions, rules.rounds);
  const perRound = counts.length ? Math.min(...counts) === Math.max(...counts) ? String(counts[0]) : `${Math.min(...counts)} à ${Math.max(...counts)}` : "—";
  return <section className="quiz-studio" aria-labelledby="quiz-studio-title">
    <div className="quiz-studio-lights" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} style={{"--quiz-projector":i}}/>)}</div>
    <h1 id="quiz-studio-title">Choisissez votre émission</h1>
    <div className="quiz-studio-presets">{presets.map((row,index) => <button type="button" className="quiz-program-card" key={row.id} aria-pressed={configuration.id === row.id} onClick={() => onSelect(row.id)}><QuizPoster ambience={row} index={index}/><span className="quiz-program-copy"><strong>{row.name}</strong><small>{row.rules.rounds} manches · {row.rules.totalQuestions} questions · ≈ {quizDurationLabel(quizDurationEstimate(row, presentation))}</small></span>{configuration.id===row.id && <span className="quiz-program-selected"><Check size={23}/><span className="sr-only">Émission sélectionnée</span></span>}</button>)}</div>
    {!presets.length && <p>Composez votre propre émission en créant un salon.</p>}
    <div className="quiz-studio-board"><div key={configuration.id} className="quiz-program-values" aria-live="polite"><h2>{perRound} question{perRound === "1" ? "" : "s"} par manche</h2><p>≈ {quizDurationLabel(quizDurationEstimate(configuration, presentation))} · 2 à 16 joueurs</p><details><summary>Détail des manches</summary><p>{configuration.description}</p><QuizRoundTrack total={rules.totalQuestions} rounds={rules.rounds} finale={options.finale}/></details></div><button type="button" className="quiz-studio-start" disabled={disabled || loading} onClick={onCreate}><Play size={26}/>{loading ? "Préparation…" : "Créer un salon"}</button></div>
  </section>;
}
