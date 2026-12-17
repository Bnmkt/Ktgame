# KT Quiz 1.1 — suivi d'implémentation

## Contraintes et audit

Le moteur existant reste la référence : `match.js` orchestre les salons, `question-session.js` les réponses, `powers.js` les effets et `scoring.js` les scores. `runtime.js` publie des projections privées/publiques sur `/quiz`, avec tickets d'authentification existants. `store.js` conserve la base SQLite Quiz indépendante, les versions des questions et les reçus de récompenses. L'identité, la boutique, les médias, les traductions et les préférences de présentation seront étendus dans leurs modules existants.

L'historique ancien est stocké dans les salons et purgé après sept jours. Il ne contient pas les premières réponses ni tous les effets des pouvoirs. Ces données ne peuvent pas être inventées. La revanche actuelle ouvre un autre salon. La série liée au pouvoir Série gagnante doit rester distincte de la nouvelle série statistique.

## Ordre et état

1. Audit et contrats : établi.
2. Persistance et événements : socle intégré ; migrations, purge, reprise et anonymisation testées.
3. Registre de score et statistiques en direct : intégré ; parcours navigateur Ghostery validé sur trois tailles d’écran.
4. Revanche, lancement, durée et progression : intégrés ; tests serveur à 2 et 16 joueurs et parcours navigateur Ghostery validés.
5. Zoom, pause, abandon et réactions : intégrés ; 106 tests Quiz réussis ; interactions, localisation et éditeur validés avec Ghostery sur trois tailles d’écran.
6. Anti-répétition : 112 tests Quiz réussis ; stock, revanche et parcours Studio validés avec Ghostery.
7. Historique : index, pagination, filtres et bilans intégrés ; 117 tests et parcours historique/statistiques validés avec Ghostery.
8. Statistiques globales et comparaison : parcours huit onglets, graphiques et confidentialité validés ; compléments des records et de rivalité en vérification.
9. Distinctions et collection : à réaliser.
10. Administration et confidentialité : à réaliser.
11. Présentation et traductions : à réaliser.
12. Validation complète et livraison : à réaliser.

## Données

La migration additive `history-v1` conserve les tables et le marqueur de version historiques. Les archives finalisées sont distinctes des salons temporaires. Les événements utilisent des clés déterministes et une séquence par salon, enregistrés dans la transaction du salon. Les réponses textuelles sont regroupées par séquences de saisie ; aucune liste de frappes n'est conservée. Les choix discrets conservent au maximum 32 changements. Les données détaillées ne sont jamais exposées directement par le flux temps réel.

## Publication

Aucun déploiement en production autorisé pour cette mission. Les contrôles et les nouvelles données de test utilisent des bases isolées. Les résultats des tests seront consignés après leur exécution, sans présumer leur réussite.

Validation intermédiaire : 95 tests Quiz passés et compilation de production réussie. La mission complète reste en cours ; aucun déploiement.

## Confort du salon (phase 4)

La revanche remet le même salon en attente avec son code, son propriétaire et sa configuration. Le bilan immuable reste accessible aux participants via `GET /api/quiz/rooms/:code/previous`. Les actions `replay`, `return-lobby` et `cancel-start` utilisent le canal de commandes existant. Les identifiants de partie et de session de salon protègent des anciennes commandes. Les récompenses conservent leurs reçus par partie et joueur.

Les règles `autoStart` (désactivé par défaut), `autoStartSeconds` (3 à 15, défaut 5) et `hostValidationEstimateMs` (défaut 30 secondes) étendent la configuration existante. Le décompte est annulé lorsque les conditions changent et le stock est revérifié au lancement. Les estimations prennent en compte les formats, les pouvoirs, les validations et la mise en scène ; elles restent indicatives pour les décisions humaines.

Validation intermédiaire : 102 tests Quiz réussis, dont trois parties successives à 2 puis 16 joueurs, archivage indépendant, récompenses uniques, annulations du décompte et retrait des questions du catalogue. Aucun déploiement.

## Interactions (phase 5)

Les pauses sont enregistrées dans le salon. Une demande pendant une question attend la fin de sa correction ; la reprise décale uniquement la transition suivante et utilise un décompte serveur de trois secondes. Les limites administratives sont copiées au lancement, indépendamment des réglages proposés par un joueur. Les paramètres sont `pausesEnabled`, `pauseMaxMs`, `pauseLimit`, `pauseRoomTypes` et `pauseHostDisconnect` (`transfer` ou `resume`). La durée active exclut la pause et son décompte de reprise.

Le zoom utilise la médiathèque et le dialogue partagé, avec molette, déplacement, pincement tactile, réinitialisation et fermeture au changement de question. La confirmation d’abandon distingue les questions actives du bilan en cours de validation, dont les règles de récompense existantes sont conservées. L’autorisation de spectateur est vérifiée par le serveur.

Les 16 réactions initiales utilisent les mascottes existantes, avec une illustration et un son associables dans Administration → Réactions. Les conditions reprennent celles des avatars ; un article déjà possédé peut également servir de condition. Les favoris, le masquage individuel et les préférences sonores étendent les préférences existantes du plateau. Les envois sont contrôlés, idempotents dans la fenêtre de reçus du salon et limités par un délai serveur. Le message `quiz-reaction` ne contient ni historique, ni réponse, ni pouvoir. Les réactions sont désactivées pendant la préparation, la reconnaissance et la réponse à une question.

Routes ajoutées : `GET/POST /api/quiz/rooms/:code/reactions`, `GET /api/quiz/rooms/:code/participation`, `GET/PUT /api/quiz/admin/reactions`. L’administration utilise la permission existante `settings:manage`. Le catalogue est conservé dans `quiz_meta`, sans nouvelle monnaie ni table parallèle d’inventaire. Les réactions temporaires ne sont pas ajoutées à l’historique statistique.

## Protection contre les répétitions (phase 6)

Le mode `repetitionMode` propose `off`, `light`, `normal` (défaut) et `strict`. Tous excluent les doublons d’identifiant stable dans une partie. Le mode normal pondère les rencontres enregistrées et la mémoire du salon ; le mode strict exclut les rencontres des 30 derniers jours et les questions déjà jouées dans le salon. Une réserve insuffisante bloque le lancement. Les catégories, formats et difficultés choisis restent inchangés.

`GET /api/quiz/rooms/:code/stock` fournit uniquement des comptes aux participants du salon en attente. La projection de sélection et les rencontres groupées évitent de charger les solutions pour calculer ces comptes. Les anciennes rencontres non enregistrées ne sont pas inventées. Validation : 112 tests, sélection de 50 000 questions, trois revanches sans répétition avant épuisement, confidentialité du stock, affichage Ghostery sur trois tailles d’écran.

## Historique (phase 7, vérification en cours)

La migration additive `history-search-v1` indexe les résumés par joueur et les catégories, formats et difficultés des questions réellement jouées. Les résumés sont écrits dans la transaction d’archivage, sans nouvelle distribution de récompenses. Les archives existantes sont indexées une seule fois.

Routes authentifiées : `GET /api/quiz/history` (page, limit, from, to, outcome, visibility, ambience, category, format, difficulty, participant), `GET /api/quiz/history/filters`, `GET /api/quiz/history/:id`. Chaque bilan est réservé aux participants de la partie. Les listes ne contiennent ni réponses ni solutions. Le profil dispose d’un onglet Historique ; les bilans et le bilan précédent partagent leur interface, avec statistiques, comparaison, manches, correction et filtres de réponses. La suppression de compte anonymise également les archives et retire les index personnels.

## Statistiques globales (phase 8, validation en cours)

La migration `statistics-v1` crée des faits agrégés par partie/joueur et des regroupements quotidiens distincts pour les données publiques et personnelles. Les réponses et solutions restent dans les archives existantes. L’indexation se fait dans la transaction de clôture ; la reconstruction ne distribue aucune récompense. Les consultations combinent les agrégats quotidiens et, pour un visiteur, uniquement ses parties privées communes. Un cache borné de 30 secondes est invalidé lors des mises à jour ; les permissions restent contrôlées avant sa lecture.

La confidentialité est conservée dans le profil Quiz existant : publique, amis uniquement ou privée. Routes : `GET/PATCH /api/quiz/statistics/privacy`, `GET /api/quiz/statistics/:id`, `GET /api/quiz/statistics/:id/compare/:other`. Les périodes proposées sont 7/30/90/365 jours, depuis toujours et dates personnalisées. La page `/quiz/stats/:playerId` réutilise le header et le thème actuels. Les liens depuis une fiche de partie ouvrent un onglet pour préserver la partie en cours.

Les médianes combinent les fréquences exactes des temps mesurés. Les catégories et sous-catégories restent distinctes sans doubler le total des questions. La comparaison normalise les positions selon la taille de la table et présente séparément les confrontations communes. Les effets des pouvoirs sont décrits à partir des événements enregistrés, sans ajouter les points potentiellement évités au score. Les graphiques disposent de tableaux et de points accessibles au clavier.

Validation intermédiaire : 121 tests Quiz réussis ; parcours navigateur global en préparation. La phase 8 reste en cours, notamment les compléments des records, des indicateurs de rivalité et les intégrations ultérieures des distinctions. Aucun déploiement.

Complément de validation phase 8 : compilation et parcours navigateur réussis avec Ghostery sur trois tailles d’écran (huit onglets, graphiques au clavier, comparaison, filtres et confidentialité persistante). Les records par catégorie/format et les séries de victoires contre un adversaire sont ajoutés. Le rival est défini par au moins trois confrontations, puis fréquence et équilibre des résultats. Les pertes liées aux pouvoirs excluent désormais le montant restauré par le plancher de score, attribué aux dernières pénalités dans l’ordre du registre ; les calculs des scores et les montants du registre restent inchangés. La migration `statistics-metrics-v2` reconstruit ces métriques par lots bornés sans redistribution de récompenses.

## Distinctions et collection (phase 9, en cours de validation)

Le catalogue initial contient 49 distinctions déterministes. Les conditions sont des conjonctions de métriques autorisées avec les opérateurs eq/gte/lte/gt/lt, un classement facultatif min/max, des seuils de participation et une politique d’égalité explicite. Aucun code n’est exécuté depuis une condition. Les valeurs inconnues empêchent l’attribution concernée. Les distinctions moqueuses excluent les questions ayant connu une interruption réseau et respectent le choix du joueur. Les scores et l’équilibrage ne changent pas.

La migration additive `distinctions-v1` crée les obtentions, les reçus de clôture et une file de récompenses. L’attribution est atomique avec la clôture existante. Les anciennes archives ne sont pas récompensées rétroactivement. Toutes les distinctions obtenues sont conservées ; le bilan en affiche jusqu’à trois par joueur, en évitant les groupes redondants. Le podium reprend la distinction principale. La collection filtre rareté, catégorie, obtentions et fréquence ; trois distinctions peuvent être mises en avant. Les conditions secrètes sont masquées avant obtention.

Les récompenses optionnelles référencent des articles existants de la boutique Quiz. Aucun visuel inexistant ni monnaie supplémentaire n’est créé. La distribution réutilise `quizCosmetics.owned` dans la transaction du compte KTGA ; la possession de l’article et la file persistante empêchent les doubles distributions après redémarrage. Les illustrations propres aux distinctions restent associables via la médiathèque ; en attendant, un emblème natif du thème est affiché.

Routes : `GET /api/quiz/statistics/:id/distinctions`, `PATCH /api/quiz/distinctions/preferences`, `GET/PUT /api/quiz/admin/distinctions`, `POST /api/quiz/admin/distinctions/test`. La collection respecte la confidentialité statistique et les parties privées accessibles. Les bilans associés restent réservés aux participants. Le test administratif ne distribue rien ; il exige `distinctions:manage` et `statistics:manage`. La gestion du catalogue utilise `distinctions:manage` (administrateurs existants). La suppression du compte et l’export personnel couvrent les nouvelles données.

Validation ciblée : 6 tests réussis, comprenant catalogue complet, conditions interdites, égalités à 16 joueurs, données anciennes, déconnexions, scores inchangés, confidentialité, deux parties, reprise des récompenses après redémarrage, idempotence et suppression. Validation complète et navigateur en cours. Aucun déploiement.

## Administration (phase 10, validation en cours)

L’éditeur des distinctions gère les créations, duplications, archives, états, rangs, seuils, égalités, priorité, groupes redondants, traductions, illustrations et récompenses. Les conditions acceptent seulement les métriques du catalogue et les opérateurs autorisés. La prévisualisation est immédiate ; le test historique utilise le catalogue enregistré et ne distribue rien. La préférence personnelle s’affiche immédiatement pendant l’enregistrement et revient à son état précédent en cas d’erreur.

La migration `statistics-maintenance-v1` conserve les reconstructions et leurs journées en attente. Chaque requête traite au maximum 25 archives ou journées. Le checkpoint versionné survit aux redémarrages et rend les répétitions de requêtes inoffensives. La reconstruction relit les versions archivées, remet à jour les index de consultation et les agrégats, sans modifier les archives, le moteur de score ou les distributions. Quitter la page arrête les nouveaux lots ; reprendre continue au checkpoint conservé.

Routes administratives : `GET /api/quiz/admin/statistics` (curseur/limite), `GET /api/quiz/admin/statistics/matches/:id`, `POST /api/quiz/admin/statistics/rebuild`, `POST /api/quiz/admin/statistics/rebuild/:id` (version). Le diagnostic vérifie les faits statistiques, index de participants, index historiques et registres de score ; il présente les files de gains et d’articles ainsi que les opérations administratives existantes. Un diagnostic ne répare pas une archive illisible ou un score incohérent : il les signale. Les anciennes données absentes ne sont pas inventées.

Permissions déléguables : rôle `analyst` (`statistics:manage`, lecture du contenu) et rôle `distinctions` (`distinctions:manage`, lecture du contenu et médiathèque). Leur cumul permet de tester les distinctions sur des archives privées ; le rôle d’éditeur seul ne permet pas de lire ces archives. Les administrateurs existants conservent leurs droits. Les paramètres de confort restent dans Paramètres, complétés par la conservation des événements détaillés.

Validation ciblée : reconstruction de 60 archives publiques/privées, corruption volontaire des agrégats de recette, reprise après réouverture SQLite, répétition du même lot, confidentialité, suppression de compte, conservation des archives et absence de distribution supplémentaire. Huit tests distinctions/maintenance réussis. Parcours navigateur de la collection, de l’éditeur et du diagnostic en cours. Aucun déploiement.
