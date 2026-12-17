export const quizVersion = "0.1.0";
export const quizDifficultyPoints = Object.freeze({ easy: 10, medium: 15, hard: 30 });
export const quizFormats = [
  { id: "qcm", name: "QCM classique" },
  { id: "boolean", name: "Vrai ou faux" },
  { id: "free", name: "Réponse libre" },
  { id: "order", name: "Remise en ordre" },
  { id: "visual", name: "Reconnaissance visuelle" },
  { id: "multiple", name: "Réponses multiples" },
  { id: "pinpoint", name: "Pointer sur une image" },
  { id: "locate", name: "Image à localiser" }
];
export const quizQuestionStatuses = ["draft", "pending", "published", "rejected", "flagged", "disabled"];
export const quizStatusLabels = { draft: "Brouillon", pending: "En attente", published: "Publiée", rejected: "Refusée", flagged: "Signalée", disabled: "Désactivée" };
export const quizRoles = [
  { id: "creator", name: "Créateur de contenu" },
  { id: "moderator", name: "Modérateur Quiz" },
  { id: "analyst", name: "Analyste Quiz" },
  { id: "distinctions", name: "Éditeur de distinctions" },
  { id: "administrator", name: "Administrateur Quiz" }
];
export const quizPowerFamilies = { attack: "Attaque", defense: "Défense", boost: "Amélioration", risk: "Risque" };
export const quizPowers = [
  { id: "sabotage", name: "Sabotage", family: "attack", target: true },
  { id: "shuffle", name: "Brouillage", family: "attack", target: true },
  { id: "silence", name: "Silence", family: "attack", target: true },
  { id: "curse", name: "Malédiction", family: "attack", target: true },
  { id: "shield", name: "Bouclier", family: "defense" },
  { id: "purification", name: "Purification", family: "defense" },
  { id: "counter", name: "Contre-attaque", family: "defense" },
  { id: "extra-time", name: "Temps supplémentaire", family: "boost" },
  { id: "streak", name: "Série gagnante", family: "boost" },
  { id: "catch-up", name: "Rattrapage", family: "boost" },
  { id: "focus", name: "Concentration", family: "boost" },
  { id: "double", name: "Quitte ou double", family: "risk" },
  { id: "duel", name: "Duel", family: "risk", target: true },
  { id: "all-in", name: "Tout ou rien", family: "risk" },
  { id: "bounty", name: "Chasseur de prime", family: "risk", target: true }
];
export function quizAnswerKind(question) {
  return question.format === "visual" ? question.answerMode : question.format;
}
export function quizPowerDescription(id, rules) {
  const power = rules?.[id] ?? {};
  if (power.description) return power.description;
  return ({ sabotage: `Réduit le temps de la cible de ${Math.round((power.ratio ?? .3) * 100)} %.`, shuffle: `Mélange les propositions de la cible toutes les ${(power.intervalMs ?? 3000) / 1000} s.`, silence: "Empêche la cible de jouer un pouvoir à la question suivante.", curse: `Erreur ou absence : pénalité de ${Math.round((power.ratio ?? .5) * 100)} % de la valeur de la question.`, shield: "Bloque toutes les attaques du même type que la première reçue.", purification: "Protège contre toutes les attaques de cette question.", counter: `Inflige ${power.points ?? 25} points de pénalité à chaque attaquant.`, "extra-time": `Ajoute ${(power.milliseconds ?? 5000) / 1000} s à ton temps de réponse.`, streak: `Bonus croissant de ${power.points ?? 10} points par réponse entièrement correcte, jusqu’à une erreur.`, "catch-up": `Si tu es dernier, une réussite complète rapporte ${Math.round((power.ratio ?? .1) * 100)} % de ton retard, au maximum la valeur de la question.`, focus: `Réussite complète : bonus de ${Math.round((power.ratio ?? .2) * 100)} % de la valeur de la question.`, double: "Réussite complète : ×2. Sinon, perte de la valeur de la question.", duel: `Défie un adversaire : le meilleur résultat reçoit ${power.points ?? 50} points.`, "all-in": "Réussite complète : ×3. Sinon, perte de la valeur de la question.", bounty: `Dépasse ta cible sur cette question pour gagner ${power.points ?? 75} points.` })[id] ?? "";
}
