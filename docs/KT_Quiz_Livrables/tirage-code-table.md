# Tirage des questions par code de table

Les nouvelles parties utilisent le code du salon comme graine du tirage.
Le serveur classe les identifiants des questions par SHA-256 du code normalisé,
du numéro de manche et du type de tirage. Le résultat ne dépend ni de l’ordre
des lignes en base ni des tirages de pouvoirs ou des arrivées de joueurs.

À réserve de questions, réglages et choix de thèmes identiques, le même code
reproduit la même sélection et le même ordre. Un nouveau salon reçoit un nouveau
code. Ajouter/retirer des questions admissibles ou choisir un autre thème peut
modifier la sélection. Les questions déjà utilisées restent exclues.

Le choix automatique des thèmes et le départage d’un vote à égalité utilisent
également cette graine. Les pouvoirs et l’ordre des propositions conservent leurs
mécanismes existants ; le code public du salon n’est pas un secret de sécurité.

La version `questionDrawVersion: 1` est enregistrée au démarrage de la partie.
Le tirage reprend sans état aléatoire en mémoire après rechargement du serveur.
Les parties déjà commencées sans cette version gardent l’ancien mécanisme.

Le premier thème propose « Aléatoire », par défaut pour les nouvelles ambiances.
Les ambiances existantes adoptent ce réglage une seule fois à la mise à jour ;
les choix fixes enregistrés ensuite et les salons déjà créés sont conservés.
Le tirage utilise le code de table et uniquement les thèmes sélectionnés ayant
des questions compatibles. Un thème de départ fixe reste sélectionnable.

Vérifications : `server/test/quiz-table-seed.test.js`, ainsi que les suites de
contenu et de runtime Quiz (23 tests réussis).
