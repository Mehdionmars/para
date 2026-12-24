import { describe, expect, it } from 'vitest'

import { FAQ_CATEGORIES } from '@/collections/Faqs'
import { PAGE_SLUGS } from '@/collections/Pages'
import { A_PROPOS, FAQS, FOOTER_TARGETS, fr, type LexicalDoc } from '@/scripts/footerPagesContent'

type Node = { type?: string; text?: string; children?: Node[]; fields?: { url?: string } }

/** Every text node of a Lexical document, in order. */
function textOf(doc: LexicalDoc): string {
  const out: string[] = []
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.type === 'text' && node.text) out.push(node.text)
      if (node.children) walk(node.children)
    }
  }
  walk(doc.root.children as Node[])
  return out.join('')
}

/** Every link target of a Lexical document. */
function linksOf(doc: LexicalDoc): string[] {
  const out: string[] = []
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.type === 'link' && node.fields?.url) out.push(node.fields.url)
      if (node.children) walk(node.children)
    }
  }
  walk(doc.root.children as Node[])
  return out
}

/** The anchor the storefront gives a section (frontend/components/institutional/InstitutionalDocument.tsx). */
const anchorOf = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

const ALL_DOCS: { name: string; doc: LexicalDoc }[] = [
  ...A_PROPOS.sections.map((s) => ({ doc: s.body, name: `a-propos / ${s.title}` })),
  ...FAQS.map((f) => ({ doc: f.answer, name: `faq / ${f.question}` })),
]

const ALL_TEXT = [
  A_PROPOS.intro,
  A_PROPOS.seo.metaDescription,
  ...A_PROPOS.sections.map((s) => s.title),
  ...FAQS.map((f) => f.question),
  ...ALL_DOCS.map((d) => textOf(d.doc)),
].join('\n')

describe('fr', () => {
  it('keeps ":", ";", "?" and "!" off the start of a line', () => {
    expect(fr('Comment faire ? Voilà : tout ; vraiment !')).toBe('Comment faire\u00a0? Voilà\u00a0: tout\u00a0; vraiment\u00a0!')
  })
})

describe('the /a-propos page', () => {
  it('is a slug the CMS accepts', () => {
    expect(PAGE_SLUGS.map((s) => s.value)).toContain(A_PROPOS.slug)
  })

  it('has a section behind every footer anchor, so "Nos pharmaciens" really scrolls', () => {
    const anchors = A_PROPOS.sections.map((s) => anchorOf(s.title))
    for (const target of FOOTER_TARGETS.filter((t) => t.to.startsWith('/a-propos#'))) {
      expect(anchors).toContain(target.to.split('#')[1])
    }
  })

  it('gives each section a distinct anchor', () => {
    const anchors = A_PROPOS.sections.map((s) => anchorOf(s.title))
    expect(new Set(anchors).size).toBe(anchors.length)
  })
})

describe('the FAQ', () => {
  it('only uses categories the collection defines', () => {
    const known = FAQ_CATEGORIES.map((c) => c.value) as string[]
    expect(FAQS.filter((f) => !known.includes(f.category))).toEqual([])
  })

  it('asks each question once, and orders each category without a tie', () => {
    const questions = FAQS.map((f) => f.question)
    expect(new Set(questions).size).toBe(questions.length)

    const keys = FAQS.map((f) => `${f.category}:${f.order}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('what the copy must never say', () => {
  it('states no return policy: the pharmacy has not confirmed one', () => {
    expect(ALL_TEXT).not.toMatch(/retour|rembours|échang/i)
    expect(FAQS.map((f) => f.category)).not.toContain('retours')
  })

  it('quotes no tariff, which /livraison reads live from the shipping rules', () => {
    expect(ALL_TEXT).not.toMatch(/\bMAD\b|\bdh\b|dirham/i)
  })

  it('offers no card payment: checkout takes cash on delivery and bank transfer', () => {
    expect(ALL_TEXT).not.toMatch(/\bcarte\b|\bCMI\b|\bvisa\b|mastercard/i)
  })

  it('gives no opening hours, which the pharmacy has not entered', () => {
    expect(ALL_TEXT).not.toMatch(/\bouvert|horaire|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche/i)
  })

  it('names no pharmacist', () => {
    expect(ALL_TEXT).not.toMatch(/\b(Dr|Docteur|Pr|Mme|Mlle)\b\.?\s+[A-ZÉ]/)
  })
})

describe('the links inside the copy', () => {
  // The storefront routes these point at. A typo here would be a 404 in the
  // middle of a sentence.
  const ROUTES = new Set([
    '/preoccupations',
    '/marques',
    '/services',
    '/conseils',
    '/contact',
    '/suivi-commande',
    '/scanner-ordonnance',
    '/livraison',
  ])

  it('are all internal routes that exist', () => {
    const links = ALL_DOCS.flatMap((d) => linksOf(d.doc))
    expect(links.length).toBeGreaterThan(0)
    expect(links.filter((url) => !ROUTES.has(url))).toEqual([])
  })
})

describe('the footer corrections', () => {
  it('each replace a distinct link', () => {
    const keys = FOOTER_TARGETS.map((t) => `${t.column}/${t.label}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('never point a link at the place it already is', () => {
    expect(FOOTER_TARGETS.filter((t) => t.from === t.to)).toEqual([])
  })

  it('send the three links that led to /services to pages of their own', () => {
    const fromServices = FOOTER_TARGETS.filter((t) => t.from === '/services').map((t) => t.to)
    expect(fromServices.sort()).toEqual(['/conseils', '/preoccupations', '/scanner-ordonnance'])
  })
})
