# Questions de localisation

Dans Administration Quiz → Bibliothèque → Nouvelle question, choisir « Pointer sur une image » ou « Image à localiser ».

Le premier format utilise une image de réponse. Le second présente une image à reconnaître puis une carte (ou une autre image) sur laquelle placer le repère. Le joueur saisit d’abord le nom du jeu, puis place son repère. Il peut revenir sur les deux réponses jusqu’à la fin du temps. Les deux médias, la zone, le barème et la correction sont conservés dans une seule question, avec son identifiant et ses versions.

Choisir les images dans la médiathèque. Dessiner ensuite un rectangle par deux coins opposés, un cercle par son centre et son bord, ou un polygone de 3 à 64 sommets dans l’ordre. Le polygone se ferme automatiquement ; ses côtés ne peuvent pas se croiser. Les zones sont contenues dans l’image.

La précision vaut 100 % dans la zone, puis diminue linéairement selon la distance au bord le plus proche. La distance « zéro point » est exprimée en pourcentage du grand côté de l’image (25 % par défaut). Par exemple, avec une distance réglée à 20 %, un repère situé à 10 % du grand côté du bord obtient 50 % de précision. Ce coefficient entre dans le calcul habituel du score ; les bonus de rapidité et les pouvoirs restent applicables selon les règles de la partie. Les distances concernent l’image, pas des kilomètres sur une projection géographique.

Le serveur contrôle les coordonnées, utilise les dimensions réelles du média et calcule les scores. La solution reste privée jusqu’à la correction. Les images ne sont pas modifiées. La réponse est conservée à la reconnexion ; la correction permet de consulter le repère de chaque joueur et son score. La souris, le tactile et les flèches du clavier sont pris en charge.

Validation : tests de géométrie, normalisation, stockage/version, confidentialité, score partiel, échéance et spectateur ; parties sur serveur réel pour les deux formats avec Ghostery, dessin des trois zones, rechargement pendant la réponse et la correction, souris/tactile/clavier et captures à 1280×720, 1920×1080 et 390×844. Aucun contenu de recette n’est publié en production.

## Nom du jeu et barème du format double

Dans l’éditeur, renseigner « Nom du jeu attendu », ses variantes acceptées et « Part des points pour le nom (%) » (50 % par défaut). Le reste récompense la proximité du repère. Les noms reconnus sont acceptés automatiquement ; les autres passent par la validation par l’hôte ou par les joueurs, selon le salon. Cette validation ne change que les points du nom. Une localisation correcte conserve ses points même si le nom est refusé.

La correction affiche le nom officiel, la réponse textuelle de chaque joueur et sa localisation. Les deux réponses sont stockées ensemble dans la même question/session. Les anciennes questions doubles sans nom attendu gardent leur fonctionnement initial ; les modifier et renseigner le nom attendu pour activer les deux étapes. Les parties déjà lancées gardent leur copie de la question.
