#!/usr/bin/env node
/**
 * Gives existing products their photographs, through the backend's own REST
 * API.
 *
 * Through the API rather than Payload's local API on purpose: the backend
 * stores the upload wherever *it* is configured to (production keeps media on
 * its own `media` volume), so the pictures cannot end up somewhere production
 * does not look. No dependency either — Node 18+ only — so it runs on the
 * server as is.
 *
 * A bundle is a folder holding the prepared JPEGs and a manifest.json:
 *
 *   [{ "slug": "la-roche-posay-…-30-ml", "name": "…", "ean": "3337872414107",
 *      "files": ["…-1.jpg", "…-2.jpg"] }]
 *
 * Safe against production:
 *   - products are matched by slug, and only `image` / `gallery` are written;
 *   - a product that already has a main image is left alone (--replace to
 *     overwrite it and its gallery);
 *   - when the product has a barcode and the row an EAN, they must agree;
 *   - --dry-run logs in, finds every product and checks every file, and writes
 *     nothing.
 *
 * Usage, on the server (the backend answers on 127.0.0.1:3001 there):
 *   CMS_EMAIL=… CMS_PASSWORD=… node backend/scripts/attach-product-images.mjs \
 *     backend/scripts/la-roche-posay-images --dry-run
 *   …then the same without --dry-run.
 * CMS_URL overrides the backend address.
 */
import { readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const dir = args.find((a) => !a.startsWith('--'))
const isDryRun = args.includes('--dry-run')
const replace = args.includes('--replace')
const CMS_URL = (process.env.CMS_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')
const { CMS_EMAIL, CMS_PASSWORD } = process.env

const digits = (value) => String(value || '').replace(/\D/g, '')

async function api(path, init = {}, token) {
  const res = await fetch(`${CMS_URL}${path}`, {
    ...init,
    headers: { ...(init.headers || {}), ...(token ? { Authorization: `JWT ${token}` } : {}) },
  })
  const text = await res.text()
  let body
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { raw: text.slice(0, 200) }
  }
  if (!res.ok) {
    const message = body?.errors?.map((e) => e.message).join('; ') || body?.message || body?.raw || ''
    throw new Error(`${init.method || 'GET'} ${path} → HTTP ${res.status} ${message}`)
  }
  return body
}

async function main() {
  if (!dir) throw new Error('Usage: node attach-product-images.mjs <bundle-dir> [--dry-run] [--replace]')
  if (!CMS_EMAIL || !CMS_PASSWORD) throw new Error('CMS_EMAIL and CMS_PASSWORD must be set (an admin or editor account).')
  const bundle = resolve(dir)
  const rows = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'))

  const { token } = await api('/api/users/login', {
    body: JSON.stringify({ email: CMS_EMAIL, password: CMS_PASSWORD }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  if (!token) throw new Error('Login answered without a token.')

  console.log(`${isDryRun ? 'DRY RUN — ' : ''}${rows.length} produits, backend ${CMS_URL}${replace ? ' (--replace)' : ''}`)
  const totals = { attached: 0, errors: 0, images: 0, skipped: 0 }

  for (const row of rows) {
    const label = row.slug
    try {
      const files = (row.files || []).slice(0, 3)
      for (const f of files) if (!statSync(join(bundle, f)).size) throw new Error(`${f} est vide`)
      if (files.length === 0) {
        totals.skipped++
        console.log(`- ${label} : aucune image dans le manifeste`)
        continue
      }

      const query = new URLSearchParams({ depth: '0', limit: '1', 'where[slug][equals]': row.slug })
      const product = (await api(`/api/products?${query}`, {}, token)).docs?.[0]
      if (!product) {
        totals.skipped++
        console.log(`- ${label} : produit introuvable`)
        continue
      }
      if (product.image && !replace) {
        totals.skipped++
        console.log(`- ${label} : a déjà une image (--replace pour la remplacer)`)
        continue
      }
      if (digits(product.barcode) && digits(row.ean) && digits(product.barcode) !== digits(row.ean)) {
        totals.skipped++
        console.log(`- ${label} : code-barres ${product.barcode} ≠ EAN ${row.ean}, ignoré`)
        continue
      }
      if (isDryRun) {
        totals.attached++
        totals.images += files.length
        console.log(`✓ ${label} : ${files.length} image(s) à ajouter`)
        continue
      }

      const ids = []
      for (const f of files) {
        const form = new FormData()
        form.append('file', new Blob([readFileSync(join(bundle, f))], { type: 'image/jpeg' }), f)
        form.append('_payload', JSON.stringify({ alt: row.name || product.name }))
        const created = await api('/api/media', { body: form, method: 'POST' }, token)
        ids.push(created.doc.id)
      }

      const keepGallery = !replace && (product.gallery?.length ?? 0) > 0
      try {
        await api(
          `/api/products/${product.id}`,
          {
            body: JSON.stringify({ image: ids[0], ...(keepGallery ? {} : { gallery: ids.slice(1).map((image) => ({ image })) }) }),
            headers: { 'Content-Type': 'application/json' },
            method: 'PATCH',
          },
          token,
        )
      } catch (err) {
        throw new Error(`${err.message} (médias déjà créés : ${ids.join(', ')})`)
      }
      totals.attached++
      totals.images += ids.length
      console.log(`✓ ${label} : ${ids.length} image(s)`)
    } catch (err) {
      totals.errors++
      console.log(`✗ ${label} : ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  console.log('\n====================================')
  console.log(`Produits ${isDryRun ? 'prêts' : 'complétés'} : ${totals.attached}`)
  console.log(`Images ${isDryRun ? 'à importer' : 'importées'}  : ${totals.images}`)
  console.log(`Ignorés            : ${totals.skipped}`)
  console.log(`Erreurs            : ${totals.errors}`)
  process.exit(totals.errors > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error('Échec :', err instanceof Error ? err.message : err)
  process.exit(1)
})
