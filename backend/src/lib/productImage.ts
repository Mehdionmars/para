/**
 * C9 — every published product must have a main image.
 *
 * Kept as a pure rule so the collection hook, the bulk-status route and the
 * unit tests read the same definition. `gallery` is deliberately not part of
 * it: C9 asks for one main `image`, secondary shots stay optional.
 *
 * Existing published products without an image are tolerated only while they
 * stay published (the 77-product backfill lot has not run yet). Refusing
 * their stock edits would immobilise the catalogue for a missing asset they
 * cannot fix on the spot; any new publication, or removing the image from a
 * published product, is refused immediately.
 */
export const PRODUCT_IMAGE_REQUIRED_MESSAGE =
  "Photo principale obligatoire : ajoutez une image avant de publier ce produit."

type ImageValidationData = Record<string, unknown> & {
  image?: unknown
  isPublished?: unknown
}

type ProductImageDoc = Record<string, unknown> & {
  image?: unknown
  isPublished?: unknown
}

export function hasProductImage(value: unknown): boolean {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return false
    const numeric = Number(trimmed)
    return Number.isInteger(numeric) ? numeric > 0 : true
  }
  if (value && typeof value === 'object') {
    const id = (value as { id?: unknown }).id
    return hasProductImage(id)
  }
  return false
}

export function productImageValidationError({
  data,
  operation,
  originalDoc,
}: {
  data?: ImageValidationData | null
  operation: 'create' | 'update'
  originalDoc?: ProductImageDoc | null
}): string | null {
  const original = originalDoc ?? null
  const originalHasImage = hasProductImage(original?.image)
  const originalPublished = Boolean(original?.isPublished)

  const hasImageField =
    Boolean(data) && Object.prototype.hasOwnProperty.call(data, 'image') && data?.image !== undefined
  const nextHasImage = hasImageField ? hasProductImage(data?.image) : originalHasImage

  const hasPublishedField =
    Boolean(data) && Object.prototype.hasOwnProperty.call(data, 'isPublished') && data?.isPublished !== undefined
  // `isPublished` defaults to true on create (Products.ts field default).
  const nextPublished = hasPublishedField
    ? Boolean(data?.isPublished)
    : operation === 'create'
      ? true
      : originalPublished

  if (!nextPublished || nextHasImage) return null

  // Grace period for rows already published without a photo before C9's
  // backfill lot: they can still be updated (stock, price…) until they get
  // one. A transition from draft to published never matches this branch.
  const isLegacyPublishedWithoutImage =
    operation === 'update' && Boolean(original) && originalPublished && !originalHasImage
  if (isLegacyPublishedWithoutImage) return null

  return PRODUCT_IMAGE_REQUIRED_MESSAGE
}
