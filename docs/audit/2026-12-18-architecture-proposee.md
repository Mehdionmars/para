# Architecture commerciale : proposition à valider

> **Mise à jour du 19/12/2026 :** ce document est conservé comme proposition d'origine. Le document de décision de référence, qui y intègre les orientations actées et les 7 livrables, est `2026-12-19-decision-architecture-catalogue.md`.

Étape 1 du plan d'exécution. **Rien n'est appliqué** : aucune donnée CMS ni aucun code n'est modifié tant que ce document n'est pas validé.

S'appuie sur `2026-12-18-audit-donnees-cms.md` et `2026-12-18-corrections-produits.csv`. Les effectifs cités sont ceux du catalogue publié (216 produits) **après** les 79 corrections proposées.

Chaque point à trancher est numéroté **D1, D2…** et repris dans la grille de validation en fin de document.

---

## 1. Principe : une dimension, un rôle

Aujourd'hui, un seul champ (`subCategory`, « rayon ») doit porter à lui seul ce que le menu mélange : des préoccupations (« Peaux sèches »), des formes (« Sérums », « Masques »), des actifs (« Vitamine C »), des moments (« Nuit ») et des zones (« Contour des yeux »). C'est la cause de fond des 55 liens morts.

| Dimension | Répond à | Où | Combien par produit | Rôle dans la navigation |
|---|---|---|---|---|
| **Univers** | Où sur le corps ? | `category`, existant | 1, obligatoire | Barre de navigation |
| **Rayon** | Pour quel problème ? | `subCategory`, existant | 1, **obligatoire pour publier** (D9) | Colonnes du méga-menu, pages `/shop/<rayon>` |
| **Type de produit** | Sous quelle forme ? | **nouveau champ**, facultatif (D3) | 1 | Filtre dans les pages, quelques liens du menu |
| **Gamme** | Quelle ligne commerciale ? | **nouvelle collection** Gamme → Marque (D4) | 0 ou 1 | Pages de marque, routines, regroupement des fiches |
| **Collection éditoriale** | Quel thème transversal ? | `collections-page`, **existe déjà** (produits choisis à la main) | 0 à n | Liens ponctuels du menu, page d'accueil |
| **Marque** | Qui fabrique ? | `brand`, existant | 1 | `/marques`, filtre **généré depuis les données** |

Conséquence :
- Un lien du menu ne pointe plus vers un slug qui coïncide avec quelque chose. Il pointe **explicitement** vers l'une de ces cibles : univers, rayon, type, collection, marque ou promotion.
- Le CMS peut alors vérifier qu'il y a des produits derrière chaque lien (§ 6).

Cette séparation répond aussi à la contrainte « ne pas créer de catégories uniquement pour faire disparaître les erreurs » :
- « Vitamine C » ou « Nuit » deviennent des collections, pas des rayons.
- « Sérums » devient un type, pas un rayon.
- Seuls deviennent rayons de vrais problèmes de peau ou de cheveux qui ont des produits derrière.

## 2. Univers : la barre de navigation

| Univers | Produits | Proposition |
|---|---:|---|
| Visage | 106 | Garder |
| Corps | 38 | Garder |
| Cheveux | 26 | Garder |
| **Solaire** | **41** | **Ajouter à la barre** (orientation 2) |
| Promotions | 27 avec prix barré | Garder (« Soldes ») |
| Bébé & Maman | 3 (gamme pédiatrique D-Biotic) | **D1** |
| Maquillage | 1 (un mascara) | **D1** |
| Compléments alimentaires | 1 (gélules Ecrinal) | **D1** |
| Bucco-dentaire | 0 | **D1** |
| K Beauty | 0 (ce n'est pas une catégorie produit) | **D1** |
| Hygiène (catégorie, hors barre) | 0 après corrections | **D8** |

**D1 : univers sans stock.** On ne les retire pas sans examen. Pour chacun, la question commerciale est la même : *le stock arrive-t-il, et quand ? Le magasin d'Aïn Sebaâ en vend-il ?* Proposition de règle :
- un univers reste dans la barre s'il compte **au moins 6 produits publiés**, ou si une date d'arrivée du stock est connue ;
- sinon, il reste accessible par lien direct mais sort de la barre ;
- il y revient automatiquement dès que le seuil est atteint.

L'ordre proposé pour la barre est **Visage · Corps · Cheveux · Solaire · Promotions**, puis les univers retenus en D1.

## 3. Rayons

### Rayons existants (après corrections)

| Rayon | Libellé proposé | Visage | Corps | Cheveux | Autre | Total | Remarque |
|---|---|---:|---:|---:|---:|---:|---|
| `purifiants` | Acné & imperfections | 18 | | | | 18 | |
| `anti-age` | Anti-âge & fermeté | 21 | | | | 21 | |
| `anti-taches` | Taches & éclat | 14 | 2 | | | 16 | |
| `peaux-seches` | Peaux sèches & atopiques | 14 | 7 | | 2 bébé | 23 | Partagé entre univers (§ 6) |
| `peaux-sensibles` | **D5** | 11 | | | | 11 | Libellé CMS « Rougeurs & rosacée », libellé menu « Peaux sensibles » |
| `peelings-doux` | Peelings & exfoliants | 11 | | | | 11 | |
| `nettoyants` | Nettoyants | 7 | 4 | | | 11 | Aujourd'hui lié seulement sous K Beauty |
| `demaquillants` | Démaquillants | 4 | | | | 4 | |
| `cremes-cicatrisantes` | Cicatrisants & réparateurs | 5 | 2 | | | 7 | |
| `soins-mains-pieds` | Mains & pieds | | 14 | | | 14 | |
| `laits-corps` | Laits & baumes corps | | 4 | | | 4 | |
| `hygiene-intime` | Hygiène intime | | 4 | | | 4 | |
| `apres-epilation` | Épilation & après | | 1 | | | 1 | **D7** |
| `chute-de-cheveux` | Chute de cheveux | | | 12 | | 12 | |
| `shampoings-traitants` | Shampooings traitants | | | 12 → 7 | | | 5 partent en « Cuir chevelu » si R1 est validé |
| `apres-shampoings` | Après-shampooing | | | 1 | | 1 | **D7** |
| `masques-capillaires` | Masques capillaires | | | 1 | | 1 | **D7** |
| `solaire` | **D6** | | | | 41 solaire | 41 | |
| `cheveux-ongles` | Cheveux & ongles (compléments) | | | | 1 | 1 | **R3** |

### Rayons nouveaux, justifiés par le stock *et* par une demande du menu

| Id | Rayon | Produits candidats | Lien du menu qu'il sert | Justification |
|---|---|---|---|---|
| **R1** | Cuir chevelu & pellicules | 6 : Kerium ×3 (`#253`, `#255`, `#256`), DS+ base lavante et lotion (`#121`, `#122`), sérum apaisant Ecrinal (`#246`) | « Pellicules », « Cuir chevelu sensible », aujourd'hui morts | Une vraie préoccupation, et aujourd'hui ces produits sont dispersés dans 3 rayons, dont un rayon visage |
| **R2** | Hydratation | 6 à 9 : Isdin Hyaluronic ×4 (`#31`, `#39`, `#40`, `#41`), Héliabrine Hydra-Perlée et Hydra-Satinée (`#220`, `#221`), D-Biotic crème et baume hydratants (`#141`, `#142`) | « Hydratants » ×2, « Crèmes hydratantes » ×2, tous morts | Le premier besoin en parapharmacie ; aujourd'hui réparti entre « Peaux sèches », « Acné » et « Rougeurs » |
| **R3** | Cils & sourcils | 2 : sérum cils Héliabrine (`#204`), mascara Toleriane (`#274`) | « Sourcils » (Maquillage) | Ce n'est pas une création : c'est la **scission** du slug `cheveux-ongles`, qui porte aujourd'hui deux sens |

R1, R2 et R3 ajoutent des valeurs à l'enum `subCategory`, ce qui demande une migration Postgres appliquée à la main (`scripts/deploy.sh` refuse les migrations).

**D5 : sens de `peaux-sensibles`.** Le rayon contient de la rosacée, des peaux intolérantes, de la dermite séborrhéique et des démangeaisons. Deux options :
- l'élargir en « Peaux sensibles & rougeurs », ce qui correspond à son contenu réel ;
- le restreindre à « Rougeurs & rosacée » et redistribuer le reste.

La recommandation est la première option : c'est le libellé que le menu affiche déjà.

**D6 : Solaire.** Le rayon `solaire` est identique à l'univers Solaire. Deux options :
- **(a)** subdiviser l'univers en Visage (environ 33), Corps (environ 7), Enfant (1) et Teinté, ce qui demande de trier les 41 fiches ;
- **(b)** garder un seul rayon et utiliser le *type de produit* (D3) pour filtrer.

La recommandation est (a), parce que c'est la manière dont un client cherche un solaire. Elle n'est réalisable qu'après le tri des fiches.

**D7 : rayons à 1 produit.** On ne les supprime pas dans le modèle. On applique une règle d'affichage :
- un rayon de **moins de 3 produits publiés n'apparaît pas dans le menu** ;
- il reste accessible par lien direct ;
- il réapparaît dès qu'il atteint le seuil.

Pour *Épilation*, la colonne a une utilité commerciale que le stock ne montre pas : le magasin vend une **prestation d'épilation en cabine** (§ 5).

## 4. Gammes (orientation 4)

Une collection **Gamme** (nom, marque, ordre) et un champ `gamme` facultatif sur le produit. Le critère proposé : **au moins 2 produits publiés de la même marque, vendus sous un nom commun**. Gammes repérées dans les noms aujourd'hui :

| Marque | Gammes (nombre de produits) |
|---|---|
| Isdin | Isdinceutics (17), Fotoprotector et Fusion Water (17), Fotoultra (5), Ureadin (4), Nutratopic (4) |
| DCP | HAIRLOSS (6), KOPROZ (4), TRIO-ACNÉ (4), DS+ (3), SEPTIPLUS (2) |
| D-Biotic | SEBIOTIC (5), ECLABIOTIC (5), ROSABIOTIC (4), PULVOBIOTIC (2), soins de base (le reste) |
| La Roche-Posay | Lipikar (5), Kerium (4), Anthelios (3), Toleriane (3), Pigmentclar (2), Nutritic (2) |
| HTCeutic | AHA (6), Retinol (2), White (2) |
| Héliabrine | O-REGEN (4), HA (3) |

Ce que la gamme apporte :
- **Pages de marque structurées.** Isdin, avec 50 produits, devient lisible.
- **Routines plus justes.** « Complétez votre routine » (`relatedProducts`) peut proposer la même gamme par défaut.
- **Noms plus courts.** La gamme sort du nom du produit.

**D4 : la créer maintenant ou plus tard ?** Elle n'est pas nécessaire pour réparer la navigation (P0). Elle l'est pour les pages de marque et les routines.

## 5. Menu : chacun des 73 liens actuels

Légende :
- **Garder :** le lien pointe vers un rayon qui a des produits.
- **Réorienter :** des produits existent, mais sous une autre cible.
- **À arbitrer :** aucun produit aujourd'hui ; question commerciale posée, **pas de suppression sans décision**.

Les nombres entre parenthèses sont les produits que le visiteur verra.

### Visage

Le menu actuel classe par forme (Nettoyants, Sérums, Crèmes, Masques), les rayons par préoccupation. Conformément à l'orientation 3, la proposition met **les préoccupations d'abord** :

| Colonne proposée | Liens |
|---|---|
| **Préoccupations** | Acné & imperfections (18), Anti-âge & fermeté (21), Taches & éclat (14), Peaux sèches (14), Peaux sensibles & rougeurs (11), Hydratation (R2, 6 à 9), Cicatrisants (5) |
| **Nettoyer & exfolier** | Nettoyants (7), Démaquillants (4), Peelings & exfoliants (11) |
| **Par type** (si D3) | Sérums (environ 22), Masques (environ 6), Crèmes |
| **Thèmes** (collections) | Vitamine C, Nuit, Contour des yeux (voir ci-dessous) |

| Lien actuel | Proposition | Produits |
|---|---|---:|
| Nettoyants › Eaux micellaires | Réorienter → rayon Démaquillants | 4 |
| Nettoyants › Gels moussants | Réorienter → rayon Nettoyants (Visage) | 7 |
| Nettoyants › Démaquillants | Garder | 4 |
| Nettoyants › Lotions toniques | À arbitrer : aucune lotion tonique ; les « lotions » du catalogue sont des traitements | 0 |
| Sérums › Anti-taches | Garder, déplacer en *Préoccupations* ; ou « Sérums anti-taches » = rayon ∩ type si D3 | 14 |
| Sérums › Anti-âge | Idem | 21 |
| Sérums › Hydratants | Réorienter → R2 Hydratation | 6–9 |
| Sérums › Vitamine C | Réorienter → **collection** « Vitamine C » : Flavo-C ×3, C30 Serum, Crème Booster | 5 |
| Crèmes › Peaux sèches | Garder | 14 |
| Crèmes › Peaux sensibles | Garder (D5) | 11 |
| Crèmes › Contour des yeux | Réorienter → **collection** : Pigmentclar Yeux, Toleriane Contour des yeux | 2 |
| Crèmes › Nuit | Réorienter → **collection** : A.G.E. Night, Retinal Intense, Héliabrine Soin de nuit, Toleriane Ultra Nuit, Eclabiotic Intense | 5 |
| Masques › Purifiants | Garder la cible, **corriger l'emplacement** : c'est le rayon Acné (nettoyants, sérums, crèmes), pas des masques | 18 |
| Masques › Hydratants | Réorienter → R2, ou type Masque si D3 | — |
| Masques › Peelings doux | Garder, déplacer en *Nettoyer & exfolier* | 11 |
| Masques › Patchs | À arbitrer | 0 |

### Corps

| Lien actuel | Proposition | Produits |
|---|---|---:|
| Hygiène › Gels et huiles lavants | Réorienter → rayon Nettoyants (Corps) | 4 |
| Hygiène › Savon dermatologique | Réorienter → même cible (syndets, pains surgras) ou fusionner avec le lien précédent | 4 |
| Hygiène › Déodorants | À arbitrer | 0 |
| Hygiène › Anti-transpirants | À arbitrer | 0 |
| Hygiène › Hygiène intime | Garder | 4 |
| Soins ciblés › Crèmes cicatrisantes | Garder | 7 |
| Soins ciblés › Cellulite & vergetures | À arbitrer | 0 |
| Soins ciblés › Huiles & crèmes minceur | À arbitrer | 0 |
| Soins ciblés › Soins mains & pieds | Garder | 14 |
| Hydratation › Laits corps | Garder | 4 |
| Hydratation › Baumes réparateurs | Réorienter → Peaux sèches (Corps) | 7 |
| Hydratation › Gommages & exfoliants | À arbitrer : seul un gommage pieds existe, il est rangé en Mains & pieds | 0 |
| Hydratation › Huiles sèches | À arbitrer | 0 |
| Épilation › Après-épilation | Garder (1 produit), **D7** | 1 |
| Épilation › Crèmes dépilatoires, Épilateurs, Accessoires | À arbitrer. **Piste :** remplacer la colonne par un lien vers la **prestation d'épilation en cabine** et le gel post-épilation | 0 |

### Cheveux

| Lien actuel | Proposition | Produits |
|---|---|---:|
| Shampoings & soins › Shampoings traitants | Garder | 7 (12 sans R1) |
| Shampoings & soins › Après-shampoings | Garder, **D7** | 1 |
| Shampoings & soins › Masques capillaires | Garder, **D7** | 1 |
| Shampoings & soins › Sérums cheveux | Réorienter → type Sérum ∩ Cheveux si D3 (sérum HAIRLOSS, ampoules Ecrinal) ; sinon à arbitrer | 2 |
| Besoins › Chute de cheveux | Garder | 12 |
| Besoins › Pellicules | Réorienter → R1 | 6 |
| Besoins › Cuir chevelu sensible | Réorienter → R1, ou fusionner avec « Pellicules » | 6 |
| Besoins › Cheveux secs | À arbitrer : candidats Ecrinal masque, Björn Axén Repair (rangés ailleurs) | 0–2 |

### Solaire (nouvelle entrée)

Selon D6 : Solaire visage · Solaire corps · Solaire enfant · Teinté. Le lien « Solaire bébé », aujourd'hui sous *Bébé & Maman*, y est **réorienté** (spray pédiatrique D-Biotic).

### Univers en D1 (sans stock ou presque)

| Entrée › Colonne | Liens | Produits | Proposition |
|---|---|---:|---|
| K Beauty › Rituel coréen | Nettoyants, Essences & sérums, Masques tissu, Crèmes hydratantes | 0 coréen | À arbitrer. Le lien « Nettoyants » mène au rayon générique, sans aucun produit coréen : il est **trompeur**, et la recommandation est de le retirer de cette colonne (il est déjà servi sous Visage) |
| Maquillage › Teint, Yeux & sourcils, Lèvres | 9 liens | 1 | À arbitrer ; « Sourcils » → R3 |
| Bébé & Maman › Bébé | Soins du change, Toilette douce, Crèmes hydratantes, Solaire bébé | 3 | Toilette douce → gel surgras pédiatrique ; Crèmes hydratantes → crème émolliente pédiatrique ; Solaire bébé → Solaire ; Soins du change à arbitrer |
| Bébé & Maman › Maman | Grossesse, Allaitement, Vergetures | — | Grossesse → **collection** possible (soins compatibles grossesse : anti-taches de grossesse, Pulvobiotic, Spot Prevent) **à faire valider par un pharmacien**. Allaitement et Vergetures à arbitrer |
| Bucco-dentaire | 4 liens | 0 | À arbitrer |
| Compléments | Vitalité & immunité, Cheveux & ongles, Sommeil & stress, Digestion | 1 | Cheveux & ongles → gélules Ecrinal ; les trois autres à arbitrer |
| Promotions | Ventes flash, Jusqu'à -50 %, Fins de série, Derniers coups de cœur | 27 à prix barré | Un lien « Toutes les promotions » (27). Les quatre autres supposent des données qui n'existent pas (date de fin, taux, statut « fin de série ») : à arbitrer |

### Bilan

| | Liens |
|---|---:|
| Gardés (cible réelle avec produits) | 16 |
| Réorientés vers des produits existants | 19 |
| À arbitrer (aucun produit aujourd'hui, ou cible trompeuse) | 38 |
| **Supprimés d'office** | **0** |
| **Total** | **73** |

L'orientation 1 (« aucun lien vers « bientôt disponible » si des produits correspondants existent ») est respectée par les 19 réorientations. Parmi les 38 liens à arbitrer, 37 n'ont aucun produit correspondant ; le dernier (K Beauty › Nettoyants) en a, mais ils ne correspondent pas à ce que le lien promet.

## 6. Exigences techniques qui découlent de cette architecture

À développer après validation. Aucun de ces points n'est commencé.

1. **Cible explicite des liens du menu.** Un nœud de navigation déclare sa cible (univers, rayon, type, collection, marque ou promotion) au lieu de compter sur la coïncidence des slugs (`app/(site)/shop/[slug]/page.tsx`).
2. **Couple univers + rayon.** `peaux-seches`, `nettoyants`, `anti-taches` et `cremes-cicatrisantes` existent dans plusieurs univers. Aujourd'hui, « Visage › Peaux sèches » afficherait aussi les produits corps. Un lien doit pouvoir filtrer sur les deux à la fois.
3. **Contrôle des liens vides.** Le tableau de bord liste les liens du menu dont la cible a 0 produit publié. Le storefront applique les seuils de D1 et D7.
4. **Filtre marque généré depuis les données** (orientation 5). **Fait** : le filtre lit l'agrégat de facettes que `/marques` utilise déjà (`frontend/lib/storefront/brandFacets.ts`). `CATALOGUE_BRANDS` n'est plus lu à l'exécution. Il reste généré par `sync-cms`, et le champ CMS correspondant est signalé comme inutilisé.
5. **Rayon obligatoire pour publier** (D9). Sinon, le prochain import reproduira le cas Isdin.
6. **Notes** (orientation 6). Aujourd'hui, aucune étoile n'est affichée : elles n'apparaissent que si le nombre d'avis dépasse 0, et il vaut 0 partout. Deux problèmes restent :
   - le filtre « Meilleures ventes » sélectionne les produits notés 5, c'est-à-dire tous ;
   - les champs `rating` et `reviews` sont modifiables à la main, puis affichés sous le titre « Avis vérifiés ».

   Il faut un vrai signal de vente (quantités commandées) pour « Meilleures ventes », et des champs d'avis non modifiables tant qu'aucun système d'avis n'existe.

## 7. Grille de validation

| # | Décision | Recommandation | Validé |
|---|---|---|---|
| D1 | Univers sans stock (Bébé & Maman, Maquillage, Compléments, Bucco, K Beauty) | Seuil de 6 produits ou date de stock, sinon hors barre mais accessible | ☐ |
| D2 | Solaire dans la barre | Oui, en 4e position | ☐ |
| D3 | Champ « type de produit » | Oui : il permet les liens « Sérums », « Masques » sans faux rayons | ☐ |
| D4 | Collection Gamme | Oui, après la réparation de la navigation | ☐ |
| D5 | Sens de `peaux-sensibles` | « Peaux sensibles & rougeurs » | ☐ |
| D6 | Solaire subdivisé | Visage / Corps / Enfant / Teinté, après tri des 41 fiches | ☐ |
| D7 | Rayons de moins de 3 produits | Masqués du menu, conservés dans le modèle | ☐ |
| D8 | Catégorie Hygiène (0 produit) | La conserver dans l'enum, hors navigation ; l'hygiène vit sous Corps | ☐ |
| D9 | Rayon obligatoire pour publier | Oui | ☐ |
| R1 | Rayon Cuir chevelu & pellicules | Créer | ☐ |
| R2 | Rayon Hydratation | Créer | ☐ |
| R3 | Scinder `cheveux-ongles` → `cils-sourcils` + `cheveux-ongles` | Scinder | ☐ |
| — | 38 liens « à arbitrer » | Décision lien par lien (§ 5), avec le magasin | ☐ |
| — | 16 corrections produit « à vérifier » | Relecture par un pharmacien (CSV, colonne `confiance`) | ☐ |
