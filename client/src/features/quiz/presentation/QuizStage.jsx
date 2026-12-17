import { QuizReactionBubble } from "../QuizReactions.jsx";
import { QuizNameplate } from "../QuizNameplate.jsx";
import { QuizAvatar } from "../QuizAvatar.jsx";
import { QuizAudience } from "./QuizAudience.jsx";
import { useLayoutEffect, useRef } from "react";
import { Mascot } from "../../../components/mascots/Mascot.jsx";
import { Dialog } from "../../../components/common/Dialog.jsx";
import { CosmeticIcon } from "../../../components/cosmetics/Cosmetics.jsx";
import { QuizStageResource } from "./QuizStageResource.jsx";
import "./quiz-stage.css";
import { QuizScoreNumber } from "./QuizScoreNumber.jsx";

export function QuizStageDecor({ scene, preferences, configuration }) {
  const assets = configuration?.assets ?? {};
  const quiet = !preferences.animations || preferences.reducedMotion || preferences.performance;
  return <div className={`quiz-stage-decor ${quiet ? "quiz-stage-still" : ""}`} aria-hidden="true" data-quiz-scene={scene.step ?? scene.id} data-quiz-preset={configuration?.preset ?? "classic"} style={{ "--quiz-light-level": preferences.lights * (configuration?.lightIntensity ?? 1), "--quiz-projector-angle": `${configuration?.projectorAngle ?? 18}deg`, "--quiz-light-warm": configuration?.lightColors?.[0], "--quiz-light-cool": configuration?.lightColors?.[1] }}>
    <div className="quiz-stage-depth"/>
    <QuizStageResource source={assets.background} className="quiz-stage-background"/>
    <QuizStageResource source={assets.audience} className="quiz-stage-audience quiz-stage-resource"><QuizAudience/></QuizStageResource>
    <div className="quiz-stage-led quiz-stage-led-left"/><div className="quiz-stage-led quiz-stage-led-right"/>
    <QuizStageResource source={assets.stage} className="quiz-stage-floor-resource"><div className="quiz-stage-floor"><i/><i/><i/></div></QuizStageResource>
    <svg className="quiz-stage-rig" viewBox="0 0 1600 160" preserveAspectRatio="none"><path d="M0 0Q800 200 1600 0M0 22Q800 222 1600 22"/>{Array.from({ length: 20 }, (_, i) => <path key={i} d={`M${i * 80} ${25 + Math.sin(i / 20 * Math.PI) * 90}l40 23 40-12`}/>)}</svg>
    <QuizStageResource source={assets.lights} className="quiz-stage-lights-resource"><div className="quiz-stage-lights">{Array.from({ length: configuration?.projectorCount ?? 6 }, (_, i) => <i key={i} style={{ "--quiz-light-index": i }}><b/></i>)}</div></QuizStageResource>
    <div className="quiz-stage-buzzer quiz-stage-buzzer-left"><i/>★</div><div className="quiz-stage-buzzer quiz-stage-buzzer-right"><i/>★</div>
    {!quiet && preferences.particles > 0 && ["finale", "correction", "intro"].includes(scene.id) && <div className="quiz-stage-particles">{Array.from({ length: Math.ceil(48 * preferences.particles * (configuration?.particles ?? .5)) }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i % 7) * .4}s`, "--quiz-drift": `${i % 2 ? 80 : -80}px` }}/>)}</div>}
  </div>;
}
export function QuizSceneOverlay({ scene, room, userId, reduced }) {
  const isIntro = scene.id === "intro", isFinal = scene.id === "finale";
  if (!isIntro && !["round-intro", "question-intro", "locked", "finale"].includes(scene.id)) return null;
  const players = isFinal ? (room.ranking ?? []).filter(row => row.rank > 3 && scene.progress < .3 || row.rank === 3 && scene.progress >= .3 || row.rank === 2 && scene.progress >= .5 || row.rank === 1 && scene.progress >= .75) : room.players;
  return <section className={`quiz-scene-overlay quiz-scene-${scene.id}`} aria-label={scene.label} data-quiz-step={scene.step} style={{ "--quiz-sequence-progress": scene.progress }}>
    <div className="quiz-scene-copy"><span className="quiz-stage-eyebrow">{isIntro ? "L’émission commence" : isFinal ? "La cérémonie" : "KT Quiz"}</span>
      <h1>{isIntro && scene.step === "title" ? <QuizStageResource source={room.presentation?.assets?.logo} className="quiz-scene-logo"><span className="quiz-opening-wordmark" aria-label="KT Quiz">{"KT Quiz".split("").map((letter, index) => <span aria-hidden="true" key={index} style={{ "--quiz-letter-index": index }}>{letter === " " ? "\u00a0" : letter}</span>)}</span></QuizStageResource> : scene.label}</h1>
      {isIntro && ["title", "studio", "launch"].includes(scene.step) && <QuizStageResource source={room.presentation?.assets?.mascot} className="quiz-scene-mascot"><Mascot character="milo" pose="welcome" size="large"/></QuizStageResource>}
      {isIntro && scene.step === "players" && <div className="quiz-contestants">{players.map((player, index) => <article key={player.id} className={player.id === userId ? "quiz-contestant-local" : ""} style={{ animationDelay: reduced ? "0s" : `${index * .1 - Math.max(0, (scene.progress - .4) * (scene.end - scene.start) / 1000)}s` }}><span>{player.avatar ? <QuizAvatar avatar={player.avatar}/> : player.icon ? <CosmeticIcon value={player.icon}/> : <span aria-label={player.pseudo}>{player.pseudo.slice(0, 2).toUpperCase()}</span>}</span><strong>{player.pseudo}</strong>{player.title && <small>{player.title}</small>}</article>)}</div>}
      {isIntro && scene.step === "launch" && <strong className="quiz-scene-count">{Math.max(1, scene.remaining)}</strong>}
      {scene.id === "round-intro" && <p>{room.questionsInRound} questions · préparez-vous</p>}
      {scene.id === "question-intro" && <strong className="quiz-scene-count">{room.questionInRound}</strong>}
      {scene.id === "locked" && <p>La bonne réponse va être révélée…</p>}
      {isFinal && <div className="quiz-ceremony-podium">{players.map(player => <article key={player.id} data-quiz-rank={player.rank}><b>{player.winner && scene.progress >= .75 ? "★" : `#${player.rank}`}</b><QuizAvatar avatar={player.avatar}/><strong>{player.pseudo}</strong><span>{player.score} points</span></article>)}</div>}
      {reduced && <p>La séquence collective se poursuit. Les réponses ouvriront au même instant pour tous.</p>}
    </div>
  </section>;
}
export function QuizSegmentClock({ session, now }) {
  const end = session?.me?.deadline ?? session?.until, start = session?.startedAt;
  if (session?.phase !== "answer" || !end) return null;
  const fraction = Math.max(0, Math.min(1, (end - now) / Math.max(1, end - start))), seconds = Math.max(0, Math.ceil((end - now) / 1000));
  return <div className="quiz-segment-clock" data-quiz-urgent={fraction <= .25} role="timer" aria-label={`${seconds} secondes restantes`}><svg viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <circle key={i} cx="50" cy="50" r="42" pathLength="24" strokeDasharray=".8 23.2" strokeDashoffset={-i} transform="rotate(-90 50 50)" className={i < Math.ceil(fraction * 24) ? "quiz-clock-lit" : ""}/>)}</svg><strong>{seconds}<small>s</small></strong></div>;
}
export function QuizStageRanking({ room, userId, onReport, onProfile }) {
  const root = useRef(null), positions = useRef(new Map());
  const finalRanks = new Map((room.ranking ?? []).map(row => [row.id, row.rank]));
  const finalOrder = new Map((room.ranking ?? []).map((row, index) => [row.id, index]));
  const rows = [...room.players].sort((a, b) => finalOrder.size
    ? (finalOrder.get(a.id) ?? 99) - (finalOrder.get(b.id) ?? 99)
    : (room.options.victory === "rounds" ? b.roundWins - a.roundWins : b.score - a.score) || a.elapsedMs - b.elapsedMs);
  useLayoutEffect(() => {
    const next = new Map();
    for (const element of root.current?.querySelectorAll("[data-quiz-player]") ?? []) {
      const id = element.dataset.quizPlayer, rect = element.getBoundingClientRect(), previous = positions.current.get(id); next.set(id, rect.top);
      if (previous != null && previous !== rect.top && !matchMedia("(prefers-reduced-motion: reduce)").matches && !element.closest('[data-quiz-motion="off"]')) element.animate([{ transform: `translateY(${previous - rect.top}px)` }, { transform: "translateY(0)" }], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    positions.current = next;
  }, [rows.map(row => `${row.id}:${row.score}`).join("|")]);
  return <aside className="quiz-stage-ranking" ref={root} style={{ "--quiz-ranking-slots": Math.max(rows.length, Math.min(16, Math.max(2, Number(room.options.capacity) || 16))) }}><h2>Classement</h2><ol>{rows.map((player, index) => {
    const status = room.session?.players.find(row => row.id === player.id), result = room.session?.results?.find(row => row.playerId === player.id);
    return <QuizNameplate as="li" fullFrame plate={player.nameplate} key={player.id} data-quiz-player={player.id} className={player.id === userId ? "quiz-player-local" : ""}>
      <b className="quiz-rank-medal" data-quiz-rank={finalRanks.get(player.id) ?? index + 1}>{finalRanks.get(player.id) ?? index + 1}</b><span className="quiz-stage-avatar">{player.avatar ? <QuizAvatar avatar={player.avatar}/> : player.icon ? <CosmeticIcon value={player.icon}/> : <span aria-label={player.pseudo}>{player.pseudo.slice(0, 2).toUpperCase()}</span>}</span>
      <button type="button" className="quiz-ranking-name quiz-ranking-profile" onClick={() => onProfile?.(player.id)} disabled={!onProfile}><strong title={player.pseudo}>{player.pseudo}{room.arbiterId === player.id && <span className="quiz-ranking-arbiter" aria-label="Arbitre" title="Arbitre pour les votes sur la réponse de l’hôte"> · ⚖</span>}</strong>{player.title ? <small className="quiz-ranking-title" title={player.title}>{player.title}</small> : room.status === "waiting" && <small>{player.ready ? "Prêt" : "En attente"}</small>}</button>
      {player.streak >= 3 && <span className="quiz-streak-indicator" title={`${player.streak} réponses correctes consécutives`} aria-label={`${player.streak} réponses correctes consécutives`}>{player.streak >= 15 ? "ϟ" : "♨"} {player.streak}</span>}
      {(player.abandoned || !player.connected || room.status === "waiting") && <span className="quiz-ranking-presence" data-quiz-presence={player.abandoned ? "left" : !player.connected ? "offline" : player.ready ? "ready" : "waiting"} role="img" aria-label={player.abandoned ? "Abandon" : !player.connected ? "Déconnecté" : player.ready ? "Prêt" : "En attente"} title={player.abandoned ? "Abandon" : !player.connected ? "Déconnecté" : player.ready ? "Prêt" : "En attente"}>{player.abandoned ? "×" : !player.connected ? "○" : player.ready ? "✓" : "◷"}</span>}
      <span className="quiz-answer-indicator" data-quiz-received={Boolean(status?.answered)} aria-label={status?.answered ? "Réponse reçue" : "En attente"}/><b className="quiz-ranking-score"><QuizScoreNumber value={player.score}/>{result && <small className="quiz-score-gain">{result.delta >= 0 ? "+" : ""}{result.delta}</small>}</b>
      {onReport && player.id !== userId && !player.guest && <button className="quiz-ranking-report" type="button" title={`Signaler ${player.pseudo}`} aria-label={`Signaler ${player.pseudo}`} onClick={() => onReport(player)}>⚑</button>}
      <QuizReactionBubble playerId={player.id}/>
    </QuizNameplate>;
  })}</ol></aside>;
}
export function QuizPresentationSettings({ preferences, update, onClose }) {
  return <Dialog title="Réglages du plateau" onClose={onClose}><div className="quiz-stage-preferences">
    {[["master", "Volume général"], ["music", "Musique"], ["effects", "Effets sonores"], ["audience", "Public"], ["announcer", "Annonceur"], ["lights", "Intensité lumineuse"], ["particles", "Particules"]].map(([key, label]) => <label key={key}>{label}<input aria-label={label} type="range" min="0" max="1" step=".05" value={preferences[key]} onChange={event => update({ [key]: Number(event.target.value) })}/></label>)}
    {[["muted", "Couper le son"], ["speech", "Activer l’annonceur"], ["animations", "Animations"], ["reducedMotion", "Réduire les mouvements"], ["flashes", "Autoriser les flashs"], ["performance", "Mode performances"], ["subtitles", "Sous-titres"]].map(([key, label]) => <label key={key}><input type="checkbox" checked={preferences[key]} onChange={event => update({ [key]: event.target.checked })}/>{label}</label>)}
  </div></Dialog>;
}
