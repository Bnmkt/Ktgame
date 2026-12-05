# KT Quiz — Première version jouable

État au 5 décembre 2026. La première version jouable est publiée sur [KT Quiz](https://www.ktga.me/quiz), commit `d21cff1`. Elle ne constitue pas encore la bêta complète du cahier des charges. Les décisions D01–D30 restent consignées dans [l’évaluation](KT_Quiz_Evaluation_et_arbitrages.md).

## Parcours disponibles

- Choix d’univers `/univers`, accueil `/quiz`, salons `/quiz/salon/<code>`, observation `/quiz/observer/<code>` et administration `/quiz/administration`, avec les comptes et portefeuilles KTGA existants. Les routes Casino et leurs invitations sont conservées ; les pages Quiz ne sont pas indexables.
- Création de salons publics, privés par lien ou code, ou entre amis, pour deux à seize personnes, sans bots et sans mise. Tous les participants doivent être connectés et prêts avant le lancement.
- Six formats : QCM, vrai/faux, réponse libre, remise en ordre, reconnaissance visuelle avec QCM ou réponse libre, réponses multiples. Les réponses libres sont validées par l’hôte après le verrouillage collectif.
- Manches, thèmes aléatoires ou choisis/votés, distribution des cartes, quinze pouvoirs, questions doublées, finale et victoire au score ou aux manches. Les réglages sont figés au lancement ; les versions des questions restent consultables après modification du contenu.
- Chronomètres et scores calculés par le serveur. Les réponses adverses, solutions et cibles privées ne sont communiquées qu’aux phases autorisées. Les réponses peuvent être modifiées jusqu’à l’échéance individuelle ; la rapidité d’un arrivant tardif reste mesurée depuis le départ collectif.
- Arrivée en cours de partie, reconnexion à la même question, transfert de l’hôte à sa déconnexion ou à son départ, réservation des places et annulation après le délai d’absence collective. Les salons et parties sont persistants ; les connexions sont rétablies après un redémarrage.
- Arène avec plein écran, vue mobile et bilan détaillé replié par défaut. Lien d’invitation copiable ; observation sans participation.
- Carrière Quiz, XP et maîtrises par catégorie principale, conservées à la fin de la partie. Les invités et abandons ne reçoivent aucune récompense. L’XP suit les montants de participation/victoire configurés dans KTGA ; les récompenses de classement en Jetons sont réglables dans l’administration Quiz, avec zéro par défaut.
- Règlement de partie et progression enregistrés ensemble dans la base Quiz. Une file transactionnelle transmet les Jetons au portefeuille commun, avec un reçu unique côté KTGA pour empêcher le double crédit après reprise.

## Navigation et création des salons — 5 décembre

- L’accueil reste le Casino, même si le Quiz est ouvert ou si un univers avait été choisi auparavant. Le sélecteur d’univers est facultatif et masqué lorsque le Quiz est fermé, en maintenance ou inaccessible au compte. Un accès direct à `/univers` ou à l’accueil Quiz revient alors au Casino ; les parties déjà en cours et l’administration conservent leurs accès spécifiques.
- Le bloc d’accueil avec Milo et ses boutons a été retiré. Depuis les pages Quiz, les liens d’administration du bandeau commun et du menu mobile ouvrent l’administration Quiz, y compris pour les comptes ayant uniquement un rôle Quiz.
- L’administration reprend la structure du Casino : vue d’ensemble, indicateurs, navigation latérale par groupes, sélecteur mobile, bibliothèque en tableau avec filtres et outils d’export.
- Les permissions proposent une recherche par identifiant ou pseudo, insensible à la casse et aux accents, avec suggestions et sélection au clavier. Seuls les comptes permanents actifs sont proposés ; la recherche est réservée à la gestion des rôles et ne divulgue ni email ni donnée privée. L’API accepte également un pseudo exact et refuse les homonymes ambigus.
- Le créateur de salon suit quatre étapes avec trois propositions de partie, une suggestion aléatoire, un aperçu animé de la table et des manches, une estimation de durée et des conseils adaptés aux questions disponibles. Les choix sont conservés au retour entre étapes ; une sélection sans question compatible est refusée avant la création. Les animations respectent la réduction des mouvements.
- Recette avec Ghostery sur ordinateur et mobile : [résultats](../previews/quiz-experience-20261205/1796457862961/results.json), [création sur ordinateur](../previews/quiz-experience-20261205/1796457862961/creator-desktop.png), [création sur mobile](../previews/quiz-experience-20261205/1796457862961/creator-mobile.png), [permissions](../previews/quiz-experience-20261205/1796457862961/permissions-desktop.png). **49 tests ciblés passent**, dont les permissions HTTP, la confidentialité des suggestions, les homonymes et la disponibilité par compte. Build client et SSR réussi. La partie complète à deux navigateurs avec Ghostery et le versement unique des Jetons ont aussi été revérifiés. [Validation détaillée](../previews/quiz-experience-20261205/1796457862961/validation.json).

## Contenu et administration

- Base SQLite dédiée : `QUIZ_DB_PATH`, sinon `<SQLITE_PATH>.quiz.sqlite`. Sauvegarder cette base et la médiathèque avec les données KTGA ; la sauvegarde Debian de `/var/lib/ktga` les couvre lorsque les chemins recommandés sont utilisés.
- Rôles créateur, modérateur et administrateur Quiz, indépendants du rôle d’éditeur KTGA. Les administrateurs KTGA disposent de tous les droits Quiz.
- Bibliothèque avec catégories et sous-catégories, six formats, publication contrôlée, versions, recherche et exports JSON/CSV. Les champs obligatoires incluent solution, explication, source, difficulté, auteur serveur et date de vérification.
- Réglages des délais, inventaires, pouvoirs, illustrations, compatibilités et récompenses. La médiathèque commune et ses contrôles d’envoi sont réutilisés.
- Propositions de questions par les comptes permanents, limitées à dix par jour et soumises à vérification avant publication. Liste administrative des propositions, signalements de questions et salons actifs ; observation et annulation administrative.
- Signalement d’un joueur au Tribunal avec contexte de salon Quiz et traces de validation hôte. Exports personnels étendus aux contributions, parties, réponses, progression et récompenses ; anonymisation à la suppression d’un compte.
- Jeu initial de **34 questions originales** couvrant les six formats : mathématiques, logique et univers KTGA. `QUIZ_STARTER_CONTENT=1` l’installe une seule fois et ouvre les salons ; le marqueur persistant empêche de réinstaller ou de réactiver le Quiz aux démarrages suivants.

## Vérifications

- **36 tests serveur Quiz** : formats, contenu, droits HTTP, persistance, révisions, confidentialité, score, quinze pouvoirs et interactions, phases et horodatages.
- Parmi eux, une partie complète avec **seize véritables connexions WebSocket**, un spectateur, des réponses simultanées et un règlement unique ; transfert de validation hôte et reconnexion ; accusés de réception perdus ; départ d’un hôte avec un joueur hors ligne ; arrivée tardive sans nouveau délai ni pouvoir prématuré.
- Recette sur une véritable instance KTGA isolée dans **deux navigateurs** : création, invitation, états prêts, choix des cartes, deux questions, rechargement pendant la réponse, bilan, progression et versement de 100 Jetons vérifié une seule fois après rechargement.
- **Ghostery actif** dans les deux navigateurs. Vérification du plein écran, d’un écran 1366 × 768 et du mobile 390 × 844, sans débordement horizontal ni erreur JavaScript.
- Build client Vite et SSR réussi. Les avertissements de taille de chunks et de ressources de thème résolues à l’exécution ne bloquent pas la compilation.
- Les suites générales ont aussi été exécutées. Leurs échecs hors Quiz sont conservés dans le [journal de validation](../previews/quiz-playable-20261204/1796456075992/validation.json) ; ils ne sont pas comptés comme des tests réussis. Une copie isolée de la version précédente reproduit les cinq échecs HTTP du classé, l’assertion de migration et les deux échecs client. Le test unitaire Midnight concerné utilise des sources inchangées et ne reproduit pas son échec à chaque exécution.

Preuves de recette : [résultats](../previews/quiz-playable-20261204/1796456075992/results.json), [question sur ordinateur](../previews/quiz-playable-20261204/1796456075992/question-laptop.png), [plein écran](../previews/quiz-playable-20261204/1796456075992/question-fullscreen.png), [mobile](../previews/quiz-playable-20261204/1796456075992/question-mobile.png), [bilan](../previews/quiz-playable-20261204/1796456075992/bilan-desktop.png).

## Publication

`deploy/debian/update-quiz.sh` publie une sélection explicite de fichiers depuis une préparation `/var/tmp/ktga-quiz-release-*` et son manifeste. Il reconstruit avec les sources et réglages actuellement en ligne, vérifie les empreintes avant la bascule, attend qu’aucune table Casino ni aucun salon Quiz ne soit ouvert, sauvegarde le code, le site, la configuration et les bases concernées, puis redémarre le service. Un échec de démarrage ou des contrôles publics restaure le code et la configuration précédents. Les anciens fichiers statiques restent disponibles pour les onglets déjà ouverts.

Publication du 5 décembre 2026 vérifiée : service actif, pages Quiz accessibles, 34 questions publiées, salons ouverts, routes privées sans authentification refusées. [Contrôles publics](../previews/quiz-playable-20261204/1796456075992/production.json).

## Suite pour la bêta complète

La première version n’intègre pas encore le matchmaking automatique, le classé Quiz, les classements publics, les succès Quiz, les packs et opérations groupées de contenu, la détection de doublons ni un workflow complet de traitement des signalements. Les maîtrises sont exprimées en XP ; leurs courbes et titres propres restent à définir. Les gains d’action détaillés et la présentation des cosmétiques Quiz restent à compléter.

La reconnexion a été testée, mais la recette de panne et de restauration du processus complet reste à élargir. Les scénarios média indisponible, la modération approfondie et la charge au-delà d’un salon de seize participants demandent une validation distincte. Aucune capacité maximale de production n’est annoncée.
