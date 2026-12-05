import { useState } from "react";
import { API_URL } from "../../api.js";
import { quizAnswerKind, quizFormats } from "./catalog.js";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
import "./quiz-room.css";

const difficultyLabel = { easy: "Facile", medium: "Moyenne", hard: "Difficile" };

export function QuizQuestionMeta({ question, category }) {
  return <div className="quiz-question-meta">
    <span>{quizFormats.find(row => row.id === question.format)?.name} · {difficultyLabel[question.difficulty]}</span>
    {category && <span>{category}</span>}<span>{question.points} points</span>
    <QuizQuestionReference key={question.id} id={question.id} revision={question.revision}/>
  </div>;
}

export function QuizQuestionPrompt({ question, level: Heading = "h1" }) {
  return <><Heading className="quiz-question-prompt">{question.prompt || "Énoncé de la question"}</Heading>
    {question.mediaId && <img className="quiz-question-image" src={`${API_URL}/api/media/${question.mediaId}`} alt="Image de la question"/>}
  </>;
}

export function QuizAnswerEditor({ session, onAnswer = () => {}, disabled }) {
  const kind = quizAnswerKind(session.question);
  const [value, setValue] = useState(() => session.me?.answer.value ?? null);
  const initialOrder = session.question.options?.map(option => option.id) ?? [];
  const ids = value?.optionIds ?? (kind === "order" ? initialOrder : []);
  function send(next) { setValue(next); onAnswer(next); }
  function move(index, delta) { const next = [...ids]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; send({ optionIds: next }); }
  if (kind === "free") return <label className="quiz-free-answer">Ta réponse<textarea maxLength={1500} rows={3} disabled={disabled} value={value?.text ?? ""} onChange={event => send({ text: event.target.value })} placeholder="Écris ta réponse…"/></label>;
  if (kind === "boolean") return <div className="quiz-answer-options">{[[true, "Vrai"], [false, "Faux"]].map(([key, text]) => <button type="button" className={value?.value === key ? "quiz-answer-picked" : "secondary"} aria-pressed={value?.value === key} key={text} disabled={disabled} onClick={() => send({ value: key })}>{text}</button>)}</div>;
  if (kind === "order") return <div className="quiz-order-answer"><p>Remets les éléments dans le bon ordre avec les flèches.</p>{ids.map((id, index) => <div key={id}><b>{index + 1}</b><span>{session.question.options.find(option => option.id === id)?.text}</span><button type="button" className="secondary" aria-label={`Monter l’élément ${index + 1}`} disabled={disabled || index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" className="secondary" aria-label={`Descendre l’élément ${index + 1}`} disabled={disabled || index === ids.length - 1} onClick={() => move(index, 1)}>↓</button></div>)}<button type="button" disabled={disabled} onClick={() => send({ optionIds: ids })}>Confirmer cet ordre</button></div>;
  return <div className="quiz-answer-options">{session.question.options.map((option, index) => <button type="button" className={ids.includes(option.id) ? "quiz-answer-picked" : "secondary"} aria-pressed={ids.includes(option.id)} disabled={disabled} key={option.id} onClick={() => send({ optionIds: kind === "multiple" ? ids.includes(option.id) ? ids.filter(id => id !== option.id) : [...ids, option.id] : [option.id] })}><b>{String.fromCharCode(65 + index)}</b>{option.text}</button>)}</div>;
}
