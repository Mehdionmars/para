# Anomalie connue — timeout de `stockNotifications.int.spec.ts`

**Date :** 20 décembre 2026
**Statut :** anomalie préexistante, documentée et **non corrigée**.
**Le test n'est ni modifié, ni désactivé, ni son échec masqué.**

> Relevée pendant la vérification de l'alerte staff « nouvelle commande »
> (`backend/src/lib/notifications/orderAlert.ts`). Elle est documentée ici
> parce qu'elle apparaît dans les résultats de cette campagne de test et
> qu'elle ne doit pas être confondue avec une régression de ce travail.

## Constat

```
FAIL tests/int/stockNotifications.int.spec.ts > Alertes de stock
     > un stock modifié depuis la fiche produit alerte aussi
Error: Test timed out in 60000ms.      (ligne 186)
Error: Hook timed out in 90000ms.      (afterAll, ligne 43)
```

Le reste de la campagne passe : 56 tests verts sur 57 pour les six specs de
notifications, 171/171 en unitaire, 12/12 pour la nouvelle spec
`orderAlert.int.spec.ts`.

## Ce qui bloque

Le test exécute un `UPDATE products SET stock = …` puis attend que le hook
`afterChange` de `Products.ts` émette l'alerte. C'est cette attente qui
n'aboutit jamais — le test est tué à 60 s, puis le `afterAll` qui restaure le
produit est tué à 90 s.

## Pourquoi ce n'est pas une régression de l'alerte staff

Preuve statique, vérifiable :

```
$ grep -rn "orderAlert" backend/src backend/tests --include="*.ts"
backend/src/app/api/checkout/route.ts:12       (import)
backend/src/app/api/checkout/route.ts:616      (commentaire)
backend/tests/int/orderAlert.int.spec.ts:6     (import)
```

`orderAlert.ts` n'est importé que par la route checkout et par sa propre
spec. `stockNotifications.int.spec.ts` n'importe ni l'un ni l'autre : il
charge `@/lib/notifications/stock` et `@/payload.config`, et `payload.config`
ne tire aucune route d'API. **Le code de l'alerte staff est inatteignable
depuis ce test.**

## Cause probable — non confirmée

Deux hypothèses, par ordre de vraisemblance :

1. **Le hook `afterChange` de `Products.ts` attend un service injoignable.**
   Il déclenche la purge de cache de la vitrine (`revalidateStorefront.ts`)
   vers `STOREFRONT_INTERNAL_URL`. Dans le conteneur jetable qui a exécuté la
   suite, cette variable n'était pas définie et le storefront n'était pas
   joignable.
2. **Le produit de test synthétique.** La campagne a tourné sur une base
   isolée (`para_dhiver_test`), seedée avec un seul produit minimal créé en
   SQL brut. Le hook peut dépendre de relations absentes (catégorie, marque,
   inventaire) que la base réelle fournit.

Ces deux pistes sont **des hypothèses**. Elles n'ont pas été vérifiées,
parce que la seule façon de les départager proprement aurait été de relancer
la spec contre la base réelle seedée — ce qui a été écarté délibérément : ce
test écrit dans `products` et dans `notifications`, et la base réelle porte
les 13 commandes de production.

## Ce qu'il reste à faire

- [ ] Rejouer la spec sur une base de dev correctement seedée, avec
      `STOREFRONT_INTERNAL_URL` défini et la vitrine joignable.
- [ ] Si le timeout persiste, instrumenter le hook `afterChange` de
      `Products.ts` pour localiser l'attente.
- [ ] Si la cause est bien la purge de cache, lui donner un `AbortSignal` :
      une revalidation injoignable ne doit pas suspendre une écriture produit.
      Ce point vaut **au-delà du test** — en production, le même hook est sur
      le chemin de toute modification de stock.

## Portée

Aucun impact sur la mise en production de l'alerte staff. Le périmètre
déployé (`orderAlert.ts` + l'appel dans `checkout/route.ts`) ne touche ni
`Products.ts`, ni `stock.ts`, ni `revalidateStorefront.ts`.
