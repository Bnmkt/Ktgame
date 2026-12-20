export const openingSteps = [
  [0, "blackout", "Le plateau vous attend"], [.067, "studio", "Bienvenue dans KT Quiz"],
  [.2, "title", "KT Quiz"], [.4, "players", "Voici nos candidats"],
  [.667, "install", "Tous en place"], [.8, "launch", "Que la partie commence !"]
];
export function quizScene(room, now) {
  if (!room) return { id: "loading", label: "Installation du plateau", progress: 0 };
  const session = room.session;
  let id = room.phase, start = room.phaseStartedAt ?? room.startedAt ?? now, end = room.until;
  if (room.status === "finished") { start = room.finishedAt; end = start + (room.presentation?.finaleMs ?? 0); id = now < end ? "finale" : "results"; }
  else if (["cancelled", "closed"].includes(room.status)) { id = room.status; end = null; }
  else if (session) { id = session.phase; start = session.phaseStartedAt ?? session.createdAt ?? session.startedAt ?? now; end = session.until; }
  const progress = end > start ? Math.max(0, Math.min(1, (now - start) / (end - start))) : 1;
  const step = id === "intro" ? room.presentation?.compactTransitions ? [0,"launch","Que la partie commence !"] : openingSteps.filter(([at]) => progress >= at).at(-1) : null;
  const labels = { waiting: "La partie se prépare", "round-intro": `Manche ${room.round}`, draft: "Préparez vos pouvoirs", preparation: "À vous de jouer vos cartes", "question-intro": "Voici votre question", answer: "À vous de répondre", locked: "Les réponses sont verrouillées", validation: session?.validationMode === "players" ? "Validation par les joueurs" : "Validation par l’hôte", adjustment: "Ajustement du classement", correction: "La bonne réponse était…", summary: "Fin de manche", theme: "À vous de choisir", finale: "Et le grand vainqueur est…", results: "Les résultats", cancelled: "Partie annulée", closed: "Salon fermé" };
  return { id, start, end, remaining: Math.max(0, Math.ceil((end - now) / 1000)), progress, step: step?.[1], label: step?.[2] ?? labels[id] ?? "KT Quiz", key: `${room.id}:${session?.id ?? room.round}:${id}:${start}` };
}
