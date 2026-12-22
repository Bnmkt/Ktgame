import { useQuizFormats } from "./useQuizFormats.js";
import { QuizRecognitionImages } from "./QuizLocation.jsx";
import { QuizZoomButton } from "./QuizImageZoom.jsx";
import { QuizLocationAnswer } from "./QuizLocation.jsx";
import { isQuizLocation } from "./quiz-location.js";
import { QuizOrderAnswer } from "./QuizOrderAnswer.jsx";
import { useState, useEffect, useRef } from "react";
import { API_URL } from "../../api.js";
import { quizAnswerKind } from "./catalog.js";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
import "./quiz-room.css";

const difficultyLabel = { easy: "Facile", medium: "Moyenne", hard: "Difficile" };

export function QuizQuestionMeta({ question, category, showDifficulty = true, showReference = false }) {
  const quizFormats = useQuizFormats();
  return <div className="quiz-question-meta">
    <span>{category || quizFormats.find(row => row.id === question.format)?.name}</span>{showDifficulty && <span>{difficultyLabel[question.difficulty]}</span>}<span>{question.points} points</span>
    {showReference && <details className="quiz-question-details"><summary>Référence de la question</summary><QuizQuestionReference key={question.id} id={question.id} revision={question.revision}/></details>}
  </div>;
}

export function QuizQuestionPrompt({ question, level: Heading = "h1", answerImages=false }) {
  return <><Heading className="quiz-question-prompt">{question.prompt || "Énoncé de la question"}</Heading>
    {question.mediaId && question.format==="visual" && !answerImages && <QuizRecognitionImages question={question}/>}
    {question.mediaId && question.format!=="visual" && !isQuizLocation(question) && <QuizZoomButton mediaId={question.mediaId}><img className="quiz-question-image" src={`${API_URL}/api/media/${question.mediaId}`} alt="Image de la question"/></QuizZoomButton>}
  </>;
}

export function QuizAnswerEditor({ session, onAnswer = () => {}, disabled }) {
  const kind = quizAnswerKind(session.question);
  const [value, setValue] = useState(() => session.me?.answer.value ?? null);
  const initialOrder = session.question.options?.map(option => option.id) ?? [];
  const ids = value?.optionIds ?? (kind === "order" ? initialOrder : []);
  function send(next) { setValue(next); onAnswer(next); }
  const keyboard = useRef(null);
  keyboard.current = event => {
    if (disabled || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")) return;
    const index = /^[1-9]$/.test(event.key) ? Number(event.key) - 1 : /^[a-z]$/i.test(event.key) ? event.key.toUpperCase().charCodeAt(0) - 65 : -1;
    if (kind === "boolean" && index >= 0 && index < 2) { event.preventDefault(); send({ value: index === 0 }); }
    else if (["qcm", "multiple"].includes(kind) && index >= 0 && index < session.question.options.length) {
      event.preventDefault(); const id = session.question.options[index].id;
      send({ optionIds: kind === "multiple" ? ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id] : [id] });
    }
  };
  useEffect(() => { const listener = event => keyboard.current?.(event); window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener); }, []);
  if (isQuizLocation(session.question)) return <QuizLocationAnswer question={session.question} value={value} onChange={send} disabled={disabled}/>;
  if (session.question.format === "visual") return <section className="quiz-visual-answer"><QuizRecognitionImages question={session.question} overlay={kind==="free"&&<label className="quiz-location-name">Ta réponse<input aria-label="Ta réponse" maxLength={1500} disabled={disabled} value={value?.text??""} onChange={event=>send({text:event.target.value})} autoComplete="off"/></label>}/>{kind!=="free"&&<div className="quiz-answer-options">{session.question.options.map((option,index)=><button type="button" key={option.id} className={ids.includes(option.id)?"quiz-answer-picked":"secondary"} aria-pressed={ids.includes(option.id)} disabled={disabled} onClick={()=>send({optionIds:[option.id]})}><b>{String.fromCharCode(65+index)}</b>{option.text}</button>)}</div>}</section>;
  if (kind === "free") return <label className="quiz-free-answer">Ta réponse<textarea maxLength={1500} rows={3} disabled={disabled} value={value?.text ?? ""} onChange={event => send({ text: event.target.value })} placeholder="Écris ta réponse…"/></label>;
  if (kind === "boolean") return <div className="quiz-answer-options">{[[true, "Vrai"], [false, "Faux"]].map(([key, text]) => <button type="button" className={value?.value === key ? "quiz-answer-picked" : "secondary"} aria-pressed={value?.value === key} key={text} disabled={disabled} onClick={() => send({ value: key })}>{text}</button>)}</div>;
  if (kind === "order") return <QuizOrderAnswer key={session.id ?? session.question.id} ids={ids} options={session.question.options} disabled={disabled} onChange={send}/>;
  return <div className="quiz-answer-options">{session.question.options.map((option, index) => <button type="button" className={ids.includes(option.id) ? "quiz-answer-picked" : "secondary"} aria-pressed={ids.includes(option.id)} disabled={disabled} key={option.id} onClick={() => send({ optionIds: kind === "multiple" ? ids.includes(option.id) ? ids.filter(id => id !== option.id) : [...ids, option.id] : [option.id] })}><b>{String.fromCharCode(65 + index)}</b>{option.text}</button>)}</div>;
}
