import { quizScoreLedger } from "./score-ledger.js";
import { quizPowers } from "../../../client/src/features/quiz/catalog.js";
import { quizPowerCompatible } from "./settings.js";
import { calculateQuizScore } from "./scoring.js";

const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };

export function confirmQuizPower({ player, powerId, targetId, players, question, rules, existingPlay }) {
  if (existingPlay) fail("Une carte est déjà confirmée pour cette question.");
  if (player.abandoned || player.silenced || player.powerEligible === false || !player.inventory.includes(powerId)) fail("Cette carte n’est pas disponible.");
  const definition = quizPowers.find(power => power.id === powerId);
  if (!definition || !quizPowerCompatible(powerId, question, rules)) fail("Pouvoir incompatible avec cette question.");
  if (definition.target && (!targetId || targetId === player.id || !players.some(row => row.id === targetId && !row.abandoned))) fail("Choisis un autre participant.");
  return { inventory: player.inventory.filter(id => id !== powerId), play: { playerId: player.id, powerId, targetId: definition.target ? targetId : null } };
}

// Plays are stored in server confirmation order. A shield blocks the type of the
// first attack, including every later attack of that type, not the other types.
export function resolveQuizPowers({ players, plays, question, rules, normalDurationMs }) {
  const effects = Object.fromEntries(players.map(player => [player.id, {
    attacks: [], blocked: [], powerId: null, targetId: null, silenceNext: false,
    sabotage: false, shuffled: false, cursed: false, counterPenalty: 0,
    durationMs: normalDurationMs, shieldType: null
  }]));
  const confirmed = new Set();
  for (const play of plays) {
    if (confirmed.has(play.playerId) || !effects[play.playerId] || !quizPowers.some(row => row.id === play.powerId)) throw new Error("État des pouvoirs incohérent.");
    confirmed.add(play.playerId);
    if (players.find(row => row.id === play.playerId)?.abandoned) continue;
    effects[play.playerId].powerId = play.powerId; effects[play.playerId].targetId = play.targetId;
  }
  for (const play of plays) {
    if (players.find(row => row.id === play.playerId)?.abandoned || players.find(row => row.id === play.targetId)?.abandoned || !quizPowers.some(row => row.id === play.powerId && row.family === "attack")) continue;
    const target = effects[play.targetId];
    if (!target || !quizPowerCompatible(play.powerId, question, rules)) continue;
    if (target.powerId === "shield" && !target.shieldType) target.shieldType = play.powerId;
    const blocked = target.powerId === "purification" || target.shieldType === play.powerId;
    target.attacks.push({ playerId: play.playerId, powerId: play.powerId, blocked });
    if (blocked) { target.blocked.push(play.powerId); continue; }
    if (play.powerId === "sabotage") target.sabotage = true;
    if (play.powerId === "shuffle") target.shuffled = true;
    if (play.powerId === "silence") target.silenceNext = true;
    if (play.powerId === "curse") target.cursed = true;
  }
  for (const effect of Object.values(effects)) {
    if (effect.powerId === "counter") {
      for (const attackerId of new Set(effect.attacks.map(attack => attack.playerId))) effects[attackerId].counterPenalty += rules.powers.counter.points;
    }
    const extra = effect.powerId === "extra-time" ? rules.powers["extra-time"].milliseconds : 0;
    effect.durationMs = Math.max(5000, Math.min(normalDurationMs + rules.powers["extra-time"].milliseconds, Math.round(normalDurationMs * (effect.sabotage ? 1 - rules.powers.sabotage.ratio : 1)) + extra));
  }
  return effects;
}

const compareQuestion = (a, b) => a.accuracy - b.accuracy || b.elapsedMs - a.elapsedMs;
export function scoreQuizPowerQuestion({ question, players, effects, rules, normalDurationMs, multipliers = [], errorPenalty = 0 }) {
  const bonuses = Object.fromEntries(players.map(player => [player.id, []]));
  const sources = Object.fromEntries(players.map(player => [player.id, []]));
  const bonus = (id, amount, powerId, responsibleId) => { bonuses[id].push(amount); sources[id].push({ amount, powerId, responsibleId }); };
  const standings = players.filter(player => !player.abandoned && !player.joinedAfterLock);
  const highest = Math.max(...standings.map(player => player.score)), lowest = Math.min(...standings.map(player => player.score));
  for (const player of players) {
    const effect = effects[player.id];
    if (!["duel", "bounty"].includes(effect.powerId)) continue;
    const target = players.find(row => row.id === effect.targetId && !row.abandoned);
    if (!target || player.abandoned) continue;
    const comparison = compareQuestion(player, target);
    if (comparison > 0) bonus(player.id, rules.powers[effect.powerId].points, effect.powerId, player.id);
    else if (comparison < 0 && effect.powerId === "duel") bonus(target.id, rules.powers.duel.points, "duel", player.id);
  }
  return players.map(player => {
    if (player.abandoned || player.joinedAfterLock) return { playerId: player.id, ...calculateQuizScore({ points: question.points, accuracy: 0, elapsedMs: 0, normalDurationMs, totalBefore: player.score, allowNegative: rules.allowNegative }), seriesActive: false, seriesLength: 0, silenceNext: false };
    const effect = effects[player.id], full = player.accuracy === 1;
    const seriesActive = full && rules.powersEnabled !== false && rules.powers.streak.enabled && (player.seriesActive || effect.powerId === "streak");
    const seriesLength = seriesActive ? (player.seriesActive ? player.seriesLength : 0) + 1 : 0;
    if (seriesActive) bonus(player.id, seriesLength * rules.powers.streak.points, "streak", player.id);
    if (full && effect.powerId === "focus") bonus(player.id, question.points * rules.powers.focus.ratio, "focus", player.id);
    if (full && effect.powerId === "catch-up" && player.score === lowest) bonus(player.id, Math.min(question.points, Math.max(0, highest - player.score) * rules.powers["catch-up"].ratio), "catch-up", player.id);
    const risk = ["double", "all-in"].includes(effect.powerId), penalties = [effect.counterPenalty];
    if (player.accuracy === 0) { penalties.push(errorPenalty); if (effect.cursed) penalties.push(question.points * rules.powers.curse.ratio); }
    if (risk && !full) penalties.push(question.points);
    const result = calculateQuizScore({ points: question.points, accuracy: risk && !full ? 0 : player.accuracy,
      elapsedMs: player.elapsedMs, normalDurationMs, speedWeight: rules.speedWeight, totalBefore: player.score, allowNegative: rules.allowNegative,
      multipliers: [...multipliers, risk && full ? effect.powerId === "all-in" ? 3 : 2 : 1], bonuses: bonuses[player.id], penalties });
    const penaltySources = [];
    if (effect.counterPenalty) {
      for (const defender of players) if (effects[defender.id].powerId === "counter" && effects[defender.id].attacks.some(attack => attack.playerId === player.id)) penaltySources.push({ amount: rules.powers.counter.points, powerId: "counter", responsibleId: defender.id });
    }
    if (player.accuracy === 0) {
      penaltySources.push({ amount: errorPenalty, reason: "incorrect" });
      if (effect.cursed) penaltySources.push({ amount: question.points * rules.powers.curse.ratio, powerId: "curse", responsibleIds: [...new Set(effect.attacks.filter(attack => attack.powerId === "curse" && !attack.blocked).map(attack => attack.playerId))] });
    }
    if (risk && !full) penaltySources.push({ amount: question.points, powerId: effect.powerId, responsibleId: player.id });
    const ledger = quizScoreLedger(result, player.score, { bonuses: sources[player.id], penalties: penaltySources, baseMultiplier: Math.max(1, ...multipliers), riskPower: risk && full ? { powerId: effect.powerId, responsibleId: player.id } : {} });
    return { playerId: player.id, ...result, ledger, seriesActive: Boolean(seriesActive), seriesLength, silenceNext: effect.silenceNext };
  });
}
