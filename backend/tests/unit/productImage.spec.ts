import { describe, expect, it } from 'vitest'

import {
  PRODUCT_IMAGE_REQUIRED_MESSAGE,
  hasProductImage,
  productImageValidationError,
} from '@/lib/productImage'

describe('hasProductImage', () => {
  it('accepts media ids, numeric strings and populated media docs', () => {
    expect(hasProductImage(12)).toBe(true)
    expect(hasProductImage('12')).toBe(true)
    expect(hasProductImage({ id: 12 })).toBe(true)
  })

  it('rejects empty, zero, null and missing values', () => {
    expect(hasProductImage(undefined)).toBe(false)
    expect(hasProductImage(null)).toBe(false)
    expect(hasProductImage(0)).toBe(false)
    expect(hasProductImage('')).toBe(false)
    expect(hasProductImage('0')).toBe(false)
    expect(hasProductImage({})).toBe(false)
  })
})

describe('productImageValidationError — C9 main image required to publish', () => {
  it('accepts creating a published product with a main image', () => {
    expect(
      productImageValidationError({
        data: { image: 12, isPublished: true },
        operation: 'create',
      }),
    ).toBeNull()
  })

  it('rejects creating a published product without an image (isPublished defaults to true)', () => {
    expect(
      productImageValidationError({
        data: { isPublished: true },
        operation: 'create',
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
    expect(
      productImageValidationError({
        data: {},
        operation: 'create',
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })

  it('allows creating a draft without an image', () => {
    expect(
      productImageValidationError({
        data: { isPublished: false },
        operation: 'create',
      }),
    ).toBeNull()
  })

  it('allows a stock-only update on a published product that has an image', () => {
    expect(
      productImageValidationError({
        data: { stock: 7 },
        operation: 'update',
        originalDoc: { image: 12, isPublished: true },
      }),
    ).toBeNull()
  })

  it('rejects removing the main image from a published product', () => {
    expect(
      productImageValidationError({
        data: { image: null },
        operation: 'update',
        originalDoc: { image: 12, isPublished: true },
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })

  it('rejects publishing a draft that has no image', () => {
    expect(
      productImageValidationError({
        data: { isPublished: true },
        operation: 'update',
        originalDoc: { isPublished: false },
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
    expect(
      productImageValidationError({
        data: { isPublished: true, image: null },
        operation: 'update',
        originalDoc: { isPublished: false, image: 5 },
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })

  it('allows publishing a draft once an image is attached', () => {
    expect(
      productImageValidationError({
        data: { image: 12, isPublished: true },
        operation: 'update',
        originalDoc: { image: null, isPublished: false },
      }),
    ).toBeNull()
  })

  it('lets a legacy published product without image keep receiving updates until backfill', () => {
    expect(
      productImageValidationError({
        data: { stock: 3 },
        operation: 'update',
        originalDoc: { image: null, isPublished: true },
      }),
    ).toBeNull()
    expect(
      productImageValidationError({
        data: { image: 12, stock: 3 },
        operation: 'update',
        originalDoc: { image: null, isPublished: true },
      }),
    ).toBeNull()
  })

  it('does not treat gallery as the main image', () => {
    expect(
      productImageValidationError({
        data: { gallery: [{ image: 12 }], isPublished: true },
        operation: 'create',
      }),
    ).toBe(PRODUCT_IMAGE_REQUIRED_MESSAGE)
  })
})
