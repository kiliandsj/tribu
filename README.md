# Tribu

Application web auto-hébergée pour la famille et les amis : sudoku, problèmes d'échecs, Motus (un mot à deviner), mot le plus long, le compte est bon, géographie (régions, départements, fleuves, rivières et lacs, villes de France et de Bretagne, drapeaux, capitales), parties à plusieurs dans l'Arène, anniversaires partagés, arbre généalogique avec photos et notes, et ciel du soir pour l'observation au télescope (objets classés par élévation, calendrier des nuits sans Lune). Elle s'installe sur téléphone et tablette, et s'utilise aussi sur PC. Le compte principal choisit les services et les groupes de chaque personne.

Node.js et SQLite. Rien à installer : la seule bibliothèque externe, chess.js, est incluse.

## Installation

1. Créer les dossiers de données :

   ```sh
   sudo mkdir -p /volume1/docker/tribu/data /volume2/tribu/backups
   sudo chown -R 1000:10 /volume1/docker/tribu /volume2/tribu
   ```

2. Dans Dockhand, créer une stack `tribu` avec le contenu de `compose.yaml` et la démarrer. Les journaux du conteneur affichent le **code d'installation** ; il change à chaque redémarrage tant que le compte principal n'existe pas.
3. Servir l'application en HTTPS sur le tailnet, sans l'ouvrir à Internet :

   ```sh
   sudo docker exec tailscale tailscale serve --bg --https=10000 http://127.0.0.1:8099
   sudo docker exec tailscale tailscale serve status
   ```

   Le port 10000 doit porter la mention « tailnet only ». Ne pas utiliser `tailscale funnel` ni de redirection de port : seules les personnes ayant accès au NAS par Tailscale doivent pouvoir ouvrir Tribu.
4. Ouvrir `https://<nom du NAS>.<tailnet>.ts.net:10000`, saisir le code d'installation et créer le compte principal.
5. Dans **Gestion**, créer les groupes et inviter. Chaque lien sert une fois et expire après 7 jours.

## Jouer à la maison sans Tailscale (mode invité)

Facultatif. Une deuxième porte, séparée, donne accès aux jeux seulement, sur le réseau de la maison. Elle est éteinte par défaut, s'ouvre depuis **Gestion** avec un QR code et se referme seule après 24 heures ; les profils des invités sont alors effacés. Les comptes, les anniversaires, l'arbre et la gestion n'y existent pas.

1. Le NAS doit avoir une adresse fixe sur le réseau local (réservation DHCP dans la box) : si elle change, le conteneur ne démarre plus.
2. Dans la stack, ajouter sous `environment` et sous `ports`, avec cette adresse :

   ```yaml
       GUEST_URL: http://192.168.1.41:8100
   ```
   ```yaml
       - "192.168.1.41:8100:8081"
   ```
3. Redéployer. Si un pare-feu est actif sur le NAS, y autoriser le port 8100 depuis le réseau local seulement. Ne créer aucune redirection de port dans la box.

Cette porte est en HTTP : l'application ne s'y installe pas et rien de sensible n'y circule. Le port 8080 du conteneur, lui, ne doit jamais être publié sur le réseau local.

## Mise à jour

Redéployer la stack (*Save & recreate* dans Dockhand) : `pull_policy: build` reconstruit l'image avec le dernier code. Les données restent dans `/volume1/docker/tribu/data`.

## Sauvegarde

Une copie de la base (photos comprises) par jour dans `/volume2/tribu/backups`, 14 conservées. Pour restaurer : arrêter la stack, supprimer `tribu.db`, `tribu.db-wal` et `tribu.db-shm`, copier la sauvegarde sous le nom `tribu.db`, redémarrer.

Il n'y a pas de récupération par e-mail du mot de passe principal.

## Ajouter un service

1. `app/server/modules/<nom>.js` : `defineModule({ id, name, home })` renvoie une fonction pour déclarer les routes. Le contrôle d'accès est automatique.
2. `app/public/modules/<nom>.js` : exporte `{ id, path, name, icon, color, place, render }` ; `place(données, moment)` renvoie l'illustration (`art`) et les textes affichés sur la colline du service.
3. Une ligne d'import dans `app/server/index.js`, une dans `app/public/app.js` (liste `GAMES` pour un jeu, avec `game: true` côté serveur, ou `SERVICES`), et le fichier dans la liste `SHELL` de `app/public/sw.js`.

### Progression (XP) d'un jeu

`app/server/progress.js` gère XP, niveaux, rangs, succès et classement. Un nouveau jeu s'y relie en appelant `award(utilisateur, jeu, libellé, lignes)` à la fin d'une partie et en ajoutant `badges`, `past`, `rules` et `history` (voir `app/server/history.js`) à `defineModule` ; côté interface, il exporte `titles` (six titres) et affiche `gainCard`. Repère d'équilibre : 10 XP par minute de jeu.

### Jeu à plusieurs (l'Arène)

`app/server/arena.js` gère salons, invitations, départs, classement et XP. Un jeu s'y branche avec un objet `arena` passé à `defineModule` (le contrat est décrit en tête du fichier) et, côté interface, un objet `arena` avec `say` et `open()`.

## Tests

```sh
cd app && node --test
```

Polices, problèmes et pièces d'échecs : voir `LICENCES`.
