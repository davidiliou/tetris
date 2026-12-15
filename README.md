# Tetris

Jeu de type Tetris, jouable dans le navigateur, en français. La grille fait 10×20, les sept pièces classiques tombent selon un générateur aléatoire « 7-bag », et le meilleur score reste enregistré dans le navigateur.

## Prérequis

- Node.js 20 ou plus récent
- npm

## Lancer en local

```bash
npm install
npm test
npm run dev
```

Ouvre ensuite l’adresse affichée par Vite, en général [http://localhost:5173](http://localhost:5173).

`npm test` vérifie la logique sans ouvrir de navigateur : collisions, rotation avec wall kicks, effacement des lignes, score, niveau, vitesse et générateur 7-bag.

## Construire le site statique

```bash
npm run build
npm run preview
```

`npm run build` vérifie les types puis écrit le site dans `dist/`. `npm run preview` sert ce dossier en local, en général sur [http://localhost:4173](http://localhost:4173).

Le fichier `vite.config.ts` utilise `base: './'`, donc les fichiers de `dist/` fonctionnent à la racine d’un hébergement statique.

## Déployer sur Render

1. Crée un **Static Site** sur [Render](https://render.com) et relie ce dépôt.
2. Commande de build : `npm ci && npm run build`
3. Dossier de publication : `dist`
4. Aucune variable d’environnement n’est nécessaire.

Le dépôt contient aussi un fichier `render.yaml` avec ces mêmes réglages (`runtime: static`, `staticPublishPath: dist`). Tu peux t’en servir comme Blueprint Render.

Le site est entièrement statique : la partie se joue dans le navigateur. Le meilleur score est stocké dans `localStorage`, sous la clé `tetris.meilleur-score`.

Les mêmes fichiers `dist/` peuvent être publiés sur un autre hébergeur de sites statiques. Il suffit d’exécuter la commande de build ci-dessus et de publier le dossier `dist`.

## Contrôles

| Action | Clavier | Écran tactile |
| --- | --- | --- |
| Déplacer | Flèches gauche et droite | Gauche, Droite |
| Tourner (wall kicks simples) | Flèche haut | Tourner |
| Descente rapide | Flèche bas | Descente |
| Chute instantanée | Espace | Chute |
| Réserve | C | Réserve |
| Pause | P | Pause |

Sur l’écran d’accueil, Espace ou Entrée lance la partie. Sur l’écran de fin, le bouton **Rejouer** (ou Espace) recommence. La partie se met aussi en pause si l’onglet passe en arrière-plan.

## Règles de score

Le niveau augmente d’un cran toutes les 10 lignes. Les points d’une suppression utilisent le niveau **avant** cette montée.

| Action | Points |
| --- | --- |
| Descente rapide | 1 par case |
| Chute instantanée | 2 par case |
| 1 ligne | 100 × niveau |
| 2 lignes | 300 × niveau |
| 3 lignes | 500 × niveau |
| 4 lignes | 800 × niveau |

La chute automatique accélère avec le niveau : 800 ms au niveau 1, puis de plus en plus vite, jusqu’à 50 ms.
