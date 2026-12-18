# Audit des données CMS : produits, marques, catégories, thématiques

18 décembre 2026. Fichier compagnon : `2026-12-18-corrections-produits.csv`, une ligne par produit avec la catégorie et le rayon proposés.

## Source et limites

- **Source :** le catalogue live de `paradhiver.ma`, lu par sa propre route publique `/api/catalogue`. L'appartenance aux rayons a été reconstituée rayon par rayon (`?sub=`). Le méga-menu, les tuiles et les liens viennent de la page d'accueil servie en production. Chacun des 84 slugs `/shop/*` et des 11 pages `/marques/*` a été appelé.
- **Périmètre :** les 216 produits publiés et non arrêtés, c'est-à-dire tout ce qu'un visiteur peut voir.
- **Hors périmètre :** les brouillons, le champ `relatedProducts`, et la collection `categories` lue directement. Le serveur (`10.0.0.140`) n'était pas joignable depuis le poste de l'audit. Seul le dump `content.sql` (4 octobre) aurait permis d'aller plus loin, et il est trop ancien.
- **Ce que `PRODUCT.md` affirme et qui ne tient plus :** il indique « DCP 36, D-Biotic 7, La Roche-Posay 5 » et « 222 produits, 139 rangés ». Le live compte **Isdin 50, DCP 35, Héliabrine 30, D-Biotic 29, La Roche-Posay 24, HTCeutic 17, LCP 16, Ecrinal 12**, soit 216 produits publiés dont 166 rangés.

## En bref

Le catalogue est solide : 216 vrais produits, presque tous dermocosmétiques et ciblés sur une préoccupation. Les rayons existants sont bien pensés. Mais les liens entre ces données ne tiennent pas :

1. **Le menu n'est pas relié aux produits.** Sur 73 liens du méga-menu, **55 mènent à une page « bientôt disponible »**. Seuls 18 aboutissent à des produits, et uniquement parce que leur slug coïncide avec un rayon.
2. **La deuxième catégorie du catalogue n'a pas d'entrée.** *Solaire* (42 produits, 19 % du catalogue) n'apparaît ni dans la barre de navigation ni dans le menu. À l'inverse, 5 entrées sur 9 de la barre mènent à 0 ou 1 produit.
3. **La première marque est invisible dans les rayons.** **Les 50 produits Isdin n'ont aucun rayon**, et 17 d'entre eux ont une catégorie large à corriger, dont 10 sérums et peelings visage classés *Cheveux*.
4. **Le filtre « marque » ne marche que pour La Roche-Posay.** La liste est figée en code sur dix marques célèbres, dont neuf ne sont pas en stock. **192 produits sur 216** sont donc inaccessibles par ce filtre.
5. **Plusieurs classements sont faux sur le fond.** Le plus parlant : les « DÉPI » de DCP sont des **dépigmentants**, rangés en *Épilation*.

Le fichier de corrections reclasse **79 produits** : 63 corrections sont établies par le nom ou la description du produit, 16 demandent un œil de pharmacien. Après corrections, **plus aucun produit ne reste sans rayon**. Le chantier le plus lourd n'est pas là : c'est la structure, c'est-à-dire relier le menu aux rayons, qui demande des décisions (§ 7).

---

## 1. Quatre classements parallèles

| Classement | Où il vit | Taille | Lié aux produits ? |
|---|---|---|---|
| **Catégorie large** | `products.category` (enum Postgres) | 9 valeurs | Oui, champ obligatoire |
| **Rayon** | `products.subCategory` (enum) | 19 valeurs | Oui, champ facultatif, un seul par produit |
| **Arbre de navigation** | collection `categories` (environ 121 nœuds), via le global `navigation` | 9 entrées, 19 colonnes, 73 liens | **Non.** Un lien ne filtre que si son slug est égal, par hasard, à une catégorie ou à un rayon (`app/(site)/shop/[slug]/page.tsx`) |
| **Besoins, tags, filtres rapides, puces SEO, liste de marques du filtre** | global `catalogue-page`, figé dans `frontend/data/catalogue.ts` | 18 tags, 12 filtres rapides, 10 marques | Partiellement : un tag pointe vers une *catégorie large*, jamais vers un rayon |

Les rayons ont été conçus à partir du catalogue réel, mais le menu non. C'est un menu de parapharmacie généraliste (déodorants, fond de teint, brosses à dents, K-beauty) posé sur un catalogue qui n'en contient pas.

## 2. Produits ↔ catégories larges

| Catégorie | Produits | Dans la barre de navigation | Après corrections |
|---|---:|---|---:|
| Visage | 99 | oui | 106 |
| Solaire | 42 | **non** | 41 |
| Cheveux | 38 | oui | 26 |
| Corps | 34 | oui | 38 |
| Maquillage | 1 (un mascara) | oui | 1 |
| Compléments alimentaires | 1 (**une crème**, erreur) | oui | 1 (les gélules Ecrinal) |
| Hygiène | 1 | non | 0 |
| Bébé & Maman | **0** | oui | 3 (gamme pédiatrique D-Biotic) |
| Bucco-dentaire | **0** | oui | 0 |
| K Beauty | n'est pas une catégorie | oui | — |

**Classements faux, par type d'erreur :**
- **Soins visage classés *Cheveux* (10, tous Isdin) :** Isdinceutics Salicylic Renewal, Melaclear, Retinal Intense, Flavo-C, Flavo-C Forte (et son lot de 3), Hyaluronic Concentrate, Glicoisdin 15 et 25, Instant Flash. Avant correction, une personne qui clique sur *Cheveux* tombe donc sur 10 sérums visage sur 38 produits.
- **Une crème classée *Compléments alimentaires* :** Isdinceutics Auriderm (`#43`), crème post-acte à la vitamine K. C'est le seul produit de la catégorie.
- **Un complément alimentaire classé *Cheveux* :** les gélules Ecrinal (`#233`). La photo s'appelle elle-même `ECRINAL-Complements-Alimentaires`.
- **Visage ↔ Corps :** les crèmes mains Ureadin (`#98`, `#99`) et les émollients Nutratopic (`#101`, `#102`) sont en *Visage*. Les baumes à lèvres D-Biotic (`#162`, `#163`), le soin lèvres Héliabrine (`#215`), la crème matifiante LCP (`#170`) et le sérum cils Héliabrine (`#204`, classé *Cheveux*) sont en *Corps*. Le gel post-épilation Héliabrine (`#219`) est en *Visage*, alors que le menu range l'épilation sous *Corps*.
- **Même gamme, deux catégories :** Pulvobiotic pH 8 (`#155`) est en *Corps*, Pulvobiotic pH 5,5 (`#156`) en *Visage*.
- **Un après-soleil hors de *Solaire* :** Isdin Post-solar (`#61`) est en *Visage*.
- **Une catégorie *Bébé & Maman* vide alors que la gamme existe :** D-Biotic crème émolliente pédiatrique, gel surgras pédiatrique et spray solaire pédiatrique (`#146`, `#147`, `#148`) sont classés *Visage* et *Solaire*.

## 3. Produits ↔ rayons

166 produits sur 216 sont rangés. **Les 50 qui ne le sont pas sont exactement les 50 Isdin** : toute la marque a été importée sans rayon.

| Rayon (slug) | Libellé CMS | Libellé menu | Avant | Après |
|---|---|---|---:|---:|
| `solaire` | Solaires | — (pas dans le menu) | 20 | 42 |
| `peaux-seches` | Peaux sèches & atopiques | Visage › Crèmes › Peaux sèches | 16 | 23 |
| `anti-age` | Anti-âge | Visage › **Sérums** › Anti-âge | 14 | 21 |
| `purifiants` | Acné & imperfections | Visage › **Masques** › Purifiants | 15 | 18 |
| `anti-taches` | Taches & éclat | Visage › **Sérums** › Anti-taches | 11 | 16 |
| `soins-mains-pieds` | Mains & pieds | Corps › Soins ciblés | 9 | 14 |
| `shampoings-traitants` | Shampooings | Cheveux › Shampoings & soins | 10 | 12 |
| `chute-de-cheveux` | Chute de cheveux | Cheveux › Besoins | 14 | 12 |
| `nettoyants` | Nettoyants | **K Beauty › Rituel coréen** › Nettoyants | 9 | 11 |
| `peaux-sensibles` | **Rougeurs & rosacée** | Visage › Crèmes › **Peaux sensibles** | 9 | 11 |
| `peelings-doux` | Peelings & gommages | Visage › Masques › Peelings doux | 8 | 11 |
| `cremes-cicatrisantes` | Cicatrisants | Corps › Soins ciblés | 8 | 7 |
| `laits-corps` | Corps — laits & baumes | Corps › Hydratation | 8 | 4 |
| `hygiene-intime` | Hygiène intime | Corps › Hygiène | 4 | 4 |
| `demaquillants` | Démaquillants | Visage › Nettoyants | 3 | 4 |
| `apres-epilation` | Épilation & après | Corps › Épilation | 4 | **1** |
| `apres-shampoings` | Après-shampooing | Cheveux › Shampoings & soins | 1 | 1 |
| `masques-capillaires` | Masques capillaires | Cheveux › Shampoings & soins | 1 | 1 |
| `cheveux-ongles` | **Cils & sourcils** | **Compléments › Cheveux & ongles** | 2 | 1 |

**Erreurs de fond :**
- **« DÉPI » lu comme « dépilation ».** DÉPI CRÈME, DÉPI GEL et DÉPI-PLUS INTIMATE de DCP (`#112`, `#113`, `#120`) sont des **dépigmentants** (mélasma, lentigo, éclaircissement des zones intimes) et ils remplissent 3 des 4 places du rayon *Épilation*. Une personne qui cherche un après-rasage tombe sur une crème anti-taches. Les descriptions de `#112` et `#113` sont en plus **inversées**.
- **Un anti-acné en *Anti-âge* :** NC 10 SERUM (`#110`), « sérum anti-imperfections, acné inflammatoire ».
- **Pellicules et cuir chevelu dans de mauvais rayons :**
  - DS+ LOTION (`#122`, états squameux et pellicules) est en *Chute de cheveux*.
  - Le sérum apaisant cuir chevelu Ecrinal (`#246`) est en *Rougeurs & rosacée*, un rayon visage.
  - Les 3 Kerium antipelliculaires sont en *Shampooings*.
  - Il manque un rayon « Cuir chevelu & pellicules », alors que le menu en propose deux liens morts (*Pellicules*, *Cuir chevelu sensible*).
- **Mains et pieds en *Laits corps* :** BAUME ESSENTIEL (`#117`), « soins des pieds et des mains ».
- **Acné en *Cicatrisants* ou *Laits corps* :** SEBIOTIC Soin réparateur (`#158`) et LCP Soin global (`#171`).
- **Masques « peaux fragiles » en *Acné* :** les masques rééquilibrants Héliabrine (`#208`, `#224`).
- **`cheveux-ongles` a deux sens.** Le CMS l'étiquette « Cils & sourcils » et il contient un mascara et un sérum cils. Le menu l'affiche « Cheveux & ongles » sous *Compléments*. Une personne qui cherche des gélules cheveux tombe sur un mascara.
- **`peaux-sensibles` aussi.** Le CMS dit « Rougeurs & rosacée », le menu « Peaux sensibles ». Le contenu mélange rosacée, peaux intolérantes, dermite séborrhéique et démangeaisons.
- **Le rayon *Nettoyants* n'est relié qu'à *K Beauty*.** Il n'est lié dans le menu que sous « Rituel coréen », alors qu'il ne contient aucun produit coréen. Sous *Visage › Nettoyants*, les quatre liens mènent ailleurs : trois pages vides et *Démaquillants*.
- **Les colonnes promettent une forme, les rayons rangent par préoccupation.** Le menu dit « Sérums › Anti-taches » ou « Masques › Purifiants », mais ces rayons contiennent aussi des crèmes, des gels et des nettoyants.

**Limite du modèle :** un produit n'a qu'un rayon. Les shampooings HAIRLOSS sont à la fois *shampooing* et *chute de cheveux*. Le classement actuel par préoccupation est le bon choix (`PRODUCT.md` : « The aisle is the product »), mais la colonne « Shampoings & soins » du menu promet un classement par forme qui ne les montrera jamais.

## 4. Produits ↔ marques

| Marque | Produits | Sans photo | Sans rayon | Remarque |
|---|---:|---:|---:|---|
| Isdin | 50 | 50 | 50 | Absente du filtre marque ; gammes (Isdinceutics, Fotoprotector, Nutratopic, Ureadin) seulement dans les noms |
| DCP | 35 | 0 | 0 | Gammes HAIRLOSS, TRIO-ACNÉ, KOPROZ, DS+, SEPTIPLUS dans les noms |
| Héliabrine | 30 | 3 | 0 | 2 produits avec photo **Helixience** ; doublon probable |
| D-Biotic | 29 | 0 | 0 | Gammes SEBIOTIC, ECLABIOTIC, ROSABIOTIC parfois écrites comme des marques |
| La Roche-Posay | 24 | 24 | 0 | Seule marque du filtre ; un doublon exact |
| HTCeutic | 17 | 0 | 0 | |
| LCP | 16 | 0 | 0 | |
| Ecrinal | 12 | 0 | 0 | 4 shampooings qui devraient être 2 produits à variantes |
| Herôme | 2 | 0 | 0 | |
| Björn Axén | 1 | 0 | 0 | |
| **Novexpert** | **0** | — | — | **Mise en avant sur la page d'accueil**, page marque vide |

- **Le filtre marque est figé en code.** `CATALOGUE_BRANDS` (`frontend/data/catalogue.ts`) liste La Roche-Posay, Avène, Bioderma, CeraVe, Vichy, Uriage, Nuxe, Klorane, Ducray et Mustela. Seule La Roche-Posay est en stock. Le groupe SEO « Marques » (`SEO_LINK_GROUPS`) reprend la même liste, mais n'est affiché nulle part : seul le groupe « Par besoin » est rendu. C'est l'inverse de la règle « Concerns over logos » : on met en avant des marques célèbres que la boutique ne vend pas.
- **Marque à vérifier :** `#202` (LAIT CORPS) et `#203` (SOIN ANTI-TACHES ANTI-AGE) sont rattachés à Héliabrine, mais leurs photos s'appellent `HELIXIENCE-Lait-Corps` et `HELIXIENCE-White-Resolution`. Le complexe WHITESPHERE cité dans les descriptions est celui de la gamme Helixience.
- **Il n'y a pas de champ « gamme ».** Les gammes, qui sont la vraie unité de recommandation en pharmacie (Trio-Acné, Lipikar, Fusion Water…), n'existent que dans le texte des noms. Le code les cite même comme des marques (« HTCeutic, D-BIOTIC, LCP, SEBIOTIC, HAIRLOSS », dans `Products.ts`), alors que SEBIOTIC est une gamme D-Biotic et HAIRLOSS une gamme DCP.

## 5. Thématiques : menu, tuiles, besoins, filtres

### Barre de navigation

| Entrée | Mène à | Produits |
|---|---|---:|
| Soldes | filtre rapide « −25 % » | 27 avec prix barré |
| Visage | catégorie | 99 |
| Cheveux | catégorie | 38 (dont 10 sérums visage) |
| Corps | catégorie | 34 |
| **K Beauty** | **aucun filtre** | **0** |
| Maquillage | catégorie | 1 |
| **Bébé & Maman** | catégorie | **0** |
| **Bucco-dentaire** | catégorie | **0** |
| Compléments alimentaires | catégorie | 1 (une crème) |
| *(absente)* Solaire | — | **42** |

### Méga-menu : 73 liens, 18 aboutissent, 55 mènent à « bientôt disponible »

| Entrée › Colonne | Liens (✓ = rayon réel, avec son nombre de produits) |
|---|---|
| Soldes › Promotions | Ventes flash, Jusqu'à -50%, Fins de série, Derniers coups de cœur |
| Visage › Nettoyants | Eaux micellaires, Gels moussants, Démaquillants ✓ (3), Lotions toniques |
| Visage › Sérums | Anti-taches ✓ (11), Anti-âge ✓ (14), Hydratants, Vitamine C |
| Visage › Crèmes | Peaux sèches ✓ (16), Peaux sensibles ✓ (9), Contour des yeux, Nuit |
| Visage › Masques | Purifiants ✓ (15), Hydratants, Peelings doux ✓ (8), Patchs |
| Cheveux › Shampoings & soins | Shampoings traitants ✓ (10), Après-shampoings ✓ (1), Masques capillaires ✓ (1), Sérums cheveux |
| Cheveux › Besoins | Chute de cheveux ✓ (14), Pellicules, Cheveux secs, Cuir chevelu sensible |
| Corps › Hygiène | Gels et huiles lavants, Savon dermatologique, Déodorants, Anti-transpirants, Hygiène intime ✓ (4) |
| Corps › Soins ciblés | Crèmes cicatrisantes ✓ (8), Cellulite & vergetures, Huiles & crèmes minceur, Soins mains & pieds ✓ (9) |
| Corps › Hydratation | Laits corps ✓ (8), Baumes réparateurs, Gommages & exfoliants, Huiles sèches |
| Corps › Épilation | Crèmes dépilatoires, Épilateurs, Après-épilation ✓ (4, dont 3 dépigmentants), Accessoires |
| K Beauty › Rituel coréen | Nettoyants ✓ (9, aucun coréen), Essences & sérums, Masques tissu, Crèmes hydratantes |
| Maquillage › Teint, Yeux & sourcils, Lèvres | 9 liens, tous vides |
| Bébé & Maman › Bébé, Maman | 7 liens, tous vides |
| Bucco-dentaire | 4 liens, tous vides |
| Compléments › Compléments | Vitalité & immunité, Cheveux & ongles ✓ (2 : un mascara et un sérum cils), Sommeil & stress, Digestion |

Plusieurs de ces liens morts ont pourtant des produits dans le catalogue, simplement rangés ailleurs :

| Lien mort | Produits existants |
|---|---|
| *Vitamine C* | Isdin Flavo-C ×3, HTCeutic C30 |
| *Contour des yeux* | Pigmentclar Yeux, Toleriane Contour des yeux |
| *Pellicules* et *Cuir chevelu sensible* | Kerium ×3, DS+ base lavante et lotion, Ecrinal sérum apaisant |
| *Gels et huiles lavants* | Lipikar Huile Lavante, Syndet Lipidik, Nutratopic gel de bain |
| *Solaire bébé* | D-Biotic spray pédiatrique |
| *Hydratants* | Isdin Hyaluronic ×4, Héliabrine Hydra-Perlée, Hydra-Satinée |
| *Sérums cheveux* | HAIRLOSS sérum |
| *Nuit* | Isdin A.G.E. Night, Héliabrine Soin de nuit, Toleriane Ultra Nuit |

### Page d'accueil et page catalogue

- **Tuile « Compléments » :** elle pointe vers `/shop/dernieres-arrivees`, une page vide intitulée « Dernières arrivées ».
- **Marques mises en avant :** la section inclut Novexpert, qui n'a aucun produit.
- **`TAG_TO_CATEGORY` :** il envoie « Compléments » vers *Corps*, « Peaux sèches » vers *Corps* (alors que le rayon est surtout *Visage*), et « Grossesse » / « Bébé » vers une catégorie vide. Aucun tag n'utilise les rayons, qui sont pourtant le classement précis.
- **Filtres rapides :** sur 12, seuls 4 filtrent réellement. « Meilleures ventes » filtre sur une note de 5, or **les 216 produits ont la note 5 avec 0 avis** (valeur par défaut). Ce filtre renvoie donc tout le catalogue, et toute étoile affichée contredit la règle « aucun avis inventé » de `PRODUCT.md`.

## 6. Qualité des fiches qui affaiblit les associations

| Problème | Produits | Pourquoi c'est un problème d'association |
|---|---:|---|
| Sans photo | 77 (Isdin 50, La Roche-Posay 24, Héliabrine 3) | Le tri par défaut place les produits sans photo en dernier : un rayon rempli d'Isdin s'ouvrira sur ses produits les moins présentables |
| Nom en MAJUSCULES | 102 | La casse importe peu pour la recherche, mais les noms sans marque (« LAIT CORPS », « SOIN DE JOUR », « MOUSSE NETTOYANTE ») sont ambigus d'une marque à l'autre |
| Accroche collée au nom (retour à la ligne) | 46 | Le nom d'un produit Isdin vaut « Isdinceutics Flavo-C\nPuissant sérum antioxydant » ; `#176` est sur trois lignes |
| Fautes dans les noms | `#204` « FORFIANT », « SORCILS » ; `#246` « CAPPILAIRE » ; `#214` « DEMAQUILANTE » ; `#230` « REQUILBRANTE » ; `#178` « Nourissant » | Une recherche « sourcils » ou « démaquillante » ne trouve pas ces produits |
| Descriptions inversées ou copiées | `#112`/`#113` inversées ; `#143` porte celle de `#144` ; `#170` celle de `#171` | La fiche décrit un autre produit |
| Artefact d'import `_x0002_` | `#143`, `#144`, `#146` | Texte corrompu visible sur la fiche |
| Doublons | `#262`/`#263` exacts ; `#208`/`#224` probables | Deux cartes pour un même produit dans un même rayon |
| Variantes saisies comme produits séparés | Ecrinal shampooings 200/400 ml (×2 paires) ; Isdin Flavo-C Forte / lot de 3 | Le modèle sait gérer les variantes, mais il n'est pas utilisé |
| Champ `size` vide | 191 | La contenance est dans le nom quand elle existe |

---

## 7. Décisions à prendre avant la refonte

Ces points sont des choix éditoriaux, pas de simples corrections :

1. **Que devient le menu ?** Faire pointer chaque lien vers un rayon réel, et supprimer les liens sans équivalent, plutôt que de garder 55 promesses vides. Les entrées *K Beauty*, *Bucco-dentaire* et *Bébé & Maman*, ainsi que les colonnes *Maquillage*, n'ont pas de stock derrière. Faut-il les retirer en attendant ?
2. **Solaire dans la barre de navigation.** C'est la deuxième catégorie du catalogue.
3. **Le menu classe-t-il par forme ou par préoccupation ?** Les rayons ont tranché en faveur des préoccupations (acné, taches, rosacée, chute). Le menu, lui, classe par forme (« Sérums », « Masques », « Crèmes »). Il faut aligner l'un sur l'autre.
4. **Rayons à créer, scinder ou renommer.** Ces changements touchent l'enum Postgres, donc il faut une migration :
   - Séparer `cheveux-ongles` en `cils-sourcils` (mascara, sérum cils) et `cheveux-ongles` (compléments).
   - Créer « Cuir chevelu & pellicules » (6 produits : Kerium ×3, DS+ base lavante et lotion, sérum apaisant Ecrinal).
   - Créer « Hydratation » (environ 6 produits), aujourd'hui dispersée entre *Peaux sèches*, *Acné* et *Rougeurs*.
   - Choisir un seul sens pour `peaux-sensibles` : « Rougeurs & rosacée » ou « Peaux sensibles ».
   - Fusionner ou masquer les rayons à 1 produit (*Après-shampooing*, *Masques capillaires*) et *Épilation & après*, qui tombe à 1 produit une fois les dépigmentants déplacés.
5. **Que faire de la catégorie *Hygiène* ?** Elle n'a qu'un produit et pas d'entrée de navigation, tandis que le menu range l'hygiène sous *Corps*. Le fichier de corrections propose *Corps* pour l'hygiène intime et le gel de bain.
6. **Ajouter un champ « gamme » ?** Il permettrait les pages de gamme, des routines plus justes (`relatedProducts`) et des noms plus courts.
7. **Le filtre marque doit-il venir des données ?** Il pourrait lire les marques réellement en stock plutôt que la liste figée `CATALOGUE_BRANDS`.
8. **Que faire de la note par défaut (5 ★, 0 avis) ?** Avec ces valeurs, le filtre « Meilleures ventes » ne sélectionne rien de réel et le site risque d'afficher des étoiles qui ne correspondent à aucun avis.

## 8. Ordre de correction proposé

1. **Appliquer les 63 corrections sûres** du CSV (colonne `confiance` = `sûr`). Elles sont sans risque et rendent Isdin visible dans les rayons.
2. **Faire relire les 16 corrections à vérifier** par un pharmacien.
3. **Nettoyer les fiches :**
   - Corriger les deux descriptions inversées et les deux copiées.
   - Dépublier le doublon `#263`.
   - Trancher `#208`/`#224` et la marque Helixience de `#202`/`#203`.
   - Corriger les fautes dans les noms et les artefacts `_x0002_`.
4. **Faire les migrations d'enum** issues des décisions du § 7 (rayons à créer ou renommer).
5. **Reconstruire le menu** à partir des rayons, puis remplacer `TAG_TO_CATEGORY` et `CATALOGUE_BRANDS` par des données réelles.
6. **Compléter l'audit sur la base de données directement :** brouillons, `relatedProducts`, nœuds inactifs de la collection `categories`.

## Méthode

- **Collecte :** `GET https://paradhiver.ma/api/catalogue?limit=1000` pour le catalogue, puis `?sub=<rayon>` pour chacun des 19 rayons. Le menu a été extrait de la charge utile RSC de la page d'accueil. Chaque `/shop/<slug>` et `/marques/<slug>` a été appelé, et ce que fait la page a été déduit de la logique de `app/(site)/shop/[slug]/page.tsx` et de `lib/storefront/shopTaxonomy.ts`.
- **Contrôle des associations :**
  - Des règles de mots-clés sur le nom et l'accroche ont signalé les incohérences catégorie ↔ produit et rayon ↔ produit.
  - Chaque produit a ensuite été **relu à la main** : nom, accroche et description complète pour les cas ambigus.
  - Les signalements faux ont été écartés. Par exemple, les shampooings HAIRLOSS sont à leur place en *Chute de cheveux*.
  - Les erreurs invisibles aux mots-clés ont été ajoutées, comme les « DÉPI » dépigmentants.
- **Photos :** le nom du fichier de chaque photo a été comparé à la marque du produit.
