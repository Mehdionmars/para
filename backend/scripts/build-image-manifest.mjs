#!/usr/bin/env node
/**
 * Fills a bundle's manifest from the files that were dropped into it.
 *
 * The bundles for the products that still have no photograph (C9) ship with
 * a manifest listing the product, its slug and its EAN, and an empty
 * `files` array. Whoever supplies the pictures only has to drop them in the
 * folder with a recognisable name — this script is what turns them into the
 * manifest `attach-product-images.mjs` consumes, so nobody has to hand-edit
 * JSON and mistype a slug.
 *
 * A file is matched to a product when its name starts with either:
 *   - the product slug      la-roche-posay-lipikar-xerand-creme-mains-50-ml-1.jpg
 *   - or the product EAN    8429420163577.jpg, 8429420163577-2.png
 * The suffix orders the pictures: `-1` is the main image, `-2`/`-3` the
 * gallery. A file with no suffix counts as the main image.
 *
 * Nothing is uploaded and no product is touched: this only rewrites
 * manifest.json. Unmatched files and products still without a picture are
 * listed so the gap stays visible instead of silently shrinking.
 *
 * Usage:
 *   node backend/scripts/build-image-manifest.mjs backend/scripts/isdin-images
 *   node backend/scripts/build-image-manifest.mjs <dir> --check   # report only
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const dir = args.find((a) => !a.startsWith('--'))
const checkOnly = args.includes('--check')

/** Extensions Media accepts (see backend/src/collections/Media.ts). */
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)$/i

const digits = (value) => String(value || '').replace(/\D/g, '')

function main() {
  if (!dir) throw new Error('Usage: node build-image-manifest.mjs <bundle-dir> [--check]')
  const bundle = resolve(dir)
  const manifestPath = join(bundle, 'manifest.json')
  const rows = JSON.parse(readFileSync(manifestPath, 'utf8'))

  const files = readdirSync(bundle)
    .filter((f) => IMAGE_EXT.test(f))
    .filter((f) => statSync(join(bundle, f)).size > 0)
    .sort()

  const used = new Set()
  let filled = 0

  for (const row of rows) {
    const keys = [row.slug, digits(row.ean)].filter(Boolean)
    // Longest key first: an EAN never prefixes a slug, but two slugs can
    // (…-urea-5-200-ml and …-urea-5-400-ml), so the match is anchored on the
    // separator that follows the key rather than on the key alone.
    const matched = files.filter((f) =>
      keys.some((key) => {
        const rest = f.startsWith(key) ? f.slice(key.length) : null
        return rest !== null && /^(-\d+)?\.[a-z0-9]+$/i.test(rest)
      }),
    )
    if (matched.length === 0) continue
    matched.forEach((f) => used.add(f))
    // Three at most: attach-product-images.mjs only ever reads the first
    // three (main image + two gallery shots).
    const next = matched.slice(0, 3)
    if (JSON.stringify(next) !== JSON.stringify(row.files || [])) filled++
    row.files = next
  }

  const unmatched = files.filter((f) => !used.has(f))
  const stillEmpty = rows.filter((r) => !r.files || r.files.length === 0)

  if (!checkOnly) writeFileSync(manifestPath, `${JSON.stringify(rows, null, 2)}\n`)

  console.log(`${checkOnly ? 'CONTRÔLE — ' : ''}${bundle}`)
  console.log(`Produits du manifeste      : ${rows.length}`)
  console.log(`Produits avec image(s)     : ${rows.length - stillEmpty.length}${filled ? ` (${filled} mis à jour)` : ''}`)
  console.log(`Produits encore sans image : ${stillEmpty.length}`)
  console.log(`Fichiers non rattachés     : ${unmatched.length}`)
  for (const f of unmatched) console.log(`  ? ${f} — nom non reconnu (préfixe slug ou EAN attendu)`)
  for (const r of stillEmpty) console.log(`  - ${r.slug}${r.ean ? ` (EAN ${r.ean})` : ''}`)

  // A file nobody could place is the failure mode worth stopping on: it
  // means a picture was supplied and would be silently left out.
  process.exit(unmatched.length > 0 ? 1 : 0)
}

try {
  main()
} catch (err) {
  console.error('Échec :', err instanceof Error ? err.message : err)
  process.exit(1)
}
