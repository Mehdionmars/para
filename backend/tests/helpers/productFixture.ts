import type { Payload } from 'payload'

/**
 * Fixture helper for integration products.
 *
 * C9 refuses to publish a product without a main image, so tests that need a
 * sellable product reuse one of the seeded Media documents instead of
 * leaving their fixtures image-less. The suite already runs against a seeded
 * database (many tests pick an existing brand or published product).
 */
export async function firstMediaId(payload: Payload): Promise<number> {
  const found = await payload.find({
    collection: 'media',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    sort: 'id',
  })
  const id = found.docs[0]?.id
  if (!id) throw new Error('C9 test fixture needs at least one Media document')
  return id as number
}
