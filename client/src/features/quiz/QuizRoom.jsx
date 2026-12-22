import { useQuizFormats } from "./useQuizFormats.js";
import { QuizQuestionResults, QuizRoundResults, QuizHostContinue } from "./QuizResultSummary.jsx";
import { QuizMatchDistinctions, QuizDistinctionMark } from "./QuizDistinctions.jsx";
import { QuizQuestionStock } from "./QuizRepetition.jsx";
import { QuizReactionsProvider, QuizReactionMenu } from "./QuizReactions.jsx";
import { QuizImageZoomProvider } from "./QuizImageZoom.jsx";
import { QuizPauseControls, QuizLeaveConfirmation } from "./QuizPauseControls.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizStartCountdown, QuizProgress, QuizPreviousResult } from "./QuizRoomComfort.jsx";
import { quizDurationLabel } from "./quiz-room-timing.js";
import { QuizLiveStatistics } from "./QuizLiveStatistics.jsx";
import { QuizLocationAnswer, QuizLocationCorrection } from "./QuizLocation.jsx";
import { isQuizLocation, quizLocationAccuracy } from "./quiz-location.js";
import { QuizAnswerValidation, QuizFinalAdjustments } from "./QuizReview.jsx";
import PowerChoice from "./QuizPowerChoice.jsx";
import { CasinoHeader } from "../../components/navigation/CasinoHeader.jsx";
import { useQuizImmersive } from "./quiz-immersive.js";
import { QuizStageResource } from "./presentation/QuizStageResource.jsx";
import { QuizMatchStatistics } from "./presentation/QuizMatchStatistics.jsx";
import { QuizPowerArt, QuizPowerDesk, QuizPowerEffects } from "./presentation/QuizPowerDesk.jsx";
import { useQuizPresentation } from "./presentation/useQuizPresentation.js";
import { QuizStageDecor, QuizSceneOverlay, QuizSegmentClock, QuizStageRanking, QuizPresentationSettings } from "./presentation/QuizStage.jsx";
import QuizRoundTrack from "./QuizRoundTrack.jsx";
import { quizRoundQuestions } from "./room-setup.js";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Maximize, Crown, Shield, Sparkles, Swords, Trophy } from "lucide-react";
import { api, API_URL } from "../../api.js";
import { appPath } from "../../navigation/routes.js";
import { ReportPlayerDialog } from "../../components/profile/ReportPlayerDialog.jsx";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import { quizPowers, quizPowerFamilies, quizPowerDescription } from "./catalog.js";
import { QuizAnswerEditor, QuizQuestionMeta, QuizQuestionPrompt } from "./QuizQuestionSurface.jsx";
import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
import QuizRoomCreator from "./QuizRoomCreator.jsx";
import { useQuizRoom } from "./useQuizRoom.js";
import "./quiz-room.css";
import "./presentation/quiz-immersive.css";


function readableAnswer(question, answer) {
  if (!answer) return "Sans réponse";
  if (answer.x !== undefined) return `${answer.text ? answer.text + " · " : ""}Placement : ${Math.round(quizLocationAccuracy(question.solution,answer) * 100)} % de réussite`;
  if (answer.region) return "Zone sur l’image";
  if (answer.text !== undefined) return answer.text;
  if (answer.value !== undefined) return answer.value ? "Vrai" : "Faux";
  return answer.optionIds?.map(id => question.options.find(option => option.id === id)?.text ?? "?").join(" · ") ?? "Sans réponse";
}
export default function QuizRoom({ code, user, spectator = false, onNavigate, onUserUpdate }) {
  const quizFormats = useQuizFormats();
  useQuizImmersive(true);
  const { t } = useLocale();
  const { room, error, connected, now, sending, reactions, action, answer, request, accept } = useQuizRoom(code, user.id, spectator);
  const { scene, preferences, update, cue, reactionCue } = useQuizPresentation(room, now);
  const [previousResult, setPreviousResult] = useState(false), previousStatus = useRef(null), returning = useRef(false);
  useEffect(() => { if (previousStatus.current === "finished" && room?.status === "waiting" && !returning.current) setPreviousResult(true); if (room?.status === "waiting") returning.current = false; previousStatus.current = room?.status; }, [room?.status]);
  const [statisticsPlayer, setStatisticsPlayer] = useState(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (spectator || room?.status !== "playing" || room.players.find(row => row.id === user.id)?.abandoned) return; const warn = event => { event.preventDefault(); event.returnValue = ""; }; window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn); }, [spectator, room?.status, room?.players, user.id]);
  const [stageSettings, setStageSettings] = useState(false);
  const [reporting, setReporting] = useState(null), [setup, setSetup] = useState(null);
  const [notice, setNotice] = useState(""), [categories, setCategories] = useState([]), root = useRef(null);
  useEffect(() => { api("/api/quiz").then(data => setCategories(data.categories)).catch(() => {}); }, []);
  useEffect(() => { if (room?.status !== "finished") return; const timer = setTimeout(() => api("/api/me", { background: true }).then(value => onUserUpdate?.(value)).catch(() => {}), 2000); return () => clearTimeout(timer); }, [room?.status, onUserUpdate]);
  const safe = promise => promise.catch(() => {});
  async function confirmLeave(observe = false) { await request("leave"); setLeaving(false); onNavigate(observe ? "quiz-observer" : "quiz", observe ? code : undefined); }
  async function leave() { if (room?.status === "playing" && !spectator && !me?.abandoned) { setLeaving(true); return; } try { await confirmLeave(); } catch {} }
  async function fullScreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.current.requestFullscreen(); } catch { setNotice("Le plein écran n’est pas disponible sur cet appareil."); } }
  async function copy() { try { await navigator.clipboard.writeText(new URL(appPath("quiz-room", code), location.origin).href); setNotice("Lien d’invitation copié."); } catch { setNotice(`Code du salon : ${code}`); } }
  const session = room?.session, me = room?.players.find(player => player.id === user.id), isHost = room?.ownerId === user.id;
  const deadline = session?.phase === "answer" ? session.me?.deadline ?? session.until : session?.until ?? room?.until;
  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const answerProgress = session?.phase === "answer" && deadline > session.startedAt
    ? Math.max(0, Math.min(1, (deadline - now) / (deadline - session.startedAt))) : null;
  const showingResults = session?.phase === "correction" || room?.phase === "summary";
  const themeName = id => categories.find(row => row.id === id)?.name ?? "Thème mélangé";
  return <QuizReactionsProvider reactions={reactions} preferences={preferences} now={now} room={room} reactionCue={reactionCue}><QuizImageZoomProvider room={room} now={now}><main className="quiz-arena quiz-stage" data-quiz-phase={scene.id} data-quiz-motion={!preferences.animations || preferences.reducedMotion || preferences.performance ? "off" : "on"} ref={root}><QuizStageDecor scene={scene} preferences={preferences} configuration={room?.presentation}/>{stageSettings && <QuizPresentationSettings preferences={preferences} update={update} onClose={() => setStageSettings(false)}/>}<CasinoHeader user={user} view="quiz-room" quizContext onNavigate={onNavigate} match={{ room, connected, muted: preferences.muted, toggleSound: () => update({ muted: !preferences.muted }), settings: () => setStageSettings(true), invite: copy, fullscreen: fullScreen, leave: spectator || me?.abandoned ? () => onNavigate("quiz") : leave, spectator, question: session?.question }}/>
    {notice && <p className="quiz-match-notice" role="status">{notice}</p>}{error && <p className="error quiz-match-notice" role="alert">{error}</p>}{!room && !error && <p role="status">Chargement du salon…</p>}
    {setup && <QuizRoomCreator data={setup} user={user} room={setup.replay ? undefined : room} onClose={() => setSetup(null)} onCreated={next => { if (setup.replay) onNavigate("quiz-room", next.code); else accept(next); setSetup(null); }}/>}
    {previousResult && <QuizPreviousResult userId={user.id} code={code} onClose={() => setPreviousResult(false)}/>}
    <div className="quiz-stage-controls"><QuizProgress room={room}/>
    {room && <QuizReactionMenu room={room} userId={user.id} spectator={spectator} now={now} preferences={preferences} update={update} action={action}/>}
    {room && <QuizPauseControls room={room} now={now} host={isHost && !spectator} action={action} cue={cue}/>}</div>
    {leaving && <QuizLeaveConfirmation code={code} guest={user.guest} adjustment={room?.phase === "adjustment"} onClose={() => setLeaving(false)} onLeave={confirmLeave}/>}
    {statisticsPlayer && room && <QuizLiveStatistics room={room} playerId={statisticsPlayer} onClose={() => setStatisticsPlayer(null)}/>}
    {reporting && <ReportPlayerDialog player={reporting} roomCode={code} onClose={() => setReporting(null)}/>}
    {room && <><div className="quiz-arena-layout" data-quiz-results={showingResults}><section className="quiz-play-surface"><QuizPowerEffects session={session} powers={room.powers} now={now}/>
    {room.status === "waiting" && <div className="quiz-waiting">{!spectator && <QuizQuestionStock room={room}/>}<QuizStartCountdown room={room} now={now} host={isHost && !spectator} action={action} cue={cue}/><Mascot character="milo" pose="welcome" size="large"/><h1>La partie se prépare</h1><p>{room.ambience?.name && <strong>{room.ambience.name} · </strong>}Code <strong>{code}</strong>. Au moins deux joueurs, connectés et prêts.</p><p>≈ {quizDurationLabel(room.estimate)}</p>{room.lastMatchId && <button type="button" className="secondary" onClick={() => setPreviousResult(true)}>{t("Bilan précédent")}</button>}<div className="actions">{me && !spectator && <button type="button" disabled={!connected || room.pause?.startedAt != null} onClick={() => safe(action("ready"))}>{me.ready ? "Je ne suis plus prêt" : "Je suis prêt"}</button>}{isHost && !spectator && <button type="button" disabled={room.players.length < 2 || room.players.some(player => !player.ready || !player.connected)} onClick={() => safe(request("start"))}>Lancer la partie</button>}{isHost && !spectator && <button type="button" className="secondary" onClick={async () => { try { setSetup(await api("/api/quiz")); } catch (failure) { setNotice(failure.message); } }}>Configurer le salon</button>}</div><QuizRoundTrack total={room.options.totalQuestions} rounds={room.options.rounds} finale={room.options.finale}/><details><summary>Règles de cette table</summary><p>Les réponses restent modifiables jusqu’à la fin de ton chronomètre.</p><p>Thèmes : {room.options.themes.map(themeName).join(", ")}. {room.options.formats.map(id => quizFormats.find(format => format.id === id)?.name).join(" · ")}</p></details></div>}
    {room.phase === "draft" && <><span className="quiz-kicker">Manche {room.round} · {themeName(room.themeId)}</span><h1>Compose ta main de pouvoirs</h1>{room.me && !spectator ? room.me.chosen ? <p role="status">Choix confirmé. En attente des autres joueurs ou de la fin du délai.</p> : <PowerChoice key={`draft-${room.round}`} elapsed={Math.max(0, now - room.phaseStartedAt)} cards={room.me.cards} count={room.me.chooseCount} powers={room.powers} players={room.players} me={user.id} draft disabled={!connected || room.pause?.startedAt != null} onConfirm={payload => safe(action("draft", { ...payload, round: room.round }))}/> : <p>Les joueurs choisissent leurs pouvoirs.</p>}</>}
    {room.phase === "theme" && <><span className="quiz-kicker">Prochaine manche</span><h1>{room.options.themeChoice === "vote" ? "Vote pour le prochain thème" : "Choix du prochain thème"}</h1><p>{room.options.themeChoice === "vote" ? `${room.votesCount} vote(s) reçu(s). Égalité ou absence de vote : tirage au sort.` : `${room.players.find(player => player.id === room.themeChooser)?.pseudo ?? "Un joueur"} choisit. Sans choix, le thème sera tiré au sort.`}</p><div className="quiz-answer-options">{room.options.themes.map(id => <button type="button" key={id} className={room.myVote === id ? "quiz-answer-picked" : "secondary"} disabled={spectator || !connected || room.options.themeChoice !== "vote" && room.themeChooser !== user.id} onClick={() => safe(action("theme", { themeId: id }))}>{themeName(id)}</button>)}</div></>}
    {session && <>{!["answer","correction"].includes(session.phase) && <QuizQuestionMeta showDifficulty={room.presentation?.showDifficulty !== false} question={session.question} category={themeName(session.question.categoryId)}/>}
      {session.phase === "preparation" && <>{session.question.prompt ? <QuizQuestionPrompt question={session.question}/> : <h1>Prépare-toi</h1>}{session.me && !spectator && !session.me.silenced && !session.me.play && session.me.availablePowers?.length > 0 ? <PowerChoice key={session.id} cards={session.me.availablePowers} powers={room.powers} players={room.players} me={user.id} disabled={!connected || session.me.powerEligible === false} onConfirm={payload => safe(action("power", payload))}/> : <p role="status">{session.me?.silenced ? "Silence : aucun pouvoir sur cette question." : session.me?.play ? "Pouvoir confirmé et consommé." : "Les joueurs préparent leurs cartes."}</p>}</>}
      {session.phase === "answer" && <><div className="quiz-main-screen"><QuizStageResource source={room.presentation?.assets?.screen} className="quiz-stage-panel-resource"/><QuizSegmentClock session={session} now={now}/><QuizQuestionMeta showDifficulty={room.presentation?.showDifficulty !== false} question={session.question} category={themeName(session.question.categoryId)}/><QuizQuestionPrompt question={session.question} answerImages={Boolean(session.me && !spectator)}/>{answerProgress !== null && <progress className="quiz-answer-timer" aria-label="Temps de réponse restant" max={1} value={answerProgress}/>}</div>{(session.me?.attacks.length > 0 || session.me?.play || session.me?.silenced) && <div className="quiz-private-effects">{session.me?.play && <span>{room.powers[session.me.play.powerId]?.name} · pouvoir joué</span>}{session.me?.silenced && <span>Silence</span>}{session.me?.attacks.map((effect, index) => <span key={index}>{room.powers[effect.powerId]?.name} · {room.players.find(player => player.id === effect.playerId)?.pseudo}{effect.blocked ? " · bloqué" : ""}</span>)}</div>}{session.me && !spectator ? <><QuizAnswerEditor key={session.id} session={session} onAnswer={value => { cue("select"); answer(value); }} disabled={!connected || !session.me.canAnswer || now >= session.me.deadline}/><p className="quiz-save-state" role="status">{sending ? "Enregistrement…" : !session.me.canAnswer || now >= session.me.deadline ? "Réponse verrouillée." : session.me.answer.sequence ? "Réponse enregistrée · modifiable" : ""}</p></> : <>{isQuizLocation(session.question) && <QuizLocationAnswer question={session.question} disabled/>}<p>Réponses révélées à la fin du chronomètre.</p></>}</>}
      {session.phase === "validation" && <><span className="quiz-kicker">{session.phase === "validation" ? "Validation des réponses" : "Correction"}</span><QuizQuestionPrompt question={session.question}/><p className="quiz-official-answer"><strong>Réponse officielle : </strong>{readableAnswer(session.question, session.question.solution.reference !== undefined ? { text: session.question.solution.reference } : session.question.solution)}</p><p>{session.question.explanation}</p><details className="quiz-question-notes"><summary>Source et variantes</summary><p>{session.question.source}</p>{[...new Set(session.question.solution.variants ?? [])].filter(value => value.trim().toLocaleLowerCase("fr") !== String(session.question.solution.reference ?? "").trim().toLocaleLowerCase("fr")).map(value => <p key={value}>Variante acceptée : {value}</p>)}</details><QuizAnswerValidation session={session} userId={user.id} spectator={spectator} connected={connected && room.pause?.startedAt == null} now={now} action={action} readableAnswer={readableAnswer}/></>}
    </>}
    {session && ["question-intro", "locked"].includes(session.phase) && <><QuizQuestionPrompt question={session.question}/><p>{session.phase === "locked" ? "Réponses verrouillées." : "Prépare ta réponse."}</p></>}
    {session?.phase === "correction" && <QuizQuestionResults key={session.id} session={session} userId={user.id}/>}
    {room.phase === "summary" && <QuizRoundResults room={room}/>}
    {room.options.hostAdvance && showingResults && <QuizHostContinue key={`${room.ownerId}:${room.round}:${session?.id}:${session?.phaseNumber}:${room.phase}`} room={room} host={isHost&&!spectator} connected={connected} action={action}/>}
    {(room.phase === "adjustment" || room.status === "finished" && room.adjustments?.length > 0) && <QuizFinalAdjustments room={room} userId={user.id} spectator={spectator} connected={connected && room.pause?.startedAt == null} now={now} action={action}/>}
    {["finished", "cancelled", "closed"].includes(room.status) && <section className="quiz-final-result"><Mascot character="milo" pose={room.status === "finished" ? "victory" : "think"} size="large"/><h1>{room.status === "finished" ? "Bilan de la partie" : "Partie annulée"}</h1>{room.status === "finished" ? <><p>{room.ranking.filter(row => row.winner).map(row => row.pseudo).join(" et ")} remporte{room.ranking.filter(row => row.winner).length > 1 ? "nt" : ""} la partie !</p><div className="quiz-podium">{room.ranking.map(player => <article key={player.id}><b>#{player.rank}</b><strong>{player.pseudo}</strong><span>{player.score} points · {player.roundWins} manche(s)</span><small>{(player.elapsedMs / 1000).toFixed(1)} s cumulées</small>{room.distinctions?.[player.id]?.[0]&&<QuizDistinctionMark item={room.distinctions[player.id][0]} compact/>}</article>)}</div><p>{room.me?.award ? `Récompense : ${room.me.award.xp} XP · ${room.me.award.tokens} Jetons.` : ""}</p><QuizMatchDistinctions room={room}/><QuizMatchStatistics room={room} userId={user.id} themeName={themeName}/>{(user.guest || me?.abandoned) && <p>Les invités et les joueurs ayant abandonné ne reçoivent pas de récompense.</p>}<details><summary>Récapitulatif des {room.history.length} questions</summary>{room.history.map(record => <article className="quiz-history-question" key={record.sessionId}><h3>Manche {record.round} · {record.question.prompt}</h3><QuizQuestionReference id={record.question.id} revision={record.question.revision}/><p>{record.question.explanation}</p>{isQuizLocation(record.question) && <QuizLocationCorrection question={record.question} answer={record.results.find(result => result.playerId === user.id)?.answer}/>}<ul>{record.results.map(result => <li key={result.playerId}>{room.players.find(player => player.id === result.playerId)?.pseudo} : {readableAnswer(record.question, result.answer)} · {result.delta} pts</li>)}</ul>{me && <button type="button" className="secondary" onClick={async () => { const description = window.prompt(`Décris le problème avec la question ${record.question.id} (10 caractères minimum).`); if (!description) return; try { await api(`/api/quiz/rooms/${code}/report`, { method: "POST", body: JSON.stringify({ questionId: record.question.id, description }) }); setNotice("Signalement de question enregistré."); } catch (failure) { setNotice(failure.message); } }}>Signaler la question</button>}</article>)}</details></> : <p>Aucune récompense n’est accordée pour une partie annulée.</p>}{!spectator && me && !me.abandoned && room.status !== "closed" && <><button type="button" onClick={() => { returning.current = true; safe(action("replay")); }}>{t("Rejouer")}</button><button type="button" className="secondary" onClick={() => { returning.current = true; safe(action("return-lobby")); }}>{t("Retourner au salon")}</button>{isHost && <button type="button" className="secondary" onClick={async () => { try { returning.current = true; await action("return-lobby"); setSetup(await api("/api/quiz")); } catch {} }}>{t("Modifier les paramètres")}</button>}</>}<button type="button" className="secondary" onClick={spectator ? () => onNavigate("quiz") : leave}>{t("Quitter le salon")}</button></section>}
    {session && !["preparation","correction"].includes(session.phase) && <QuizPowerDesk session={session} powers={room.powers} configuration={room.presentation} enabled={room.powersEnabled}/>}
    </section>{!showingResults && <QuizStageRanking onProfile={setStatisticsPlayer} room={room} userId={user.id} onReport={!user.guest ? setReporting : undefined}/>}</div></>}
    {room && <QuizSceneOverlay scene={scene} room={room} userId={user.id} reduced={!preferences.animations || preferences.reducedMotion}/>}{preferences.subtitles && !["answer", "waiting", "results"].includes(scene.id) && <p className="quiz-stage-subtitle" aria-live="polite">{scene.label}</p>}
  </main></QuizImageZoomProvider></QuizReactionsProvider>;
}
