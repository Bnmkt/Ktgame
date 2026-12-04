# KT Quiz — Socle et cycle de question

État au 4 décembre 2026. Le développement est lancé ; **la bêta complète n’est pas encore livrée**. Les décisions fonctionnelles D01–D30 sont consignées dans [l’évaluation](KT_Quiz_Evaluation_et_arbitrages.md). Le [cahier des charges original](KT_Quiz_Cahier_des_charges.md) reste inchangé.

## Code utilisable dans ce lot

- Sélecteur d’univers `/univers`, accueil `/quiz` avec Milo et administration `/quiz/administration`, dans l’enveloppe KTGA existante. Les routes Casino et invitations existantes restent disponibles. Les routes Quiz sont privées pour l’indexation.
- Stockage SQLite dédié, créé au premier accès Quiz : `<SQLITE_PATH>.quiz.sqlite` ou `QUIZ_DB_PATH`. Schéma versionné, transactions, contrôle des catégories cycliques et révisions de questions conservées. Aucune duplication des comptes ou portefeuilles.
- Rôles Quiz créateur, modérateur et administrateur. Les administrateurs KTGA sont habilités automatiquement ; le rôle global d’éditeur ne confère aucun droit Quiz. Les invités et comptes désactivés ne reçoivent aucun droit d’administration.
- Première bibliothèque : catégories et sous-catégories, activation/désactivation, édition des six formats, sélection d’une image existante, brouillons, publication et désactivation de questions, recherche d’énoncés, exports JSON et CSV complets. Ordre attendu modifiable pour la remise en ordre. Une modification concurrente périmée est refusée par le serveur.
- Contrôles de publication : solution adaptée au format, propositions et identifiants cohérents, image active si nécessaire, énoncé, source, explication, catégorie active, difficulté, auteur serveur et date vérifiée. Points par défaut : 100.
- Configuration administrable des durées, inventaires, délais et quinze pouvoirs : activation, nom, description, illustration, formats et valeurs numériques validées. La bibliothèque commune de médias est réutilisée ; une route d’envoi d’image est protégée par les droits Quiz et une limite de fréquence.
- Intégration de la nouvelle base à l’export personnel. Une suppression administrative de compte retire ses rôles et anonymise ses références d’auteur, y compris dans les versions conservées. Les restrictions communes d’édition couvrent les nouvelles routes de contenu.

## Modules préparés pour le moteur

Ces modules sont implémentés et testés, **mais ne sont pas encore reliés à des salons jouables** :

| Module | Responsabilité |
| --- | --- |
| `server/src/quiz/formats.js` | Validation serveur et normalisation des six réponses ; exactitude QCM/vrai-faux/ordre/multiple ; attente d’un verdict hôte pour réponse libre et visuel libre ; comparaison des modifications effectives. |
| `server/src/quiz/scoring.js` | Exactitude/rapidité avec arrondis, coefficient de difficulté fourni, multiplicateur maximal, bonus/pénalités, plancher, classements et égalités après temps. Aucun accès aux Jetons ou à l’XP. |
| `server/src/quiz/powers.js` | Confirmation consommant une carte, ciblage, résolution en ordre serveur, Bouclier par type, Purification, Contre-attaque, chronomètres et calculs des quinze effets. |
| `server/src/quiz/question-session.js` | Cycle serveur préparation/réponse/validation/correction, réponses séquencées et horodatées à réception, délais individuels/collectifs, consommation unique, validation progressive, reprise d’un instantané JSON et projections distinctes joueur/spectateur. |
| `server/src/quiz/settings.js` | Valeurs validées, contrôles et copies indépendantes des configurations, compatibilités, répartition des questions entre manches. |

Le mélange périodique de Brouillage est calculé dans la projection privée avec des identifiants de propositions stables. Les animations, la distribution aléatoire et les transports restent à brancher dans la machine de partie. Les projections et échéances du cycle de question sont testées localement ; aucun salon Quiz n’est encore exposé par le serveur. Les tests de calcul ne constituent pas une recette multijoueur.

```mermaid
flowchart LR
  subgraph installed["Premier lot intégré"]
    UI["React : univers / accueil / administration"]
    API["Express : /api/quiz et /api/quiz/admin"]
    Auth["Authentification KTGA existante"]
    Rights["Permissions Quiz"]
    Store[("SQLite Quiz : contenu / versions / rôles / réglages")]
    Media["Médiathèque KTGA existante"]
    UI -->|HTTP authentifié| API
    API --> Auth
    API --> Rights
    API --> Store
    API --> Media
  end
  subgraph prepared["Calculs isolés testés : pas encore de salon en ligne"]
    Formats["Six formats"]
    Score["Score et départages"]
    Powers["Quinze pouvoirs"]
    Config["Configuration validée"]
    Powers --> Score
    Powers --> Config
  end
```

Cycle implémenté dans `question-session.js`, encore indépendant des transports :

```mermaid
stateDiagram-v2
  [*] --> Preparation
  Preparation --> Reponses : échéance de préparation
  Reponses --> Validation : délai collectif, réponses libres présentes
  Reponses --> Correction : délai collectif, correction automatique
  Validation --> Validation : verdict hôte pour un participant
  Validation --> Correction : tous les verdicts reçus
  Correction --> Complete : délai de correction
  Complete --> [*]
```

Pendant les réponses, chaque joueur possède son échéance propre. Aucun événement « tous ont répondu » ne déclenche la correction. La validation humaine n’a pas d’échéance automatique ; le service de salon devra déclencher son changement d’hôte à la déconnexion.

## Vérifications réalisées

- 37 tests serveur ciblés : contenu, permissions HTTP, exports, persistance/révisions, anonymisation, formats, score, pouvoirs, restrictions d’édition et demandes de données existantes. Onze tests couvrent spécifiquement le cycle de question, dont une simulation de seize participants, la confidentialité, l’absence de fin anticipée et la reprise JSON ; ce ne sont pas seize connexions réseau réelles.
- 50 tests de non-régression ciblés sur les modules et noyau Casino, l’entrée et le cycle de vie des salons.
- 12 tests client : navigation existante, routes Quiz, préfixes de déploiement et métadonnées.
- Parcours navigateur sur une véritable instance KTGA isolée : choix d’univers, catégorie, publication, modification puis rechargement, export, attribution de rôle puis rechargement, modification des réglages et de Sabotage puis rechargement.
- Bibliothèque et éditeur en 1366 × 768, 1920 × 1080 et 390 × 844 ; absence de débordement horizontal. Réglages également contrôlés sur mobile. Ghostery activé pendant le parcours ; aucun nouveau bloc attendu n’est masqué.
- Build Vite client et SSR réussi. Les avertissements de taille de chunks, d’import Discord mixte et de feuille de thème résolue à l’exécution ne sont pas des erreurs de build.

Captures : [sélecteur d’univers](../previews/quiz-content-20261204/1796418815173/univers-desktop.png), [bibliothèque mobile](../previews/quiz-content-20261204/1796418815173/bibliotheque-mobile.png), [réglages mobile](../previews/quiz-content-20261204/1796418815173/reglages-mobile.png), [résultat du parcours](../previews/quiz-content-20261204/1796418815173/results.json).

## Suite nécessaire avant la bêta

1. Machine de partie persistante assemblant le cycle de question testé ; création et accès aux salons, disponibilité, états Prêt, thèmes et vote, distribution, six écrans de réponse, branchement des échéances et projections privées Socket.IO.
2. Reconnexion, réservations, transfert d’hôte à la déconnexion, arrivées tardives, annulation et reprise après redémarrage ; test réel à deux et seize clients. Le transfert technique au sein d’une question est disponible ; son déclenchement reste à relier à la présence du salon.
3. Pouvoirs reliés à l’inventaire et aux phases, animations, ciblage privé, absence de double consommation sur les reprises réseau et recette des interactions.
4. Contributions, recherche/filtres et opérations groupées, packs, doublons, statistiques et signalements de questions, supervision et Tribunal.
5. Carrière, maîtrises principales, succès, récompenses de classement configurables et versements idempotents entre bases. Aucun versement Quiz n’existe dans ce lot.
6. Recette des parcours complets, plein écran de l’arène, accessibilité, sauvegarde/restauration, confidentialité réseau, charge et non-régression globale Casino.

KT Quiz est désactivé par défaut ; `features.rooms` reste faux. L’ouverture des réglages ne rend donc aucun salon disponible et ne redirige pas automatiquement l’accueil Casino. Aucune capacité de charge ni validation multijoueur n’est annoncée. Ce lot n’a pas été déployé en production : la première ouverture publique reste la bêta complète prévue par le cahier des charges.
