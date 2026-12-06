# Répertoire clients

Petite appli web (un seul fichier `index.html`) pour un restaurant :

- import des clients depuis un CSV (séparateur `;` ou `,`, UTF-8 ou Windows-1252)
- recherche instantanée par nom, téléphone (tous formats), rue, ville ou commentaire
- fiche client modifiable, ajout et suppression
- impression d'un ticket client avec l'entête de la société (logo facultatif) sur une imprimante thermique 80 mm ou 58 mm (Epson TM-T20, TM-m30…)
- export CSV pour la sauvegarde

Les données restent dans le navigateur (`localStorage`) : rien n'est envoyé sur Internet, et aucun fichier client ne doit être ajouté à ce dépôt (`*.csv` est ignoré).

## Utilisation

1. Ouvrir le site (ou `index.html` en local) dans Chrome ou Edge.
2. « Importer CSV » puis « Remplacer tout ».
3. « Entête & ticket » : nom, adresse, pied de ticket.
4. Au premier ticket, choisir l'imprimante Epson, **Marges : aucune**, décocher « En-têtes et pieds de page ».

Raccourcis : taper pour chercher, ↑/↓ pour choisir, Entrée pour imprimer, Échap pour effacer.

## Déploiement

Site statique sans build : sur Vercel, « Add New → Project », importer ce dépôt (`export-client`), preset « Other », déployer.
