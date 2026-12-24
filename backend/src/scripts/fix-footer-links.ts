/**
 * Repoints the footer links that still resolve to /services.
 *
 * SiteChrome.ts:273-284 already records why this script has to exist: the
 * field's `defaultValue` names the right routes, but Payload never re-applies
 * a defaultValue to a global that has been saved once. The live rows in
 * `site_chrome_footer_columns_links` therefore kept the old placeholders long
 * after the institutional routes were built.
 *
 * Why the Payload API and not an UPDATE:
 *
 * `site-chrome` has `versions.drafts` enabled. Writing straight to the table
 * would change the published row and leave `_site_chrome_v` untouched, so the
 * next save from the dashboard would restore the placeholders from the latest
 * version. Going through the API keeps the global and its version history in
 * step.
 *
 * Only the six links below are touched, each identified by its column *and*
 * its label, and each only if it still holds the exact href we expect to
 * replace. A link an editor has already fixed by hand is reported and left
 * alone — this script never overwrites a decision it did not make.
 *
 * Usage:
 *   npm run fix:footer-links -- --dry-run   # report only, no writes
 *   npm run fix:footer-links                # apply
 */
import 'dotenv/config'

import { getPayload } from 'payload'

import config from '../payload.config'

type Target = { column: string; label: string; from: string; to: string }

const TARGETS: Target[] = [
  { column: 'À propos', label: 'Notre pharmacie', from: '/services', to: '/a-propos' },
  { column: 'À propos', label: 'Nos pharmaciens', from: '/services', to: '/a-propos' },
  { column: 'Conseils', label: 'Articles', from: '/services', to: '/blog' },
  { column: 'Conseils', label: 'Routines', from: '/services', to: '/rituels' },
  { column: 'Services', label: 'Livraison', from: '/services', to: '/livraison' },
  { column: 'Services', label: 'FAQ', from: '/services', to: '/faq' },
]

type Link = { label?: string | null; href?: string | null; visible?: boolean | null; id?: string | null }
type Column = { title?: string | null; visible?: boolean | null; links?: Link[] | null; id?: string | null }

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const payload = await getPayload({ config })

  // draft: true reads the latest version, which is what the dashboard edits
  // and therefore what a later save would write back.
  const before = (await payload.findGlobal({ slug: 'site-chrome', depth: 0, draft: true })) as {
    footerColumns?: Column[] | null
  }

  const columns = (before.footerColumns ?? []) as Column[]
  if (columns.length === 0) {
    console.error('Aucune colonne de footer trouvée — rien à faire, et rien n’est écrit.')
    process.exit(1)
  }

  const applied: string[] = []
  const skipped: string[] = []

  const next = columns.map((col) => ({
    ...col,
    links: (col.links ?? []).map((link) => {
      const target = TARGETS.find((t) => t.column === col.title && t.label === link.label)
      if (!target) return link

      if (link.href !== target.from) {
        skipped.push(
          `${col.title} / ${link.label} : attendu « ${target.from} », trouvé « ${link.href} » — laissé tel quel.`,
        )
        return link
      }

      applied.push(`${col.title} / ${link.label} : ${target.from} -> ${target.to}`)
      return { ...link, href: target.to }
    }),
  }))

  console.log(`\n${applied.length} lien(s) à corriger :`)
  for (const line of applied) console.log(`  ✓ ${line}`)
  if (skipped.length > 0) {
    console.log(`\n${skipped.length} lien(s) ignoré(s) :`)
    for (const line of skipped) console.log(`  — ${line}`)
  }

  const expected = TARGETS.length
  if (applied.length !== expected) {
    console.log(`\nAttention : ${applied.length} correction(s) sur ${expected} attendue(s).`)
  }

  if (dryRun) {
    console.log('\n--dry-run : aucune écriture.')
    process.exit(0)
  }

  if (applied.length === 0) {
    console.log('\nRien à écrire.')
    process.exit(0)
  }

  // The global is currently published; `_status` keeps it that way instead of
  // parking the fix in a draft the storefront would never read.
  await payload.updateGlobal({
    slug: 'site-chrome',
    data: { _status: 'published', footerColumns: next } as never,
    depth: 0,
  })

  console.log(`\n${applied.length} lien(s) écrit(s) et publié(s).`)
  process.exit(0)
}

main().catch((err) => {
  console.error('Échec :', err)
  process.exit(1)
})
