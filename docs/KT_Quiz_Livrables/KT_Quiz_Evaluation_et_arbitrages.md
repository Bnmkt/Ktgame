# KT Quiz — Évaluation technique et décisions

Évaluation du 4 décembre 2026 à partir du dépôt KTGA, révision `0888166`. Références : [cahier des charges](KT_Quiz_Cahier_des_charges.md) et les dix images de `maquettes/`, toutes examinées. Le Markdown est annoncé comme équivalent au PDF ; il a été utilisé pour la lecture fonctionnelle.

Ce document distingue l’existant, les décisions prises pendant la revue et les propositions. Il ne modifie pas le cahier des charges. Aucun changement de code fonctionnel, de données ou de production n’a été réalisé pour cette évaluation. Les modifications de travail préexistantes du dépôt sont conservées.

## 1. Conclusion et périmètre

KT Quiz est réalisable avec les technologies présentes : React 18, Vite, Node.js, Express, Socket.IO et SQLite. Il constitue un deuxième univers KTGA, avec un moteur et un stockage dédiés. L’ajouter simplement comme seizième jeu du Casino ne couvrirait ni son administration, ni ses permissions, ni sa bibliothèque, ni les réponses simultanées et les arrivées en cours de question.

La bêta comprend les six formats Q01–Q06, les quinze pouvoirs, les salons à 2–16 joueurs sans bots, le matchmaking classique, les spectateurs, les contributions, une administration dédiée, le Tribunal, les récompenses, une carrière Quiz et des maîtrises thématiques. Le classé, les classements publics, les neuf autres formats et Discord Activity restent hors livraison bêta.

Les dix maquettes sont des wireframes d’organisation. Leur palette claire et leurs compteurs fictifs ne remplacent pas la charte KTGA. Il faut notamment produire les interfaces responsives, les états intermédiaires, les illustrations de pouvoirs et les retours audio/visuels ; les PNG ne sont pas des écrans prêts à intégrer.

Milo est confirmé : `client/src/features/mascots/catalog.js`, entrée `milo`, et `client/public/mascotte_assets/ui/milo-welcome-360.webp` représentent bien la tortue violette. Les poses d’accueil, de pointage et de victoire existent.

## 2. Décisions validées pendant la revue

Ces décisions complètent les arbitrages du cahier des charges sans transformer ses autres propositions en exigences approuvées.

| ID de revue | Décision validée |
| --- | --- |
| D01 | Bêta sans mode classé ni classements publics. Les six formats, quinze pouvoirs, contributions et Tribunal restent requis. |
| D02 | Carrière KT Quiz et maîtrises par thème dès la bêta. Aucun nouveau niveau global KTGA unique n’a été demandé. La granularité est définie par D13. |
| D03 | Aucune mise d’entrée ; récompenses de classement configurables par l’administration, avec les portefeuilles communs. |
| D04 | Score : 90 % exactitude et jusqu’à 10 % rapidité par défaut, arrondi à chaque étape ; multiplicateur le plus élevé seulement, puis bonus/pénalités ; total minimal zéro par défaut. Les paramètres restent configurables selon le cahier des charges. |
| D05 | Remise en ordre : proportion d’éléments à leur position exacte. Réponses multiples : `(bonnes sélectionnées − mauvaises sélectionnées) / nombre de bonnes réponses`, limité à `[0, 1]`. |
| D06 | Silence empêche de jouer une carte à la question suivante. |
| D07 | Transfert de l’hôte uniquement à sa déconnexion. Aucun transfert automatique pour lenteur de validation d’un hôte encore connecté. |
| D08 | Si tous les joueurs sont déconnectés : places réservées pendant dix minutes, puis annulation sans récompenses si personne ne revient. Délai configurable par l’administration. |
| D09 | Un joueur déconnecté au résultat conserve ses récompenses s’il n’a pas abandonné volontairement. |
| D10 | Purification protège préventivement contre tous les effets négatifs des attaques de la question, y compris un Silence qui aurait visé la question suivante. |
| D11 | Contre-attaque pénalise chaque attaquant distinct, sans annuler son attaque initiale. |
| D12 | Une carte est consommée dès sa confirmation. Après acceptation serveur, la carte et sa cible ne sont plus modifiables. La confirmation doit rester distincte de la sélection exploratoire. |
| D13 | Maîtrises thématiques par catégorie principale uniquement. Un thème mélangé crédite la catégorie réelle de chaque question ; pas de maîtrise distincte par sous-catégorie. |
| D14 | Pour une question de reconnaissance visuelle, l’auteur choisit QCM ou réponse libre. La validation suit le mode de réponse retenu. |
| D15 | Les administrateurs KTGA ont automatiquement tous les droits Quiz. Les autres utilisateurs reçoivent des rôles Quiz distincts, sans droits d’édition globaux KTGA. |
| D16 | Égalité finale après départage au temps : victoire partagée. Les victoires de manche sont également partagées si l’égalité subsiste après le temps. |
| D17 | Sabotage : −30 % du temps normal, puis Temps supplémentaire : +5 s ; minimum 5 s, plafond temps normal +5 s. Valeurs administrables. Rapidité des arrivants tardifs mesurée depuis le départ collectif. |
| D18 | À chaque début de manche : huit cartes proposées, quatre à choisir, choix aléatoire après 25 s ; valeurs administrables. Arrivée pendant une question : quatre cartes aléatoires disponibles à la préparation suivante. |
| D19 | Publication : format et valeur en points obligatoires, en plus des autres champs requis ; 100 points préremplis, valeur modifiable par question. |
| D20 | Quatre familles : Attaque, Défense, Amélioration et Risque. Réussite complète pour Concentration, Quitte ou double, Tout ou rien et prolongation de Série gagnante ; une réponse partielle fait échouer les deux risques. |
| D21 | Vote des thèmes : un vote par joueur connecté, majorité relative des suffrages exprimés, tirage aléatoire en cas d’égalité ou sans vote ; délai initial 20 s, administrable. |
| D22 | Bouclier bloque toutes les attaques du même type que la première attaque confirmée contre son porteur. Les autres types restent actifs. Les effets identiques ne se cumulent pas. |
| D23 | Série gagnante dure jusqu’à la première réponse partielle, fausse ou absente ; bonus croissant par réussite complète. Rattrapage utilise la dernière place au début de la question, égalités incluses. |
| D24 | Duel et Chasseur de prime : exactitude sur la question courante, puis temps. Égalité complète : aucun bonus. Bonus généré, sans retrait de points à la cible. |
| D25 | Valeurs initiales administrables : Brouillage 3 s ; Malédiction −50 % de B sur erreur/absence, aucune pénalité sur réponse partielle ; Contre-attaque −25 ; Série +10 par réussite ; Rattrapage +10 % du retard sur le premier, plafonné à B, uniquement si dernier et réponse complète ; Concentration +20 % de B ; Duel +50 ; Chasseur de prime +75. |
| D26 | Durées initiales administrables : 20 s en QCM, vrai/faux, visuel et réponses multiples ; 30 s en réponse libre et remise en ordre ; préparation 8 s ; correction automatique 6 s. Validation manuelle sans limite avec hôte connecté. |
| D27 | Partie initiale : 20 questions, quatre manches. Reste réparti dans les premières manches ; manche raccourcie si son thème manque de questions ; manche vide ignorée ; lancement refusé sans question compatible. |
| D28 | Questions doublées : aucune, une aléatoire par manche, dernière de chaque manche, ou une sur N. Finale : dernière manche, multiplicateur initial 1 et autorisation des pouvoirs configurable. |
| D29 | Expulsion par l’hôte avant lancement uniquement. Transfert de l’hôte à son départ ou sa déconnexion. Si tous sauf un abandonnent volontairement : arrêt avec victoire du dernier éligible. Annulation administrative possible sans récompenses. |
| D30 | Absence de réponse : durée maximale collective de la question pour le départage au temps. Question annulée ou remplacée : ni points ni temps. |

La validation manuelle peut donc rester en attente tant qu’un hôte connecté n’agit pas. Ce comportement est la conséquence de D07 ; une intervention administrative demeure nécessaire dans ce cas. D08 concerne exclusivement une absence de connexion de tous les joueurs.

## 3. Ce que KTGA permet réellement de réutiliser

| Domaine | Code vérifié | Réutilisation et adaptation |
| --- | --- | --- |
| Interface et navigation | `client/src/App.jsx`, `navigation/routes.js`, `CasinoHeader`, `Dialog`, composants de profil/cosmétiques | Conserver l’enveloppe, les pages et comptes communs ; ajouter le sélecteur et les routes Quiz sans casser les liens Casino existants. |
| Mascottes et audio | `features/mascots/catalog.js`, `Mascot.jsx`, `InterfaceSounds.jsx`, `utils/audio-settings.js` | Réutiliser Milo, la réduction des animations, le mixeur et les ressources communes ; ajouter les sons et animations propres au quiz. |
| Connexion, amis et invitations | `server/src/index.js`, `account-domain.js`, `friend-presence.js` | Même identité et sessions ; adapter les destinations d’invitation et de présence au nouvel univers. |
| Exécution des parties | `game-gateway.js`, `game-workers.js`, `game-room-kernel.js`, `game-ipc-transport.js` | Réutiliser la propriété unique d’un salon, les versions, la sérialisation des commandes et les principes de reprise. Le noyau Casino et le processus enfant sont actuellement spécialisés : l’intégration Quiz exige un adaptateur ou une extraction de contrats communs. |
| Salons | `room-commands.js`, `room-lifecycle.js` | Garder les briques d’accès et de présence ; créer les règles Quiz de capacité, d’arrivée tardive, de réservation, de départ et de retour au salon. |
| Matchmaking | `ranked-runtime.js`, fonctions de regroupement de `ranked.js` | Le mécanisme élaboré vérifié est lié au classé et à ses règles. Le matchmaking classique filtré Quiz demande un service adapté ; il n’existe pas comme fonctionnalité générique prête à brancher. |
| XP, titres et succès | `game-progression.js`, `achievement-rules.js`, `finishRoomIfNeeded` dans `index.js` | Réutiliser les calculs, récompenses et protections existants. Distinguer le registre des activités de progression du catalogue Casino. Les maîtrises thématiques sont nouvelles. |
| Économie | `addTokens` dans `index.js`, `room-economy.js`, services Koins | Conserver les portefeuilles. Le règlement Casino distribue principalement des mises : il ne convient pas tel quel aux récompenses Quiz sans mise de D03. |
| Médias et édition | `media-library.js`, composants d’administration existants | La médiathèque gère les images et les uploads contrôlés. Les créateurs Quiz devront disposer d’autorisations spécifiques sans obtenir les droits d’édition globaux KTGA. Les formats audio de questions restent pour la suite. |
| Tribunal et sanctions | `tribunal.js`, routes de signalement dans `index.js`, `features/accounts/softban.js` | Réutiliser les dossiers et sanctions globales ; ajouter les motifs, preuves de validation et restrictions Quiz nécessaires. |
| ELO futur | `ranked-elo.js`, `calculateElo` | Le calcul possède déjà un mode classement multijoueur, avec une validation de 2 à 100 participants. Seize joueurs ne justifient pas de réécrire la formule. L’intégration et les paramètres sont reportés avec le classé. |

## 4. Écarts à traiter explicitement

1. **Réponses simultanées.** `createGameWorkers` possède actuellement une limite par défaut de huit commandes en cours/en attente par salon. Ce n’est pas une capacité mesurée. Une rafale de seize joueurs peut dépasser ce garde-fou ; recopier le chemin actuel sans adaptation provoquerait des rejets. Prévoir regroupement des modifications successives, accusés de réception et limite adaptée au Quiz, puis tester.
2. **Temps et files d’attente.** Horodater à l’entrée serveur, conserver question/phase/séquence et ne pas utiliser l’heure du client. Une réponse arrivée avant l’échéance ne doit pas être traitée comme tardive uniquement parce qu’elle attendait dans une file.
3. **Arrivées en partie.** Le `join` Casino transforme actuellement un nouveau joueur en spectateur si une partie est en cours. KT Quiz exige au contraire une participation classique avec le temps restant.
4. **Démarrage sans bots.** Le démarrage Casino peut compléter automatiquement les places minimales par des bots et traiter le lancement du chef comme sa confirmation. Quiz demande au moins deux personnes, aucun bot et les statuts Prêt définis par son propre contrat.
5. **Cycle de vie.** Le code actuel possède notamment une expiration d’inactivité d’une heure et un traitement des salons d’attente vides après un délai. Ce ne sont pas les règles Quiz : suppression d’un salon réellement vide, places réservées, et D08.
6. **Confidentialité.** Réponses adverses, solutions et cibles privées ne doivent pas entrer dans un état collectif diffusé avant la phase autorisée. Séparer les projections joueur, spectateur et administration, y compris à la reconnexion.
7. **Récompenses entre bases.** Une transaction du fichier Quiz et une écriture du portefeuille KTGA ne constituent pas une transaction distribuée atomique. Il faut une file transactionnelle de récompenses avec identifiants uniques et un reçu côté KTGA, afin de reprendre après une panne sans double crédit.
8. **XP sans abandon.** Les gains liés aux réponses, manches et pouvoirs doivent rester provisoires jusqu’au résultat éligible. Sinon, respecter « aucune XP après abandon » imposerait des retraits rétroactifs et compliquerait les maîtrises et succès.
9. **Contenu modifiable.** Une partie doit conserver la version des questions et règles qu’elle a sélectionnées. Modifier une question publiée ne doit pas réécrire une question déjà jouée ni une partie en cours.
10. **Permissions et exploitation.** Les rôles Quiz, restrictions d’émotes, exports de données personnelles, sauvegardes, restauration, maintenance et rétention devront connaître la base dédiée. Les droits actuels `admin`/`editor` ne suffisent pas à eux seuls à exprimer les rôles Quiz indépendants.

## 5. Architecture proposée — composants à créer

Le diagramme suivant est une proposition ; les composants Quiz n’existent pas dans la révision auditée.

```mermaid
flowchart LR
  subgraph existing["KTGA existant — conservé"]
    Shell["Enveloppe React / comptes / navigation"]
    Auth["Authentification / sessions / amis"]
    Rewards["Services XP / succès / portefeuilles / reçus"]
    Common["Médias / boutique / Tribunal"]
    MainDB[("Stockage KTGA existant")]
    Auth --> MainDB
    Rewards --> MainDB
  end
  subgraph proposed["KT Quiz proposé — à développer"]
    UI["Accueil / salon / arène / contributions / admin"]
    Gateway["API et gateway Quiz / droits / vues privées"]
    Engine["Machine d'état / formats / pouvoirs / score"]
    QuizDB[("Base SQLite Quiz dédiée")]
    Delivery["File transactionnelle de récompenses"]
    UI <-->|"HTTP + Socket.IO"| Gateway
    Gateway <-->|"Commandes versionnées / IPC si processus séparé"| Engine
    Gateway <--> QuizDB
    QuizDB --> Delivery
  end
  Shell --> UI
  Gateway --> Auth
  Gateway --> Common
  Delivery -->|"Clé unique partie / compte / récompense"| Rewards
  Rewards -->|"Reçu / confirmation"| Delivery
```

- Routes Quiz séparées, avec les pages communes conservées. Les URL Casino et les liens de tables existants doivent rester valides ; l’écran d’univers ne doit pas bloquer un lien d’invitation direct.
- Stockage Quiz pour contenu, versions, permissions spécifiques, préréglages, salons, parties, réponses, inventaires, stats et maîtrises thématiques. Références aux identifiants des comptes KTGA, sans duplication des comptes ou portefeuilles.
- Registre de formats : rendu de la réponse, validation de la saisie, exactitude et projection autorisée. Six implémentations bêta ; extensions prévues pour les neuf formats suivants.
- Registre de pouvoirs : compatibilité, cible, durée, ordre, consommation et visibilité. Aucun pouvoir ne modifie directement un portefeuille ou l’XP permanente.
- Réutilisation de la chaîne propriétaire/version/validation, en isolant le noyau Quiz du noyau Casino. Les paramètres et processus spécialisés du Casino restent inchangés par défaut.
- La sélection du transport des réponses et sa cadence doivent être confirmées sur un prototype à seize clients. Le socle HTTP/Socket.IO est déjà présent ; ni Redis ni un changement de base ne sont nécessaires par principe pour commencer.
- Journaux détaillés de sept jours, historique synthétique et reçus durables séparés. Les durées des historiques et dossiers de modération restent à valider.

## 6. Découpage et estimation de charge

Ordre de grandeur pour la bêta validée, exprimé en jours d’ingénierie, développement et validation compris. Il ne s’agit pas d’un délai de livraison garanti. Les fourchettes restent sensibles aux arbitrages et au niveau de finition demandé. La rédaction et la vérification des questions, les illustrations finales et les délais de décision sont exclus.

| Lot | Travail principal | Charge indicative |
| --- | --- | ---: |
| Socle et intégration | Univers, routes, permissions, base dédiée, contrats communs, invitations et migrations | 7–11 j |
| Moteur et six formats | Machine d’état, manches, thèmes, tirage, réponses, chronomètres, validation et reconnexion | 10–16 j |
| Bibliothèque et contributions | Taxonomie, édition, médias, versions, publication, exports et signalements | 9–14 j |
| Quinze pouvoirs | Inventaire, ciblage, consommation, interactions, confidentialité et tests | 9–14 j |
| Interfaces et expérience | Dix écrans, états complémentaires, adaptation KTGA, animations, audio et mobile | 8–12 j |
| Progression et exploitation | Carrière, maîtrises thématiques, récompenses, succès, boutique et Tribunal | 8–12 j |
| Recette transversale | Parties complètes, erreurs, pannes, sécurité, non-régression Casino et publication | 6–10 j |
| Total indicatif | Environ 60–90 jours d’ingénierie | 57–89 j |

Le socle se construit en premier. Les travaux de bibliothèque et les premiers écrans peuvent avancer pendant le moteur, mais les pouvoirs dépendent de règles de score et de phases figées. Il faut valider les arbitrages concernés avant chaque lot, et non inventer les règles en cours d’implémentation.

## 7. Arbitrages encore ouverts

Les décisions D01–D30 sont acquises. Les points ci-dessous demeurent des décisions ou des propositions à faire valider, et ne bloquent pas tous le lot de socle.

| Avant le lot | À préciser |
| --- | --- |
| Progression / contenu | Courbe, seuils et gains d’action. Les catégories principales et thèmes mélangés sont déjà réglés par D13. |
| Moteur / formats | Arrondi des pénalités fractionnaires. Égalités et chronomètres : D16/D17/D26 ; absences et remplacement : D30. Le mode de réponse visuel est réglé par D14. |
| Moteur / chronomètres | Préchargement et remplacement d’un média qui échoue. Combinaison des pouvoirs et arrivée tardive : D17 ; durées : D26. |
| Moteur / manches | Paramètres détaillés de finale et formats réservés. Méthodes de questions doublées : D28 ; répartition/réserve : D27 ; vote : D21. |
| Pouvoirs | Compatibilités par format, gestion de deux duels réciproques, portée d’une série entre manches et annulation/abandon pendant un défi. Familles, interactions et valeurs principales : D20–D25. |
| Inventaire | Fréquence complémentaire éventuelle et réserve si moins de pouvoirs que les cartes proposées sont activés. Choix initial/arrivée : D18 ; consommation : D12. |
| Contenu / permissions | Profondeur de taxonomie, contenu des packs, répartition des droits entre rôles Quiz, transitions et notifications des contributeurs. L’accès des administrateurs KTGA est réglé par D15. |
| Modération / incidents | Fermeture d’un salon en cours de partie par son chef, seuils de signalements et conservation des preuves/historiques. Expulsion, transferts et dernier joueur éligible : D29. |
| Interface | Lisibilité de seize places sur petit écran et clavier ouvert, modèle graphique des pouvoirs et cosmétiques, visibilité du panneau de communication commun pendant l’arène. |

Les valeurs illustratives des maquettes et du catalogue ne sont toujours pas des réglages approuvés. Les valeurs techniques proposées devront être regroupées dans une configuration administrable, avec un instantané par partie.

## 8. Validation prévue pour la réalisation

- Tests unitaires du score et des départages, des six formats et de chaque pouvoir ; tests des interactions et de D06/D10/D11/D12.
- Tests à deux et seize clients : réponses et modifications simultanées, dates limites, confirmation unique des cartes, arrivée tardive et reconnexion.
- Tests de droits et de confidentialité : aucune réponse adverse, solution, cible ou donnée de modération divulguée avant autorisation.
- Tests de panne après chaque étape d’une récompense : aucun double crédit, reprise des envois et visibilité des récompenses en attente.
- Tests de contenu : question versionnée, réserve insuffisante, média indisponible, contribution, publication et désactivation sans réécrire une partie en cours.
- Recette PC, plein écran, mobile et tactile ; nouveaux blocs vérifiés avec un bloqueur courant, conformément à `AGENTS.md` ; réduction des animations et audio.
- Non-régression des quinze jeux KT Game, des comptes, du portefeuille, des règles d’XP existantes, du Tribunal et de l’administration.

Aucune capacité maximale ni performance en production n’est déduite de cette lecture. Les limites de requêtes et la cadence des réponses devront être éprouvées, particulièrement avec seize joueurs par salon. Aucun test de charge n’a été exécuté pendant cette évaluation.
