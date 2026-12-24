# Photos produits manquantes (C9)

Depuis la décision **C9**, aucun produit ne peut être publié sans **image principale**. Le CMS refuse désormais :

- la création d'un produit publié sans photo ;
- le passage d'un brouillon en « publié » sans photo (fiche produit **et** publication groupée) ;
- le retrait de la photo d'un produit publié.

Les produits déjà en ligne sans photo avant cette règle restent modifiables (stock, prix) le temps de les compléter : c'est l'objet des bundles ci-dessous.

## État au 20 décembre 2026

| Marque | Publiés sans photo | Brouillons sans photo | Bundle |
|---|---:|---:|---|
| Isdin | 50 | 29 | `isdin-images/` |
| Héliabrine | 3 | 0 | `heliabrine-images/` |
| La Roche-Posay | 3 | 0 | `la-roche-posay-images/` (21 déjà rattachés) |
| Ecrinal | 0 | 3 | `ecrinal-images/` |
| DCP | 0 | 1 | `dcp-images/` |
| **Total** | **56** | **33** | |

Objectif C9 : **216/216 produits avec image principale, 0 produit publié sans image.**

## Comment fournir les photos

### 1. Déposer les fichiers dans le bundle de la marque

Formats acceptés : `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.gif` (10 Mo maximum par fichier).

Le nom du fichier indique à quel produit il appartient. Deux façons de le nommer, au choix :

- **par code-barres (le plus simple pour Isdin)** : `8429420163577.jpg`
- **par identifiant du produit (`slug`)** : `la-roche-posay-effaclar-gel-moussant-purifiant-200-ml.jpg`

Les codes-barres et identifiants attendus sont listés dans le `manifest.json` de chaque bundle. Héliabrine, Ecrinal et DCP n'ont pas de code-barres en base : pour ces produits, le nom du fichier doit reprendre le `slug`.

Plusieurs photos pour un même produit : ajouter un suffixe. `-1` est l'**image principale**, `-2` et `-3` alimentent la galerie (au-delà, les fichiers sont ignorés).

```
8429420223783-1.jpg   ← image principale
8429420223783-2.jpg   ← galerie
8429420223783-3.jpg   ← galerie
```

Un fichier sans suffixe (`8429420223783.jpg`) est pris comme image principale.

### 2. Construire le manifeste

```bash
node backend/scripts/build-image-manifest.mjs backend/scripts/isdin-images
```

Le script rattache chaque fichier à son produit, met `manifest.json` à jour et affiche ce qui manque encore. Il **sort en erreur si un fichier n'a pas pu être rattaché** : c'est le cas qui compte, une photo fournie puis oubliée en silence. Ajouter `--check` pour voir le résultat sans rien réécrire.

### 3. Vérifier à blanc, puis rattacher

```bash
# Sauvegarde avant écriture
docker exec para-dhiver-postgres-1 pg_dump -U postgres -d para_dhiver \
  --format=custom --file=/tmp/avant-images.dump

CMS_EMAIL=… CMS_PASSWORD=… node backend/scripts/attach-product-images.mjs \
  backend/scripts/isdin-images --dry-run

CMS_EMAIL=… CMS_PASSWORD=… node backend/scripts/attach-product-images.mjs \
  backend/scripts/isdin-images
```

Le rattachement passe par l'API du CMS : les fichiers sont stockés là où le backend range ses médias, jamais à côté. Un produit qui a déjà une image est laissé tel quel (`--replace` pour l'écraser volontairement), et un code-barres qui ne correspond pas au produit visé fait sauter la ligne plutôt que de poser la photo sur le mauvais produit.

### 4. Publier ce qui ne l'est pas encore

Les 33 brouillons (29 Isdin, 3 Ecrinal, 1 DCP) restent en brouillon après le rattachement : ce sont des produits jamais mis en ligne, leur publication est une décision commerciale, pas une conséquence de l'ajout d'une photo. Une fois leur photo en place, le CMS accepte leur publication.

## Contrôle final

```bash
docker exec para-dhiver-postgres-1 psql -U postgres -d para_dhiver -c \
  "select count(*) filter (where is_published and image_id is null) as publies_sans_photo,
          count(*) filter (where image_id is null) as total_sans_photo
     from products;"
```

C9 est atteint quand `publies_sans_photo` vaut **0**.

## Ce qu'il ne faut pas faire

- **Réutiliser la photo d'un autre produit** pour combler un trou : le placeholder du site est un secours d'affichage, pas une conformité catalogue.
- **Poser une image Helixience sur un produit Héliabrine** (`#202`/`#203`) : la marque de ces deux lignes est encore en arbitrage pharmacien.
- **Remplir la galerie sans image principale** : `gallery` ne satisfait pas C9, seul `image` compte.
