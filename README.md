# Répertoire clients

Petite appli web (un seul fichier `index.html`) pour un restaurant :

- import des clients depuis un CSV (séparateur `;` ou `,`, UTF-8 ou Windows-1252)
- recherche instantanée par nom, téléphone (tous formats), rue, ville ou commentaire
- fiche client modifiable, ajout et suppression
- impression d'un ticket client avec l'entête de la société (logo facultatif) sur une imprimante thermique 80 mm ou 58 mm (Epson TM-T20, TM-m30…)
- export CSV pour la sauvegarde

Déployée sur Vercel, l'appli enregistre les clients et l'entête dans une base Postgres partagée : tous les postes voient la même liste, protégée par un mot de passe. Ouverte en local (`index.html`), elle fonctionne seule avec les données du navigateur.

Aucun fichier client ne doit être ajouté à ce dépôt (`*.csv` est ignoré).

## Utilisation

1. Ouvrir le site (ou `index.html` en local) dans Chrome ou Edge.
2. « Importer CSV » puis « Remplacer tout ».
3. « Entête & ticket » : nom, adresse, pied de ticket.
4. Au premier ticket, choisir l'imprimante Epson, **Marges : aucune**, décocher « En-têtes et pieds de page ».

Raccourcis : taper pour chercher, ↑/↓ pour choisir, Entrée pour imprimer, Échap pour effacer.

## Déploiement (Vercel)

1. Vercel → **Add New → Project** → importer ce dépôt, preset **Other**, sans commande de build.
2. Dans le projet : **Storage → Create Database → Neon (Postgres)** → la connecter au projet. Vercel ajoute la variable `DATABASE_URL` tout seul.
3. **Settings → Environment Variables** : ajouter `APP_PASSWORD` = le mot de passe de l'équipe.
4. **Deployments → Redeploy**.
5. Ouvrir le site, saisir le mot de passe, puis « Importer CSV » une seule fois : la liste est dans la base.

Les tables sont créées automatiquement au premier appel.

## API

Toutes les routes demandent l'en-tête `x-app-password`.

| Route | Rôle |
|---|---|
| `GET /api/data` | tous les clients + réglages de l'entête |
| `PUT /api/clients` | crée ou met à jour un client |
| `DELETE /api/clients?id=…` | supprime un client |
| `POST /api/import` | `{ mode: "replace" \| "merge", clients }` |
| `PUT /api/settings` | enregistre l'entête et les réglages du ticket |
