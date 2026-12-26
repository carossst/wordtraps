# Word Traps (wordtraps.com) : fiche de passation

État au 22 décembre 2026. Version 3.16.2, `main` `088dba2`, tests GitHub verts sur `5159b20` (le commit suivant ne fait qu'estampiller `sw.js`).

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

## Boucle d'amélioration

Après toute modification visible (page, texte, outil, écran d'administration), lance cette boucle sans attendre que je la demande. Pas de boucle pour une question, un audit, un résumé ou un changement sans effet visible.

### Un tour
1. Demande-toi : « Autour de cette modification, qu'est-ce qui peut encore régresser ou rester incohérent ? Quelle amélioration petite, sûre et vérifiable peut-on faire maintenant ? » Réutilise l'existant avant de créer.
2. Relis avec 5 personas, chacun avec une tâche concrète, qui répond « réussi » ou « bloqué à tel endroit parce que… ». Toujours : un mobile pressé (30 secondes, une main) et un utilisateur au clavier ou au lecteur d'écran. Plus 3 personas adaptés à la page.
   Chaque persona dit aussi : ce qu'il comprend en 5 secondes, l'action suivante, les mots qu'il ne comprend pas, ce qui le fait douter, ce qu'il a compris de travers.
3. Relis aussi comme administrateur (quelles tâches et quel suivi ce changement m'ajoute), puis pour les IA et les moteurs génératifs (réponse claire, faits datés et sourcés, vérifiés par des preuves) et pour l'architecture.
4. Seulement s'ils sont concernés : SEO, performance, vie privée, sécurité, compatibilité, exactitude, juridique, livraison.
5. Regard libre : qu'est-ce que personne n'a pensé à vérifier ?
6. Applique les améliorations nettes, teste toutes les variantes (mobile, clair et sombre, états), puis recommence.

### Quand s'arrêter
Quand un tour ne trouve plus rien de net, ou après 10 tours.

### Demande-moi d'abord si l'amélioration
- touche plus de 3 fichiers ou environ 50 lignes ;
- retire, masque ou déplace une fonction, ou change un élément commun à tout le projet ;
- revient sur une décision déjà prise ;
- s'écarte de l'architecture ;
- crée ou réécrit du contenu, ou agit à distance (mise en ligne, envoi, commit).

Pose ces questions une par une, avec des choix à cliquer, la recommandation en premier. N'écarte jamais une idée à ma place.

### Les grandes idées (obligatoire avant de finir)

Les améliorations nettes, tu les fais seul. Ici, sors du changement et cherche plus gros : nouvelle fonction, autre écran, outil d’administration, idée venue d’ailleurs. N’attends pas que je demande « d’autres améliorations ? ».

Parcours ces quatre pistes :
1. **Et après ?** Le jour où ça casse, s’arrête ou vieillit : qui le voit, et comment suis-je prévenue ?
2. **Hors de l’écran :** l’imprimé, le téléphone sur le terrain, le bouche à oreille, un lieu physique.
3. **Donner envie aux autres :** preuve par l’exemple, partage, ce qui fait venir de nouvelles personnes.
4. **Un clic de moins :** raccourcir le chemin jusqu’au but du visiteur, en pesant ce que le projet y perd.

Propose-moi 1 à 4 idées, une question à la fois, avec des choix à cliquer et la recommandation en premier. Pour chacune : l’état actuel, ce qu’il faudrait faire, le bénéfice et pour qui, les risques et les fichiers concernés. Attends ma réponse avant la suivante. Une idée acceptée est faite en entier, puis la boucle recommence. Note les refus pour ne pas les reproposer. S’il n’y a aucune idée valable, dis-le en une ligne.

### Compte rendu
Une ligne par tour. Précise que la relecture est simulée et ne remplace pas un test avec de vraies personnes.
