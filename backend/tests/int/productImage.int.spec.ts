// @vitest-environment node
//
// C9 through the real Payload local API (and therefore the real collection
// hooks and Postgres): publishing a product without a main image is refused,
// drafts can still be saved, and legacy published rows missing a photo remain
// editable until the backfill lot runs.
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { PRODUCT_IMAGE_REQUIRED_MESSAGE } from '@/lib/productImage'
import { firstMediaId } from '../helpers/productFixture'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

let payload: Payload
let brandId: number | undefined
let imageId: number
const createdIds: number[] = []
let seq = 0

async function createDraft(extra: Record<string, unknown> = {}) {
  seq++
  const doc = await payload.create({
    collection: 'products',
    data: {
      brand: brandId,
      category: 'Visage',
      description: 'Produit de test C9 — image principale obligatoire.',
      isPublished: false,
      name: `TEST C9 ${Date.now()} ${seq}`,
      price: 50,
      sku: `TEST-C9-${Date.now()}-${seq}`,
      stock: 1,
      ...extra,
    } as never,
    overrideAccess: true,
  })
  createdIds.push(doc.id as number)
  return doc
}

describe('C9 — image principale obligatoire pour publier', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const brands = await payload.find({ collection: 'brands', depth: 0, limit: 1, overrideAccess: true })
    brandId = brands.docs[0]?.id as number | undefined
    imageId = await firstMediaId(payload)
  })

  afterAll(async () => {
    for (const id of createdIds) {
      await payload.delete({ collection: 'products', id, overrideAccess: true }).catch(() => {})
    }
  })

  it('refuse de créer un produit publié sans image, avec un message explicite', async () => {
    seq++
    await expect(
      payload.create({
        collection: 'products',
        data: {
          brand: brandId,
          category: 'Visage',
          description: 'Produit de test C9 sans image.',
          isPublished: true,
          name: `TEST C9 refuse ${Date.now()} ${seq}`,
          price: 50,
          sku: `TEST-C9-REFUSE-${Date.now()}-${seq}`,
          stock: 1,
        } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })

  it('accepte de créer un produit publié avec une image, puis refuse de la retirer', async () => {
    const doc = await createDraft({ image: imageId, isPublished: true })
    expect(doc.isPublished).toBe(true)

    await expect(
      payload.update({
        collection: 'products',
        id: doc.id,
        data: { image: null } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(PRODUCT_IMAGE_REQUIRED_MESSAGE)

    const after = await payload.findByID({ collection: 'products', id: doc.id, depth: 0, overrideAccess: true })
    expect((after as { image?: unknown }).image).toBe(imageId)
  })

  it('laisse enregistrer un brouillon sans image mais refuse sa publication', async () => {
    const draft = await createDraft()
    expect(draft.isPublished).toBe(false)

    // Stock edit on a draft is allowed: it is not published.
    const edited = await payload.update({
      collection: 'products',
      id: draft.id,
      data: { stock: 4 },
      overrideAccess: true,
    })
    expect((edited as { stock?: number }).stock).toBe(4)

    await expect(
      payload.update({
        collection: 'products',
        id: draft.id,
        data: { isPublished: true },
        overrideAccess: true,
      }),
    ).rejects.toThrow(PRODUCT_IMAGE_REQUIRED_MESSAGE)

    const published = await payload.update({
      collection: 'products',
      id: draft.id,
      data: { image: imageId, isPublished: true },
      overrideAccess: true,
    })
    expect(published.isPublished).toBe(true)
  })

  it('laisse un produit publié sans photo (pré-backfill) recevoir une mise à jour de stock', async () => {
    const legacy = await createDraft()
    // Simulate a row that went live before C9 was enforced (the 77-product
    // backfill lot has not run yet); raw SQL bypasses the collection hook.
    await payload.db.pool.query('UPDATE products SET is_published = true WHERE id = $1', [legacy.id])

    const updated = await payload.update({
      collection: 'products',
      id: legacy.id,
      data: { stock: 9 },
      overrideAccess: true,
    })
    expect((updated as { stock?: number }).stock).toBe(9)
    expect((updated as { isPublished?: boolean }).isPublished).toBe(true)

    // The grace period ends as soon as an image is attached later.
    const fixed = await payload.update({
      collection: 'products',
      id: legacy.id,
      data: { image: imageId },
      overrideAccess: true,
    })
    const fixedImage = (fixed as { image?: unknown }).image
    expect(typeof fixedImage === 'object' && fixedImage ? (fixedImage as { id: number }).id : fixedImage).toBe(imageId)
  })

  it('ne considère pas la galerie comme une image principale', async () => {
    seq++
    await expect(
      payload.create({
        collection: 'products',
        data: {
          brand: brandId,
          category: 'Visage',
          description: 'Produit de test C9 galerie seule.',
          gallery: [{ image: imageId }],
          isPublished: true,
          name: `TEST C9 galerie ${Date.now()} ${seq}`,
          price: 50,
          sku: `TEST-C9-GALLERY-${Date.now()}-${seq}`,
          stock: 1,
        } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })
})
