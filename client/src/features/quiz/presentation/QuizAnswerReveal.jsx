import { isQuizLocation } from "../quiz-location.js";
import { QuizLocationResults } from "../QuizLocation.jsx";
export function QuizAnswerReveal({ session }) {
  if (session?.phase !== "correction" || !session.question.solution) return null;
  const { question, me } = session, mine = me?.result?.answer;
  if (isQuizLocation(question)) return <QuizLocationResults key={session.id} session={session}/>;
  if (question.solution.value !== undefined) return <div className="quiz-revealed-options">{[[true, "Vrai"], [false, "Faux"]].map(([value, label]) => <div key={label} data-quiz-correct={question.solution.value === value} data-quiz-incorrect={mine?.value === value && question.solution.value !== value}>{label}{mine?.value === value && " · Ta réponse"}</div>)}</div>;
  if (!question.options?.length || !question.solution.optionIds) return null;
  const order = question.format === "order" ? question.solution.optionIds.map(id => question.options.find(o => o.id === id)) : question.options;
  return <div className="quiz-revealed-options">{order.filter(Boolean).map((option, index) => <div key={option.id} data-quiz-correct={question.solution.optionIds.includes(option.id)} data-quiz-incorrect={mine?.optionIds?.includes(option.id) && !question.solution.optionIds.includes(option.id)}><b>{question.format === "order" ? index + 1 : String.fromCharCode(65 + index)}</b>{option.text}{mine?.optionIds?.includes(option.id) && <small>Ta sélection</small>}</div>)}</div>;
}
