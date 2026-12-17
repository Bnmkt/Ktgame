import { QuizStageDecor, QuizSceneOverlay, QuizSegmentClock, QuizStageRanking } from "./QuizStage.jsx";
import { QuizQuestionMeta, QuizQuestionPrompt, QuizAnswerEditor } from "../QuizQuestionSurface.jsx";
import QuizPowerChoice from "../QuizPowerChoice.jsx";
import { QuizPowerDesk, QuizPowerEffects } from "./QuizPowerDesk.jsx";
import { QuizAnswerReveal } from "./QuizAnswerReveal.jsx";

export function quizPreviewRoom(phase, start, duration, presentation, powers, effect = "shield") {
  // Local demonstration only: never sent to an API or persisted as a real game.
  const players = ["Luna", "Hugo", "Mélie", "Sean"].map((pseudo, index) => ({ id: `preview-${index}`, pseudo: `${pseudo} · aperçu`, icon: ["cat", "dog", "rabbit", "bird"][index], score: 40 - index * 10, roundWins: 0, elapsedMs: index * 1000, connected: true, rank: index + 1, winner: index === 0 }));
  const question = { id: "preview", revision: 1, format: "qcm", difficulty: "easy", points: 10, prompt: "À quoi ressemblera votre plateau ?", options: [{ id: "a", text: "Saphir et or" }, { id: "b", text: "Votre thème personnalisé" }, { id: "c", text: "Vos illustrations" }, { id: "d", text: "Vos éclairages" }] };
  const session = { id: "preview-session", phase, phaseStartedAt: start, startedAt: start, until: start + duration, players: players.map((player, index) => ({ ...player, answered: index < 2 })), question, me: { inventory: ["shield", "sabotage", "duel", "focus"], answer: { value: null, sequence: 0 }, attacks: [], deadline: start + duration, canAnswer: false } };
  if (phase === "correction") { question.solution = { optionIds: ["a"] }; session.me.result = { answer: { optionIds: ["a"] }, accuracy: 1, delta: 10 }; }
  if (phase === "preparation") session.me.play = { powerId: effect, confirmedAt: start };
  return { id: `preview-${start}`, phase, status: ["finale", "results"].includes(phase) ? "finished" : "playing", phaseStartedAt: start, startedAt: start, finishedAt: phase === "results" ? start - presentation.finaleMs : start, until: start + duration, presentation, round: 1, options: { rounds: 2, totalQuestions: 10 }, questionsInRound: 5, questionInRound: 1, players, ranking: players, powers, ...(["answer", "preparation", "question-intro", "locked", "correction"].includes(phase) ? { session } : {}) };
}

export default function QuizStagePreview({ room, scene, preferences, now, effect }) {
  const session = room.session;
  return <div className="quiz-stage quiz-stage-preview" data-quiz-motion={!preferences.animations || preferences.reducedMotion ? "off" : "on"}>
    <QuizStageDecor scene={scene} preferences={preferences} configuration={room.presentation}/>
    <p className="quiz-preview-label">Démonstration locale — aucune partie créée</p>
    <div className="quiz-arena-layout"><section className="quiz-play-surface">
      {room.phase === "draft" ? <QuizPowerChoice key={room.id} cards={Object.keys(room.powers).slice(0,8)} count={4} powers={room.powers} players={room.players} me="preview-0" draft onConfirm={() => {}}/> : session ? <>
        <div className="quiz-main-screen"><QuizSegmentClock session={session} now={now}/><QuizQuestionMeta question={session.question} category="Aperçu du plateau"/><QuizQuestionPrompt question={session.question}/></div>
        {room.phase === "answer" && <QuizAnswerEditor key={room.id} session={session} disabled/>}
        <QuizPowerEffects key={`${room.id}:${effect}`} session={session} powers={room.powers} now={now}/><QuizAnswerReveal session={session}/><QuizPowerDesk session={session} powers={room.powers} configuration={room.presentation}/>
      </> : room.phase === "theme" ? <><h2>Choix de la catégorie</h2><div className="quiz-answer-options">{["Sciences", "Histoire", "Arts", "Sport"].map(name => <button key={name} type="button">{name}</button>)}</div></> : <h2>{scene.label}</h2>}
    </section><QuizStageRanking room={room} userId="preview-0"/></div>
    <QuizSceneOverlay scene={scene} room={room} userId="preview-0" reduced={preferences.reducedMotion}/>
  </div>;
}
