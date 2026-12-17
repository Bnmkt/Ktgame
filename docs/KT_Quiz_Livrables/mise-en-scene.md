# Mise en scène KT Quiz

Le moteur métier reste autoritaire : HTTP pour les commandes, Socket.IO `/quiz`
pour les projections privées, révisions et reçus idempotents pour les reprises.
Les six formats, validations manuelles, quinze pouvoirs, scores et récompenses
conservent leurs règles. Les séquences utilisent une configuration versionnée
enregistrée au démarrage ; les changements administratifs concernent les prochaines
parties. Les salons sans cette configuration gardent le déroulement historique.

Ordre : salon → ouverture → annonce de manche → distribution si disponible →
préparation des pouvoirs → introduction de question → réponses → verrouillage
et suspense → validation humaine si nécessaire → correction → question suivante
ou bilan de manche → choix du thème → annonce de manche. La cérémonie finale
illustre le classement calculé par le serveur.

Chaque intervalle porte un début et une fin absolus. Le client reconstruit sa
position depuis l'heure serveur, y compris après suspension ou reconnexion.
Ignorer une animation ne raccourcit pas l'intervalle collectif. Aucun délai audio,
chargement d'image ou animation ne bloque une commande devenue disponible.
Les solutions ne sont exposées qu'à la validation/correction officielle.

Le plateau utilise neuf couches indépendantes, une zone principale de 68 % et un
classement de 32 %, des couleurs reliées au thème Quiz et des éléments HTML réels.
L'inventaire reste configurable : quatre places visuelles par défaut, sans
supprimer les cartes supplémentaires. Les préférences sont locales à Quiz.

Recette : toutes les phases, six formats et quinze pouvoirs ; 2/4/8/16 joueurs ;
reconnexion, spectateur, médias absents, réduction des mouvements et son désactivé ;
captures aux tailles 1280×720, 1366×768, 1536×864, 1600×900, 1920×1080,
2560×1440, ultralarge, tablette et mobile. Vérifier avec Ghostery et comparer
la composition à la maquette. La publication reste conditionnée à cette recette.
