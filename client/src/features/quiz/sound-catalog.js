import { quizPowers } from "./catalog.js";
export const quizSoundScenes = { waiting: "Salon", intro: "Générique", players: "Candidats", "round-intro": "Annonce de manche", draft: "Distribution des pouvoirs", preparation: "Préparation", "question-intro": "Nouvelle question", answer: "Réflexion", tension: "Tension", urgent: "Dernières secondes", locked: "Réponses verrouillées", validation: "Validation", correction: "Correction", summary: "Fin de manche", theme: "Choix du thème", adjustment: "Ajustements", finale: "Podium", results: "Résultats" };
const effects = { hover: "Survol", click: "Clic", select: "Sélection de réponse", tick: "Décompte", correct: "Bonne réponse", incorrect: "Mauvaise réponse", leader: "Nouveau leader", points: "Gain de points", applause: "Applaudissements" };
export const quizSoundCatalog = [
  ...Object.entries(quizSoundScenes).map(([id, name]) => ({ key: `music-${id}`, id, name, group: "music", label: "Musiques" })),
  ...Object.entries({ ...quizSoundScenes, ...effects, ...Object.fromEntries(quizPowers.map(power => [power.id, power.name])) }).map(([id, name]) => ({ key: `sound-${id}`, id, name, group: "sound", label: "Effets" })),
  ...Object.entries({ ...quizSoundScenes, leader: "Nouveau leader" }).map(([id, name]) => ({ key: `voice-${id}`, id, name, group: "voice", label: "Annonceur" }))
];
export const quizSoundDefaults = key => ({ enabled: true, volume: 1, start: 0, end: null, loop: key.startsWith("music-") });
