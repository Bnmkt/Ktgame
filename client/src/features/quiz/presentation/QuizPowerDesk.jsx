import { QuizStageResource } from "./QuizStageResource.jsx";
import { Shield, Sparkles, CornerUpLeft, Bomb, Radio, VolumeX, Moon, Coins, Swords, Flame, Crosshair, Timer, Zap, FastForward, Brain } from "lucide-react";
import { quizPowers, quizPowerDescription } from "../catalog.js";
import { quizAssetUrl } from "./preload.js";
export const powerArt = { shield: Shield, purification: Sparkles, counter: CornerUpLeft, sabotage: Bomb, shuffle: Radio, silence: VolumeX, curse: Moon, double: Coins, duel: Swords, "all-in": Zap, bounty: Crosshair, "extra-time": Timer, streak: Flame, "catch-up": FastForward, focus: Brain };
export function QuizPowerArt({ id, mediaId }) {
  const Icon = powerArt[id] ?? Sparkles;
  return <span className="quiz-power-art" data-quiz-power={id}><Icon size={38} strokeWidth={2.6} aria-hidden="true"/>{mediaId && <img src={quizAssetUrl(`/api/media/${mediaId}`)} alt="" onError={e => { e.currentTarget.hidden = true; }}/>}</span>;
}
export function QuizPowerDesk({ session, powers = {}, configuration, enabled = true }) {
  if (!session) return null;
  const cards = session.me?.inventory ?? [], used = session.me?.play?.powerId;
  const visible = [...cards, ...(used && !cards.includes(used) ? [used] : [])];
  const restricted = !enabled ? "Pouvoirs désactivés pour cette partie" : session.me?.silenced ? "Silence : pouvoirs indisponibles sur cette question" : "Disponibles à la préparation de la prochaine question";
  return <section className={enabled && visible.length ? "quiz-power-desk" : "quiz-response-count"} aria-label={enabled && visible.length ? "Mes pouvoirs" : "Réponses reçues"}>{enabled && visible.length > 0 && <><QuizStageResource source={configuration?.assets?.desk} className="quiz-stage-panel-resource"/><h2>Mes pouvoirs</h2><div className="quiz-desk-slots">{Array.from({ length: visible.length }, (_, index) => {
    const id = visible[index]; return <div key={id ?? index} className={`quiz-desk-card ${id === used ? "quiz-desk-used" : ""}`} title={id ? quizPowerDescription(id, powers) : "Emplacement libre"}>
      {id ? <><QuizPowerArt id={id} mediaId={powers[id]?.mediaId}/><strong>{powers[id]?.name ?? quizPowers.find(p => p.id === id)?.name}</strong><small>{id === used ? "Joué" : "En réserve"}</small></> : <span aria-label="Emplacement libre">◇</span>}
    </div>;
  })}</div><p>{restricted}</p></>}<progress max={session.players.length} value={session.players.filter(p => p.answered).length} aria-label="Réponses reçues"/><small>{session.players.filter(p => p.answered).length} / {session.players.length} réponses reçues</small></section>;
}
// Only the viewer's authorized effects are rendered. Priority keeps simultaneous
// attacks readable; the server's blocked flag always overrides their animation.
export function QuizPowerEffects({ session, powers, now }) {
  const me = session?.me;
  if (!me || !["preparation", "answer", "locked", "correction"].includes(session.phase)) return null;
  const effects = [...(me.play ? [{ ...me.play, own: true, at: me.play.confirmedAt }] : []), ...(me.attacks ?? []).map(effect => ({ ...effect, at: session.startedAt }))];
  if (!effects.length) return null;
  return <div className="quiz-power-effects" aria-label="Pouvoirs actifs">{effects.sort((a,b) => Number(b.blocked) - Number(a.blocked)).map((effect, index) => <div key={`${effect.playerId}:${effect.powerId}:${index}`} data-quiz-power={effect.powerId} data-quiz-burst={Number.isFinite(effect.at) && now - effect.at < 1600} data-quiz-blocked={Boolean(effect.blocked)} className="quiz-power-effect"><QuizPowerArt id={effect.powerId}/><span>{powers?.[effect.powerId]?.name ?? effect.powerId}{effect.blocked ? " · bloqué" : effect.own ? " · joué" : " · reçu"}</span></div>)}</div>;
}
