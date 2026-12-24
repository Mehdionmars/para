/**
 * The words behind the footer's pages, kept apart from the script that writes
 * them so a test can read them without a database.
 *
 * ## Where every sentence comes from
 *
 * Nothing here is invented. Each statement is one the storefront already makes
 * somewhere else, or a fact the code holds, and it is worded the way that
 * source words it:
 *
 *   - authentic products, circuit pharmaceutique officiel — the trust strip and
 *     every product page;
 *   - pharmacists who select the range, advise, answer by phone, WhatsApp or at
 *     the counter, are joignables 7j/7, and whose advice is free — the home
 *     page, the "Au comptoir" block, the announcement bar and the order emails;
 *   - the institute's services — the sentence that opens /services;
 *   - delivery across Morocco, 24h in Casablanca and 48h elsewhere — the
 *     product page;
 *   - cash on delivery and bank transfer — the `payment-settings` global that
 *     checkout reads;
 *   - how tracking and booking work — the tracking and reservation screens.
 *
 * ## What is deliberately absent
 *
 * No return policy. The "retour gratuit sous 7 jours" line on product pages is
 * marked unconfirmed in the code that prints it, and a parapharmacie's returns
 * are a regulatory question: /retours stays "en cours de publication" until the
 * pharmacy writes it. No hours, no pharmacist's name or photo, no card payment
 * (checkout offers none), no tariff (read live on /livraison, so a copy here
 * would drift), no health advice.
 *
 * Prose is stored as Lexical, the format the Payload editor reads, so the
 * pharmacy edits all of it from the admin afterwards.
 */

type Text = { type: 'text'; text: string; format: number; detail: 0; mode: 'normal'; style: ''; version: 1 }
type Link = {
  type: 'link'
  children: Text[]
  direction: 'ltr'
  fields: { linkType: 'custom'; newTab: false; url: string }
  format: ''
  indent: 0
  version: 3
}
type Inline = string | Link
type Paragraph = {
  type: 'paragraph'
  children: (Text | Link)[]
  direction: 'ltr'
  format: ''
  indent: 0
  textFormat: 0
  version: 1
}
export type LexicalDoc = {
  root: { type: 'root'; children: Paragraph[]; direction: 'ltr'; format: ''; indent: 0; version: 1 }
}

/**
 * French sets a no-break space before ":", ";", "?" and "!". Written as plain
 * spaces in the copy below and fixed here, so none of it has to be typed as
 * \u00a0 and nothing can be forgotten: the mark never starts a line.
 */
export const fr = (value: string): string => value.replace(/ ([:;?!])/g, '\u00a0$1')

const text = (value: string): Text => ({
  type: 'text',
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: fr(value),
  version: 1,
})

/** A link inside a sentence. Internal paths are rendered through next/link. */
export const link = (label: string, url: string): Link => ({
  type: 'link',
  children: [text(label)],
  direction: 'ltr',
  fields: { linkType: 'custom', newTab: false, url },
  format: '',
  indent: 0,
  version: 3,
})

const paragraph = (...parts: Inline[]): Paragraph => ({
  type: 'paragraph',
  children: parts.map((part) => (typeof part === 'string' ? text(part) : part)),
  direction: 'ltr',
  format: '',
  indent: 0,
  textFormat: 0,
  version: 1,
})

const doc = (...paragraphs: Paragraph[]): LexicalDoc => ({
  root: { type: 'root', children: paragraphs, direction: 'ltr', format: '', indent: 0, version: 1 },
})

// ---------------------------------------------------------------------------
// /a-propos — the `pages` collection
// ---------------------------------------------------------------------------

export type PageSeed = {
  slug: 'a-propos'
  title: string
  intro: string
  seo: { metaDescription: string }
  sections: { title: string; body: LexicalDoc }[]
}

export const A_PROPOS: PageSeed = {
  slug: 'a-propos',
  title: "À propos de Para d'Hiver",
  intro: fr(
    "Para d'Hiver est une parapharmacie de Casablanca, installée à Aïn Sebaâ. Les soins dermocosmétiques qu'elle propose se commandent aussi en ligne, avec livraison partout au Maroc.",
  ),
  seo: {
    metaDescription:
      "Para d'Hiver, parapharmacie à Casablanca : produits authentiques, conseils de pharmaciens et livraison partout au Maroc.",
  },
  sections: [
    {
      // The footer's "Notre pharmacie" lands here.
      title: 'Notre pharmacie',
      body: doc(
        paragraph(
          "Para d'Hiver est une parapharmacie qui a son comptoir à Aïn Sebaâ, à Casablanca. Le site en est le prolongement : on y commande des soins dermocosmétiques, livrés partout au Maroc.",
        ),
        paragraph(
          'Les produits proviennent du circuit pharmaceutique officiel. Pour faire votre choix, parcourez les ',
          link('soins par préoccupation', '/preoccupations'),
          ' ou les ',
          link('marques', '/marques'),
          ' référencées.',
        ),
        paragraph(
          "À Aïn Sebaâ, Para d'Hiver propose aussi des soins en institut : coiffure, soins du visage, ongles, regard, maquillage et épilation, par ses coiffeuses et esthéticiennes. Ils se réservent en ligne depuis la page ",
          link('Services', '/services'),
          '.',
        ),
      ),
    },
    {
      // The footer's "Nos pharmaciens" lands here: /a-propos#nos-pharmaciens.
      // The anchor is the section title, slugified — rename the title and the
      // footer link silently stops scrolling. footerPages.spec.ts pins it.
      title: 'Nos pharmaciens',
      body: doc(
        paragraph(
          "Ce sont les pharmaciens de Para d'Hiver qui sélectionnent les soins du catalogue et qui conseillent les clients.",
        ),
        paragraph(
          'Ils répondent au téléphone, sur WhatsApp ou au comptoir, et sont joignables 7j/7. Leur conseil est gratuit.',
        ),
        paragraph(
          'Un doute sur une association de soins, une grossesse en cours ou un traitement dermatologique ? Posez-leur la question avant de commander : ',
          link('voici comment les joindre', '/conseils'),
          '.',
        ),
      ),
    },
    {
      title: 'Nous trouver',
      body: doc(
        paragraph(
          'Le comptoir se trouve à Aïn Sebaâ, à Casablanca. Adresse, téléphone, WhatsApp et itinéraire sont sur la page ',
          link('Contact', '/contact'),
          '.',
        ),
      ),
    },
  ],
}

// ---------------------------------------------------------------------------
// /faq — the `faqs` collection
// ---------------------------------------------------------------------------

export type FaqSeed = {
  question: string
  answer: LexicalDoc
  category: 'commande' | 'livraison' | 'paiement' | 'retours' | 'produits'
  order: number
}

const faq = (category: FaqSeed['category'], order: number, question: string, answer: LexicalDoc): FaqSeed => ({
  answer,
  category,
  order,
  question: fr(question),
})

export const FAQS: FaqSeed[] = [
  faq(
    'commande',
    1,
    'Comment passer commande ?',
    doc(
      paragraph(
        'Ajoutez vos produits au panier, renseignez votre adresse de livraison, choisissez votre mode de paiement puis validez. Un email de confirmation vous est envoyé, avec votre numéro de commande.',
      ),
    ),
  ),
  faq(
    'commande',
    2,
    'Comment suivre ma commande ?',
    doc(
      paragraph(
        'Ouvrez la page ',
        link('Suivi de commande', '/suivi-commande'),
        " et saisissez votre numéro de commande, indiqué dans l'email de confirmation, ainsi que l'email utilisé lors de l'achat.",
      ),
    ),
  ),
  faq(
    'commande',
    3,
    'Comment réserver un soin en institut ?',
    doc(
      paragraph(
        'Choisissez un soin sur la page ',
        link('Services', '/services'),
        ', puis un jour et un créneau, et envoyez votre demande. Nous vous appelons pour confirmer le rendez-vous ; le créneau vous est réservé en attendant.',
      ),
    ),
  ),
  faq(
    'commande',
    4,
    'Comment envoyer mon ordonnance ?',
    doc(
      paragraph(
        'Photographiez-la et envoyez-la sur WhatsApp. Toutes les étapes sont sur la page ',
        link('Envoyer une ordonnance', '/scanner-ordonnance'),
        '.',
      ),
    ),
  ),
  faq(
    'livraison',
    1,
    'Où livrez-vous, et en combien de temps ?',
    doc(paragraph('Nous livrons partout au Maroc : en 24h à Casablanca et en 48h dans le reste du pays.')),
  ),
  faq(
    'livraison',
    2,
    'Combien coûte la livraison ?',
    doc(
      paragraph(
        'Les frais dépendent de votre ville et de vos achats. Les tarifs en vigueur, et le montant à partir duquel la livraison est offerte, sont affichés sur la page ',
        link('Livraison', '/livraison'),
        '.',
      ),
    ),
  ),
  faq(
    'paiement',
    1,
    'Quels modes de paiement acceptez-vous ?',
    doc(
      paragraph(
        "Vous pouvez payer à la livraison, en espèces, à la réception de votre commande, ou par virement bancaire, à effectuer avant l'expédition. Les modes disponibles s'affichent à l'étape de paiement ; si vous choisissez le virement, les coordonnées bancaires vous sont données à la fin de la commande.",
      ),
    ),
  ),
  faq(
    'produits',
    1,
    'Les produits sont-ils authentiques ?',
    doc(paragraph('Oui. Les produits proviennent du circuit pharmaceutique officiel.')),
  ),
  faq(
    'produits',
    2,
    'Puis-je demander conseil à un pharmacien avant de commander ?',
    doc(
      paragraph(
        'Oui, et le conseil est gratuit. Les pharmaciens répondent au téléphone, sur WhatsApp ou au comptoir, et sont joignables 7j/7. Pour savoir comment les joindre, voyez la page ',
        link('Conseils pharmaceutiques', '/conseils'),
        '.',
      ),
    ),
  ),
]

// ---------------------------------------------------------------------------
// The footer links that still led to the wrong place
// ---------------------------------------------------------------------------

export type FooterTarget = { column: string; label: string; from: string; to: string }

export const FOOTER_TARGETS: FooterTarget[] = [
  { column: 'À propos', label: 'Nos pharmaciens', from: '/a-propos', to: '/a-propos#nos-pharmaciens' },
  { column: 'Conseils', label: 'Conseils pharmaceutiques', from: '/services', to: '/conseils' },
  { column: 'Conseils', label: 'Préoccupations', from: '/services', to: '/preoccupations' },
  { column: 'Services', label: 'Scanner ordonnance', from: '/services', to: '/scanner-ordonnance' },
]
