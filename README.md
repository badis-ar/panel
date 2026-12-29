# Panel

Tableau de bord personnel pour iPhone : tâches, routines, statistiques et raccourcis.
PWA en HTML, CSS et JavaScript simples, sans backend ni étape de build.

## Mise en ligne

GitHub Pages publie directement la branche `main` : **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
Adresse : https://badis-ar.github.io/panel/

## Données

Tout est enregistré sur l'appareil (IndexedDB, base `panel-perso`). Rien n'est envoyé ni stocké dans ce dépôt.
Ne mets jamais une sauvegarde exportée dans ce dépôt.

## Modifier l'app

1. À chaque changement, augmenter `VERSION` dans `sw.js` : c'est ce qui déclenche « Nouvelle version disponible » sur l'iPhone.
2. Tout nouveau fichier doit être ajouté à la liste `FILES` de `sw.js`, sinon il manquera hors ligne.
3. Dans `js/db.js`, ne jamais supprimer ni vider un magasin lors d'une montée de version : uniquement des ajouts.

Tests de la logique : `node --test`

| Fichier | Rôle |
|---|---|
| `js/core.js` | dates, routines, séries, statistiques (logique pure) |
| `js/db.js`, `js/store.js` | IndexedDB, état, export et import |
| `js/views.js`, `js/forms.js`, `js/ui.js` | écrans, formulaires, composants |
| `js/app.js`, `sw.js` | navigation, hors ligne, mises à jour |
