# Analyse d'architecture — rubriques de contenu et navigation par besoins

**Date :** 20 décembre 2026
**Statut :** document d'analyse. **Aucune implémentation, aucune écriture CMS, aucune migration.**
**Périmètre :** phase 3 du chantier Footer / Contenu.

**Fait suite à :** phase 1 (correction de 6 liens du footer), appliquée et vérifiée le 20 décembre.

> **Nature des affirmations.** Tout ce qui est présenté en tableau ou avec une
> référence `fichier:ligne` a été vérifié dans le code ou en base. Les sections
> « architecture cible » et « options » sont des **propositions à arbitrer**,
> explicitement signalées comme telles. Aucune d'elles n'est engagée.

---

## 1. État actuel

### 1.1 Routes du storefront

29 routes sous `frontend/app/(site)/`. Celles qui concernent ce chantier :

| Route | Rôle | Source de contenu | État réel |
|---|---|---|---|
| `/blog` | Journal éditorial | `Posts` | **0 article** |
| `/blog/[slug]` | Fiche article | `Posts` | — |
| `/rituels` | Sélecteur d'univers (visage, corps, cheveux, solaire, bébé) | statique | fonctionnel |
| `/faq` | Questions fréquentes groupées | `Faqs` | **0 entrée** |
| `/services` | Soins en cabine, tarifs, magasins | `Services` | 8 services |
| `/shop/[slug]` | Catalogue filtré | `Products` | fonctionnel |
| `/a-propos`, `/livraison`, `/retours`, `/cgv`, `/mentions-legales`, `/politique-confidentialite` | Institutionnel | `Pages` | **0 page** |

**Aucune route `/conseils` ni `/preoccupations` n'existe.**

### 1.2 Collections Payload et relations

| Collection | Champs structurants | Volume réel |
|---|---|---|
| `Products` | `brand` (rel→brands), `category` (select, 9), `subCategory` (select, 19), `badges`, `relatedProducts` (rel→products) | 250 dont **216 publiés** |
| `Categories` | arbre `parent_id` sur 3 niveaux, `slug`, `order`, `is_active` | 11 entrées racine |
| `Posts` | `title`, `slug`, `excerpt`, `content` (richText), `category` (select, 4), `author` (texte libre), `status` (draft/published), `publishedAt`, `seo{metaTitle,metaDescription}` | **0** |
| `Faqs` | `question`, `answer` (richText), `category` (select, 5), `order`, `published` | **0** |
| `Pages` | institutionnel, `status` | **0** |
| `Services` | `title`, `description`, `price`, `duration`, `expert`, `priceList` | 8 |

**Relation structurante à retenir :** `Products.subCategory` et l'arbre
`Categories` **partagent le même espace de slugs** (`anti-age`, `peaux-seches`,
`purifiants`…). Une même chaîne désigne à la fois une entrée de mega-menu et un
filtre produit. Ce n'est pas une relation Payload formelle — c'est une
convention tenue à la main, et `Products.ts:31-34` l'assume : *« Every value is
a slug the storefront navigation already links to. »*

La liste est **dupliquée** entre `backend/src/collections/Products.ts:42-62` et
`frontend/lib/storefront/shopTaxonomy.ts`, par choix documenté : les deux
applications sont des cibles de déploiement séparées sans paquet partagé.

### 1.3 Rôles et droits

`backend/src/access/roles.ts:10` — `admin`, `manager`, `editor`, `sales`,
`stockManager`, `customer`.

**Il n'existe aucun rôle `pharmacien`.** L'édition de contenu est ouverte à
`canEditContent` = `admin | manager | editor` (`roles.ts:43`).

### 1.4 Blog — fonctionnement vérifié

| Aspect | Constat | Référence |
|---|---|---|
| Pagination | **Aucune.** Ni paramètre `page`, ni lecture de `totalPages`/`hasNextPage` | `posts.ts:66-81` |
| Limite | `fetchPosts(limit = 24)`, appelée **sans argument** par la page | `posts.ts:66`, `blog/page.tsx:31` |
| Filtrage par catégorie | **Impossible.** Le `where` est figé sur `status=published` | `posts.ts:70` |
| `searchParams` | **Absents** de la signature de la page | `blog/page.tsx:30` |
| Catégorie à l'écran | Affichée en « eyebrow », **non cliquable** (`<span>`) | `blog/page.tsx:133` |
| Cache | `revalidate: 3600` + tag `posts`, purgé par le hook `afterChange` | `posts.ts:71`, `Posts.ts:54-63` |
| Rendu | Aucun `generateStaticParams`, aucun `dynamic`/`revalidate` exporté | — |
| JSON-LD | `Article` complet sur la fiche | `blog/[slug]/page.tsx:52-62` |
| Canonique | `absoluteUrl("/blog")` et `/blog/<slug>` | `blog/page.tsx:16` |
| Indexation | `noindex, follow` tant que `posts.length === 0` | `blog/page.tsx:26` |

La taxonomie `Posts.category` existe déjà et est **indexée en base**
(`Posts.ts:90`) : `conseils`, `routines`, `ingredients`, `actualites`. Le
filtrage est donc possible côté données ; il manque uniquement côté requête et
côté route.

### 1.5 SEO — état vérifié

- **`sitemap.ts` existe.** 9 routes statiques + pages institutionnelles
  publiées + blog. **Si `posts.length === 0`, ni `/blog` ni aucun article n'est
  déclaré.** Le catalogue produit est exclu volontairement (commentaire
  `sitemap.ts:19-32`).
- **`robots.ts` existe.** Interdit `/dashboard`, `/api/`, `/panier`,
  `/favoris`, `/suivi-commande`, `/preview`.
- **Deux mécanismes de canonique coexistent :**
  - `absoluteUrl()` (`seo.ts:29`) — protégé contre le loopback : bascule sur
    `https://paradhiver.ma` si l'URL configurée est `localhost` en production
    (`seo.ts:24-27`). Utilisé par `/blog`, `/blog/[slug]`, `/faq` et tout
    l'institutionnel.
  - `metadataBase` (`layout.tsx:116`) — `process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"`, **sans la protection loopback**. Utilisé par
    `/shop`, `/shop/[slug]`, `/produit/[slug]`, `/marques/[slug]`,
    `/collections/[slug]`.
- **JSON-LD présent à trois endroits seulement :** `Product` +
  `BreadcrumbList` (fiche produit), `Article` (fiche blog), `FAQPage` (/faq, et
  seulement si non vide). **Aucun `Organization`, `WebSite`, `LocalBusiness`/`Pharmacy`, ni `ItemList`.**

### 1.6 Mobile et responsive

- **Footer :** `.footer-cols` en `repeat(auto-fit, minmax(min(100%,140px),1fr))`
  (`globals.css:2616-2620`). En dessous de ~1000px les colonnes se replient
  automatiquement ; au-delà, le nombre de pistes est figé par
  `--footer-col-count` (`globals.css:2622-2625`).
- Ce compte vaut aujourd'hui **5** : 4 colonnes CMS + la colonne Instagram
  ajoutée en dur (`Footer.tsx:33`).
- Le commentaire `globals.css:2608-2612` documente que **« Conseils
  pharmaceutiques » est le libellé le plus long du footer (113 px)** et que
  c'est précisément lui qui a imposé le point de rupture à 1000px.
- **Aucun accordéon mobile** : le footer déplie toutes ses colonnes.
- **`MobileNavDrawer.tsx:222-224`** : les seuls liens secondaires du menu
  mobile sont `/services`, `/contact` et `/favoris`. **Aucun lien vers `/blog`,
  `/faq` ou `/rituels`.**
- La navigation principale (`Categories`, 11 entrées racine) ne comporte
  **aucune entrée éditoriale**.

### 1.7 Dashboard

`frontend/app/dashboard/(app)/` contient 18 sections (produits, commandes,
stock, coupons, storefront…). **Aucune page pour `Posts` ni pour `Faqs`.**
L'édition de contenu passe uniquement par l'admin Payload sur `/admin`.

---

## 2. Problèmes identifiés

| # | Problème | Gravité | Nature |
|---|---|---|---|
| **P1** | Les 7 préoccupations demandées n'ont aucune page d'entrée | Bloquant | Manque |
| **P2** | Le blog ne sait pas filtrer par catégorie — « Articles » et « Routines » ne peuvent pas être deux vues distinctes du même contenu | Bloquant | Code |
| **P3** | **Aucune pagination** : au 25ᵉ article, la limite de 24 tronque **en silence**, sans lien « page suivante » | Élevée | Code |
| **P4** | `Posts` et `Faqs` sont vides → `/blog` et `/faq` sont `noindex`, et `/blog` est **absent du sitemap** | Élevée | Contenu |
| **P5** | **Aucun mécanisme de validation pharmacien.** `Posts.status` est un simple `draft`/`published`, `author` est du texte libre, et aucun rôle `pharmacien` n'existe | Élevée | Schéma + rôles |
| **P6** | Les slugs de préoccupation sont **partagés** entre le mega-menu et `subCategory` : toute URL `/preoccupations/<slug>` dupliquerait `/shop/<slug>` | Élevée | SEO |
| **P7** | Le contenu éditorial est **invisible sur mobile** hors footer | Moyenne | UX |
| **P8** | Deux mécanismes de canonique, dont un (`metadataBase`) sans garde loopback → risque de canoniques `localhost` en production | Moyenne | SEO |
| **P9** | Aucune interface dashboard pour le contenu — contredit l'objectif « modifiable sur dashboard » | Moyenne | UX |
| **P10** | Le footer est déjà à 5 pistes ; une colonne de plus dégrade la lisibilité au point de rupture | Faible | UI |
| **P11** | `frontend/data/siteChrome.ts` (repli hors-ligne) contient encore les anciens `/services` | Faible | Dette |

---

## 3. Architecture cible proposée

### 3.1 Préoccupations — **aucune collection nouvelle n'est nécessaire**

C'est la conclusion la plus solide de cette analyse. Les 7 besoins demandés
**existent déjà** comme valeurs de `Products.subCategory`, et chacun est relié à
des produits réellement publiés et en stock :

| Besoin demandé | `subCategory` existante | Libellé CMS actuel | Publiés en stock | `/shop/<slug>` |
|---|---|---|---|---|
| Acné et imperfections | `purifiants` | Acné & imperfections | 15 | 200 |
| Sécheresse et déshydratation | `peaux-seches` | Peaux sèches & atopiques | 16 | 200 |
| Sensibilité et rougeurs | `peaux-sensibles` | Rougeurs & rosacée | 9 | 200 |
| Taches pigmentaires | `anti-taches` | Taches & éclat | 11 | 200 |
| Anti-âge | `anti-age` | Anti-âge | 14 | 200 |
| Protection solaire | `solaire` | Solaires | 20 | 200 |
| Chute de cheveux | `chute-de-cheveux` | Chute de cheveux | 14 | 200 |

**99 produits publiés couverts. Aucune donnée produit à créer, à inventer ou à
modifier.** Les 7 routes `/shop/<slug>` répondent déjà 200 avec un filtre
produit réel.

Deux options d'URL, et elles ne se valent pas :

**Option A — page d'index unique (recommandée).**
Une route `/preoccupations` présentant 7 cartes qui pointent vers les
`/shop/<slug>` existants. Aucune URL nouvelle par besoin, donc **aucune
duplication** : chaque besoin garde une seule page canonique, celle du
catalogue. Coût : une route, un composant de grille.

**Option B — une page par besoin.**
`/preoccupations/<slug>` avec contenu éditorial propre. Permet un vrai texte
pédagogique par besoin, mais **crée 7 URLs en concurrence directe avec
`/shop/<slug>`** sur les mêmes produits et les mêmes mots-clés. Exigerait une
canonique croisée explicite et une différenciation de contenu réelle. À ne
retenir que si un texte original par besoin est effectivement prévu.

> **Arbitrage demandé.** L'option A est la seule qui ne crée aucune dette SEO.
> L'option B n'est défendable que si la pharmacie s'engage à produire 7 textes
> originaux validés.

### 3.2 Articles → `/blog`

Destination inchangée. La collection `Posts` convient telle quelle. Les
manques sont le filtrage (P2) et la pagination (P3), pas le modèle.

### 3.3 Routines → `/rituels`

Destination confirmée. **Mais un conflit de vocabulaire est à trancher :**
`Posts.category` contient déjà une valeur `routines`. Si des articles sont
publiés sous cette catégorie, deux pages différentes revendiqueront le mot
« Routines » — `/rituels` (sélecteur d'univers produits) et une éventuelle vue
blog filtrée.

Trois sorties possibles, à arbitrer :
1. Réserver `/rituels` au besoin produit et **renommer** la catégorie de post ;
2. Faire de `/rituels` la destination, et y **intégrer** les articles de
   catégorie `routines` en complément du sélecteur ;
3. Ne jamais publier d'article sous `routines`.

### 3.4 Conseils pharmaceutiques — trois hypothèses à évaluer

La décision éditoriale fournie impose : format question / fiche pratique,
autorité pharmacien, **validation pharmacien obligatoire**, destination
distincte du blog. Conformément à la contrainte « pas une collection par
rubrique par défaut », voici les trois pistes, avec leurs coûts réels.

**Hypothèse 1 — réutiliser `Faqs`.**
- *Pour :* le format colle exactement. Les 4 exemples fournis sont des
  questions. `Faqs` a déjà `question`, `answer` (richText), `category` dont une
  valeur **« Produits et conseils »**, `order` et `published`. `/faq` émet déjà
  un JSON-LD `FAQPage`, le format le mieux récompensé par Google pour ce type
  de contenu.
- *Contre :* mélange avec les FAQ transactionnelles (commande, livraison,
  paiement, retours), qui n'ont ni le même auteur ni le même besoin de
  validation. Pas de champ auteur, pas de SEO par entrée, pas de slug → **pas
  d'URL propre par conseil**, donc pas de partage ni d'indexation individuelle.
- *Coût :* faible si `/conseils` est une vue filtrée de `Faqs` ; élevé s'il
  faut des URLs individuelles.

**Hypothèse 2 — réutiliser `Posts` avec un axe de typage.**
- *Pour :* `Posts` a déjà tout le nécessaire — slug, richText, auteur, SEO,
  statut, date — et la catégorie `conseils` **existe déjà**. Un champ
  supplémentaire (`contentType: editorial | pharmaceutique`) sépare les deux
  flux dans une seule collection, ce qui est exactement l'esprit de la
  contrainte posée.
- *Contre :* nécessite d'ajouter ce champ **et** les champs de validation (P5),
  puis de router sur cette valeur. Le travail de filtrage (P2) devient un
  prérequis, pas une option.
- *Coût :* moyen. Additif, non destructif.

**Hypothèse 3 — collection dédiée.**
Écartée par défaut selon la contrainte posée. Ne redeviendrait justifiable que
si les conseils exigeaient un cycle de validation, des champs et des droits
suffisamment différents pour qu'un typage dans `Posts` devienne illisible.

> **Recommandation d'analyse, non engagée :** l'hypothèse 2 est la plus
> cohérente avec la décision éditoriale (autorité, validation, format long
> possible, URL propre). L'hypothèse 1 reste préférable si les conseils doivent
> rester courts et sans page individuelle.

### 3.5 La validation pharmacien — point dur

**Rien dans le système actuel ne permet de tracer une validation.** Quelle que
soit l'hypothèse retenue en 3.4, il faut au minimum :

- un champ `validatedBy` (relation → `users`) et `validatedAt` (date) ;
- une contrainte empêchant `status = published` sans validation renseignée ;
- idéalement un rôle `pharmacien` dans `ROLES` (`roles.ts:10`), seul habilité à
  renseigner ces champs.

Tout cela est **additif** : nouvelles colonnes nullables, nouvelle valeur
d'énumération de rôle. Aucune migration destructive.

**Garde-fou éditorial à inscrire dans l'interface :** la décision fournie
précise que les conseils ne doivent jamais devenir des diagnostics ni des
prescriptions personnalisées. Cela devrait apparaître comme texte d'aide dans
l'admin, au-dessus du champ de contenu — pas seulement dans un document.

### 3.6 Correspondance footer cible

| Libellé footer | Destination actuelle | Destination cible | Statut |
|---|---|---|---|
| Articles | `/blog` | `/blog` | ✅ phase 1 |
| Routines | `/rituels` | `/rituels` | ✅ phase 1 |
| Conseils pharmaceutiques | `/services` | `/conseils` *(à créer)* | ⏳ |
| Préoccupations | `/services` | `/preoccupations` *(à créer)* | ⏳ |

Hors périmètre : **Scanner ordonnance** pointe toujours `/services`, faute de
route dédiée. À arbitrer séparément.

---

## 4. Modifications nécessaires

### 4.1 Backend (Payload)

| Modification | Nature | Destructive ? |
|---|---|---|
| Champ `contentType` sur `Posts` *(hypothèse 2)* | Ajout d'énumération | Non |
| Champs `validatedBy` / `validatedAt` | Colonnes nullables | Non |
| Rôle `pharmacien` dans `ROLES` | Valeur d'énumération | Non |
| Hook de garde « pas de publication sans validation » | Logique | Non |

Chaque point implique **une migration additive**. Aucune suppression de colonne
ni de donnée.

### 4.2 Frontend

| Modification | Fichiers concernés |
|---|---|
| Filtrage par catégorie | `lib/storefront/posts.ts` (paramètre `category`), `app/(site)/blog/page.tsx` (`searchParams`) |
| Pagination | `lib/storefront/posts.ts` (lecture de `totalPages`), composant de pagination, `blog/page.tsx` |
| Route `/preoccupations` | Nouvelle route + grille, réutilisant `PageShell`/`PageHeader`/`Breadcrumb` |
| Route `/conseils` | Nouvelle route, même socle |
| Liens mobile | `MobileNavDrawer.tsx:222-224` |
| Sitemap | `app/sitemap.ts` — ajouter les nouvelles routes |
| Repli hors-ligne | `data/siteChrome.ts` (P11) |
| Canoniques | Harmoniser `metadataBase` avec la garde loopback de `seo.ts` (P8) |

**Conventions à respecter :** `PageShell`, `PageHeader`, `Breadcrumb`,
`ProseColumn` (`components/institutional/PageShell.tsx`) sont déjà le socle de
`/blog`, `/faq` et de tout l'institutionnel. Les nouvelles routes doivent les
réutiliser — aucune refonte graphique.

**Rappel impératif :** `frontend/AGENTS.md` exige de lire
`frontend/node_modules/next/dist/docs/` avant d'écrire du code Next.js. Cette
version comporte des ruptures d'API. Les `searchParams` et `params` sont ici
des **Promises** (`blog/[slug]/page.tsx:9`).

### 4.3 CMS (données)

Rédaction des contenus. **Aucune publication automatique.** Tout conseil de
santé reste en brouillon jusqu'à validation du pharmacien.

---

## 5. Dépendances

```
P0  Arbitrages éditoriaux  ─┬─> 3.1 option A ou B
                            ├─> 3.3 conflit « Routines »
                            └─> 3.4 hypothèse 1 ou 2
                                      │
P1  Filtrage + pagination blog  <─────┘   (prérequis si hypothèse 2)
         │
P2  Routes /preoccupations et /conseils
         │
P3  Contenu, SEO, mobile, dashboard
```

- `/preoccupations` ne dépend **d'aucun** développement backend : les données
  existent. C'est le chantier le plus court et le plus sûr.
- `/conseils` dépend de l'arbitrage 3.4, et l'hypothèse 2 le rend dépendant du
  filtrage.
- La pagination (P3) doit précéder la production de contenu, sinon le 25ᵉ
  article disparaît sans aucun signal.
- L'indexation (P4) se débloque mécaniquement à la première publication.

---

## 6. Risques

| # | Risque | Probabilité | Impact | Atténuation |
|---|---|---|---|---|
| R1 | **Duplication SEO** `/preoccupations/<slug>` vs `/shop/<slug>` | Élevée si option B | Élevé | Retenir l'option A, ou canonique croisée + contenu réellement distinct |
| R2 | **Contenu de santé publié sans validation** | Moyenne | **Très élevé** | Champs de validation + garde technique avant toute rédaction |
| R3 | **Troncature silencieuse au 25ᵉ article** | Certaine à terme | Moyen | Pagination avant la montée en contenu |
| R4 | Canoniques `localhost` en production via `metadataBase` | Faible | Élevé | Vérifier `NEXT_PUBLIC_SITE_URL` en production, harmoniser avec `seo.ts` |
| R5 | Conflit de vocabulaire « Routines » | Élevée | Faible | Arbitrage 3.3 |
| R6 | Divergence des listes de slugs entre les deux applications | Moyenne | Moyen | Test de cohérence des deux listes |
| R7 | Footer surchargé au point de rupture 1000px | Faible | Faible | Ne pas ajouter de 6ᵉ colonne |
| R8 | Libellés CMS ≠ libellés demandés (« Purifiants » vs « Acné et imperfections ») | Certaine | Faible | Table de libellés d'affichage côté page, sans toucher aux données produit |

**R2 est le risque directeur de tout ce chantier.** Il justifie à lui seul que
la mécanique de validation précède la rédaction.

---

## 7. Plan d'exécution P0 → P3

### P0 — Arbitrages (aucun code)

1. Préoccupations : option A (index) ou B (page par besoin) ?
2. Conseils pharmaceutiques : hypothèse `Faqs` ou `Posts` typé ?
3. Conflit « Routines » : laquelle des trois sorties ?
4. Libellés d'affichage des 7 préoccupations : garder ceux demandés ou ceux du CMS ?
5. Rôle `pharmacien` : à créer, ou validation portée par `admin`/`manager` ?

> **Rien ne démarre avant ces cinq réponses.** Chacune change le périmètre des
> lots suivants.

### P1 — Socle technique

- Filtrage par catégorie dans `fetchPosts` + `searchParams` sur `/blog`.
- Pagination (lecture de `totalPages`, composant, liens rel prev/next).
- Champs de validation sur la collection retenue + migration additive.
- Rôle `pharmacien` si retenu.
- Garde technique : pas de publication sans validation.

*Vérification : `tsc --noEmit`, suite Vitest, aucun impact sur les routes existantes.*

### P2 — Destinations

- Route `/preoccupations` (7 cartes → `/shop/<slug>`), socle `PageShell`.
- Route `/conseils` selon l'hypothèse retenue.
- Repointage CMS des 2 liens footer restants, **même méthode qu'en phase 1** :
  snapshot, script idempotent, `--dry-run`, vérification par diff.
- Ajout des routes au `sitemap.ts`.

### P3 — Contenu et expérience

- Rédaction des conseils et articles, **tous en brouillon**.
- Relecture et validation par le pharmacien, puis publication **par lui**.
- Liens mobile dans `MobileNavDrawer`.
- Correction du repli `data/siteChrome.ts` (P11).
- Harmonisation des canoniques (P8).
- JSON-LD `Organization` / `LocalBusiness` si retenu.
- Page dashboard pour `Posts`/`Faqs` (P9), si l'édition via `/admin` ne suffit pas.

---

## 8. Ce que cette analyse n'a pas tranché

Par honnêteté sur les limites de ce document :

- **Le volume éditorial réel** n'est pas connu. Le choix pagination/filtrage
  dépend du nombre d'articles prévus à 12 mois. Personne ne l'a chiffré.
- **La valeur SEO de l'option B** n'a pas été mesurée faute de données de
  recherche. L'argument contre repose sur la duplication structurelle, pas sur
  des volumes de requêtes.
- **Le timeout de `stockNotifications`** (voir
  `2026-12-20-anomalie-stocknotifications-timeout.md`) reste non élucidé et
  pourrait concerner le hook `afterChange` de `Products.ts`. Si les travaux
  touchent aux produits, ce point doit être repris.
- **`NEXT_PUBLIC_SITE_URL` en production** n'a pas été vérifié en conditions
  réelles ; R4 reste donc une hypothèse, pas un constat.
