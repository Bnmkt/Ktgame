const finite = (value, label, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new RangeError(`Valeur de score invalide : ${label}`);
  return value;
};

// Independent of wallets and permanent XP. All timings come from the server.
export function calculateQuizScore({ points, accuracy, elapsedMs, normalDurationMs, speedWeight = 0.1, difficultyMultiplier = 1, multipliers = [], bonuses = [], penalties = [], totalBefore = 0, allowNegative = false }) {
  finite(points, "points", 1, 1000000); finite(accuracy, "exactitude", 0, 1);
  finite(normalDurationMs, "durée", 1); finite(elapsedMs, "temps"); finite(speedWeight, "rapidité", 0, 1);
  finite(difficultyMultiplier, "difficulté", 0, 100);
  finite(totalBefore, "total", -Number.MAX_SAFE_INTEGER);
  const exactnessPoints = Math.round(points * (1 - speedWeight) * accuracy);
  const speedPoints = Math.round(points * speedWeight * accuracy * Math.max(0, 1 - elapsedMs / normalDurationMs));
  const basePoints = Math.round((exactnessPoints + speedPoints) * difficultyMultiplier);
  const multiplier = Math.max(1, ...multipliers.map(value => finite(value, "multiplicateur", 0, 100)));
  const multipliedPoints = Math.round(basePoints * multiplier);
  const bonusPoints = bonuses.reduce((sum, value) => sum + Math.round(finite(value, "bonus")), 0);
  const penaltyPoints = penalties.reduce((sum, value) => sum + Math.round(finite(value, "pénalité")), 0);
  const rawDelta = multipliedPoints + bonusPoints - penaltyPoints;
  const total = allowNegative ? totalBefore + rawDelta : Math.max(0, totalBefore + rawDelta);
  if (!Number.isSafeInteger(total)) throw new RangeError("Score hors limites.");
  return { exactnessPoints, speedPoints, basePoints, multiplier, multipliedPoints, bonusPoints, penaltyPoints, rawDelta, delta: total - totalBefore, total };
}

export function rankQuizPlayers(players, { victory = "score" } = {}) {
  if (!["score", "rounds"].includes(victory)) throw new RangeError("Condition de victoire inconnue.");
  const key = victory === "rounds" ? "roundWins" : "score";
  const eligible = players.filter(player => !player.abandoned).map(player => ({ ...player }));
  for (const player of eligible) { finite(player[key], key, -Number.MAX_SAFE_INTEGER); finite(player.elapsedMs, "temps cumulé"); }
  eligible.sort((a, b) => b[key] - a[key] || a.elapsedMs - b.elapsedMs || String(a.id).localeCompare(String(b.id)));
  let rank = 0;
  return eligible.map((player, index) => {
    const previous = eligible[index - 1];
    if (!previous || previous[key] !== player[key] || previous.elapsedMs !== player.elapsedMs) rank = index + 1;
    return { ...player, rank, winner: rank === 1 };
  });
}

// Shared victories only after the cumulative response-time tiebreak.
export function quizRoundWinners(players) {
  return rankQuizPlayers(players).filter(player => player.winner).map(player => player.id);
}
