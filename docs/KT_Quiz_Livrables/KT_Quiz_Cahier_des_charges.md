# KT Quiz — Cahier des charges
**Beta 0.1.0 · 04 décembre 2026**
Document unique de référence. 12 phases, 277 réponses. Identique sur le fond au PDF ; maquettes en pièces jointes dans `maquettes/`.

## Lecture du cahier des charges

Référence fonctionnelle unique pour KT Quiz Beta 0.1.0, établie à partir des 277 réponses des douze phases de conception.

### Statuts des exigences

**V · Validé :** choix exprimé par le porteur du projet. **P · Proposition :** recommandation technique ou exemple non contraignant. **A · À arbitrer :** contradiction, ambiguïté ou choix fonctionnel non résolu. **C · Codex :** valeur ou implémentation technique à proposer après lecture du dépôt. Les valeurs illustratives ne sont pas des paramètres approuvés.

### Périmètre et priorité

Les choix de la phase 12 définissent la bêta publique. Les phases 1 à 11 décrivent le produit cible et restent applicables lorsque compatibles. Les fonctionnalités non explicitement exigées au lancement sont identifiées comme cible ultérieure ou périmètre à confirmer, sans les supprimer du projet.

### Mandat de développement

Codex dispose de liberté technique, mais ne peut pas modifier les fonctionnalités validées ni décider seul d’un arbitrage fonctionnel. Il peut proposer les valeurs numériques encore ouvertes après analyse de KTGA. Il doit préserver les fonctionnalités de KT Game, réutiliser les composants communs, éviter la duplication et peut refactoriser les services partagés si nécessaire.

### Limites de la présente version

Le dépôt de KTGA n’a pas été inspecté pour cette rédaction. Aucun framework, schéma SQL existant, service de temps réel, capacité réelle ou apparence exacte du site n’est supposé. Les maquettes sont des wireframes détaillés, pas des captures ni des assets de production. Les références aux phases permettent de retrouver les décisions.

> Les points à arbitrer restent explicitement indéfinis conformément à la phase 12. Les exemples numériques et pistes de résolution ne valent pas validation.

## Sommaire

Un document unique organisé par domaines fonctionnels, avec les spécifications individuelles et les maquettes intégrées.

| Section | Domaine | Pages |
| --- | --- | --- |
| 01 | Produit | 4 à 5 |
| 02 | Multijoueur | 6 à 7 |
| 03 | Parties | 8 à 9 |
| 04 | Scores | 10 à 11 |
| 05 | Pouvoirs | 12 à 16 |
| 06 | Épreuves | 17 à 21 |
| 07 | Progression | 22 |
| 08 | Contenu | 23 |
| 09 | Administration | 24 à 25 |
| 10 | Technique | 26 à 28 |
| 11 | Interfaces | 29 |
| 11 | Maquettes | 30 à 39 |
| 12 | Livraison | 40 à 41 |
| 13 | Décisions | 42 à 44 |

> Les numéros de page correspondent à l’édition PDF. Les titres restent identiques dans la version Markdown destinée à Codex.

## Périmètre de la bêta

V · Première publication : KT Quiz Beta 0.1.0, bêta publique, version minimale avec les fonctionnalités essentielles.

| Domaine | Bêta 0.1.0 | Produit cible / suite |
| --- | --- | --- |
| Épreuves | QCM, vrai ou faux, réponse libre, remise en ordre, reconnaissance visuelle, réponses multiples. | 9 autres formats documentés dans le catalogue. |
| Stratégie | Les 15 pouvoirs, inventaire et configuration. | Nouveaux pouvoirs et catégories. |
| Multijoueur | Salons publics et privés, matchmaking, invitations, amis, spectateurs, reconnexion. | Modes communautaires, Discord Activity. |
| Progression | Succès, titres, maîtrises, XP et récompenses selon les règles définies. | Mode classé et classements permanents : cible, non exigés explicitement au lancement. |
| Exploitation | Administration complète, Tribunal, contribution et bibliothèque officielle. | Événements temporaires et enrichissement du contenu. |
| Interface | PC prioritaire, mobile fonctionnel, personnalisation visuelle, sélecteur d’univers. | Finition mobile et nouveaux contenus. |

### V · Contenu initial

Création manuelle par l’administration, questions préparées hors de KTGA puis saisies manuellement, contributions communautaires avant lancement. Aucun quota fixe : qualité et couverture des formats. Pas de génération IA intégrée.

### A · Frontières de livraison

Le mode classé et les classements/statistiques publics n’ont pas été cochés comme indispensables. Ils restent spécifiés ; ne pas les rendre bloquants pour la bêta sans validation. Les données nécessaires aux scores, succès, maîtrises et récompenses restent requises. La présence de la finale et des questions doublées n’est pas remise en cause.

## Identité et intégration KTGA

V · KT Quiz est un module du projet existant, au même niveau que KT Game (univers Casino), accessible via un écran de sélection et un sélecteur permanent.

| Commun à KTGA | Spécifique à KT Quiz |
| --- | --- |
| Comptes, authentification, sessions, profils, amis, invitations. | Moteur de quiz, manches, questions, cartes de pouvoir, configurations. |
| Communication en temps réel, salons, matchmaking, permissions et médias réutilisés. | Base de données indépendante, administration indépendante accessible depuis KTGA et rôles propres au quiz. |
| Progression, économie, boutique, Tribunal, calendrier des saisons. | Statistiques propres, maîtrises, contenu et configuration classée. |
| Pages communes accessibles depuis les deux univers ; Jetons et Koins entièrement communs. | Articles de boutique KT Quiz intégrés à la boutique actuelle. |

### V · Identité visuelle

Conserver intégralement le design actuel de KTGA, intégrer le contenu sans créer une application visuellement indépendante. Mascotte : Milo la tortue, selon la dernière précision du porteur. Réutiliser l’asset existant correspondant ; identité et chemin de fichier à confirmer dans le dépôt, sans inventer une autre mascotte.

### V · Expérience de jeu

Culture générale, connaissance, compétition, humour et stratégie ; chacun pour soi, réponses simultanées, 2 à 16 joueurs, PC, smartphone et tablette. Les mécaniques stratégiques sont configurables. Modèle économique général non arrêté en phase 1 ; cosmétiques et boutique spécifiés en phase 12, sans avantage en partie.

### V · Personnalisation

Fond de partie, effets de victoire, animations de réponse, thème clair/sombre. Articles éventuellement commercialisés : effets de victoire, avatars, cadres de profil et émotes. Apparences des cartes disponibles comme récompenses de succès, sans décision de commercialisation.

## Salons, accès et matchmaking

V · Les services de salons et de matchmaking existants servent de socle. Le quiz conserve ses propres règles et paramètres.

### Création et accès

Visibilité publique, privée par code ou lien, réservée aux amis, ou sur invitation uniquement. Invitations par lien et système d’amis. Maximum de places choisi par le créateur dans la plage 2 à 16. Le chef lance lorsque tous les joueurs sont prêts. Configurations manuelles, préréglages officiels et configurations personnelles sauvegardées.

### Chef du salon

Peut modifier les paramètres, expulser, transférer son rôle et fermer le salon. Départ du chef : transfert automatique au joueur suivant selon l’ordre d’arrivée. Les règles d’une partie démarrée sont figées. A : droits d’expulsion/fermeture du chef pendant une partie et conséquences sur les scores à préciser.

### Matchmaking

Recherche rapide sans filtre ou critères de durée, thèmes, difficulté, activation des mécaniques stratégiques, niveau et langue. Français seul au lancement ; conserver le critère de langue sans inventer d’autres langues. Aucun bot. A : méthode d’assouplissement des filtres, capacité exacte et traitement de l’attente non définis.

### Spectateurs et communication

Spectateurs sans interaction, affichage direct sans informations privées ni solutions avant correction. Communication par émotes/réactions uniquement, désactivable, bulles au-dessus des avatars et limitation de fréquence. Pas de chat ni messages privés spécifiques au quiz.

### Fin et cycle de vie

Après la partie, retour au salon avec modification des règles et relance. Salon vide : suppression immédiate. A : définir si un joueur déconnecté dont la place est réservée compte encore comme occupant, et le comportement si tous les joueurs se déconnectent.

## Connexion et participation

V · Les règles diffèrent entre une partie classique et le mode classé cible.

| Situation | Comportement validé |
| --- | --- |
| Arrivée en classique | Score initial zéro, inventaire initial standard, participation à la question actuelle avec le temps restant si celle-ci est ouverte. Pas de compensation. |
| Arrivée en classé | Pas de nouveau participant après lancement ; reconnexion seulement. |
| Déconnexion temporaire | Place conservée jusqu’à la fin de la partie. Chronomètre continue, dernière réponse reçue validée. Reconnexion avec conservation du score et état de jeu. |
| Abandon volontaire | Score conservé avec statut Abandon ; exclusion des places gagnantes ; aucune XP. |
| Sessions multiples | Réutiliser le fonctionnement actuel de KTGA. |
| Redémarrage serveur | Réutiliser la persistance et le comportement actuel des autres jeux KTGA. |

### P · Resynchronisation

Au retour, transmettre l’état autorisé de la partie, le numéro de phase, le temps serveur, le score, l’inventaire et la dernière réponse enregistrée. Ne jamais renvoyer les solutions non révélées. Les actions d’un ancien écran doivent être rejetées.

### A · Cas non résolus

Éligibilité aux récompenses d’un joueur déconnecté jusqu’au résultat, seuil d’inactivité du chef, accès aux cartes pour une arrivée pendant une question, place réservée versus suppression du salon vide, calcul du bonus de rapidité d’un arrivant en cours de question. Aucun de ces points n’est tranché ici.

## Structure des parties et des manches

V · La longueur repose sur le nombre total de questions, réparties entre un nombre de manches configurable, avec limites techniques à proposer par Codex.

### Configuration avant lancement

Définir le total de questions, le nombre de manches, les formats activés individuellement, la possibilité de les mélanger, les difficultés autorisées (Facile, Moyen, Difficile), les thèmes autorisés et la condition de victoire. Finale facultative ; formats éventuellement réservés à la finale. Le thème initial est choisi par le créateur.

### Choix des thèmes suivants

Règle configurable : aléatoire, premier, dernier ou vote. Premier/dernier utilisent uniquement le classement de la manche précédente (points de la manche), avec départage au temps de réponse cumulé. Le joueur désigné choisit parmi tous les thèmes autorisés. Répétitions permises ; thème mélangé pouvant inclure plusieurs thèmes. Si le joueur ne répond pas ou se déconnecte, tirage aléatoire après expiration du délai.

### Tirage des questions

Tirage entièrement aléatoire parmi les questions publiées compatibles avec le thème, les difficultés et formats autorisés. Aucune répétition dans une partie. Réserve insuffisante : réduire automatiquement le nombre de questions. Les catégories générales, sous catégories, thèmes mélangés et temporaires sont prévus.

### Transitions et finale

Résumé des statistiques, temps de préparation entre manches, introduction animée du thème. La finale, si activée, n’a pas de différence de score par défaut ; multiplicateur et pouvoirs configurables. Questions à points doublés : plusieurs méthodes configurables ; liste exacte des méthodes à confirmer.

### A · Répartition et vote

Algorithme de répartition si le total n’est pas divisible, gestion d’une manche sans question après réduction, seuil de vote du thème, égalités résiduelles et durée de sélection non définis. P : présenter le nombre réellement jouable au chef et refuser un démarrage sans question compatible.

## Cycle d’une question

V · Les réponses restent modifiables sans restriction jusqu’à leur verrouillage ; le jeu ne termine pas une question parce que tous ont répondu.

| Phase | Contrat fonctionnel |
| --- | --- |
| Préparation | Afficher thème, sous catégorie, difficulté et temps disponible. Durée configurable. Choix d’une carte au maximum par joueur ; pas d’indice facultatif. |
| Résolution | Défenses, puis attaques, puis améliorations et risques. Carte devenue inutilisable consommée. |
| Média | Lecture initiale audio synchronisée, réécoute possible. Chronomètre après la lecture initiale. |
| Réponse | Début collectif, révélation privée des attaques, transmission des modifications à intervalles courts. Verrouillage individuel ; durée maximale commune. |
| Expiration | Dernière réponse reçue sélectionnée ou saisie validée automatiquement. Aucune solution avant verrouillage de tous. |
| Validation | Automatique ou humaine selon format et mode. L’hôte valide progressivement joueur par joueur sur l’écran de question. |
| Correction | Même interface : bonne réponse, explication, réponse de chaque joueur, temps et points ; évolution du classement. |
| Suite | Question suivante, transition de manche ou podium. |

### C · Chronomètres

Durées propres à chaque format. Le serveur fixe début, fin individuelle et limite collective. Sabotage réduit le temps et Temps supplémentaire l’augmente, dans cette limite. Le bonus de rapidité se fonde sur la durée normale, pas la durée modifiée.

### A · Préchargement

Le préchargement de toute la partie a été sélectionné, mais les thèmes futurs ne sont pas connus. P : charger les questions/médias connus et précharger les candidats ou la manche dès sélection, sans exposer de solutions ; stratégie exacte à arbitrer. Média non chargé : remplacer la question pour tous, sans répétition.

## Score, exactitude et rapidité

V · Valeur maximale propre à chaque question, rapidité 10 % par défaut, difficulté sans influence par défaut. A : la phase 6 Q2 ne sélectionne que l’exactitude, alors que Q3/Q4 et les pouvoirs prévoient d’autres effets.

### Paramètres validés

Bonus proportionnel au temps restant ; temps de la dernière modification effective ; mauvaise réponse et absence = 0 par défaut ; total minimal 0 par défaut. Le créateur peut modifier importance de rapidité, influence de difficulté, pénalités d’erreur, scores négatifs, condition de victoire et multiplicateur de finale. Arrondir après chaque étape du calcul.

### P · Formule de référence à valider

Soit B la valeur de la question, a l’exactitude entre 0 et 1, r le poids de rapidité (0,10), T la durée normale, t le temps retenu. Exactitude E = arrondi(B × (1 − r) × a). Rapidité R = arrondi(B × r × a × max(0, min(1, 1 − t/T))). Score de base S = E + R. Appliquer le coefficient de difficulté si activé, puis le plus grand multiplicateur applicable, puis bonus/pénalités. Chaque étape est arrondie. Appliquer le plancher au total selon la configuration. Ordre précis des bonus et arrondi des demi-unités à arbitrer.

| Exemple illustratif (B = 100, T = 20 s) | Points |
| --- | --- |
| Bonne réponse à 4 s : E = 90, R = 8 | 98 |
| Bonne réponse à 20 s : E = 90, R = 0 | 90 |
| Réussite partielle 50 % à 10 s : E = 45, R = 3 (arrondi au supérieur à 0,5) | 48 |
| Erreur ou absence, sans pouvoir ni pénalité | 0 |
| Bonne réponse à 4 s, question doublée et Quitte ou double réussi : max(2, 2) × 98 | 196 |

### V · Effets et limites

Série gagnante seule apporte un bonus de série ; erreur ou absence réinitialise. Duels et Chasseur de prime : bonus fixe généré par le jeu. Échec de Quitte ou double/Tout ou rien : perte de B. Multiplicateurs non cumulés, seul le plus élevé s’applique. A : interaction entre pénalité de base, Malédiction et score plancher par manche.

## Classements et validation des réponses

V · Deux conditions de victoire, choix du créateur : Score maximal (total de points) ou Domination (nombre de manches remportées).

### Classements

Classement de manche : somme des points obtenus pendant cette manche. Score personnel et classement général visibles en permanence, évolution après chaque question. Égalité finale : temps de réponse cumulé. Questions manquées : temps maximal de la question. A : égalité après ce départage, égalité pour une manche remportée, traitement des questions remplacées et score de manche si plancher global atteint.

### Validation classique

Réponse libre et estimation numérique : validation de l’hôte, seulement après verrouillage serveur de toutes les réponses. Référence officielle affichée ; validation progressive joueur par joueur sur l’écran, progression visible aux autres. Aucune procédure de contestation ; signalement de validation abusive possible via Tribunal. Déconnexion ou inactivité de l’hôte : transfert au nouveau chef.

### Validation classée (cible)

Toutes les questions publiées utilisables ; validation automatique si possible, collective sinon. Majorité simple des votes exprimés ; égalité ou votes insuffisants : règle automatique de secours. Duel à deux : validation automatique. Pas de limite de temps de validation humaine. A : anonymat, exclusion de l’auteur du vote, quorum, abstention, déclencheur d’inactivité, règle de secours sans équivalence automatique fiable.

### Points partiels et estimations

Réponses multiples : points pour bonnes sélections et retrait pour mauvaises. Associations et remise en ordre : points partiels par élément correct. Estimations : bonus exact et méthode propre à la question, validée par l’hôte en classique. A : formule de proximité non exacte, répartition précise des points partiels, valeur du bonus exact. P : normaliser l’exactitude dans [0,1] pour éviter un score négatif hors pénalité explicite.

### Historique de correction

V : aucune révision des anciennes parties lorsqu’une question est reconnue incorrecte. Les signalements restent possibles depuis les résultats. Les scores et réponses déjà verrouillés ne sont pas modifiables par le client.

## Moteur stratégique commun

V · Les 15 pouvoirs sont requis dès la bêta ; 4 cartes par défaut, inventaire configurable, consommables à usage unique et sans exemplaires identiques.

### Distribution et consommation

Choix parmi plusieurs cartes proposées au début de la partie, suppression des cartes inutilisées en fin de manche, nouvelle sélection au début de chaque manche. Taille et fréquence de distribution configurables. Une carte au maximum par question, uniquement pendant la préparation. Pas de boutique en partie. Nouveau joueur : inventaire initial standard. A : nombre de choix proposés, fréquence additionnelle et durée de sélection.

### Ciblage et confidentialité

Carte offensive : adversaire librement choisi en cliquant son emplacement. Seule la cible voit l’attaque et son auteur, au début du chronomètre ; les animations privées respectent cette règle. Plusieurs attaques possibles sur une même cible ; effets identiques ne se cumulent pas. Duels imposés à la cible. Défenses préventives uniquement.

### Résolution et configuration

Ordre validé : défenses, attaques, améliorations et risques. Carte devenue inutilisable consommée. Les multiplicateurs ne se cumulent pas. Rattrapage et utilisation en finale configurables. Administration : activation de chaque carte, valeurs numériques, nom, description, illustration, formats compatibles. Changements pour nouvelles parties seulement.

### A · Familles et activation

Phase 5 sélectionne attaque, défense et risque, mais retient quatre améliorations personnelles. Phase 12 confirme les 15 cartes ; classification finale à arbitrer. Activation globale stratégique requise (phase 1), paramètres de salon explicitement retenus : taille et fréquence de distribution ; activation individuelle par le chef non validée (administration oui).

### C · Contrat technique

Pour chaque carte : identifiant stable, famille, effet, paramètres, durée, cible, formats compatibles, conditions, visibilité, ordre de résolution et résultat. Codex propose les valeurs après lecture du dépôt. A : priorité entre cartes d’une même famille, attaques identiques de sources différentes et conflits de ciblage.

## Catalogue des pouvoirs · Attaque

Les effets ci-dessous reprennent les cartes retenues et les descriptions de la phase 5. Les valeurs et cas non validés sont explicitement proposés, non imposés.

### P01 Sabotage  ·  Bêta

**Règle :** Réduit le temps de réponse de la cible.

**Valeurs :** C : réduction ; exemple P : 30 %.

**Exemple :** 20 s deviennent 14 s.

**Cas particuliers :** A : minimum autorisé et combinaison avec Temps supplémentaire ; compatible uniquement avec format temporisé.

**Acceptation :** Le serveur verrouille la cible à son échéance et les autres joueurs poursuivent.

### P02 Brouillage  ·  Bêta

**Règle :** Mélange régulièrement les propositions de la cible.

**Valeurs :** C : intervalle ; exemple P : 3 s.

**Exemple :** Une option se déplace mais conserve son identifiant.

**Cas particuliers :** A : formats compatibles ; exception privée à l’ordre identique des choix. P : conserver la sélection par ID, éviter les changements de sens.

**Acceptation :** Le mélange ne change ni la solution ni la dernière réponse effective.

### P03 Silence  ·  Bêta

**Règle :** Empêche la cible d’utiliser un pouvoir pendant une question.

**Valeurs :** C : durée ; exemple P : une question.

**Exemple :** Une carte offensive de la cible peut devenir inutilisable.

**Cas particuliers :** A : les cartes sont choisies en préparation et les défenses résolues avant l’attaque ; préciser si Silence annule une carte déjà sélectionnée non résolue, ou agit à la préparation suivante.

**Acceptation :** Le comportement retenu ne contourne ni la confidentialité ni l’ordre de résolution.

### P04 Malédiction  ·  Bêta

**Règle :** Une mauvaise réponse entraîne une pénalité supplémentaire.

**Valeurs :** C : montant ; exemple P : 50 % de B.

**Exemple :** B = 100 ; erreur, pénalité illustrative de 50.

**Cas particuliers :** A : réponse partielle/absence, cumul avec échec de risque et plancher.

**Acceptation :** Une réponse correcte n’entraîne pas la pénalité prévue pour l’erreur.

## Catalogue des pouvoirs · Défense

Les cartes défensives s’arment durant la préparation, avant que la cible soit informée des attaques.

### P05 Bouclier  ·  Bêta

**Règle :** Annule le prochain pouvoir offensif reçu.

**Valeurs :** C : durée et nombre de charges ; exemple P : une attaque sur cette question.

**Exemple :** Sabotage bloqué, durée normale conservée.

**Cas particuliers :** A : choisir quelle attaque est bloquée si plusieurs attaques arrivent simultanément.

**Acceptation :** Aucun effet bloqué ne doit modifier le score ou le chronomètre.

### P06 Purification  ·  Bêta

**Règle :** Supprime les effets négatifs actifs.

**Valeurs :** C : portée et durée ; exemple P : tous les effets négatifs admissibles.

**Exemple :** Un effet persistant est retiré avant la réponse.

**Cas particuliers :** A : avec défense préventive et effets principalement limités à une question, définir si elle nettoie seulement les effets existants ou s’arme contre les nouveaux.

**Acceptation :** La carte retire exactement les effets prévus sans annuler les bonus personnels.

### P07 Contre attaque  ·  Bêta

**Règle :** Applique une pénalité au joueur qui attaque la cible protégée.

**Valeurs :** C : montant, durée et plafond ; exemple P : 25 points.

**Exemple :** Un joueur attaque une cible protégée et subit la pénalité.

**Cas particuliers :** A : l’attaque initiale est-elle également annulée, une pénalité par attaquant ou une seule, interaction avec Bouclier.

**Acceptation :** Le serveur applique la pénalité au bon auteur, au plus selon la règle retenue.

> Aucun chiffre de cette page n’est un paramètre validé. Les interactions non résolues doivent être approuvées avant la mise en production.

## Catalogue des pouvoirs · Amélioration

Quatre cartes personnelles retenues ; leur rattachement à une quatrième famille reste à arbitrer.

### P08 Temps supplémentaire  ·  Bêta

**Règle :** Accorde du temps supplémentaire dans la durée maximale commune.

**Valeurs :** C : secondes ; exemple P : +5 s.

**Exemple :** Question normale de 20 s, échéance à 25 s si autorisée.

**Cas particuliers :** A : cumul avec Sabotage, durée collective exacte. Bonus de rapidité calculé sur T normal.

**Acceptation :** Réponse reçue avant échéance acceptée, correction seulement après verrouillage de tous.

### P09 Série gagnante  ·  Bêta

**Règle :** Augmente les gains lors de bonnes réponses consécutives.

**Valeurs :** C : bonus, durée, seuil ; exemple P : +10 points par bonne réponse dans la série active.

**Exemple :** Une série de 3 bonnes réponses peut déclencher le bonus selon la règle.

**Cas particuliers :** A : série antérieure ou nouvelle, durée d’activation, condition partielle. Erreur ou absence réinitialise.

**Acceptation :** Sans carte active, aucune série ne génère de bonus automatique.

### P10 Rattrapage  ·  Bêta

**Règle :** Augmente les gains selon le retard sur le premier.

**Valeurs :** C : formule et plafond ; exemple P : bonus de 10 % du retard plafonné à B.

**Exemple :** Retard 300, bonus illustratif 30 si la condition est remplie.

**Cas particuliers :** A : référence au classement général ou de manche, score négatif, égalité en tête et exigence de bonne réponse.

**Acceptation :** Le calcul se fonde sur un état serveur figé, sans créer de boucle de score.

### P11 Concentration  ·  Bêta

**Règle :** Augmente les points si la réponse est entièrement correcte.

**Valeurs :** C : bonus ; exemple P : +20 % de B.

**Exemple :** B = 100, bonne réponse complète : bonus illustratif 20.

**Cas particuliers :** A : bonus fixe ou multiplicateur et interaction avec question doublée.

**Acceptation :** Une réponse partielle ne déclenche pas la récompense de réussite complète.

## Catalogue des pouvoirs · Prise de risque

Les gains et pertes portent sur les points de la partie, jamais sur les Jetons ou Koins (P : séparation recommandée dans les phases précédentes).

### P12 Quitte ou double  ·  Bêta

**Règle :** Double les gains en cas de réussite ; échec : perte de B (V).

**Valeurs :** Effet ×2 issu de la description ; valeur de base propre à la question.

**Exemple :** B = 100, score normal 95 : succès 190 ; échec −100 avant plancher.

**Cas particuliers :** A : réussite partielle, combinaison avec pénalité d’erreur. Multiplicateur maximal seul.

**Acceptation :** Le total respecte le plancher configuré ; pas de double multiplication.

### P13 Duel  ·  Bêta

**Règle :** Défie un adversaire sur la prochaine question ; cible participe automatiquement.

**Valeurs :** V : bonus fixe généré par le jeu ; C : montant. Exemple P : 50 pts.

**Exemple :** Le meilleur résultat du duel obtient le bonus selon la règle retenue.

**Cas particuliers :** A : comparaison d’exactitude, temps ou score ; égalité et bonus de la cible à préciser.

**Acceptation :** Le duel ne requiert pas d’acceptation et n’affecte que les participants concernés.

### P14 Tout ou rien  ·  Bêta

**Règle :** Triple les gains potentiels ; échec : perte de B (V).

**Valeurs :** Effet ×3 issu de la description ; pénalité B validée.

**Exemple :** B = 100, score normal 90 : succès 270 ; échec −100 avant plancher.

**Cas particuliers :** A : réussite partielle et cumul avec pénalité classique.

**Acceptation :** Question doublée + succès ×3 donne ×3, pas ×6.

### P15 Chasseur de prime  ·  Bêta

**Règle :** Désigne un adversaire et obtient un bonus en le dépassant sur la question.

**Valeurs :** V : bonus fixe généré par le jeu ; C : montant. Exemple P : 75 pts.

**Exemple :** Le joueur surpasse la cible et reçoit le bonus.

**Cas particuliers :** A : critère de comparaison et traitement d’une égalité ou d’un abandon.

**Acceptation :** La prime n’est attribuée qu’une fois et ne débite pas le compte KTGA de la cible.

## Catalogue des épreuves · Bêta 1/2

Les six formats bêta sont obligatoires. Les durées ci-dessous sont des exemples issus de la conception, pas des valeurs adoptées.

### Q01 QCM classique  ·  Bêta

**Règle :** Sélection d’une seule proposition ; nombre de propositions propre à chaque question, même ordre pour tous.

**Valeurs :** C : durée ; exemple P : 20 s. B propre à la question.

**Exemple :** Capitale du Canada : Toronto, Ottawa, Montréal, Vancouver.

**Cas particuliers :** Un seul choix correct ; Brouillage modifie uniquement la présentation de la cible. Aucune sélection = erreur.

**Acceptation :** Le serveur valide la dernière sélection reçue, jamais la position visuelle seule.

### Q02 Vrai ou faux  ·  Bêta

**Règle :** Deux propositions, Vrai et Faux, une seule correcte.

**Valeurs :** C : durée ; exemple P : 10 s.

**Exemple :** Une pieuvre possède trois cœurs : Vrai.

**Cas particuliers :** Énoncé sans ambiguïté ; Brouillage compatible uniquement si autorisé par administration.

**Acceptation :** La dernière sélection est verrouillée à l’échéance ; correction et explication visibles.

### Q03 Réponse libre  ·  Bêta

**Règle :** Saisie textuelle modifiable ; validation de l’hôte en classique après verrouillage.

**Valeurs :** C : durée et limites de saisie ; exemple P : 25 s.

**Exemple :** Symbole Fe : fer.

**Cas particuliers :** A : normalisation et variantes automatiques pour le classé, traitement du texte offensant, réponse partielle.

**Acceptation :** Aucune solution avant verrouillage ; validation progressive ; score produit par le serveur.

### P · Structure de contenu

QCM : options avec identifiants et correctOptionId. Vrai/faux : booléen. Réponse libre : référence officielle, règle de validation et éventuelles variantes. Les noms techniques sont indicatifs.

## Catalogue des épreuves · Bêta 2/2

V · Les points partiels sont requis pour les formats à éléments multiples. Le calcul exact reste à arbitrer.

### Q04 Remise en ordre  ·  Bêta

**Règle :** Ordonner une liste d’éléments, par exemple chronologiquement ; points partiels par élément correct.

**Valeurs :** C : durée ; exemple P : 40 s.

**Exemple :** Lune (1969), Web (1989), iPhone (2007).

**Cas particuliers :** A : position exacte ou relations d’ordre ; gérer éléments manquants et égalités. P : contrôles tactiles alternatifs au glisser.

**Acceptation :** La permutation est valide ; les éléments correctement placés obtiennent la part prévue.

### Q05 Reconnaissance visuelle  ·  Bêta

**Règle :** Identifier un objet, lieu, personnage ou logo à partir d’un média original KTGA.

**Valeurs :** C : durée ; exemple P : 20 s.

**Exemple :** Identifier une illustration originale d’un monument.

**Cas particuliers :** A : mode de saisie (QCM ou libre), validation associée ; image non chargée remplacée pour tous.

**Acceptation :** Média accessible, aucune solution dans son nom ou métadonnées, réponse validée selon le mode retenu.

### Q06 Réponses multiples  ·  Bêta

**Règle :** Sélectionner plusieurs propositions ; points pour bonnes sélections et retrait pour mauvaises.

**Valeurs :** C : durée ; exemple P : 30 s.

**Exemple :** Mammifères : dauphin et chauve-souris ; requin et crocodile incorrects.

**Cas particuliers :** A : poids des bonnes/mauvaises sélections. P : a = max(0, (bonnes cochées − mauvaises cochées) / total de bonnes), plafonné à 1.

**Acceptation :** Tout cocher ne doit pas garantir un score parfait ; aucune sélection donne zéro.

### P · Structure de contenu

Remise en ordre : éléments et ordre attendu. Visuel : mediaId et règle de réponse. Multiple : options et ensemble d’identifiants corrects ; règle de points partiels.

## Catalogue des épreuves · Cible 1/3

Les neuf formats suivants sont conservés dans le produit cible, hors périmètre obligatoire de la bêta.

### Q07 Estimation numérique  ·  Suite

**Règle :** Saisir une valeur ; méthode propre à la question, validation par l’hôte en classique, bonus exact.

**Valeurs :** C : durée, bonus et plages ; exemple P : 25 s.

**Exemple :** Distance moyenne Terre-Lune : 384 400 km.

**Cas particuliers :** A : précision, unité, tolérance, classement ou score de proximité.

**Acceptation :** Valeur et unité traitées par la règle, bonus exact attribué uniquement à l’estimation exacte.

### Q08 Blind test  ·  Suite

**Règle :** Identifier un son original KTGA ; lecture initiale synchronisée, réécoute possible, chronomètre après lecture.

**Valeurs :** C : durée ; exemple P : 30 s.

**Exemple :** Identifier un instrument à partir d’un enregistrement original.

**Cas particuliers :** A : nombre de réécoutes, mode de réponse ; aucun extrait tiers non autorisé.

**Acceptation :** Tous les joueurs disposent du même point de départ ; échec média entraîne remplacement collectif.

### Q09 Association  ·  Suite

**Règle :** Associer les éléments de deux ensembles ; points partiels par association correcte.

**Valeurs :** C : durée ; exemple P : 40 s.

**Exemple :** Belgique/Bruxelles, France/Paris, Italie/Rome.

**Cas particuliers :** A : relations multiples, pénalité et associations incomplètes ; P : identifiants stables.

**Acceptation :** Chaque association correcte contribue au score selon la règle, sans double comptage.

### P · Structure de contenu

Estimation : cible, unité, stratégie et bonus. Blind test : mediaId, durée initiale, règle de réponse. Association : ensembles et couples attendus.

## Catalogue des épreuves · Cible 2/3

Les épreuves visuelles et logiques utilisent les mêmes contrats serveur que les autres formats.

### Q10 Localisation  ·  Suite

**Règle :** Placer un point sur une carte ou image originale.

**Valeurs :** C : durée et précision ; exemple P : 30 s.

**Exemple :** Placer Bruxelles sur une carte de Belgique.

**Cas particuliers :** A : distance géographique ou pixel, seuils et score ; P : coordonnées normalisées indépendantes de la résolution.

**Acceptation :** Un clic tactile et un clic PC équivalents donnent le même résultat.

### Q11 Révélation progressive  ·  Suite

**Règle :** Image pixelisée qui devient progressivement nette.

**Valeurs :** C : durée et calendrier ; exemple P : 30 s.

**Exemple :** Reconnaître un objet au fur et à mesure de sa révélation.

**Cas particuliers :** A : mode de saisie, cadence, influence sur les points au-delà du bonus de rapidité ; P : ne pas transmettre l’image nette prématurément.

**Acceptation :** La révélation suit la même phase pour tous et ne divulgue pas la solution dans les données client.

### Q12 Logique et énigmes  ·  Suite

**Règle :** Résoudre un problème logique ou une énigme.

**Valeurs :** C : durée ; exemple P : 45 s.

**Exemple :** Suite 2, 4, 8, 16, ? Réponse : 32, règle de doublement explicitée.

**Cas particuliers :** A : QCM ou libre, gestion de plusieurs solutions plausibles.

**Acceptation :** La solution et l’explication correspondent à l’énoncé ; validation adaptée au mode choisi.

### P · Structure de contenu

Localisation : mediaId, cible et règle de distance. Révélation : étapes et média. Logique : énoncé, solution/règle, éventuelles options.

## Catalogue des épreuves · Cible 3/3

Aucun extrait vidéo n’a été retenu dans la liste des 15 formats.

### Q13 Intrus  ·  Suite

**Règle :** Identifier l’élément qui ne correspond pas au critère commun.

**Valeurs :** C : durée ; exemple P : 20 s.

**Exemple :** Mercure, Vénus, Soleil, Mars : Soleil n’est pas une planète.

**Cas particuliers :** A : nombre d’éléments ; éviter plusieurs critères également valables.

**Acceptation :** La réponse et l’explication justifient un intrus unique.

### Q14 Liste contre la montre  ·  Suite

**Règle :** Citer un maximum d’éléments valides dans le temps imparti.

**Valeurs :** C : durée et barème ; exemple P : 60 s.

**Exemple :** Citer des pays européens.

**Cas particuliers :** A : référentiel exhaustif, doublons, variantes, suppression/modification avant verrouillage et validation humaine.

**Acceptation :** Un même élément n’est pas compté deux fois ; seules les réponses enregistrées avant échéance comptent.

### Q15 Mémoire visuelle  ·  Suite

**Règle :** Observer une scène avant de répondre à une question sur son contenu.

**Valeurs :** C : durée d’observation et réponse ; exemple P : 45 s au total.

**Exemple :** Mémoriser une grille de formes puis indiquer leur position.

**Cas particuliers :** A : séparation des durées, mode de réponse, absence de réaffichage durant la réponse.

**Acceptation :** Le média est masqué pendant la réponse selon le scénario ; temps identique pour tous hors pouvoirs.

### P · Structure de contenu

Intrus : éléments et identifiant attendu. Liste : référentiel de réponses et règles de déduplication. Mémoire : média, séquence d’observation et question associée.

## Progression, profils et classements

V · Réutiliser les systèmes de progression, d’économie, de succès et de saisons de KTGA. Aucun avantage en partie lié à un niveau ou à une récompense.

### Expérience et maîtrises

Actions XP : terminer et remporter une partie, gagner une manche, répondre correctement, répondre rapidement et correctement, réussir un effet stratégique. Même fonctionnement que les autres jeux KTGA ; gains identiques pour les salons personnalisés ; aucune XP en cas d’abandon. Récompenses de fin : XP de participation/victoire, Jetons selon classement, progression des succès. Pas de restriction supplémentaire pour salons privés. C : montants, seuil de rapidité, courbe de maîtrise après analyse du projet.

### A · Maîtrises

Niveau global KTGA seul sélectionné en phase 7 Q1 ; nouvelle courbe de maîtrise du quiz en Q2 ; XP par bonne réponse dans la catégorie si maîtrises thématiques activées ; titres liés aux deux maîtrises ; maîtrises exigées en bêta. Périmètre exact des maîtrises générales/thématiques et coexistence avec le niveau global à confirmer.

### Statistiques

Parties jouées, victoires, manches remportées, taux de victoire, taux de réussite, meilleure série. Détail : performances par catégorie et format, historique des adversaires. Profil public : niveau et maîtrise, catégories favorites, titres obtenus, rang compétitif. Les statistiques publiques sont consultables en partie. Historique visible : date, durée, classement final, liste des participants.

### Succès et titres

Progression générale, connaissances, rapidité, catégorie, format, victoires/classements et échecs humoristiques. Récompenses : XP, titres, badges, avatars, émotes, apparences de cartes et effets de victoire. Titres : paliers de maîtrise générale et thématique, succès, classements compétitifs. Pas de missions régulières.

### Classements et mode classé (cible)

Victoires, maîtrise, catégorie et ELO ; périodes quotidienne et saisons compétitives. Réutiliser le système classé de KTGA, configuration officielle unique et calendrier des saisons existant. C : adaptation de la formule ELO au nombre de joueurs après analyse du système existant. A : critères de classement par catégorie, définition du rang quotidien, périmètre bêta hors exigences explicites.

## Bibliothèque officielle et contributions

V · Création manuelle et contributions de joueurs uniquement. Pas de génération intégrée ni d’import JSON/CSV/Excel retenu ; exports JSON et CSV autorisés.

### Contenu et taxonomie

Catégories et sous catégories entièrement administrables ; thèmes mélangés et temporaires. Packs thématiques. Français uniquement, langue unique du salon ; traductions non applicables. A : appartenance à plusieurs catégories non sélectionnée, profondeur de taxonomie et contenu des packs à définir.

### Données de publication

Champs obligatoires retenus : énoncé, bonne réponse/règle, explication, source de vérification, catégorie, difficulté, auteur, date de vérification. La valeur en points et le format sont nécessaires selon les phases 4/6, même s’ils n’ont pas été sélectionnés dans la liste de champs obligatoires (A : formaliser le contrôle). Sous catégorie facultative selon la liste. Éviter les questions dont la réponse évolue dans le temps.

### Workflow et permissions

Administrateurs, rôle de créateur de contenu, joueurs via formulaire. Publication par créateurs de contenu autorisés. File dédiée de validation des contributions. États : Brouillon, En attente de validation, Publiée, Refusée, Signalée, Désactivée. Modification directe des questions publiées ; avertissement de doublons potentiels et détection d’énoncés identiques. A : droit de publication des administrateurs sans rôle spécifique, transitions exactes et notification des contributeurs.

### Médias et qualité

Bibliothèque de médias réutilisables, uniquement créations originales KTGA. Attribution du contributeur durant la correction, badges et titres de contributeur. Difficulté initiale manuelle, ajustement automatique proposé et validé par administration. Statistiques par question : apparitions, taux correct/partiel, temps moyen, signalements.

### Signalements et accès

Mauvaise réponse officielle, énoncé incorrect/ambigu, contenu inapproprié. Signalement depuis les résultats finaux. Désactivation automatique au seuil configurable. Toutes questions publiées éligibles au classé selon compatibilité des règles. Pas de création de questions privées depuis un salon.

## Administration de KT Quiz

V · Administration indépendante accessible depuis KTGA et rôles propres au quiz, réutilisant le système de permissions existant.

| Section proposée | Fonctions à couvrir |
| --- | --- |
| Tableau de bord | Parties jouées, joueurs actifs, formats populaires, signalements, temps moyen de matchmaking, répartition des rangs. |
| Bibliothèque | Questions, catégories/sous catégories, médias, packs, recherche/filtres avancés, exports JSON/CSV, publication/désactivation groupées. |
| Contributions | File de validation dédiée, publication par créateurs autorisés. |
| Pouvoirs | Activation, effets numériques, noms/descriptions, illustrations, compatibilité formats. |
| Configuration | Préréglages officiels, distribution des cartes, configuration officielle du classé. Changements pour nouvelles parties. |
| Supervision | Liste des salons actifs, joueurs connectés, observation en direct, recherche par joueur ou ID de salon. Fermeture de salon uniquement comme intervention directe. |
| Modération | Lien Tribunal, sanctions, annulation administrative d’une partie invalide, notification des joueurs. |
| Progression | Réutiliser les outils KTGA pour succès, titres, récompenses et saisons. |

### Maintenance

Désactiver KT Quiz entièrement, le mode classé, les pouvoirs, certains formats ; empêcher de créer de nouveaux salons tout en laissant les parties actives se terminer. A : comportement exact d’une désactivation globale d’urgence sur les parties actives et droits de fermeture.

### A · Journal administratif

Non défini en phases 10 et 11. P : audit distinct pour actions sensibles (publication, permissions, sanctions, économie), sans imposer de durée ni de périmètre non validés.

## Modération et Tribunal

V · Les signalements de joueurs sont intégrés au Tribunal des joueurs de KTGA, et les signalements de questions alimentent la gestion de contenu.

### Signalements de joueurs

Motifs : triche présumée, validation abusive de l’hôte, exploitation de bugs, harcèlement par émotes, comportement perturbateur. Disponibles depuis salon, partie, résultats finaux et profil joueur. Aucune procédure de contestation de validation en partie, mais un signalement peut être déposé.

### Contexte automatique

Identifiant de partie, configuration du salon, question concernée, décisions de validation de l’hôte, historique des événements. P : inclure les identifiants nécessaires au traitement dans le dossier, limiter les données au motif. Ne pas exposer les journaux aux joueurs non autorisés.

### Sanctions et incidents

Avertissement, restriction temporaire des émotes, exclusion temporaire de KT Quiz, sanctions globales via KTGA. Comportement suspect détecté automatiquement : signalement administratif uniquement. Partie invalide : annulation administrative et notification des joueurs concernés. Pas de révision des anciennes parties pour question reconnue incorrecte.

### A · Règles à préciser

Seuil de signalements et méthode de comptage (plaintes distinctes ou non), remise en ligne après contrôle, durée et portée des sanctions, conséquences de l’annulation sur XP/Jetons/ELO et capacité à corriger une distribution échouée. Conservation du dossier Tribunal au-delà des 7 jours de logs à arbitrer selon les règles de KTGA.

### P · Protection contre les abus

Limiter requêtes et signalements répétitifs, contrôler les permissions des modérateurs, journaliser les transactions de récompenses. Ne pas introduire de restrictions supplémentaires aux gains des salons privés ni de sanctions automatiques sans décision.

## Architecture technique

V · Nouveau module dans KTGA, base de données indépendante, services communs réutilisés, déploiement direct au sein du pipeline KTGA.

### Découpage logique proposé

Client : routes d’univers, arène, assistant salon, écrans d’administration et modules d’épreuves. Serveur : orchestrateur de salons, machine d’état de partie, sélection de questions, chronomètres, moteur de validation, résolution des cartes, score, adaptateurs de progression/économie/Tribunal. Couche données dédiée et accès contrôlé aux services partagés.

### Analyse préalable par Codex (C)

Identifier la structure du dépôt, points d’entrée de KT Game, routage, composants graphiques, sessions, protocoles temps réel, stockage de parties, permissions, matchmaking, médias, boutique, XP, ELO et Tribunal. Documenter les contrats existants et choisir une intégration sans duplication. Ne pas supposer l’utilisation d’une technologie particulière.

### Persistance et redémarrage

Réutiliser le fonctionnement des autres jeux. Le dépôt déterminera la stratégie existante de sauvegarde/restauration ou annulation. A : comportement de compensation si l’architecture existante ne couvre pas une partie de quiz. Dimensionnement selon les ressources actuelles ; pas de cible chiffrée imposée.

### P · Machine d’état

SALON → PRÉPARATION_PARTIE → SÉLECTION_CARTES → PRÉPARATION_QUESTION → RÉSOLUTION_POUVOIRS → MÉDIA (si nécessaire) → RÉPONSE → VERROUILLAGE → VALIDATION → CORRECTION → TRANSITION/FIN. Chaque phase possède un identifiant et des transitions serveur ; le retour au salon réinitialise l’état de partie.

### P · Isolation des modules

Un registre de formats et un registre de pouvoirs définissent les interfaces communes ; les modules ne modifient pas directement les scores ou l’économie. Les décisions administratives sont figées dans un instantané de la partie. Les modifications de code partagé doivent être couvertes par des tests de non-régression KT Game.

## Données et contrats de stockage

P · Modèle logique à adapter à la base indépendante et aux contrats existants. Les noms sont indicatifs et ne prescrivent pas un schéma physique.

| Entité | Principales informations |
| --- | --- |
| Question / média | ID, format, texte, règle privée, explication, source, auteur, vérification, catégorie, difficulté, points, état, références médias, métriques. |
| Catégorie / pack | ID, nom, parent, statut, association aux questions, disponibilité. |
| Salon / préréglage | ID, chef, participants, visibilité, capacité, statut prêt, options, invitations, mode. |
| Partie / manche | ID, instantané de configuration, participants, dates, condition de victoire, état, thème, questions sélectionnées, rangs. |
| Réponse / vote | ID partie/question/joueur, valeur, timestamp serveur, verrouillage, exactitude, verdict, voix, score détaillé. |
| Pouvoir / inventaire | ID, famille, effet, paramètres, compatibilité, illustration, cartes détenues/consommées, cible et résultat. |
| Profil quiz / stats | ID compte KTGA, agrégats, catégories/formats, série, adversaires, maîtrise, référence ELO. |
| Contribution / signalement | ID auteur, contenu, état, dossier du Tribunal et contexte autorisé. |
| Récompense / événement | ID partie et compte, type, montant, état, clé d’idempotence, événement et horodatage. |

### P · Cohérence entre bases

Référencer les comptes via l’identifiant KTGA stable. Éviter de dupliquer comptes et portefeuilles. Les services KTGA restent propriétaires des transactions. Conservation des historiques visibles distincte des journaux détaillés de 7 jours. A : durée des historiques, droits d’accès et mécanisme de cohérence entre bases.

## Temps réel et sécurité

V · Limitation des requêtes en complément des validations serveur obligatoires. Journaux techniques détaillés conservés 7 jours.

| Flux logique proposé | Vérifications serveur |
| --- | --- |
| room.join / ready / start | Compte, visibilité, capacité, rôle du chef, tous prêts, configuration valide. |
| theme.choose / vote | Phase, joueur désigné, thème autorisé, délai, un vote selon règle. |
| power.select | Phase préparation, inventaire, une carte, cible éligible, compatibilité. |
| answer.update | Participant autorisé, question ouverte, séquence, délai individuel, contenu valide. |
| validation.submit / vote | Toutes réponses verrouillées, droit de validation, unicité et règles du mode. |
| game.snapshot / result | État versionné, informations filtrées selon rôle, scores calculés par serveur. |
| report / reward | Permission, contexte, limitation des requêtes, transaction unique. |

### P · Garanties indispensables

Serveur autoritaire pour temps, cartes, solutions, score et récompenses. Horodatages serveur ; aucune solution avant verrouillage de tous. Séparer payload public, privé joueur et administration. Prévenir les requêtes obsolètes, doublons, accès à un autre salon et injections via contributions. Préchargement ne divulgue pas les réponses par URL ou métadonnées. Aucune sanction automatique.

### V · Journal technique

Changements de phase, erreurs serveur, déconnexions/reconnexions, réponses et horodatages, votes, pouvoirs, transactions de récompenses. Conservation 7 jours. P : nettoyer automatiquement les journaux expirés, protéger leur accès, conserver les références de transaction nécessaires à l’idempotence séparément.

### A · Fréquences et délais

Intervalle de transmission, compensation de latence, limite de requêtes et politiques de retry à proposer par Codex. P : transmettre les changements de façon rapprochée et envoyer la dernière modification dès que possible ; aucune acceptation hors échéance sans règle validée.

## Interfaces, animations et accessibilité

V · Conserver le design actuel de KTGA. L’arène s’inspire du plateau « 1 contre 100 » : une question sur un grand écran, tous les participants visibles.

### Composition commune

Chaque emplacement joueur affiche avatar KTGA, pseudo, titre équipé et score. Score personnel et classement général accessibles en permanence. Les cartes illustrées affichent nom et description ; sélectionner directement la cible. Les notifications reçues combinent animation avatar, texte, effet autour de la réponse et son spécifique ; visibilité privée des attaques.

### Animation et audio

Animations dynamiques de jeu vidéo, introduction animée du thème, célébration du gagnant. Musique dans les menus, chronomètre sonore, cartes, transition de manche, victoire et défaite. Volume général, musique et effets sonores. Chronomètre par barre de progression, alertes visuelles et sonores en fin de temps. A : canal des épreuves audio et paramètres de réduction des animations non définis.

### Accessibilité et mobile

Symboles en complément des couleurs, compatibilité tactile complète. PC prioritaire, mobile fonctionnel ; orientation recommandée selon le format. A : concilier tous les 16 joueurs visibles simultanément avec lisibilité mobile, et définir options supplémentaires. P : grille compacte adaptative sans scroll des réponses, libellés lisibles, cible tactile et support clavier à évaluer.

### Aide et écrans

Descriptions contextuelles des pouvoirs. Pas d’autre tutoriel sélectionné. Prévoir les dix maquettes demandées aux pages suivantes, ainsi que l’état spectateur, le formulaire de contribution, les notifications d’invitation, la reconnexion, les erreurs, le choix du thème, les votes et la boutique commune.

### P · Lecture des maquettes

Les écrans suivants décrivent l’organisation, les interactions et les états, pas une nouvelle charte graphique. Les couleurs neutres et composants dessinés servent uniquement au wireframe. Codex remplace les éléments par les composants et assets réels du site.

## Maquette 01 · Sélecteur d’univers

V · Écran de sélection au lancement et sélecteur permanent dans la navigation.

![Maquette Maquette 01 · Sélecteur d’univers](maquettes/selector.png)

Wireframe de référence, données fictives.

### Interactions

Cliquer KT Game conserve l’accès à l’univers Casino. Cliquer KT Quiz ouvre l’accueil du quiz. Le profil, les portefeuilles, les amis et la boutique restent communs ; changer d’univers ne nécessite pas de reconnexion.

### États et contrôle

Afficher l’indisponibilité d’un univers en maintenance. P : confirmation si quitter l’écran abandonnerait une partie active ; préserver le comportement de navigation KTGA. Le sélecteur permanent doit rester accessible sans masquer les commandes critiques.

## Maquette 02 · Accueil de KT Quiz

V · Point d’entrée dans l’univers Quiz, avec Milo la tortue et les composants KTGA.

![Maquette Maquette 02 · Accueil de KT Quiz](maquettes/home.png)

Wireframe de référence, données fictives.

### Interactions

Créer un salon, parcourir les salons, lancer une recherche rapide ou filtrée, rejoindre par code/lien, consulter les succès et maîtrises, accéder aux contributions et à la boutique commune. Le classé et les classements sont affichés lorsqu’ils sont disponibles.

### États et contrôle

État sans salon, recherche en cours, invitation reçue, mode classé désactivé, maintenance. P : afficher la disponibilité des fonctionnalités sans les rendre cliquables si non activées ; les pages communes restent accessibles.

## Maquette 03 · Assistant de création

V · Assistant en plusieurs étapes, avec préréglages officiels et configurations personnelles.

![Maquette Maquette 03 · Assistant de création](maquettes/wizard.png)

Wireframe de référence, données fictives.

### Étapes proposées

1. Visibilité et capacité. 2. Nombre total de questions, manches, thèmes et difficulté. 3. Formats, finale et durée de préparation. 4. Stratégie, inventaire et distribution. 5. Score, condition de victoire, résumé et création. Les champs sont configurables uniquement selon les choix validés.

### États et contrôle

Retour à une étape sans perdre les choix, chargement d’un préréglage, sauvegarde personnelle, erreur de compatibilité et estimation de réserve. P : validation serveur des combinaisons et indication si le nombre de questions devra être réduit. Le classé utilise la configuration officielle unique.

## Maquette 04 · Salon d’attente

V · Le chef lance lorsque tous les joueurs sont prêts. Maximum de places choisi par le créateur.

![Maquette Maquette 04 · Salon d’attente](maquettes/lobby.png)

Wireframe de référence, données fictives.

### Interactions

Afficher les joueurs et places libres, statut Prêt, chef, invitation par lien ou code, règles du salon, gestion du rôle et expulsion. Les participants consultent le profil public des autres ; les spectateurs ne participent pas aux décisions.

### États et contrôle

Bouton Lancer disponible uniquement pour le chef et tous les joueurs prêts, avec au moins deux participants. P : repasser les joueurs à non prêts après un changement substantiel de règles ; décision à confirmer. Les émotes sont limitées et désactivables.

## Maquette 05 · Arène de jeu

V · Grand écran de question et seize emplacements joueurs visibles ; score et classement général permanents.

![Maquette Maquette 05 · Arène de jeu](maquettes/arena.png)

Wireframe de référence, données fictives.

### Interactions

La question s’affiche au centre, avec réponse adaptée au format, barre de temps et métadonnées. Les joueurs sont ordonnés ou annotés selon le classement ; le score personnel est identifiable. Les avatars présentent les réactions. Les réponses se modifient jusqu’à l’échéance.

### États et contrôle

Phase préparation, réponse ouverte, échéance individuelle, attente de correction, déconnexion/reconnexion. P : préserver les positions physiques des joueurs pour faciliter le ciblage, afficher un rang actualisé sans déplacer les avatars. Disposition mobile à arbitrer selon lisibilité.

## Maquette 06 · Sélection des pouvoirs

V · Cartes illustrées, nom, description ; une carte maximum par question pendant la préparation.

![Maquette Maquette 06 · Sélection des pouvoirs](maquettes/powers.png)

Wireframe de référence, données fictives.

### Interactions

Au début de la manche, choix de l’inventaire sans doublon. Pendant la préparation, sélectionner une carte, puis directement l’avatar cible si nécessaire. Les défenses sont préventives. L’attaque n’est révélée à la cible qu’au début du chronomètre.

### États et contrôle

Carte compatible, incompatible, utilisée, cible sélectionnée, absence de choix. Les valeurs illustrées ne sont pas adoptées. P : afficher confirmation et état verrouillé pour éviter une activation accidentelle ; règle de modification de la carte avant clôture à arbitrer.

## Maquette 07 · Correction et validation

V · Conserver l’arène. L’hôte voit la référence officielle et valide progressivement les joueurs après verrouillage.

![Maquette Maquette 07 · Correction et validation](maquettes/correction.png)

Wireframe de référence, données fictives.

### Interactions

Afficher bonne réponse et explication, attribution du contributeur, réponse, temps et points de chaque joueur. En validation manuelle, l’hôte sélectionne un joueur et valide ; les autres voient l’avancement. En classé cible, afficher un état de vote collectif si requis.

### États et contrôle

En attente de validation, réponse acceptée/refusée, progression, calcul des scores et transition. Aucun bouton de contestation. Signaler une question depuis les résultats finaux. Ne pas dévoiler une solution avant la clôture de toutes les réponses.

## Maquette 08 · Résultats et podium

V · Podium animé, classement complet, statistiques personnelles/comparatives, manches, récompenses et liste de questions signalables.

![Maquette Maquette 08 · Résultats et podium](maquettes/results.png)

Wireframe de référence, données fictives.

### Interactions

Afficher condition de victoire et critères de départage, gagnant animé, tous les participants avec statut Abandon si nécessaire, synthèse des manches, XP, Jetons et succès. Accéder aux questions de la partie pour signaler le contenu. Retour au salon avec mêmes joueurs et relance configurable.

### États et contrôle

Récompenses en attente, distribuées ou partie annulée, signalement transmis. P : distinguer un gagnant de Domination du meilleur score brut ; une partie annulée ne doit pas produire un faux podium.

## Maquette 09 · Profil et classements

V · Profil public avec niveau, maîtrise, catégories favorites, titres et rang compétitif.

![Maquette Maquette 09 · Profil et classements](maquettes/profile.png)

Wireframe de référence, données fictives.

### Interactions

Consulter ses statistiques, performances par catégorie et format, succès, titres, historique simplifié et adversaires. Consulter les données publiques d’un adversaire pendant une partie. Classements cible par victoires, maîtrise, catégorie et ELO, quotidien et saison.

### États et contrôle

Nouveau joueur sans statistiques, rang non disponible, saison active ou terminée. Les données privées restent personnelles. A : visibilité précise des taux de réussite par catégorie et distinction entre maîtrise générale et thématique.

## Maquette 10 · Administration

V · Espace indépendant, permissions spécifiques et accès depuis KTGA.

![Maquette Maquette 10 · Administration](maquettes/admin.png)

Wireframe de référence, données fictives.

### Interactions

Navigation entre tableau de bord, bibliothèque, contributions, pouvoirs, paramètres, salons, modération et progression. Bibliothèque : filtres, édition, publication/désactivation groupées et exports JSON/CSV. Supervision : recherche, observation et fermeture du salon si autorisée.

### États et contrôle

Accès refusé, brouillon, en attente, publié, refusé, signalé, désactivé, maintenance. Les changements de règles concernent uniquement les nouvelles parties. P : confirmer les actions sensibles et afficher une erreur par élément lors d’une action groupée.

## Plan de développement et livraison

P · Ordre de réalisation recommandé, sans imposer de publication intermédiaire ni calendrier. La bêta publique reste le premier jalon validé.

| Lot | Livrables / dépendances |
| --- | --- |
| L0 · Audit | Cartographier KTGA, identifier contrats réutilisables, migrations et régressions possibles. Faire valider les arbitrages bloquants. |
| L1 · Socle | Sélecteur, routes, identité, base dédiée, permissions, salons, invitations, matchmaking et état temps réel. |
| L2 · Moteur | Manches, thèmes, tirage, chronomètres, réponse modifiable, score, conditions de victoire, déconnexion/reconnexion. |
| L3 · Contenu | Six formats bêta, bibliothèque, médias, contributions, publication et signalements. |
| L4 · Stratégie | 15 pouvoirs, sélection, compatibilité, priorité, verrouillage, confidentialité et tests d’interactions. |
| L5 · Interfaces | Arène, écrans, animations, sons, personnalisation, PC et mobile, spectateurs. |
| L6 · Exploitation | Administration complète, Tribunal, progression, récompenses, boutique, succès et maîtrises. |
| L7 · Validation | Tests, correction des régressions, intégrité des données, qualité de questions, vérification des critères de publication. |
| Suite | Neuf formats restants, mode classé et classements si reportés, catégories/pouvoirs supplémentaires, événements, quiz communautaires, Discord Activity. |

### V · Mise en production

Intégrer au déploiement actuel de KTGA. Version publique : KT Quiz Beta 0.1.0. C : capacité selon ressources existantes et limites techniques après audit. Ne pas publier des fonctionnalités non validées sous prétexte d’anticiper les évolutions.

## Critères d’acceptation et tests

V · Conditions de publication : aucune faille critique connue, calculs de score validés, reconnexion fonctionnelle, administration opérationnelle, compatibilité PC/mobile et récompenses correctement distribuées.

| ID | Scénario | Résultat attendu |
| --- | --- | --- |
| T01 | Salon privé, 2 à 16 joueurs | Accès selon droits, tous prêts avant départ, transfert du chef selon arrivée. |
| T02 | Partie avec plusieurs manches | Tirage compatible sans doublon ; règle de thème et classement de manche respectés. |
| T03 | 6 formats bêta ; 9 futurs | Chaque format testé isolément dès sa livraison ; modifications et verrouillage corrects. |
| T04 | 15 pouvoirs, interactions | Chaque carte testée, consommation unique, ordre de résolution et confidentialité corrects. |
| T05 | Score et égalités | Tests unitaires sur exactitude, rapidité, arrondis, multiplicateurs, pénalités, deux conditions de victoire. |
| T06 | Déconnexion / arrivée | Place réservée, temps continue, dernière réponse conservée, score restauré. Classé : reconnexion seulement. |
| T07 | Validation humaine | Aucune fuite avant clôture ; transfert de chef ; votes et secours en classé après arbitrage. |
| T08 | Administration / Tribunal | Permissions, publication, désactivation, signalement, fermeture et notification selon règles. |
| T09 | Récompenses | XP/Jetons/succès attribués une seule fois ; abandon sans XP ; portefeuilles communs. |
| T10 | Sécurité / régression | Rejet d’actions hors phase, accès illégitime, modification client des scores ; KT Game inchangé. |
| T11 | PC et mobile | Arène utilisable, contrôles tactiles, couleurs + symboles, audio et orientation recommandée. |

### V · Couverture technique

Tests unitaires scores, tests individuels des 15 pouvoirs et 15 formats (selon livraison), reconnexion, parties complètes simulées et sécurité. P : tests de charge et non-régression automatisés ; les tests de charge n’ont pas été explicitement sélectionnés.

## Registre des arbitrages · Règles

A · Aucun des choix fonctionnels ci-dessous n’est résolu dans ce document. Codex doit les signaler et demander validation avant de figer les règles concernées.

| ID | Point à arbitrer |
| --- | --- |
| A01 | Familles de pouvoirs : trois sélectionnées mais quatre améliorations conservées et 15 cartes requises. |
| A02 | Maîtrises : niveau global seul sélectionné, maîtrise générale avec nouvelle courbe et maîtrises thématiques évoquées ; préciser périmètre. |
| A03 | Préchargement de toute la partie vs sélection dynamique des thèmes ; stratégie exacte et protection des solutions. |
| A04 | Validation humaine sans limite vs hôte inactif : définir signal d’inactivité, transfert et blocage en cas d’absence de votants. |
| A05 | Vote classé : anonymat, vote sur sa propre réponse, quorum, abstention, secours automatique, cas où aucune règle automatique n’existe. |
| A06 | Points partiels, proximité numérique, exactitude seule sélectionnée en Q2 mais rapidité 10 % et effets retenus ailleurs ; ordre des bonus/pénalités, arrondis et égalité résiduelle. |
| A07 | Chronomètre commun : limites, cumul Sabotage/Temps supplémentaire, rapidité d’un arrivant tardif et temps manqué. |
| A08 | Pouvoirs : priorité intra-famille, Silence vs verrouillage des cartes, Purification préventive, Bouclier vs attaques simultanées, Contre attaque, critères duel/prime. |
| A09 | Cartes : fréquence hors début de manche, nombre de choix, changement de sélection et inventaire à l’arrivée tardive. |
| A10 | Répartition du total entre manches, réserve épuisée, manche vide, vote et délai de sélection du thème, égalité persistante. |
| A11 | Événements : liste des méthodes de questions doublées et paramétrage exact de la finale. |
| A12 | Déconnexion : place réservée vs salon vide, récompenses si déconnecté à la fin, expulsion/fermeture par hôte en partie. |

> Les exemples et formules P des catalogues ne constituent pas une résolution de ces arbitrages.

## Registre des arbitrages · Exploitation

A · Points fonctionnels restant à préciser et paramètres techniques à proposer par Codex après analyse du projet.

| ID | Point à arbitrer ou à proposer |
| --- | --- |
| A13 | Publication : valeur et format obligatoires selon moteur mais non sélectionnés en phase 8 ; transitions des états, droits de publication et catégories multiples. |
| A14 | Journal des actions administratives non défini. Durée de conservation des historiques et dossiers du Tribunal au-delà des logs de 7 jours. |
| A15 | Annulation de partie, fermeture en cours, maintenance : conséquences sur récompenses déjà versées et joueurs présents ; seuil et déduplication des signalements. |
| A16 | Mode classé et classements non obligatoires explicitement en bêta ; disponibilité des stats publiques, configuration officielle et adaptation ELO. |
| A17 | Accessibilité supplémentaire, orientation et visibilité des seize participants sur petits écrans ; identité exacte/asset Milo la tortue à vérifier dans le dépôt. |
| A18 | Modèle économique global non fixé ; uniquement boutique commune et cosmétiques éventuels validés, sans avantage de jeu. |
| C01 | Durées de 15 formats, préparation, transitions, choix du thème et sélection des cartes. |
| C02 | Valeurs numériques et durées des 15 pouvoirs, limites techniques, seuil de rattrapage et compatibilité par format. |
| C03 | Montants XP/Jetons, courbes de maîtrise, seuils et conditions de succès, paramètres de difficulté si activée. |
| C04 | Choix d’implémentation, schéma physique, contrats temps réel, stockage, reprise après redémarrage, limites de requêtes et capacité. |
| C05 | Seuil de signalements et valeurs par défaut de préréglages ; configuration officielle du mode classé à proposer sans modifier les règles validées. |

### Règle de clôture

Les arbitrages A restent indéfinis. Les propositions C doivent être documentées après audit du dépôt ; les valeurs d’exemple sont uniquement destinées à illustrer les comportements attendus.

## Traçabilité des douze phases

Les références ci-dessous indiquent les sections qui consolident les 277 réponses. Le cahier des charges reste le document unique de référence.

| Phase | Réponses | Sections de consolidation |
| --- | --- | --- |
| 1 · Concept | 12 | 01, 02, 03, 05 |
| 2 · Salons | 15 | 02, 09, 10 |
| 3 · Manches | 20 | 03, 04, 06 |
| 4 · Formats | 20 | 03, 04, 06, 08, 11 |
| 5 · Pouvoirs | 24 | 05, 04, 10 |
| 6 · Score | 25 | 04, 05, 07 |
| 7 · Progression | 23 | 07, 01, 09 |
| 8 · Contenu | 28 | 08, 06, 09 |
| 9 · Interfaces | 25 | 11, 01 |
| 10 · Administration | 25 | 09, 04, 10 |
| 11 · Architecture | 35 | 10, 02, 03, 05, 04, 12 |
| 12 · Bêta | 25 | 01, 11, 12, 13 |
| Total | 277 | Toutes les phases |

### Consigne finale pour Codex

Prendre connaissance de ce cahier des charges avant toute modification. Auditer KTGA, produire une proposition technique et une liste des points à arbitrer. Implémenter les fonctionnalités validées par lots, sans modifier KT Game ni inventer de règle métier. Les fonctionnalités futures doivent être prévues par des extensions modulaires, pas implémentées à la place du périmètre bêta.
