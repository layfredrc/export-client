# Répertoire clients · Baan Thai

Appli web pour retrouver un client en quelques touches et imprimer son ticket sur l'imprimante thermique (Epson TM-T20, TM-m30…, rouleau 80 ou 58 mm).

- **Recherche instantanée** par nom, téléphone (tous formats : `06…`, `+33 6…`), rue, ville ou commentaire, sans tenir compte des accents ; les clients récents en premier.
- **Fiche client** : appel en un clic, adresse ouverte dans Google Maps, commentaire permanent (code, étage…) mis en avant.
- **Ticket** : entête société (logo, adresse), aperçu en direct, note pour ce ticket seulement ; la page imprimée fait exactement la taille du rouleau.
- **Import CSV** (glisser-déposer, aperçu, ajout/mise à jour ou remplacement) et **export CSV**.
- **Base partagée** (Postgres) protégée par mot de passe : tous les postes voient la même liste, mise à jour toutes les 30 s.

Aucun fichier client ne doit être ajouté à ce dépôt (`*.csv` est ignoré).

## Utilisation

- Taper dans la recherche (`/` ou `Ctrl+K` pour y revenir), `↑`/`↓` pour choisir, **`Entrée` pour imprimer**.
- `Ctrl+Entrée` imprime depuis la note du ticket ; `n` crée un nouveau client ; `Échap` efface la recherche.
- À la première impression, choisir l'imprimante Epson dans « Destination », **Marges : aucune**, mise à l'échelle 100 %.

## Sur iPad

- Ouvrir le site dans Safari → bouton Partager → **Sur l'écran d'accueil** : l'appli s'ouvre en plein écran avec l'icône Baan Thai.
- Interface pensée pour le tactile : boutons de 44 px minimum, champs en 16 px (pas de zoom de Safari), liste et fiche côte à côte en portrait, aperçu du ticket en plus en paysage.
- L'impression passe par AirPrint : l'imprimante Epson doit être compatible AirPrint (ex. TM-m30II/III, TM-T88VII) et sur le même réseau Wi-Fi que l'iPad.

## Développement

Vite + React + TypeScript + Tailwind CSS v4 + [shadcn/ui](https://ui.shadcn.com) (composants dans `src/components/ui`, configuration dans `components.json`).

```bash
npm install
DATABASE_URL=postgres://… APP_PASSWORD=… npm run dev   # appli + routes /api en local
npm test                                              # tests de la recherche et du CSV
npm run build
```

Sans `DATABASE_URL`, l'appli tourne en mode « ce poste uniquement » (données dans le navigateur).

## Déploiement (Vercel)

1. Vercel → **Add New → Project** → importer ce dépôt. Les réglages de build viennent de `vercel.json` (Vite, sortie `dist`).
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
