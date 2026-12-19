import { useState } from "react";
import { QuizAnswerEditor, QuizQuestionMeta, QuizQuestionPrompt } from "./QuizQuestionSurface.jsx";
import { QuizLocationCorrection } from "./QuizLocation.jsx";
import { isQuizLocation } from "./quiz-location.js";

export function QuizQuestionPreview({ question, category }) {
  const [answer, setAnswer] = useState(null), [correction, setCorrection] = useState(false), [attempt, setAttempt] = useState(0);
  const solution = question.solution;
  const expected = solution.reference || (typeof solution.value === "boolean" ? solution.value ? "Vrai" : "Faux" : (solution.optionIds ?? []).map(id => question.options.find(row => row.id === id)?.text).filter(Boolean).join(question.format === "order" ? " → " : ", "));
  return <section className="quiz-editor-preview-stage" aria-label="Aperçu de la question">
    <div className="quiz-editor-preview-tools"><span>Essaie la question comme un joueur.</span><button type="button" className="secondary" onClick={() => { setAnswer(null); setCorrection(false); setAttempt(value => value + 1); }}>Recommencer</button><button type="button" onClick={() => setCorrection(value => !value)}>{correction ? "Revenir à la question" : "Voir la correction"}</button></div>
    <div className="quiz-play-surface"><QuizQuestionMeta question={question} category={category}/><QuizQuestionPrompt question={question} level="h3" answerImages={!correction}/>
      {correction ? <div className="quiz-editor-preview-correction"><p><strong>Réponse attendue :</strong> {expected || (isQuizLocation(question) ? "Zone sur l’image" : "À renseigner")}</p>{question.explanation && <p>{question.explanation}</p>}{isQuizLocation(question) && <QuizLocationCorrection question={question} answer={answer}/>}</div> : isQuizLocation(question) && (!question.mediaId || question.format === "locate" && !question.targetMediaId) ? <p>Choisis les images dans l’onglet Édition pour essayer cette question.</p> : <QuizAnswerEditor key={attempt} session={{ question, me: { answer: { value: answer } } }} onAnswer={setAnswer}/>}
    </div>
  </section>;
}
