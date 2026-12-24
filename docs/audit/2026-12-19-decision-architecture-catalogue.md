# Document de décision — Architecture du catalogue et de la navigation

**Date :** 19 décembre 2026 — **révisé après revue contradictoire du 19 décembre 2026**
**Statut :** document de décision de référence (source de vérité cible).
**Aucune donnée CMS ni aucun code n'est modifié par ce document.**

> **Note de révision.** Cette version corrige les écarts relevés lors de la revue contradictoire : périmètre réel des 63 lignes `sûr` (47 Isdin + 16 autres, et non 50 Isdin), 17 lignes signalées `à vérifier` (16 reclassements + `#203`), dépendances R1/R2/R3 dans les lots, cibles de liens partagés, arithmétique R1 (6 et non 7 shampooings), seuil D7, séparation des lots automatiques et ordre d'exécution en 7 portes (§ 11). Elle intègre aussi la décision **C9** : tout produit doit avoir une image principale (objectif 216/216, 0 produit sans image). La cible complète des CSV reste une cible **après les 79 propositions** (63 `sûr` + 16 à valider), pas un état acquis par le seul P0 automatique.

**S'appuie sur :**
- `2026-12-18-audit-donnees-cms.md` — constat, chiffres, méthode ;
- `2026-12-18-corrections-produits.csv` — 216 produits, classement proposé ;
- `2026-12-18-arbitrage-magasin.md` — les 38 liens à trancher avec le magasin ;
- `2026-12-19-rayons-produits.csv` — annexe machine du livrable 4.

**Remplace** `2026-12-18-architecture-proposee.md` comme document de référence : il en reprend les propositions et y intègre les orientations actées le 19 décembre. Les documents d'audit restent la preuve et la fiche d'arbitrage reste l'outil de décision du magasin.

> **Règle de gouvernance.** Une correction automatique, une validation humaine et une décision métier ne se mélangent jamais : ni dans un même document, ni dans un même lot de migration. Voir § 8.

---

## 0. Décisions actées le 19 décembre 2026

| # | Décision | Statut |
|---|---|---|
| C1 | **Solaire** devient une entrée dédiée de la navigation principale. | Validé |
| C2 | Le **filtre marques** est généré depuis les marques réellement associées aux produits publiés. Aucune liste codée en dur. | Validé |
| C3 | **Navigation hybride :** univers → besoin → type de produit. On répond à « je cherche un sérum » *et* « je cherche un produit contre les taches ». | Validé |
| C4 | **Isdin** est visible dans la découverte des marques et ses 50 produits sont rattachés aux rayons (**47 via les lignes `sûr` + 3 via validation pharmacien : `#31`, `#39`, `#40`**). | Validé |
| C5 | **Meilleures ventes** ne s'appuie pas sur les notes. Le signal de vente réel est distingué des sélections éditoriales. | Validé |
| C6 | **Ordre de travail en 7 portes :** 1) validation de la grille § 10 (décisions métier) ; 2) arbitrage des 38 liens (magasin) ; 3) relecture des 17 lignes signalées (pharmacien) ; 4) application contrôlée du P0 (lot automatique `sûr` + lot humain signé, séparés) ; 5) vérification de la navigation (univers + rayon) ; 6) P1 puis P2 (6a/6b) après validation P0 et vérification navigation ; 7) homepage P3 une fois le catalogue cohérent. Voir § 11. | Validé |
| C7 | **Trois voies séparées** : automatique / validation humaine / décision métier. | Validé |
| C8 | La **refonte de la homepage** n'est pas lancée avant la cohérence catalogue ↔ navigation. | Validé |
| C9 | **Tout produit doit avoir une image principale** (`image`) : objectif **216/216**, **0 produit sans image** ; l'image devient obligatoire dans le CMS et le backfill des 77 produits sans photo est planifié en porte 6b. | Validé (décision utilisateur, 19/12/2026) |

---

## 1. [Livrable 1] Arbre des catégories

### 1.1 Principe : une dimension, un rôle

Aujourd'hui, `subCategory` (« rayon ») porte à lui seul des préoccupations, des formes, des actifs, des moments et des zones. C'est la cause de fond des 55 liens morts.

| Dimension | Répond à | Où | Combien par produit | Rôle dans la navigation |
|---|---|---|---|---|
| **Univers** | Où sur le corps ? | `products.category` (existant, enum) | 1, obligatoire | Barre de navigation |
| **Rayon** | Pour quel problème ? | `products.subCategory` (existant, enum) | 1, **obligatoire pour publier** (D9, à valider) | Colonnes du méga-menu, `/shop/<rayon>` |
| **Type de produit** | Sous quelle forme ? | **nouveau champ** `productType` (C3) | 1 | Filtre dans les pages, liens « Sérums », « Masques » |
| **Gamme** | Quelle ligne commerciale ? | **nouvelle collection** `ranges` (D4) | 0 ou 1 | Pages de marque, routines, fiches |
| **Collection éditoriale** | Quel thème transversal ? | `collections-page` (existe, choix manuel) | 0 à n | Liens « Vitamine C », « Nuit », « Grossesse » |
| **Marque** | Qui fabrique ? | `brand` → collection `brands` (existe) | 1 | `/marques`, filtre généré (C2) |

**Invariants :**
- Un produit a **1 univers** et **1 rayon** cibles ; le caractère obligatoire du rayon pour publier est soumis à **D9** (à valider en porte 1).
- Un lien du menu déclare **explicitement** sa cible (univers, rayon, rayon ∩ univers, type, collection, marque, promotion, page). Il ne dépend plus de la coïncidence entre un slug de menu et un slug de rayon.
- Le CMS peut vérifier qu'il existe des produits publiés derrière chaque lien.
- On ne crée pas de rayon pour faire disparaître une erreur : « Vitamine C » et « Nuit » sont des collections ; « Sérums » est un type ; seuls les vrais problèmes de peau/cheveux avec du stock sont des rayons.
- **Aucune correction automatique ne préjuge d'une décision métier encore ouverte** (R1, R2, R3, D1, D5, D6, D7, D8, D9). Une décision non validée laisse le lien hors menu ou sur un repli documenté, jamais dans une cible devinée.
- **C9 — image obligatoire :** tout produit doit avoir une **image principale** (`image`) renseignée et résolvable ; la galerie reste optionnelle. État au 20/12/2026 : la validation CMS est **active** (création publiée, passage en publié et publication groupée refusés sans photo) et le lot LRP de 21 produits est **rattaché** ; il reste **56 produits publiés sans photo** (Isdin 50, La Roche-Posay 3, Héliabrine 3), faute de visuels disponibles. Le placeholder d'affichage reste un secours technique, jamais une conformité catalogue. Critère final : **216/216 produits avec image, 0 sans image**.

### 1.2 Arbre cible

**Niveau 0 — Univers** (colonne `products.category`, 9 valeurs existantes)
**Niveau 1 — Rayon** (colonne `products.subCategory`, 19 valeurs actuelles ; **20 si R3 est validée et migrée** ; 22 au maximum si R1 et R2 le sont aussi)
**Niveau 2 — Type de produit** (`productType`, nouveau, décision C3)

Les effectifs ci-dessous sont la **cible après les 79 propositions du CSV** (63 reclassements `sûr` + 16 reclassements `à vérifier`). Après le seul lot automatique (63 lignes, hypothèse R3 migrée ; 60 sinon), les effectifs intermédiaires diffèrent (voir § 4.2 et § 4.3).

```
Univers Visage (106)
├─ Acné & imperfections ............ purifiants (18)
├─ Anti-âge & fermeté .............. anti-age (21)
├─ Taches & éclat .................. anti-taches ∩ Visage (14)
├─ Peaux sèches & atopiques ........ peaux-seches ∩ Visage (14)
├─ Peaux sensibles & rougeurs ...... peaux-sensibles (11)          [libellé D5]
├─ Cicatrisants & réparateurs ...... cremes-cicatrisantes ∩ Visage (5)
├─ Nettoyants ...................... nettoyants ∩ Visage (7)
├─ Démaquillants ................... demaquillants (4)
├─ Peelings & exfoliants ........... peelings-doux (11)
└─ Cils & sourcils ................. cils-sourcils ∩ Visage (1)    [R3, à valider]
   + R2 hypothétique : hydratation — 8 candidats par transfert depuis les rayons ci-dessus
     (#31, #39, #40, #41, #220, #221, #141, #142) ; total Visage inchangé (106) [à valider]

Univers Corps (38)
├─ Mains & pieds ................... soins-mains-pieds (14)
├─ Peaux sèches & atopiques ........ peaux-seches ∩ Corps (7)
├─ Laits & baumes corps ............ laits-corps (4)
├─ Hygiène intime .................. hygiene-intime (4)
├─ Nettoyants ...................... nettoyants ∩ Corps (4)
├─ Taches & éclat .................. anti-taches ∩ Corps (2)
├─ Cicatrisants & réparateurs ...... cremes-cicatrisantes ∩ Corps (2)
└─ Épilation & après ............... apres-epilation (1)           [D7]

Univers Cheveux (26)
├─ Chute de cheveux ................ chute-de-cheveux (12)
├─ Shampooings traitants ........... shampooings-traitants (12 ; 6 si R1)
├─ Cuir chevelu & pellicules ....... cuir-chevelu (R1, 6)          [à valider]
├─ Après-shampooing ................ apres-shampoings (1)          [D7]
└─ Masques capillaires ............. masques-capillaires (1)       [D7]
   R1 déplace 6 produits de shampooings-traitants (12 → 6), total Cheveux inchangé (26).

Univers Solaire (41)
└─ Solaire ......................... solaire (41)                  [D6 : subdivision par filtres/type, pas par nouveaux rayons]
   + 1 produit Baby & Mom dans le rayon solaire (spray pédiatrique #148, ligne à vérifier)

Univers Baby & Mom (3)                                             [D1]
├─ Peaux sèches & atopiques ........ peaux-seches ∩ Baby & Mom (2 : #146, #147 à vérifier)
└─ Solaire ......................... solaire ∩ Baby & Mom (1 : #148 à vérifier)

Univers Maquillage (1)                                             [D1]
└─ Cils & sourcils ................. cils-sourcils ∩ Maquillage (1)

Univers Compléments alimentaires (1)                               [D1]
└─ Cheveux & ongles ................ cheveux-ongles (1)

Univers Bucco-Dentaire (0)                                         [D1]
Univers Hygiène (0) — hors barre, l'hygiène vit sous Corps        [D8]
```

> Les 3 produits Baby & Mom (`#146`, `#147`, `#148`) sont dans les 16 reclassements `à vérifier`. Tant qu'ils ne sont pas signés et appliqués, **Baby & Mom = 0** et les trois liens Bébé de § 3.2 n'ont aucun produit.

**Transverse (pas des catégories de produits) :**
- **Promotions** : filtre rapide `/shop/soldes` (27 produits à prix barré), pas un univers.
- **Collections éditoriales** : Vitamine C (5), Nuit (5 — composition à sourcer, l'audit n'en cite que 3), Contour des yeux (2), Grossesse (à valider pharmacien).
- **Marques** : collection `brands`, pages `/marques/<slug>`.
- **Gammes** : collection `ranges` (D4).
- **K Beauty** : regroupement de menu sans produit coréen → décision D1 / arbitrage.

**Effectifs cibles après les 79 lignes du CSV (63 `sûr` + 16 `à vérifier`) :** Visage 106 · Solaire 41 · Corps 38 · Cheveux 26 · Baby & Mom 3 · Compléments alimentaires 1 · Maquillage 1 · Bucco-Dentaire 0 · Hygiène 0. Total 216. **Après le seul P0 automatique (63 lignes si R3 migrée ; 60 sinon), voir le tableau intermédiaire § 4.3.**

---

## 2. [Livrable 2] Liste cible des rayons

### 2.1 Rayons du CSV proposé — cible après les 79 lignes, sous réserve des décisions D5–D9 et de R3

Le CSV `2026-12-18-corrections-produits.csv` applique déjà la scission R3 (`cils-sourcils` + `cheveux-ongles`) et place les 16 reclassements `à vérifier` dans leur cible proposée. Les effectifs ci-dessous supposent donc **R3 validée/migrée et les 16 reclassements signés et appliqués** ; ils ne sont pas acquis par le seul lot automatique.

| # | Slug | Libellé cible | Univers (répartition) | Total | Statut |
|---:|---|---|---|---:|---|
| 1 | `solaire` | Solaires | Solaire 41 · Baby & Mom 1 (`#148` à vérifier) | 42 | Existant · D6 |
| 2 | `peaux-seches` | Peaux sèches & atopiques | Visage 14 · Corps 7 · Baby & Mom 2 (`#146`, `#147` à vérifier) | 23 | Existant, partagé |
| 3 | `anti-age` | Anti-âge & fermeté | Visage 21 | 21 | Existant |
| 4 | `purifiants` | Acné & imperfections | Visage 18 | 18 | Existant |
| 5 | `anti-taches` | Taches & éclat | Visage 14 · Corps 2 | 16 | Existant, partagé |
| 6 | `soins-mains-pieds` | Mains & pieds | Corps 14 | 14 | Existant |
| 7 | `chute-de-cheveux` | Chute de cheveux | Cheveux 12 | 12 | Existant |
| 8 | `shampoings-traitants` | Shampooings traitants | Cheveux 12 (6 si R1) | 12 | Existant |
| 9 | `peaux-sensibles` | Peaux sensibles & rougeurs (reco. D5) | Visage 11 | 11 | Existant · libellé à trancher |
| 10 | `nettoyants` | Nettoyants | Visage 7 · Corps 4 | 11 | Existant, partagé |
| 11 | `peelings-doux` | Peelings & exfoliants | Visage 11 | 11 | Existant |
| 12 | `cremes-cicatrisantes` | Cicatrisants & réparateurs | Visage 5 · Corps 2 | 7 | Existant, partagé |
| 13 | `demaquillants` | Démaquillants | Visage 4 | 4 | Existant |
| 14 | `hygiene-intime` | Hygiène intime | Corps 4 | 4 | Existant |
| 15 | `laits-corps` | Laits & baumes corps | Corps 4 | 4 | Existant |
| 16 | `cils-sourcils` | Cils & sourcils | Visage 1 · Maquillage 1 | 2 | **Nouveau slug** (R3) — **à valider + migration enum séparée** |
| 17 | `cheveux-ongles` | Cheveux & ongles (compléments) | Compléments alimentaires 1 | 1 | **Réaffecté** (R3) — le slug servait « Cils & sourcils » ; à valider |
| 18 | `apres-epilation` | Épilation & après | Corps 1 | 1 | Existant · D7 (masqué si < 3) |
| 19 | `apres-shampoings` | Après-shampooing | Cheveux 1 | 1 | Existant · D7 (masqué si < 3) |
| 20 | `masques-capillaires` | Masques capillaires | Cheveux 1 | 1 | Existant · D7 (masqué si < 3) |

**Total : 20 rayons si R3 est validée et migrée ; 19 sinon ; 22 au maximum avec R1 et R2.** (19 valeurs actuelles de l'enum, dont `cheveux-ongles` scindé en deux.) Les totaux ci-dessus sont **hors R1/R2** : si R1 est validée, `shampoings-traitants` passe de 12 à 6 et `cuir-chevelu` en porte 6a ; si R2 est retenue, voir les transferts § 2.2.

### 2.2 Rayons candidats (décisions à prendre — aucun slug R1/R2 dans le CSV)

| Id | Slug proposé | Libellé | Produits candidats | Sert les liens | Décision |
|---|---|---|---:|---|---|
| **R1** | `cuir-chevelu` | Cuir chevelu & pellicules | 6 : Kerium ×3 (`#253`, `#255`, `#256`), DS+ base lavante et lotion (`#121`, `#122`), sérum apaisant Ecrinal (`#246`) | « Pellicules », « Cuir chevelu sensible » (à fusionner ou distinguer) | À valider |
| **R2** | `hydratation` | Hydratation | 8 : Isdin Hyaluronic ×4 (`#31`, `#39`, `#40`, `#41`), Héliabrine Hydra-Perlée / Hydra-Satinée (`#220`, `#221`), D-Biotic crème et baume (`#141`, `#142`) | « Hydratants » ×2, « Crèmes hydratantes » ×2 | À valider — **option recommandée : collection/filtre plutôt que rayon** (voir § 10) |

> R1, R2 et R3 modifient l'enum `subCategory` (Postgres). Chaque ajout exige une migration SQL appliquée manuellement (`scripts/deploy.sh` refuse les migrations). **Ne pas mélanger** cette migration d'architecture avec les corrections de données P0.
>
> Le CSV contient déjà les **produits candidats** R1 et R2 avec une cible de repli : R1 déplacerait 6 produits depuis `shampoings-traitants` (12 → 6), R2 déplacerait 8 produits depuis `peaux-seches` (−5), `purifiants` (−1), `peaux-sensibles` (−1) et `anti-age` (−1), sans changer le total Visage (106). Ces déplacements relèvent d'une **seconde passe distincte**, conditionnée par la décision de l'étape 1. Les 3 lignes R3 (`#204`, `#274` vers `cils-sourcils`, `#233` vers `cheveux-ongles`) ne peuvent pas être exécutées avant validation et migration de R3.
>
> **R2 et le principe § 1.1.** « Hydratation » est un besoin/bénéfice, pas un problème de peau/cheveux avec du stock. Si R2 est retenue comme rayon, modifier explicitement le principe § 1.1 ; sinon la porter en collection, filtre ou `productType`, sans migration d'enum.

### 2.3 Règles d'affichage

- Un rayon de **moins de 3 produits publiés** n'apparaît pas dans le menu ; il reste accessible par lien direct ; il réapparaît dès le seuil atteint (**D7**, à valider). Si D7 est validée, les rayons `apres-epilation` (1), `apres-shampoings` (1), `masques-capillaires` (1), `cils-sourcils` (2) et `cheveux-ongles` (1) sont **hors méga-menu** malgré leur cible proposée.
- Un univers reste dans la barre s'il compte **au moins 6 produits publiés**, ou si une date d'arrivée du stock est connue ; sinon il sort de la barre mais reste accessible par lien direct (**D1**, à valider).
- Un rayon partagé entre plusieurs univers (tableau 2.1) **doit toujours être filtré avec son univers** dans le menu (« Visage › Peaux sèches » ne doit pas afficher les produits Corps).

---

## 3. [Livrable 3] Correspondance menu → cible

### 3.1 Structure du menu cible

> Menu **cible conditionnel** : ne sera publié qu'après les portes 1 à 3 et avec les cibles explicites de § 9. Les liens marqués `*` sont des rayons `< 3` produits : si D7 est validée, ils restent accessibles par lien direct mais **ne figurent pas dans les colonnes du menu** tant que le seuil n'est pas atteint.

| Univers | Colonne | Liens cibles |
|---|---|---|
| **Visage** | Préoccupations | Acné & imperfections · Anti-âge & fermeté · Taches & éclat · Peaux sèches & atopiques · Peaux sensibles & rougeurs · Hydratation (R2, conditionnel) · Cicatrisants & réparateurs |
| | Nettoyer & exfolier | Nettoyants · Démaquillants · Peelings & exfoliants |
| | Par type (D3) | Sérums · Masques · Crèmes |
| | Thèmes (collections) | Vitamine C · Nuit · Contour des yeux |
| **Corps** | Hygiène | Gels & huiles lavants · Savon dermatologique · Hygiène intime |
| | Soins ciblés | Crèmes cicatrisantes ∩ Corps · Soins mains & pieds |
| | Hydratation | Laits corps · Baumes réparateurs (cible large à préciser : `peaux-seches ∩ Corps` inclut aussi des laits/crèmes) |
| | Épilation | Après-épilation* (+ prestation cabine si décidée) |
| **Cheveux** | Besoins | Chute de cheveux · Cuir chevelu & pellicules (R1, conditionnel) |
| | Shampooings & soins | Shampooings traitants · Après-shampooings* · Masques capillaires* · Sérums cheveux (type, backfill `productType` requis) |
| **Solaire** | Selon D6 | Subdivision D6 à modéliser par filtres / `productType` / collections, **sans nouveaux rayons `subCategory`** ; `#148` classé Baby & Mom (à vérifier), donc « Solaire enfant » dans l'univers Solaire = 0 aujourd'hui |
| **Promotions** | — | Toutes les promotions (filtre `/shop/soldes`, 27 produits) |
| **Univers D1** | — | Bébé & Maman · Maquillage · Compléments alimentaires · Bucco-dentaire — entrée hors barre tant que le seuil n'est pas atteint. **K Beauty** : pas un univers de l'enum, 0 produit coréen → décision magasin (retrait ou page dédiée), ne pas le modéliser comme univers. |

> **Règle de couple appliquée** : tout lien vers un rayon partagé (`peaux-seches`, `nettoyants`, `anti-taches`, `cremes-cicatrisantes`, `cils-sourcils`, `solaire`) déclare **(univers, rayon)**. Les liens « Gels & huiles lavants » / « Savon dermatologique » (même cible `nettoyants ∩ Corps = 4`) et « Toilette douce » / « Crèmes hydratantes » (même cible `peaux-seches ∩ Baby & Mom = 2`) doivent être fusionnés ou distingués par une cible plus fine décidée en porte 2. Idem pour « Pellicules » / « Cuir chevelu sensible » (même cible R1 = 6), « Sourcils » / « Mascara » (même cible `cils-sourcils ∩ Maquillage` = 1, le mascara Toleriane : aucun produit sourcils dans cet univers, à trancher) et « Baumes réparateurs » (cible large `peaux-seches ∩ Corps` = 7 à préciser).

### 3.2 Table complète des 73 liens actuels

Légende : **Gardé** = cible déjà réelle ; **Réorienté** = des produits existent sous une autre cible ; **À arbitrer** = aucun produit aujourd'hui, question commerciale (fiche magasin, n° indiqué).

#### Visage (16 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Nettoyants › Eaux micellaires | Réorienté | Rayon `demaquillants` | 4 |
| Nettoyants › Gels moussants | Réorienté | Rayon `nettoyants` ∩ Visage | 7 |
| Nettoyants › Démaquillants | Gardé | Rayon `demaquillants` | 4 |
| Nettoyants › Lotions toniques | À arbitrer (n° 5) | — | 0 |
| Sérums › Anti-taches | Gardé (déplacer en Préoccupations) | Rayon `anti-taches` ∩ Visage | 14 |
| Sérums › Anti-âge | Gardé (déplacer en Préoccupations) | Rayon `anti-age` | 21 |
| Sérums › Hydratants | Réorienté | R2 `hydratation` (8 candidats ; repli à préciser si R2 rejetée) | 8 |
| Sérums › Vitamine C | Réorienté | Collection éditoriale « Vitamine C » | 5 |
| Crèmes › Peaux sèches | Gardé | Rayon `peaux-seches` ∩ Visage | 14 |
| Crèmes › Peaux sensibles | Gardé | Rayon `peaux-sensibles` | 11 |
| Crèmes › Contour des yeux | Réorienté | Collection « Contour des yeux » | 2 |
| Crèmes › Nuit | Réorienté | Collection « Nuit » | 5 |
| Masques › Purifiants | Gardé (déplacer en Préoccupations) | Rayon `purifiants` ∩ Visage | 18 |
| Masques › Hydratants | Réorienté | R2 `hydratation` ou type Masque (D3) — cible à compter | — |
| Masques › Peelings doux | Gardé (déplacer en Nettoyer & exfolier) | Rayon `peelings-doux` | 11 |
| Masques › Patchs | À arbitrer (n° 6) | — | 0 |

#### Cheveux (8 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Shampooings & soins › Shampooings traitants | Gardé | Rayon `shampooings-traitants` ∩ Cheveux | 12 (6 si R1) |
| Shampooings & soins › Après-shampooings | Gardé | Rayon `apres-shampoings` (D7) | 1 |
| Shampooings & soins › Masques capillaires | Gardé | Rayon `masques-capillaires` (D7) | 1 |
| Shampooings & soins › Sérums cheveux | Réorienté | Type `productType` = Sérum ∩ Cheveux (D3) | 2 |
| Besoins › Chute de cheveux | Gardé | Rayon `chute-de-cheveux` | 12 |
| Besoins › Pellicules | Réorienté | R1 `cuir-chevelu` | 6 |
| Besoins › Cheveux secs | À arbitrer (n° 7) | 2 produits candidats | 0–2 |
| Besoins › Cuir chevelu sensible | Réorienté | R1 `cuir-chevelu` (ou fusion avec Pellicules) | 6 |

#### Corps (17 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Hygiène › Gels et huiles lavants | Réorienté | Rayon `nettoyants` ∩ Corps | 4 |
| Hygiène › Savon dermatologique | Réorienté | Rayon `nettoyants` ∩ Corps (ou fusion avec le précédent) | 4 |
| Hygiène › Déodorants | À arbitrer (n° 8) | — | 0 |
| Hygiène › Anti-transpirants | À arbitrer (n° 9) | — | 0 |
| Hygiène › Hygiène intime | Gardé | Rayon `hygiene-intime` | 4 |
| Soins ciblés › Crèmes cicatrisantes | Gardé | Rayon `cremes-cicatrisantes` ∩ Corps | 2 |
| Soins ciblés › Cellulite & vergetures | À arbitrer (n° 10) | — | 0 |
| Soins ciblés › Huiles & crèmes minceur | À arbitrer (n° 11) | — | 0 |
| Soins ciblés › Soins mains & pieds | Gardé | Rayon `soins-mains-pieds` | 14 |
| Hydratation › Laits corps | Gardé | Rayon `laits-corps` | 4 |
| Hydratation › Baumes réparateurs | Réorienté | Rayon `peaux-seches` ∩ Corps (cible large : inclut laits/crèmes) | 7 |
| Hydratation › Gommages & exfoliants | À arbitrer (n° 12) | — | 0 |
| Hydratation › Huiles sèches | À arbitrer (n° 13) | — | 0 |
| Épilation › Crèmes dépilatoires | À arbitrer (n° 14) | Piste : prestation cabine | 0 |
| Épilation › Épilateurs | À arbitrer (n° 15) | Piste : prestation cabine | 0 |
| Épilation › Après-épilation | Gardé | Rayon `apres-epilation` (D7) | 1 |
| Épilation › Accessoires | À arbitrer (n° 16) | Piste : prestation cabine | 0 |

#### K Beauty (4 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Rituel coréen › Nettoyants | À arbitrer (n° 17) | **Cible trompeuse** : retire de la colonne ; ces nettoyants relèvent de Visage/Corps | 0 coréen |
| Rituel coréen › Essences & sérums | À arbitrer (n° 18) | — | 0 |
| Rituel coréen › Masques tissu | À arbitrer (n° 19) | — | 0 |
| Rituel coréen › Crèmes hydratantes | À arbitrer (n° 20) | — | 0 |

#### Maquillage (9 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Teint › Fond de teint | À arbitrer (n° 21) | — | 0 |
| Teint › Correcteurs | À arbitrer (n° 22) | — | 0 |
| Teint › Poudres | À arbitrer (n° 23) | — | 0 |
| Yeux & sourcils › Mascaras | À arbitrer (n° 24) | `cils-sourcils` ∩ Maquillage (mascara Toleriane) — même cible que « Sourcils » | 1 après R3 |
| Yeux & sourcils › Eyeliners | À arbitrer (n° 25) | — | 0 |
| Yeux & sourcils › Sourcils | Réorienté | Rayon `cils-sourcils` ∩ Maquillage (R3) — contient en fait le mascara | 1 |
| Lèvres › Rouges à lèvres | À arbitrer (n° 26) | — | 0 |
| Lèvres › Baumes teintés | À arbitrer (n° 27) | — | 0 |
| Lèvres › Gloss | À arbitrer (n° 28) | — | 0 |

#### Bébé & Maman (7 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Bébé › Soins du change | À arbitrer (n° 29) | — | 0 |
| Bébé › Toilette douce | Réorienté | Rayon `peaux-seches` ∩ Baby & Mom (gel surgras `#147`, **à vérifier**) | 2 après `#146`–`#147` |
| Bébé › Crèmes hydratantes | Réorienté | Rayon `peaux-seches` ∩ Baby & Mom (crème émolliente `#146`, **à vérifier**) | 2 après `#146`–`#147` |
| Bébé › Solaire bébé | Réorienté | Rayon `solaire` ∩ Baby & Mom (spray `#148`, **à vérifier**) | 1 après `#148` |
| Maman › Grossesse | Réorienté | Collection « Grossesse » — **validation pharmacien requise** | à confirmer |
| Maman › Allaitement | À arbitrer (n° 30) | — | 0 |
| Maman › Vergetures | À arbitrer (n° 31) | — | 0 |

#### Bucco-dentaire (4 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Dentifrices | À arbitrer (n° 32) | — | 0 |
| Brosses à dents | À arbitrer (n° 33) | — | 0 |
| Bains de bouche | À arbitrer (n° 34) | — | 0 |
| Fil dentaire | À arbitrer (n° 35) | — | 0 |

#### Compléments alimentaires (4 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Vitalité & immunité | À arbitrer (n° 36) | — | 0 |
| Cheveux & ongles | Réorienté | Rayon `cheveux-ongles` (gélules Ecrinal `#233`, R3 + migration) | 1 après R3 |
| Sommeil & stress | À arbitrer (n° 37) | — | 0 |
| Digestion | À arbitrer (n° 38) | — | 0 |

#### Promotions (4 liens)

| Lien actuel | Statut | Cible proposée | Produits |
|---|---|---|---:|
| Ventes flash | À arbitrer (n° 1) | Piste : remplacer les 4 liens par « Toutes les promotions » → `/shop/soldes` | 27 |
| Jusqu'à -50 % | À arbitrer (n° 2) | Idem | 27 |
| Fins de série | À arbitrer (n° 3) | Idem | 27 |
| Derniers coups de cœur | À arbitrer (n° 4) | Idem | 27 |

**Lecture des compteurs.** Les colonnes « Produits » décrivent la cible après les 79 lignes et les décisions applicables ; elles ne signifient pas que le lien est prêt après le seul lot automatique. Sont conditionnels : `Hydratants`/`Masques Hydratants` (R2 ou D3), `Pellicules`/`Cuir chevelu sensible` (R1), `Sérums cheveux` (backfill `productType`), `Sourcils`/`Mascara` et `Cheveux & ongles` (R3 + migration), les 3 liens `Bébé` (`#146`–`#148` à vérifier), `Grossesse` (pharmacien + collection) et `Vitamine C`/`Nuit`/`Contour des yeux` (collections à vérifier). Sous D7, les **rayons** `apres-shampoings`, `masques-capillaires`, `apres-epilation`, `cils-sourcils` et `cheveux-ongles` restent hors menu (et les liens correspondants ne sont pas publiés) tant que le seuil de 3 n'est pas atteint. Les doublons de cible signalés en § 3.1 sont tranchés en porte 2.

### 3.3 Bilan

| | Liens |
|---|---:|
| Gardés (cible réelle avec produits) | 16 |
| Réorientés vers des produits existants | 19 |
| À arbitrer (décision magasin) | 38 |
| Supprimés d'office | 0 |
| **Total** | **73** |

---

## 4. [Livrable 4] Correspondance rayon → produits

**Annexe machine :** `2026-12-19-rayons-produits.csv` (216 lignes, séparateur `;`, UTF-8 BOM).
Colonnes : `rayon_propose`, `univers_propose`, `id`, `marque`, `nom`, `categorie_actuelle`, `rayon_actuel`, `statut`, `confiance`.

C'est l'**annexe de la cible complète** : une ligne par produit, univers cible + rayon cible, après les 79 propositions (63 `sûr` + 16 `à vérifier`). Il reprend le CSV de corrections sans en modifier les décisions ; il ajoute l'indexation par rayon, mais **ne doit pas être appliqué tel quel** : le lot automatique filtre `change=oui & confiance=sûr` (63 lignes), hors lignes dépendant de R3 tant que R3 n'est pas migrée, et le lot humain applique les lignes signées séparément. Joindre le CSV de corrections pour le motif et les actions de fiche.

### 4.1 Vue d'ensemble — cible après les 79 lignes, hors R1/R2 (sous réserve R3 et validation pharmacien)

| Rayon | Univers (répartition) | Total |
|---|---|---:|
| `solaire` | Solaire 41 · Baby & Mom 1 | 42 |
| `peaux-seches` | Visage 14 · Corps 7 · Baby & Mom 2 | 23 |
| `anti-age` | Visage 21 | 21 |
| `purifiants` | Visage 18 | 18 |
| `anti-taches` | Visage 14 · Corps 2 | 16 |
| `soins-mains-pieds` | Corps 14 | 14 |
| `chute-de-cheveux` | Cheveux 12 | 12 |
| `shampoings-traitants` | Cheveux 12 | 12 |
| `peaux-sensibles` | Visage 11 | 11 |
| `nettoyants` | Visage 7 · Corps 4 | 11 |
| `peelings-doux` | Visage 11 | 11 |
| `cremes-cicatrisantes` | Visage 5 · Corps 2 | 7 |
| `demaquillants` | Visage 4 | 4 |
| `hygiene-intime` | Corps 4 | 4 |
| `laits-corps` | Corps 4 | 4 |
| `cils-sourcils` | Visage 1 · Maquillage 1 | 2 |
| `apres-epilation` | Corps 1 | 1 |
| `apres-shampoings` | Cheveux 1 | 1 |
| `cheveux-ongles` | Compléments alimentaires 1 | 1 |
| `masques-capillaires` | Cheveux 1 | 1 |
| **Total** | | **216** |

### 4.2 Points de vigilance

- **Six rayons sont partagés entre plusieurs univers** : `peaux-seches`, `nettoyants`, `anti-taches`, `cremes-cicatrisantes`, `cils-sourcils`, `solaire`. Un lien de menu doit porter le couple **(univers, rayon)**, sinon « Visage › Nettoyants » affichera aussi les 4 nettoyants Corps. Cette règle s'applique même quand l'un des deux côtés est vide (ex. « Solaire enfant » dans l'univers Solaire = 0).
- **Isdin** : les 50 produits passent de « sans rayon » à un rayon (dont 23 solaires, 7 anti-âge, 5 peaux sèches, 4 mains & pieds, 3 peelings, 2 nettoyants, 2 purifiants, 1 démaquillant, 1 anti-taches, 1 peaux sensibles, 1 cicatrisant). **Dont 47 dans les 63 lignes `sûr` et 3 dans les 16 `à vérifier` (`#31`, `#39`, `#40`)**. C'est ce qui rend la marque visible dans les rayons, sous réserve de la validation de ces 3 lignes.
- **Les slugs R1 et R2 ne figurent pas dans le CSV, mais leurs produits candidats y sont** avec une cible de repli : R1 déplacerait 6 produits (`#253`, `#255`, `#256`, `#121`, `#122`, `#246`) depuis `shampoings-traitants` (12 → 6) ; R2 déplacerait 8 produits (`#31`, `#39`, `#40`, `#41`, `#220`, `#221`, `#141`, `#142`) depuis `peaux-seches` (−5), `purifiants` (−1), `peaux-sensibles` (−1) et `anti-age` (−1). Seconde passe distincte, hors P0.
- **R3 est déjà appliquée dans le CSV cible** (`#204`, `#274` → `cils-sourcils` ; `#233` → `cheveux-ongles`) : ces 3 lignes sont dans les 63 `sûr` mais **ne peuvent pas être exécutées avant validation et migration R3**. À isoler dans un lot technique séparé.
- **17 lignes portent `confiance = à vérifier`** : 16 reclassements (`change=oui`) + `#203` (marque seule, pas de changement de rayon). Elles restent en attente de signature pharmacien et ne doivent pas être appliquées avant.

### 4.3 État après le seul lot automatique (63 lignes `sûr`)

Ce tableau suppose R3 déjà migrée pour les 3 lignes concernées ; il montre que le P0 automatique **ne suffit pas** à atteindre la cible.

| État | Visage | Solaire | Corps | Cheveux | Baby & Mom | Compléments | Maquillage | Sans rayon |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Cible après 79 lignes | 106 | 41 | 38 | 26 | 3 | 1 | 1 | 0 |
| Après 63 lignes `sûr` seules | 104 | 43 | 40 | 27 | 0 | 1 | 1 | **3** (`#31`, `#39`, `#40`) |

> Les effectifs « après 63 » sont intermédiaires et ne satisfont ni « 0 produit sans rayon », ni « Isdin 50 rattachés », ni « Baby & Mom 3 ». Ces critères sont atteints **après application du lot humain signé** (16 reclassements), et seulement si chaque ligne est acceptée ou dispose d'un repli explicitement décidé.

---

## 5. [Livrable 5] Gestion des marques

### 5.1 État actuel

- Modèle : collection `brands` (`name`, `slug`, `logo`), relation `products.brand` (existant).
- **Filtre marque** : corrigé côté storefront (`frontend/lib/storefront/brandFacets.ts`) — il lit désormais l'agrégat de facettes `/api/catalogue/facets`, donc les marques réellement en stock. La liste `CATALOGUE_BRANDS` (10 marques célèbres, dont 9 hors stock) **n'est plus lue à l'exécution**.
- **Reste à finir** : `CATALOGUE_BRANDS` est toujours généré dans `frontend/data/catalogue.ts` par `sync-cms`, et le champ CMS correspondant est signalé inutilisé. Une liste codée en dur subsiste donc dans le dépôt.
- **Isdin** : 50 produits, première marque du catalogue, absente du filtre historique et des rayons avant corrections.
- **Novexpert** : mise en avant sur la page d'accueil, 0 produit, page marque vide.
- **Héliabrine / Helixience** : `#202` et `#203` rattachés à Héliabrine mais photos et descriptions Helixience (WHITESPHERE) — doublon/erreur de marque probable.

### 5.2 Règles décidées (C2, C4)

1. **Une seule source** : la relation `products.brand` + les produits publiés non arrêtés.
2. **Le filtre marques** est la liste des marques ayant ≥ 1 produit publié, avec leur nombre, triée en français. Aucune marque sans produit n'apparaît.
3. **La page `/marques`** et les pages `/marques/<slug>` ne listent que les marques avec produit ; une marque sans produit renvoie un état vide honnête (pas de mise en avant).
4. **Isdin doit apparaître** dans `/marques`, le filtre et les rayons (via le classement des 50 produits Isdin : 47 lignes `sûr` + 3 lignes `à vérifier` `#31`, `#39`, `#40`).
5. **Pas de liste en dur** : supprimer `CATALOGUE_BRANDS` de `sync-cms` et neutraliser le champ CMS inutilisé ; le filtre lit `/api/catalogue/facets` (déjà fait).
6. **Marque = relation**, jamais du texte libre ; le nom de marque affiché sur la carte produit vient de la relation.

### 5.3 Actions

| Action | Voie | Prérequis |
|---|---|---|
| Appliquer les 47 corrections Isdin `sûr` (rayon + catégorie) | Automatique | CSV `sûr` ; hors `#31`, `#39`, `#40` |
| Faire valider `#31`, `#39`, `#40` (classement Isdin) | Validation humaine | Pharmacien + décision R2 (étape 1) |
| Tracer `#202`/`#203` : Héliabrine ou Helixience ? | Validation humaine | Pharmacien |
| Retirer Novexpert des mises en avant homepage tant que 0 produit | Éditoriale / P3 homepage | Décision éditoriale + C8 (cohérence catalogue ↕ navigation) |
| Supprimer la génération de `CATALOGUE_BRANDS` et le champ CMS | Technique | P1 |
| Vérifier qu'aucune marque publiée n'a 0 produit affiché | Contrôle | P1 |

**Marques du catalogue (216 produits) :** Isdin 50 · DCP 35 · Héliabrine 30 · D-Biotic 29 · La Roche-Posay 24 · HTCeutic 17 · LCP 16 · Ecrinal 12 · Herôme 2 · Björn Axén 1. *(Les corrections de classement ne modifient pas les effectifs par marque ; `#202`/`#203` restent à arbitrer côté marque.)*

---

## 6. [Livrable 6] Gestion des gammes

### 6.1 Proposition de modèle

- **Nouvelle collection `ranges`** : `name`, `brand` (relation), `slug`, `description`, `order`, `image`.
- **Champ `products.range`** facultatif (relation vers `ranges`).
- **Critère** : au moins 2 produits publiés de la même marque vendus sous un nom commercial commun.

> Ne pas confondre : « gamme » (ligne commerciale d'une marque, ex. Fusion Water) ≠ « collection éditoriale » (sélection manuelle transversale, ex. Vitamine C) ≠ collection Payload (objet technique du CMS).

### 6.2 Gammes repérées dans les noms

| Marque | Gammes (nombre de produits) |
|---|---|
| Isdin | Isdinceutics (17), Fotoprotector et Fusion Water (17), Fotoultra (5), Ureadin (4), Nutratopic (4) |
| DCP | HAIRLOSS (6), KOPROZ (4), TRIO-ACNÉ (4), DS+ (3), SEPTIPLUS (2) |
| D-Biotic | SEBIOTIC (5), ECLABIOTIC (5), ROSABIOTIC (4), PULVOBIOTIC (2), soins de base (le reste) |
| La Roche-Posay | Lipikar (5), Kerium (4), Anthelios (3), Toleriane (3), Pigmentclar (2), Nutritic (2) |
| HTCeutic | AHA (6), Retinol (2), White (2) |
| Héliabrine | O-REGEN (4), HA (3) |

### 6.3 Ce que la gamme apporte

- **Pages de marque lisibles** : Isdin (50 produits) devient navigable par gamme.
- **Routines plus justes** : `relatedProducts` peut proposer la même gamme par défaut.
- **Noms plus courts** : la gamme sort du nom du produit.
- **Pas de blocage P0/P1** : la gamme n'est pas nécessaire pour réparer la navigation.

### 6.4 Décision D4

**À valider : créer la collection Gamme maintenant ou après la réparation de la navigation ?**
Recommandation : **après P1** (rayons + menu + marques), avant P2 (fiches produits). La migration est une création de collection + un backfill depuis les noms ; elle ne touche pas l'enum `subCategory`.

---

## 7. [Livrable 7] Les 55 liens morts et leur destination proposée

Rappel : sur 73 liens, **55 mènent aujourd'hui à « bientôt disponible »** (18 aboutissent). Après application de la cible complète et des décisions applicables, **18 des 55 morts** ont une destination proposée et **37 restent à arbitrer** ; s'y ajoute 1 lien qui aboutit mais trompe le client (K Beauty › Nettoyants) → **38 arbitrages** (fiche magasin). « Destination proposée » ne signifie pas « prête après le seul P0 automatique » : plus de la moitié dépendent d'une décision ouverte, d'une collection à vérifier ou des lignes `#146`–`#148`.

### 7.1 Les 18 liens morts qui ont une destination proposée (souvent conditionnelle)

| Lien mort | Destination proposée | Produits | Condition |
|---|---|---:|---|
| Visage › Eaux micellaires | Rayon `demaquillants` | 4 | Prêt après P0 |
| Visage › Gels moussants | Rayon `nettoyants` ∩ Visage | 7 | Prêt après P0 |
| Visage › Sérums › Hydratants | R2 `hydratation` (ou repli) | 8 candidats | **R2** |
| Visage › Sérums › Vitamine C | Collection « Vitamine C » | 5 | Collection à vérifier |
| Visage › Crèmes › Contour des yeux | Collection « Contour des yeux » | 2 | Collection à vérifier |
| Visage › Crèmes › Nuit | Collection « Nuit » | 5 | Collection à vérifier (composition à sourcer : 5 vs 3 cités dans l'audit) |
| Visage › Masques › Hydratants | R2 `hydratation` ou type Masque | à compter | **R2 / D3** |
| Cheveux › Sérums cheveux | Type Sérum ∩ Cheveux (D3) | 2 | Backfill `productType` |
| Cheveux › Pellicules | R1 `cuir-chevelu` | 6 | **R1** |
| Cheveux › Cuir chevelu sensible | R1 `cuir-chevelu` (ou fusion) | 6 | **R1** |
| Corps › Gels et huiles lavants | Rayon `nettoyants` ∩ Corps | 4 | Prêt après P0 (doublon à fusionner avec Savon dermatologique) |
| Corps › Savon dermatologique | Rayon `nettoyants` ∩ Corps (ou fusion) | 4 | Prêt après P0 (même cible que le précédent) |
| Corps › Baumes réparateurs | Rayon `peaux-seches` ∩ Corps | 7 | Cible large à préciser (inclut laits/crèmes) |
| Maquillage › Yeux & sourcils › Sourcils | Rayon `cils-sourcils` ∩ Maquillage (R3) | 1 | **R3 + migration** |
| Bébé › Toilette douce | Rayon `peaux-seches` ∩ Baby & Mom | 2 | `#146`–`#147` à vérifier ; 0 avant |
| Bébé › Crèmes hydratantes | Rayon `peaux-seches` ∩ Baby & Mom | 2 | `#146`–`#147` à vérifier ; 0 avant |
| Bébé › Solaire bébé | Rayon `solaire` ∩ Baby & Mom | 1 | `#148` à vérifier ; 0 avant |
| Maman › Grossesse | Collection « Grossesse » (validation pharmacien) | à confirmer | **Pharmacien + collection** |

> Tant que R1/R2/R3 ne sont pas validées, ces liens restent hors menu ou sur le repli documenté. Les 3 liens Bébé restent à 0 produit après les 63 lignes `sûr` seules (Baby & Mom = 0). Sous D1, Bébé & Maman (3), Maquillage (1) et Compléments (1) sont hors barre ; seuls les liens directs restent possibles.

### 7.2 Les 38 arbitrages à trancher (37 liens morts + 1 lien trompeur — fiche magasin)

| N° | Lien | Piste |
|---:|---|---|
| 1 | Promotions › Ventes flash | Remplacer les 4 liens par « Toutes les promotions » (/shop/soldes, 27) |
| 2 | Promotions › Jusqu'à -50 % | Idem |
| 3 | Promotions › Fins de série | Idem |
| 4 | Promotions › Derniers coups de cœur | Idem |
| 5 | Visage › Nettoyants › Lotions toniques | — |
| 6 | Visage › Masques › Patchs | — |
| 7 | Cheveux › Besoins › Cheveux secs | Y ranger 2 produits candidats |
| 8 | Corps › Hygiène › Déodorants | — |
| 9 | Corps › Hygiène › Anti-transpirants | Regrouper avec Déodorants ? |
| 10 | Corps › Soins ciblés › Cellulite & vergetures | Regrouper avec Maman › Vergetures ? |
| 11 | Corps › Soins ciblés › Huiles & crèmes minceur | — |
| 12 | Corps › Hydratation › Gommages & exfoliants | — |
| 13 | Corps › Hydratation › Huiles sèches | — |
| 14 | Corps › Épilation › Crèmes dépilatoires | Remplacer la colonne par la prestation cabine + soin après-épilation |
| 15 | Corps › Épilation › Épilateurs | Idem |
| 16 | Corps › Épilation › Accessoires | Idem |
| 17 | K Beauty › Nettoyants | Retirer de la colonne (trompeur : 11 nettoyants non coréens — 7 Visage, 4 Corps —, pas une offre K Beauty) |
| 18 | K Beauty › Essences & sérums | — |
| 19 | K Beauty › Masques tissu | — |
| 20 | K Beauty › Crèmes hydratantes | — |
| 21 | Maquillage › Teint › Fond de teint | — |
| 22 | Maquillage › Teint › Correcteurs | — |
| 23 | Maquillage › Teint › Poudres | — |
| 24 | Maquillage › Yeux & sourcils › Mascaras | Diriger vers `cils-sourcils` ∩ Maquillage (mascara Toleriane) |
| 25 | Maquillage › Yeux & sourcils › Eyeliners | — |
| 26 | Maquillage › Lèvres › Rouges à lèvres | — |
| 27 | Maquillage › Lèvres › Baumes teintés | — |
| 28 | Maquillage › Lèvres › Gloss | — |
| 29 | Bébé › Soins du change | — |
| 30 | Maman › Allaitement | — |
| 31 | Maman › Vergetures | Regrouper avec Cellulite & vergetures (n° 10) ? |
| 32 | Bucco-dentaire › Dentifrices | — |
| 33 | Bucco-dentaire › Brosses à dents | — |
| 34 | Bucco-dentaire › Bains de bouche | — |
| 35 | Bucco-dentaire › Fil dentaire | — |
| 36 | Compléments › Vitalité & immunité | — |
| 37 | Compléments › Sommeil & stress | — |
| 38 | Compléments › Digestion | — |

**Règle de réponse (fiche magasin) :** A stock prévu · B en attente (sort du menu, page conservée, revient seul) · C remplacer · D retirer. **En cas de doute : B.** Aucun retrait sans décision.

---

## 8. Les trois voies de correction et les lots

| Voie / lot | Contenu | Qui | Porte de sortie |
|---|---|---|---|
| **Automatique — A1 : reclassements** | Les **63 lignes `change=oui & confiance=sûr`** : **47 Isdin + 16 autres** (D-Biotic 6, DCP 5, Héliabrine 3, Ecrinal 1, La Roche-Posay 1), soit **60 lignes hors R3 + 3 lignes R3** (`#204`, `#274` → `cils-sourcils` ; `#233` → `cheveux-ongles` réaffecté). Les 3 lignes R3 ne sont exécutées que dans le **lot technique R3 séparé**, après validation/migration en porte 1 ; sans R3 validée, A1 se limite à 60 lignes. Uniquement catégorie/rayon. Si R2 est validée comme rayon, `#41` est d'abord posé en repli `peaux-seches` par A1 (pour ne laisser aucun produit sans rayon), puis déplacé avec les 7 autres candidats dans le lot R2 distinct (porte 6a) ; sinon il reste `peaux-seches`. Aucune décision ouverte (R1/R2/R3, D1/D5/D6/D7/D8/D9) n'est préjugée. | Dev / contenu | Manifeste + rapport avant/après par `id` et champ ; dry-run, sauvegarde, rollback ; revue par diff ; aucun changement d'architecture dans ce lot |
| **Automatique — A2 : qualité de fiche sans décision ouverte (P2)** | Noms `#204`, `#214`, `#230`, `#178`, `#176` ; `#246` **différé après signature** (ligne `à vérifier`) ; descriptions inversées `#112`/`#113` ; descriptions copiées `#143`/`#144` (`#170`/`#171` **différées après signature**) ; artefacts `#143`/`#144` (`#146` **différé après signature**) ; doublon exact `#263` à dépublier ; variantes Ecrinal `#236`–`#239` et Flavo-C `#33`. Les lignes `sûr` hors reclassement (`#236`–`#239`, `#263`, `#176`) ne font pas partie des 63. | Dev / contenu | Même manifeste + rapport ; aucune ligne `à vérifier` modifiée avant signature ; **exécuté en P2 (porte 6b)**, hors P0 |
| **Automatique — I1 : images produit (P2, C9)** | Backfill des **77 produits sans photo** (Isdin 50, La Roche-Posay 24 — dont 21 déjà préparés dans le bundle `backend/scripts/la-roche-posay-images` —, Héliabrine 3) ; contrôle des marques `#202`/`#203` et des doublons avant rattachement ; activation de la validation CMS « image obligatoire ». **Avancement 20/12/2026 : validation CMS active ; 21 produits LRP rattachés (33 fichiers) ; reste 56 produits publiés sans photo (Isdin 50, LRP 3, Héliabrine 3) en attente de visuels fournis par le magasin / les marques.** | Dev / contenu | Dry-run + manifeste par produit ; **216/216 produits avec image principale, 0 sans image** ; aucune publication possible sans image ; aucune image Helixience posée sur un produit Héliabrine sans arbitrage |
| **Validation humaine — H1** | **17 lignes `confiance=à vérifier`** : 16 reclassements (`change=oui`, dont les 3 Isdin `#31`, `#39`, `#40`, les 3 pédiatriques `#146`–`#148`, `#208`/`#224`, `#122`, `#246`, `#170`/`#171`, `#202`…) + `#203` (marque seule) ; marque `#202`/`#203` (Héliabrine vs Helixience) ; collection « Grossesse » (soins compatibles). Les items `#208`/`#224`, `#202`, `#146`–`#148` ne sont pas des lignes supplémentaires : ils sont déjà dans les 16. | Pharmacien | CSV signé / commenté **ligne et champ par ligne** ; chaque ligne acceptée ou rejetée avec motif ; repli acté pour tout rejet ; aucune écriture CMS avant signature |
| **Décision métier — M1** | Grille § 10 : univers/libellés (D1, D5, D6, D8), seuils (D7), rayon obligatoire (D9), création/scission (R1, R2, R3), champ `productType` (D3, déjà validé) + backfill, collection Gamme (D4) ; noms du menu ; 38 liens à arbitrer ; signal « Meilleures ventes » (C5) ; homepage (C8). | Direction + magasin | Grille § 10 + fiche d'arbitrage remplies **avant** tout lot CMS ; chaque décision datée et tracée |
| **Éditorial / P3** | Retrait de **Novexpert** des mises en avant homepage (0 produit) | Éditorial | Après C8 et cohérence catalogue, **hors P0** |

**Règles de non-mélange :**
1. Un lot de migration ne contient qu'une seule voie **et un seul objet** (classement, contenu, migration technique). Un reclassement automatique ne doit jamais embarquer une création de rayon ni une migration d'enum.
2. Une décision métier non validée laisse le lien correspondant hors menu ou en repli documenté, jamais dans une devinette. **Aucune correction automatique ne préjuge d'une décision ouverte.**
3. Toute ligne `à vérifier` reste dans le CSV avec sa mention ; **aucun champ** de cette ligne n'est modifié avant signature. Si un champ indépendant doit être corrigé (ex. nom `#246`, description `#170`/`#171`, artefact `#146`), il est listé dans un lot séparé et soumis à la même signature.
4. **R3** est une migration d'architecture séparée : à exécuter uniquement après validation en porte 1 ; les 3 lignes `#204`, `#274`, `#233` sont retirées de A1 tant que ce lot n'est pas fait.
5. Aucune modification de la homepage (dont Novexpert) avant la porte 7.

---

## 9. Contrat technique — une source de vérité unique

À développer après validation. Rien n'est commencé côté code sauf le filtre marques (déjà fait).

1. **Cible explicite des liens de menu.** Un nœud du global `Navigation` déclare sa cible : `{ type: univers | rayon | rayon+univers | type | collection | marque | promotion | page, id/slug }`. Remplacer la résolution par coïncidence de slugs dans `frontend/app/(site)/shop/[slug]/page.tsx` et `frontend/lib/storefront/shopTaxonomy.ts`.
2. **Résolveur unique.** Une seule fonction résout une cible en filtre produits, utilisée par le méga-menu, les pages `/shop/*`, les tuiles de la home et les filtres. Un lien vers un rayon partagé sans univers est rejeté à la publication.
3. **Couple univers + rayon.** Les requêtes catalogue (`fetchAisleCover`, `fetchFacets`, `CatalogueView`) doivent combiner `category` et `subCategory` pour les 6 rayons partagés (`peaux-seches`, `nettoyants`, `anti-taches`, `cremes-cicatrisantes`, `cils-sourcils`, `solaire`), **même si l'une des deux composantes est vide**.
4. **Champ `productType`.** Nouveau select/relation sur `Products` + filtre catalogue, avec **backfill des 216 produits** planifié et tracé dans P1 (sans backfill, les liens « Sérums », « Masques », « Crèmes », « Sérums cheveux » pointent vers 0 produit). Permet ces liens sans créer de faux rayons. Les subdivisions Solaire (D6) passent par `productType`/filtres/collections, pas par de nouveaux `subCategory`.
5. **Marques.** Le filtre et la page `/marques` lisent `/api/catalogue/facets` (fait). Supprimer `CATALOGUE_BRANDS` de `sync-cms` et neutraliser le champ CMS inutilisé. Isdin et toute marque publiée apparaissent automatiquement.
6. **Collections éditoriales.** Vérifier que `collections-page` porte bien des produits choisis explicitement pour Vitamine C (5), Nuit (composition à sourcer : 5 annoncés / 3 cités dans l'audit), Contour des yeux (2), Grossesse (à valider pharmacien) ; remplacer `TAG_TO_CATEGORY` (qui envoie « Compléments » vers Corps, « Peaux sèches » vers Corps) par des cibles réelles.
7. **Contrôle des liens vides.** Le tableau de bord liste les liens du menu dont la cible a 0 produit publié ; le storefront applique les seuils D1 (6 produits) et D7 (3 produits). Un lien `à arbitrer` n'est jamais publié.
8. **Rayon obligatoire pour publier** (D9) : valider à l'enregistrement/à la publication dans `Products.ts`. C'est la garantie que le prochain import ne reproduise pas le cas Isdin. Prévoir le traitement des 3 Isdin `#31`, `#39`, `#40` sans rayon tant que leur ligne `à vérifier` n'est pas signée : soit validation avant publication, soit maintien hors publication avec décision tracée.
9. **Meilleures ventes** (C5). Le filtre « Meilleures ventes » lit un signal de vente réel (quantités commandées / commandes payées), pas `rating`. Les sélections éditoriales sont des collections séparées. Les champs `rating`/`reviews` ne sont plus éditables à la main et aucune étoile n'est affichée sans avis réel.
10. **Cache et revalidation.** Les hooks existants sur `Categories` et `Navigation` invalident `navigation`. Ajouter les tags produits/rayons/collections/marques pour que homepage, menu et filtres restent cohérents après correction.
11. **Audit base directe** (étape 6 de l'audit) : brouillons, `relatedProducts`, nœuds inactifs de `categories` — à réaliser en lecture seule avant de figer l'arbre définitif (porte 5 / préparation porte 6a).
12. **Image obligatoire (C9).** Rendre le champ `image` obligatoire dans `Products.ts` et dans `ProductForm` (validation client + serveur), avec message explicite ; bloquer la publication (et à terme l'enregistrement) d'un produit sans image principale. Activer le blocage **dans le même lot que le backfill** des 77 produits incomplets pour ne pas immobiliser leurs mises à jour de stock. Ne pas confondre `image` et `gallery` : une seule image principale suffit au critère C9 ; le placeholder frontend ne vaut pas conformité.

**Ce qui reste la source de vérité :**
- **Exécution :** le CMS Payload (`Products`, `Brands`, `Categories`, `Navigation`, `collections-page`).
- **Décision :** ce document + la grille § 10.
- **Migration :** `2026-12-19-rayons-produits.csv` + `2026-12-18-corrections-produits.csv`.
- **Aucune liste métier en dur dans le front** (marques, rayons, tags → rayon).

---

## 10. Grille de validation

| # | Décision | Recommandation | Statut au 19/12 |
|---|---|---|---|
| C1 / D2 | Solaire dans la barre, en 4e position | Oui | **Validé** |
| C2 | Filtre marques généré depuis le catalogue | Oui | **Validé** (code à finir) |
| C3 / D3 | Navigation hybride + champ `productType` | Oui, avec **backfill des 216 produits** planifié en P1 | **Validé** |
| C4 | Isdin visible + rattaché aux rayons | Oui | **Validé** |
| C5 | Meilleures ventes = signal de vente réel, distinct de l'éditorial | Oui | **Validé** (mécanique à définir) |
| C6 | Ordre en 7 portes (voir § 11) | Oui | **Validé** |
| C7 | Trois voies séparées | Oui | **Validé** |
| C8 | Homepage après cohérence | Oui | **Validé** |
| C9 | Tout produit a une image principale ; 216/216, 0 sans image | Oui — validation CMS active (19–20/12), 21 produits LRP rattachés, **56 produits publiés restent sans visuel disponible** | **Validé** (décision utilisateur 19/12) — porte 6b, backfill en cours |
| D1 | Univers sans stock : seuil 6 produits ou date de stock, sinon hors barre mais accessible | Oui | À valider — **porte 1** |
| D4 | Collection Gamme | Oui, après P1, avant P2 | À valider — **porte 1** |
| D5 | Sens de `peaux-sensibles` | « Peaux sensibles & rougeurs » | À valider — **porte 1** |
| D6 | Solaire subdivisé (Visage/Corps/Enfant/Teinté) | Oui après tri, **via filtres/productType/collections, sans nouveaux rayons `subCategory`** | À valider — **porte 1** |
| D7 | Rayons < 3 produits masqués du menu, conservés dans le modèle | Oui | À valider — **porte 1** |
| D8 | Catégorie Hygiène conservée dans l'enum, hors navigation | Oui | À valider — **porte 1** |
| D9 | Rayon obligatoire pour publier | Oui | À valider — **porte 1** |
| R1 | Rayon Cuir chevelu & pellicules | Créer si besoin confirmé ; fusionner les 2 liens en un seul ou les distinguer ; déplace 6 produits de `shampoings-traitants` (12 → 6) | À valider — **porte 1** |
| R2 | Rayon Hydratation | **Option recommandée : collection/filtre plutôt que rayon** (8 produits en transfert) ; si rayon, assumer les transferts et amender le principe § 1.1 | À valider — **porte 1** |
| R3 | Scinder `cheveux-ongles` → `cils-sourcils` + `cheveux-ongles` | Scinder (déjà dans le CSV) ; **migration technique séparée** ; rayons à 2 et 1 produits masqués par D7 | À valider — **porte 1** |
| — | 38 liens à arbitrer (+ rubriques générales et dates de stock) | Fiche magasin, lien par lien | En attente magasin — **porte 2** |
| — | 17 lignes `à vérifier` (16 reclassements + `#203` marque) | Relecture pharmacien, ligne et champ par ligne | En attente pharmacien — **porte 3** |
| — | Marque `#202`/`#203` | Trancher Héliabrine / Helixience | En attente pharmacien — **porte 3** |
| — | 63 lignes `sûr` (47 Isdin + 16 autres) | Lot automatique A1 + rapport avant/après | **Après portes 1 à 3 — porte 4** |

---

## 11. Ordre d'exécution en 7 portes et critères d'acceptation

**Règle absolue : aucune écriture CMS avant la porte 4.** L'ordre ci-dessous remplace tout séquencement antérieur.

| Porte | Priorité | Chantier | Voie | Critère de sortie |
|---:|---|---|---|---|
| **1** | Décisions | **Validation de la grille § 10** + rubriques générales de la fiche magasin (D1, D4, D5, D6, D7, D8, D9, R1, R2, R3, dates de stock prévues) | Métier (direction + magasin) | Grille complétée et datée ; chaque décision tracée ; D6 spécifiée sans nouveaux rayons artificiels ; R3 planifiée comme migration séparée ; D4 calée entre P1 et P2. **Aucune décision métier ouverte ne reste utilisée par un lot ultérieur sans statut explicite.** |
| **2** | Décisions | **Arbitrage des 38 liens** (fiche magasin) + questions générales (seuils, dates de stock, prestation cabine) | Magasin | Fiche remplie lien par lien (A/B/C/D) ; 0 lien sans décision ; toute réponse impliquant un déplacement produit (ex. n° 7 Cheveux secs) est listée comme correction candidate distincte, hors P0 ; dates de stock collectées |
| **3** | Humaine | **Relecture des 17 lignes signalées** (16 reclassements + `#203` marque), marque `#202`/`#203`, collection « Grossesse » | Pharmacien | CSV signé/commenté **ligne et champ** ; chaque ligne acceptée ou rejetée avec motif ; repli acté pour chaque rejet ; aucune écriture CMS |
| **4a** | **P0 automatique** | Lot A1 : **60 lignes hors R3** + **3 lignes R3** (`#204`, `#274`, `#233`) dans un **lot technique R3 séparé** si R3 validée/migrée ; sinon A1 = 60 lignes et les 3 restent en attente. Total A1 visé : 63 lignes `change=oui & confiance=sûr` — **47 Isdin + 16 autres** | Automatique / technique | **Manifeste + rapport avant/après par `id` et champ** (`lot_id, id, champ, avant, apres, voie, source, décision/approbation, date`) ; dry-run, sauvegarde, rollback ; aucun changement d'architecture dans A1 ; contrôle de cohérence (aucune autre ligne modifiée) |
| **4b** | **P0 humain** | Application des 16 reclassements signés (+ `#203` marque selon décision) en lot séparé | Humaine | Chaque ligne signée appliquée ou rejetée avec motif ; critère global après 4b : **216 produits avec univers + rayon, 0 produit sans rayon, Isdin 50 rattachés** (si les 3 Isdin et les 3 Bébé sont acceptés ou repliés explicitement) ; rapport avant/après |
| **5** | **Vérification navigation** | Contrôle du résolveur et des liens sur l'état après porte 4 | Contrôle | Chaque lien cible résout ; **6 rayons partagés filtrés par `category + subCategory`**, 0 fuite entre univers ; 0 lien vers « bientôt disponible » ; 0 lien `à arbitrer` publié ; seuils D1 (6) et D7 (3) appliqués ; cibles dupliquées fusionnées ou distinguées ; blocage de la suite si échec |
| **6a** | **P1** | Migration enum R1/R2 si retenues (**R3 déjà migrée en porte 4a**) + `productType` + **backfill des 216 produits** ; lot distinct de déplacement R1 (6 produits) / R2 (8 produits) si retenues ; reconstruire le méga-menu sur cibles explicites ; filtre marques et `/marques` dynamiques ; retirer `CATALOGUE_BRANDS` | Technique | Migration Postgres manuelle appliquée, types régénérés ; backfill `productType` contrôlé ; chaque lien **publié** pointe vers ≥ seuil de produits ; 100 % produits filtrables par marque ; Isdin visible |
| **6b** | **P2** | Recherche/filtres : `TAG_TO_CATEGORY` → rayons réels ; fiches produits (descriptions, doublons, variantes, `size`, artefacts) ; **images produit (C9) : backfill des 77 produits sans photo (Isdin 50, La Roche-Posay 24, Héliabrine 3) + validation CMS « image obligatoire »** ; meilleures ventes (signal de vente réel, sélections éditoriales séparées) | Technique / Auto + contenu | Chaque tag/filtre cible un rayon, type ou collection avec produits ; 0 description inversée/copiée ; doublon exact dépublié ; variantes fusionnées ; **216/216 produits avec image principale, 0 produit sans image, publication bloquée sans image** ; aucune étoile sans avis ; **D4 (gamme) se planifie entre P1 et P2, sans bloquer P2** |
| **7** | **Homepage (P3)** | Homepage 7 sections | Design / éditorial | **Uniquement après portes 5 et 6a/6b (catalogue cohérent)** ; branchée sur les mêmes relations CMS (rayons, marques, collections) ; **216/216 produits avec image** ; retrait Novexpert des mises en avant à ce moment (C8) |

**Dépendances fortes :**
- Porte 6a (P1 rayons/menu) dépend des portes 1 à 5 : décisions enregistrées, liens arbitrés, 17 lignes signées, P0 appliqué et navigation vérifiée.
- Porte 6b (P2 fiches) n'attend pas D4 (gamme) ; D4 se planifie entre P1 et P2.
- Porte 7 (homepage) ne démarre qu'après les portes 5 et 6a/6b : elle consomme l'arbre, les liens et les collections validés.
- Toute correction automatique est **reproductible et traçable** : manifeste signé + rapport avant/après + contrôle de cohérence post-application.
