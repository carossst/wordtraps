# Word Traps (wordtraps.com) : fiche de passation

État au 22 décembre 2026. Version 3.16.1, `main` `92dc6c6`, tests GitHub verts sur `f48752d` (le commit suivant ne fait qu'estampiller `sw.js`).

## Par où commencer

`readme-word-traps` date en partie (nombre de cartes, accès à A2) : le code fait foi.

`readme-word-traps` (produit), `EDITORIAL_RULES.md` (contenu), `ACTION_PLAN.md` (reste à faire), `leaderboard-worker/README.md` (classement), `TRACKING.md` (liens suivis).

## Lancer

```bash
python3 -m http.server 8080
```

Puis http://localhost:8080. Aucun build. La page des niveaux est `/levels/`.

## Tester

```bash
npm install
npm test && npm run format:check
```

## Mettre en ligne

Fusion dans `main` : GitHub Pages publie, puis le robot GitHub ajoute un commit « stamp SW ». Faire `git pull` après chaque fusion. Augmenter `version` dans `config.js` à chaque livraison.

## Décisions à ne pas rouvrir

- Niveaux A1 à C1 sur `/levels/`. A1 gratuit, et l'entraînement A2 gratuit une fois A1 réussi. Examen de 20 cartes, réussi à 16.
- Les 14 réponses contestées ont été tranchées par la propriétaire (voir `readme-word-traps`).

## Ce qui reste

- Vérifier dans Stripe que les deux liens de paiement renvoient vers `success.html`.
- Essais sur iPhone et Android réels (mise à jour, installation, petits écrans).

## Ce qui tourne sans IA

Le jeu (statique), les pages `/quiz/` (`npm run publish:seo`), le classement et les codes (Worker Cloudflare `wt-leaderboard`), les tests et la publication.

## Pièges

- Toute question ou réponse modifiée : changer `version` dans `content.json` et `contentVersion` (classement) dans `config.js`, lancer `npm run generate:leaderboard-key`, puis redéployer le Worker (compte Cloudflare de la propriétaire). Sinon les scores sont refusés.
- Les fichiers listés dans `shared-files.json` sont communs avec le quiz pickleball : les modifier dans `pickleballgame`, puis `npm run shared:sync` depuis ce dépôt-là.

## Travailler avec un agent moins fort (local ou Codex)

- Partir de `main` à jour (`git pull`). La propriétaire et d'autres sessions modifient aussi le dépôt.
- Une seule petite tâche à la fois, sur une branche à part, avec une pull request. La propriétaire fusionne.
- Lancer les vérifications avant et après. Si un test casse, annuler le changement plutôt que modifier le test.
- Demander avant tout ce qui dépense, met en ligne, envoie un message ou touche aux données des joueurs.
- Jamais de clé, de mot de passe ou de donnée personnelle dans Git.
