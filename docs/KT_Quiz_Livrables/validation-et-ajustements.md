# Validation et ajustements KT Quiz

Le choix « Validation par hôte » / « Validation par joueurs » figure dans les règles du salon, y compris pour une ambiance prédéfinie. Le mode hôte reste la valeur par défaut. Les réponses exactes déjà reconnues automatiquement ne demandent pas de vote.

En mode joueurs, chaque participant présent avant le verrouillage peut accepter (+1) ou refuser (−1) chaque réponse en attente, sauf la sienne. Le vote est définitif ; les votes individuels des autres joueurs ne sont pas exposés pendant le scrutin. La somme décide ; une égalité double le vote de l’hôte. Pour la réponse de l’hôte, ce rôle revient à un arbitre indépendant tiré au sort au lancement. L’ordre de suppléance est conservé dans la partie. Les rôles de départage sont figés pour chaque scrutin ouvert : une reconnexion ne modifie pas une décision en cours.

Le délai est de 30 secondes par défaut (5 à 120 secondes dans les règles personnalisées ou administratives). Les scrutins complets se terminent immédiatement. À l’échéance, seuls les votes reçus comptent ; sans vote décisif, une égalité vaut refus. Un spectateur ou un joueur arrivé après le verrouillage ne vote pas.

Les salons créés avec la nouvelle interface disposent d’une phase « Ajustement » de deux minutes avant la cérémonie finale. L’hôte peut ajouter ou retirer des points avec un motif visible de tous, puis confirmer le classement. Sans confirmation, celui-ci est finalisé automatiquement à l’échéance. Le plancher de score configuré reste applicable. En mode manches gagnées, l’hôte choisit la manche concernée et ses vainqueurs sont recalculés.

Les ajustements sont conservés dans le bilan. Les récompenses et la progression ne sont attribuées qu’une seule fois, après finalisation du classement ajusté. Quitter pendant cette phase ne constitue pas un abandon de la partie déjà jouée. Les clients antérieurs conservent leur déroulement de fin de partie existant.

Contrôles : `server/test/quiz-verdict-votes.test.js`, `server/test/quiz-final-review.test.js`, `client/test/quiz-review.smoke.mjs` (Chrome avec Ghostery).
