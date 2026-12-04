export const quizVersion = "0.1.0";
export const quizFormats = [
  { id: "qcm", name: "QCM classique" },
  { id: "boolean", name: "Vrai ou faux" },
  { id: "free", name: "Réponse libre" },
  { id: "order", name: "Remise en ordre" },
  { id: "visual", name: "Reconnaissance visuelle" },
  { id: "multiple", name: "Réponses multiples" }
];
export const quizQuestionStatuses = ["draft", "pending", "published", "rejected", "flagged", "disabled"];
export const quizStatusLabels = { draft: "Brouillon", pending: "En attente", published: "Publiée", rejected: "Refusée", flagged: "Signalée", disabled: "Désactivée" };
export const quizRoles = [
  { id: "creator", name: "Créateur de contenu" },
  { id: "moderator", name: "Modérateur Quiz" },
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
