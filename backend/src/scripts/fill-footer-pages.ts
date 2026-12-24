/**
 * Fills the footer's pages, and points its last four links at them.
 *
 * What it writes, and why from here and not by hand:
 *
 *   pages   /a-propos      — "Notre pharmacie" and "Nos pharmaciens"
 *   faqs    /faq           — nine questions answered from facts the site holds
 *   footer  site-chrome    — "Nos pharmaciens" to its section, and the three
 *                            links that still led to /services: "Conseils
 *                            pharmaceutiques", "Préoccupations" and "Scanner
 *                            ordonnance", now that /conseils, /preoccupations
 *                            and /scanner-ordonnance exist
 *
 * The wording lives in footerPagesContent.ts, with the source of each sentence.
 *
 * ## It never overwrites anyone's work
 *
 *   - A page that already exists under that slug is left alone, whatever it
 *     holds. The pharmacy may have written it since.
 *   - The FAQ is filled only while it is empty or holds nothing but these
 *     nine questions. One question an editor wrote is enough for the script to
 *     stand aside: a curated list is theirs.
 *   - A footer link is rewritten only if it still has the exact href this
 *     script was written to replace. One an editor already changed is
 *     reported and kept.
 *
 * Re-running it is therefore harmless: the second run finds everything in
 * place and writes nothing.
 *
 * ## Why the Payload API for the footer, and not an UPDATE
 *
 * `site-chrome` has `versions.drafts`. A straight UPDATE would change the
 * published row and leave `_site_chrome_v` alone, so the next save from the
 * dashboard would put the old links back from the latest version. See
 * fix-footer-links.ts, which this follows. If the global holds unpublished
 * changes, the footer step refuses to run: publishing it would publish them
 * too.
 *
 * Usage:
 *   npm run fill:footer-pages -- --dry-run          # report only, no writes
 *   npm run fill:footer-pages                       # all three steps
 *   npm run fill:footer-pages -- --only=footer      # or pages, or faqs
 *
 * The footer step goes last on purpose: run it once the three new routes are
 * deployed, or the links lead to a 404.
 */
import 'dotenv/config'

import { getPayload } from 'payload'

import config from '../payload.config'
import { A_PROPOS, FAQS, FOOTER_TARGETS } from './footerPagesContent'

type FooterLink = { label?: string | null; href?: string | null; visible?: boolean | null; id?: string | null }
type FooterColumn = { title?: string | null; visible?: boolean | null; links?: FooterLink[] | null; id?: string | null }

const STEPS = ['pages', 'faqs', 'footer'] as const
type Step = (typeof STEPS)[number]

function parseOnly(): Step[] {
  const arg = process.argv.find((a) => a.startsWith('--only='))
  if (!arg) return [...STEPS]
  const wanted = arg.slice('--only='.length).split(',')
  const unknown = wanted.filter((w) => !(STEPS as readonly string[]).includes(w))
  if (unknown.length > 0) {
    console.error(`--only: étape inconnue « ${unknown.join(', ')} » (attendu : ${STEPS.join(', ')}).`)
    process.exit(1)
  }
  return wanted as Step[]
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const steps = parseOnly()
  const payload = await getPayload({ config })

  if (dryRun) console.log('--dry-run : rien ne sera écrit.\n')

  if (steps.includes('pages')) {
    console.log('== Page /a-propos')
    const found = await payload.find({
      collection: 'pages',
      depth: 0,
      limit: 1,
      pagination: false,
      where: { slug: { equals: A_PROPOS.slug } },
    })
    const existing = found.docs[0] as unknown as { status?: string; sections?: unknown[] | null } | undefined

    if (existing) {
      console.log(
        `  — déjà présente (statut « ${existing.status} », ${existing.sections?.length ?? 0} section(s)) : laissée telle quelle.`,
      )
    } else if (dryRun) {
      console.log(`  ✓ serait créée et publiée : « ${A_PROPOS.title} », ${A_PROPOS.sections.length} sections.`)
    } else {
      await payload.create({
        collection: 'pages',
        data: {
          intro: A_PROPOS.intro,
          sections: A_PROPOS.sections,
          seo: A_PROPOS.seo,
          slug: A_PROPOS.slug,
          status: 'published',
          title: A_PROPOS.title,
        } as never,
        depth: 0,
      })
      console.log(`  ✓ créée et publiée : « ${A_PROPOS.title} », ${A_PROPOS.sections.length} sections.`)
    }
  }

  if (steps.includes('faqs')) {
    console.log('\n== FAQ')
    const found = await payload.find({ collection: 'faqs', depth: 0, limit: 500, pagination: false })
    const questions = found.docs.map((d) => String((d as unknown as { question?: string }).question ?? ''))
    const ours = new Set(FAQS.map((f) => f.question))
    const foreign = questions.filter((q) => !ours.has(q))

    if (foreign.length > 0) {
      console.log(`  — ${foreign.length} question(s) rédigée(s) par l'équipe : la FAQ est la leur, rien n'est ajouté.`)
    } else {
      const present = new Set(questions)
      const missing = FAQS.filter((f) => !present.has(f.question))
      console.log(`  ${FAQS.length - missing.length} déjà en place, ${missing.length} à créer.`)

      for (const item of missing) {
        if (dryRun) {
          console.log(`  ✓ serait créée : [${item.category}] ${item.question}`)
          continue
        }
        await payload.create({
          collection: 'faqs',
          data: { ...item, published: true } as never,
          depth: 0,
        })
        console.log(`  ✓ créée : [${item.category}] ${item.question}`)
      }
    }
  }

  if (steps.includes('footer')) {
    console.log('\n== Footer')
    // draft: true reads the latest version, which is what the dashboard edits
    // and so what a later save would write back.
    const before = (await payload.findGlobal({ slug: 'site-chrome', depth: 0, draft: true })) as {
      _status?: string | null
      footerColumns?: FooterColumn[] | null
    }

    if (before._status === 'draft') {
      console.error(
        '  ✗ site-chrome contient des modifications non publiées : les publier ici publierait aussi celles-là.\n' +
          '    Publiez-les (ou annulez-les) depuis le dashboard, puis relancez.',
      )
      process.exit(1)
    }

    const columns = before.footerColumns ?? []
    if (columns.length === 0) {
      console.error('  ✗ aucune colonne de footer trouvée : rien n’est écrit.')
      process.exit(1)
    }

    const applied: string[] = []
    const kept: string[] = []

    const next = columns.map((col) => ({
      ...col,
      links: (col.links ?? []).map((link) => {
        const target = FOOTER_TARGETS.find((t) => t.column === col.title && t.label === link.label)
        if (!target) return link

        if (link.href === target.to) {
          kept.push(`${col.title} / ${link.label} : déjà « ${target.to} ».`)
          return link
        }
        if (link.href !== target.from) {
          kept.push(`${col.title} / ${link.label} : attendu « ${target.from} », trouvé « ${link.href} » — laissé tel quel.`)
          return link
        }

        applied.push(`${col.title} / ${link.label} : ${target.from} -> ${target.to}`)
        return { ...link, href: target.to }
      }),
    }))

    for (const line of applied) console.log(`  ✓ ${line}`)
    for (const line of kept) console.log(`  — ${line}`)
    console.log(`  ${applied.length} lien(s) à corriger sur ${FOOTER_TARGETS.length}.`)

    if (applied.length > 0 && !dryRun) {
      // The global is published; `_status` keeps it that way instead of
      // parking the change in a draft the storefront would never read.
      await payload.updateGlobal({
        slug: 'site-chrome',
        data: { _status: 'published', footerColumns: next } as never,
        depth: 0,
      })
      console.log('  Écrit et publié.')
    }
  }

  console.log(dryRun ? '\n--dry-run : aucune écriture.' : '\nTerminé.')
  process.exit(0)
}

main().catch((err) => {
  console.error('Échec :', err)
  process.exit(1)
})
