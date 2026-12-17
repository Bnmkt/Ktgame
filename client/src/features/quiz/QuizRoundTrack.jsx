import { quizRoundQuestions } from "./room-setup.js";
import "./quiz-studio.css";

export default function QuizRoundTrack({ total, rounds, finale = false, current }) {
  return <ol className="quiz-round-program" aria-label="Questions par manche">{quizRoundQuestions(total, rounds).map((count, index) =>
    <li key={index} aria-current={current === index + 1 ? "step" : undefined}><span>{finale && index === rounds - 1 ? "Finale" : `Manche ${index + 1}`}</span><strong>{count}</strong><small>{count === 1 ? "question" : "questions"}</small></li>)}</ol>;
}
