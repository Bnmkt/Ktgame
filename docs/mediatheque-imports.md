# Capacité et imports de la médiathèque

## Diagnostic du 19 décembre 2026

La médiathèque de production contenait 281 images (dont 3 archivées), soit 199,64 Mo pour un ancien plafond de 200 Mo. Le disque disposait encore de 25,33 Go. Un petit JPEG pouvait tenir dans l’espace restant, contrairement à un PNG ou GIF plus volumineux. Le point d’entrée Quiz masquait l’erreur de capacité derrière une erreur générique.

## Correction

Le plafond par défaut est de 2 048 Mo et 10 000 images. Les fichiers archivés restent comptabilisés : leurs liens publiés sont conservés. Une réserve disque de 512 Mo est vérifiée avant tout nouveau fichier. La limite existante par image reste inchangée et administrable (1 à 20 Mo, 3 Mo par défaut). Le serveur conserve la validation des formats et dimensions, la transparence PNG et les octets du GIF animé.

Les trois plafonds se règlent dans Administration → Paramètres → Médiathèque : poids maximal par image, plafond total en Mo et nombre maximal de fichiers. L’utilisation actuelle est consultable et actualisable. Les valeurs sont enregistrées dans les paramètres de plateforme existants (`mediaStorageMaxMb`, `mediaMaxFiles`) via `PATCH /api/admin/settings`, réservé aux administrateurs, et s’appliquent immédiatement aux imports communs et Quiz.

Abaisser un plafond sous l’utilisation actuelle ne supprime aucun fichier. Les nouveaux fichiers sont bloqués tant que le plafond reste dépassé ; un doublon déjà enregistré reste réutilisable. Le formulaire le signale avant l’enregistrement.

Les variables serveur facultatives `MEDIA_LIBRARY_MAX_MB` et `MEDIA_LIBRARY_MAX_FILES` servent de valeurs de repli avant qu’un plafond ne soit enregistré dans l’administration. Les paramètres enregistrés prennent priorité. Les valeurs acceptées sont des entiers positifs (jusqu’à 1 048 576 Mo et 1 000 000 fichiers). L’API refuse les valeurs invalides ; une variable serveur de repli mal formée empêche le démarrage plutôt que d’être ignorée.

`GET /api/admin/media/limits` conserve `maxMb` et ajoute `storage` : `usedBytes`, `maxBytes`, `files`, `maxFiles`. Les routes d’import communes et Quiz exposent les erreurs connues : `MEDIA_STORAGE_FULL` et `MEDIA_FILE_LIMIT` (409), `MEDIA_DISK_FULL` (507), `MEDIA_IMAGE_INVALID` (400). Le ZIP s’arrête au premier refus global de capacité ; les images déjà importées restent enregistrées et les autres restent sélectionnées pour une reprise. Un fichier invalide isolé conserve le comportement habituel de traitement des autres fichiers.

Les écritures restent sérialisées. Les doublons ne consomment pas de capacité supplémentaire, y compris si la limite a ensuite été atteinte. Aucune suppression, conversion destructive ou migration de données n’est nécessaire.

## Validation

12 tests serveur ciblés réussis : dépassement de l’ancien plafond, quotas, archives, déduplication, concurrence, réserve disque, reprise après erreur et messages des deux points d’entrée. Parcours navigateur avec Ghostery réussi sur ordinateur et mobile : ZIP PNG/GIF au-delà de 200 Mo, recadrage PNG, conservation d’un GIF à deux images, arrêt du lot sur quota puis reprise sans duplication. Les données de recette restent dans des répertoires temporaires.

## Mise en production et retour arrière

Publier le service de médiathèque, les ajustements de validation et de normalisation des paramètres dans `server/src/index.js`, la remontée des erreurs dans les routes Quiz et les composants d’administration concernés ; compiler le client et redémarrer le service selon la procédure existante, avec sauvegarde préalable. Conserver les autres modifications locales hors du périmètre de cette livraison. Aucun changement de configuration n’est requis pour les nouveaux plafonds par défaut. Vérifier la santé de l’API et les capacités annoncées après publication.

Pour revenir en arrière, restaurer les fichiers et le build précédents sans restaurer ni effacer le catalogue de médias. Les nouveaux médias restent lisibles ; l’ancien plafond bloque de nouveau les nouveaux fichiers si le catalogue dépasse 200 Mo. Retirer les variables de capacité facultatives si elles avaient été ajoutées.

Validation des paramètres : 12 tests ciblés réussis, comprenant les permissions, les entiers invalides, l’effet immédiat sur les imports, l’abaissement non destructif et la conservation après redémarrage du serveur réel. Compilation de production réussie. Parcours navigateur réel avec Ghostery sur trois tailles d’écran : modification, sauvegarde, rechargement, affichage de l’utilisation et validation des champs.
