import { quizFormats } from "./catalog.js";

const descriptions = {
  qcm: "Une seule bonne réponse parmi plusieurs propositions.",
  boolean: "Décider si une affirmation est vraie ou fausse.",
  free: "Saisir une réponse en toutes lettres.",
  order: "Remettre les propositions dans le bon ordre.",
  visual: "Reconnaître une image et choisir ou saisir la réponse.",
  multiple: "Sélectionner toutes les bonnes réponses.",
  pinpoint: "Placer un repère sur une image.",
  locate: "Identifier un jeu et retrouver une position sur sa carte."
};
export const defaultQuizFormatDefinitions = Object.fromEntries(quizFormats.map(row=>[row.id,{name:row.name,description:descriptions[row.id],prompt:row.id==="locate"?"Retrouve le jeu et la position du joueur sur la carte":""}]));
export function quizFormatDefinitions(definitions={},durations={}) {
  return quizFormats.map(row=>({...row,...defaultQuizFormatDefinitions[row.id],...definitions[row.id],durationMs:durations[row.id]}));
}
