# Dépassement de LMR pesticides

Application en un fichier HTML pour les industriels et consultants : verdict, risque, dispositions, revue critique et dossier, avec les sources officielles.

**Ouvrir l'application : https://visitune.github.io/lmr-pesticides/**

## Ce que contient le dépôt

- `index.html` : l'application, utilisable hors ligne une fois téléchargée.
- `data/` : LMR, DJA, ARfD, textes et `manifest.json` (date du dernier contrôle de chaque source).
- `pipeline/` : collecte quotidienne et contrôles. `app/` : code de l'application. `tests/` : essais.

Aucun dossier d'utilisateur n'est envoyé ni stocké ici.

## Mise à jour

Chaque jour, une tâche GitHub relit la base européenne des pesticides, AGRINFO, l'Office des publications de l'UE et le BO-Agri. Une source en panne ou suspecte n'efface jamais la dernière version saine : l'échec est affiché dans l'application et signalé par une Issue.

Un nouveau texte ne modifie jamais seul une règle. Les règles liées passent « à relire ». Après lecture :

1. adapter `app/` si la règle change, et relancer `app/build_sources.py` si un extrait change ;
2. ajouter le texte et votre conclusion dans `data/reviewed.json` ;
3. lancer la tâche « Mise à jour quotidienne » (onglet Actions).

## Vérifier et construire

```
python pipeline/run.py
node --test tests/*.test.js
python tests/check_live.py lmr      # puis links, quotes
python app/build.py
node tests/browser.mjs index.html captures
```

## Sources et licences des données

- LMR et substances : Commission européenne, EU Pesticides Database.
- Changements de LMR : AGRINFO, https://agrinfo.eu, programme financé par l'UE et mis en œuvre par le COLEAD. Ce dépôt n'est ni validé ni parrainé par eux.
- Consommations : EFSA PRIMo rév. 3.1, CC BY 4.0, https://doi.org/10.5281/zenodo.4447293 (données converties en JSON).

Aide à la décision, sans valeur d'avis officiel ni de conseil juridique.

## Facteurs de transformation

`data/pf.json` : facteurs médians de la [base européenne](https://zenodo.org/records/1488653) (BfR, BPI, RIVM pour l'EFSA, 2018), licence CC BY 4.0, études jusqu'au 30/06/2016. Données fixes, converties par `pipeline/convert_pf.py`. Jamais appliqués automatiquement.
