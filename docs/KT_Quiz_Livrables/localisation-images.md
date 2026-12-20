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

## Galerie, panoramas et zoom interactif

Les formats Reconnaissance visuelle et Image à localiser acceptent une image principale et jusqu’à cinq images supplémentaires, choisies dans la médiathèque. Leur ordre est conservé dans les versions, exports et historiques. Les panoramas sont des images planes qui gardent leurs proportions ; il ne s’agit pas d’un visualiseur sphérique à 360°.

La molette, le pincement tactile et les boutons règlent le zoom. Glisser une image agrandie déplace la vue. Le champ du titre reste superposé et conserve sa valeur lors du changement d’image, de l’ouverture et de la fermeture du grand affichage. Le chronomètre continue et la réponse est enregistrée par le canal habituel. Échap ferme le grand affichage et restitue le focus ; un changement de question le ferme automatiquement.

Pour le pointage, un clic gauche simple ou le bouton « Placer au centre » pose le repère selon les coordonnées de l’image, même agrandie. Le clic droit maintenu déplace la vue sans modifier la réponse. Un déplacement de la vue ou un pincement ne soumet pas de repère. Les commandes clavier existantes restent disponibles.

Dans l’éditeur, la zone verte indique la précision maximale. Son contour étendu matérialise la distance jusqu’à zéro point : cette zone comprend les points partiels. Le calcul tient compte des proportions réelles et fonctionne avec les rectangles, cercles et polygones. Cette aide n’est pas transmise aux joueurs pendant la réponse. Le barème est inchangé.

Aucune migration de base de données ni nouvelle route : le champ facultatif `recognitionMediaIds` complète les objets question existants. Les médias supplémentaires sont validés par le serveur. Les anciennes questions restent compatibles.

Validation : 133 tests Quiz réussis et compilation de production réussie. Parcours navigateur sur serveur isolé avec Ghostery : galerie, panorama, champ superposé, molette, déplacement sans réponse accidentelle, coordonnées après zoom, conservation après rechargement, chronomètre et fermeture automatique ; contrôles sur ordinateur, tablette et mobile. Le parcours des interactions existantes reste validé.

## Zone de consultation et commandes

La hauteur de consultation est bornée selon l’écran, indépendamment des dimensions de l’image. Les commandes de zoom et de placement restent à l’extérieur de la photo, ainsi que le champ de réponse. Les images gardent leurs proportions ; on déplace la vue avec le bouton droit enfoncé, ou au toucher. Le placement au centre est également utilisable au clavier et sur mobile. Les coordonnées restent normalisées par rapport à l’image entière, après zoom, déplacement et redimensionnement.

Les questions à image utilisent des rangées dimensionnées selon leur contenu : le texte ne recouvre plus les contrôles. Les onglets jeu/emplacement et la barre de zoom sont séparés de la surface photographique.
