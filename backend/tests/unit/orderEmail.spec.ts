import { afterEach, describe, expect, it } from 'vitest'

import { renderEmailHtml, renderEmailText } from '@/lib/notifications/emailTemplates'
import { buildOrderContext, buildOrderEmail } from '@/lib/notifications/orderEmail'
import type { NotificationContext, OrderNotificationEvent } from '@/lib/notifications/types'

const ctx: NotificationContext = {
  customerEmail: 'amina@paradhiver.test',
  customerName: 'Amina',
  discount: 50,
  event: 'ORDER_CREATED',
  itemCount: 3,
  lines: [
    { name: 'Crème mains réparatrice', price: 89, quantity: 2, variant: '75 ml' },
    { name: 'Sérum visage', price: 361.5, quantity: 1 },
  ],
  orderId: 42,
  orderNumber: 'PDH-261223-00T6',
  shipping: 0,
  status: 'pending',
  subtotal: 539.5,
  total: 489.5,
}

const html = () => renderEmailHtml(ctx)!

describe('Email de commande — mise en page', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
  })

  it('affiche le logo en haut, en absolu et avec un texte de remplacement', () => {
    const out = html()
    const logo = out.indexOf('<img')
    expect(logo).toBeGreaterThan(-1)
    expect(logo).toBeLessThan(out.indexOf('Votre commande'))
    expect(out).toMatch(/<img src="https:\/\/[^"]+logo[^"]*\.png"/)
    expect(out).toContain('alt="Para d&rsquo;Hiver"')
  })

  it('met le numéro de commande en évidence', () => {
    const out = html()
    expect(out).toContain('Num&eacute;ro de commande')
    expect(out).toMatch(/class="num"[^>]*font-size:22px[^>]*>PDH-261223-00T6</)
  })

  it('récapitule chaque article : nom, variante, quantité × prix, total de ligne', () => {
    const out = html()
    expect(out).toContain('Crème mains réparatrice')
    expect(out).toContain('75 ml')
    expect(out).toContain('2 &times; 89 MAD')
    expect(out).toContain('178 MAD')
    expect(out).toContain('Sérum visage')
    expect(out).toContain('361,5 MAD')
  })

  it('ne tronque jamais un prix décimal', () => {
    const out = renderEmailHtml({ ...ctx, lines: [{ name: 'Baume', price: 12.5, quantity: 3 }], subtotal: 37.5, total: 37.5 })!
    expect(out).toContain('12,5 MAD')
    expect(out).toContain('37,5 MAD')
    expect(out).not.toContain('13 MAD')
  })

  it('détaille sous-total, remise et livraison offerte, puis met le total en avant', () => {
    const out = html()
    expect(out).toContain('>Sous-total<')
    expect(out).toContain('539,5 MAD')
    expect(out).toContain('>Remise<')
    expect(out).toContain('−50 MAD')
    expect(out).toContain('Offerte')
    const total = out.indexOf('>Total<')
    expect(total).toBeGreaterThan(out.indexOf('Offerte'))
    expect(out).toMatch(/class="total"[^>]*font-size:28px[^>]*>489,5 MAD</)
  })

  it('n’affiche ni remise nulle ni lignes de détail vides', () => {
    const out = renderEmailHtml({ ...ctx, discount: 0, shipping: undefined, subtotal: undefined })!
    expect(out).not.toContain('>Remise<')
    expect(out).not.toContain('>Livraison<')
    expect(out).not.toContain('>Sous-total<')
    expect(out).toContain('489,5 MAD')
  })

  it('sans lignes d’articles : pas de récapitulatif, mais le total et le nombre d’articles', () => {
    const out = renderEmailHtml({ ...ctx, discount: undefined, lines: undefined, shipping: undefined, subtotal: undefined })!
    expect(out).not.toContain('R&eacute;capitulatif')
    expect(out).toContain('3 articles')
    expect(out).toContain('489,5 MAD')
  })

  it('un remboursement annonce « Montant remboursé »', () => {
    const out = renderEmailHtml({ ...ctx, event: 'ORDER_REFUNDED' })!
    expect(out).toContain('Montant remboursé')
  })

  it('propose « Suivre ma commande » avec un bouton plein écran sur mobile', () => {
    const out = html()
    expect(out).toContain('Suivre ma commande')
    expect(out).toContain('/suivi-commande')
    // Bouton en table (Outlook ignore le padding d'un <a>) et pleine largeur plafonnée.
    expect(out).toMatch(/<table[^>]*max-width:340px[\s\S]*?bgcolor="#00718A"[\s\S]*?Suivre ma commande/)
  })

  it('reste lisible sans la feuille de style : conteneur fluide plafonné à 600 px', () => {
    const out = html()
    expect(out).toContain('name="viewport"')
    expect(out).toMatch(/<table[^>]*width="100%"[^>]*max-width:600px/)
    expect(out).toContain('@media only screen and (max-width: 480px)')
    // Aucune largeur fixe supérieure à un écran de téléphone.
    expect(out).not.toMatch(/width="(6\d\d|[7-9]\d\d)"/)
  })

  it('utilise les couleurs de la marque : crème, brun, turquoise', () => {
    const out = html()
    expect(out).toContain('#F7EEE5')
    expect(out).toContain('#5A3B28')
    expect(out).toContain('#0A8A9F')
    expect(out).not.toContain('#5E4074')
  })

  it('échappe les noms d’article et de variante', () => {
    const out = renderEmailHtml({
      ...ctx,
      lines: [{ name: '<img src=x onerror=alert(1)>', price: 10, quantity: 1, variant: '"><script>' }],
    })!
    expect(out).not.toContain('<img src=x')
    expect(out).not.toContain('<script>')
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it('salue par le prénom, ou simplement « Bonjour, » quand le client est anonyme', () => {
    expect(html()).toContain('Bonjour Amina,')
    expect(renderEmailHtml({ ...ctx, customerName: 'client' })).toContain('>Bonjour,<')
  })

  it('met en tête de l’aperçu de la boîte de réception le numéro et le total', () => {
    expect(html()).toMatch(/display:none[^>]*>Commande PDH-261223-00T6 reçue · 489,5 MAD/)
  })
})

describe('Email de commande — version texte', () => {
  it('porte les mêmes informations que le HTML', () => {
    const text = renderEmailText(ctx)!
    expect(text).toContain('Bonjour Amina,')
    expect(text).toContain('PDH-261223-00T6')
    expect(text).toContain('- Crème mains réparatrice (75 ml) — 2 × 89 MAD = 178 MAD')
    expect(text).toContain('Remise : −50 MAD')
    expect(text).toContain('Livraison : Offerte')
    expect(text).toContain('Total : 489,5 MAD')
    expect(text).toContain('Suivre ma commande : https://')
  })

  it('n’a pas de lien de suivi pour une commande livrée', () => {
    expect(renderEmailText({ ...ctx, event: 'ORDER_DELIVERED' })).not.toContain('Suivre ma commande')
  })
})

describe('Email de commande — moyens de contact', () => {
  const events: OrderNotificationEvent[] = [
    'ORDER_CREATED',
    'ORDER_CONFIRMED',
    'ORDER_PREPARING',
    'ORDER_SHIPPED',
    'ORDER_DELIVERED',
    'ORDER_CANCELLED',
    'ORDER_RETURNED',
    'ORDER_REFUNDED',
  ]

  // L'expéditeur est contact@paradhiver.ma : rien ne garantit qu'une réponse y
  // soit lue. Le téléphone est le seul moyen de contact que le site annonce.
  it('n’invite jamais à répondre à l’email, et donne le téléphone', () => {
    let checked = 0
    for (const event of events) {
      const withEvent = { ...ctx, event }
      const out = renderEmailHtml(withEvent)
      const text = renderEmailText(withEvent)
      if (!out || !text) continue
      checked += 1
      expect(out, `${event} (HTML)`).not.toMatch(/pondez|pondant/i)
      expect(text, `${event} (texte)`).not.toMatch(/pondez|pondant/i)
      expect(out, `${event} (HTML)`).toContain('06&nbsp;19&nbsp;96&nbsp;90&nbsp;07')
      expect(text, `${event} (texte)`).toContain('06 19 96 90 07')
    }
    expect(checked).toBeGreaterThanOrEqual(6)
  })

  it('l’annulation renvoie vers le téléphone si le client n’en est pas à l’origine', () => {
    const cancelled = { ...ctx, event: 'ORDER_CANCELLED' as const }
    expect(renderEmailText(cancelled)).toContain('à l\'origine de cette annulation, appelez-nous au 06 19 96 90 07')
    expect(renderEmailHtml(cancelled)).toContain('de cette annulation, appelez-nous au 06 19 96 90 07')
  })
})

describe('buildOrderContext', () => {
  it('reprend les lignes, la variante et le détail des montants de la commande', () => {
    const built = buildOrderContext(
      {
        customerEmail: 'AMINA@paradhiver.test',
        customerName: 'Amina',
        discount: 20,
        id: 7,
        items: [
          { name: 'Crème', price: 100, quantity: 2, variantLabel: '50 ml' },
          { name: null, price: 5, quantity: 1 },
        ],
        orderNumber: 'PDH-1',
        shipping: 30,
        status: 'confirmed',
        subtotal: 200,
        total: 210,
      },
      'ORDER_CONFIRMED',
    )
    expect(built.lines).toEqual([{ name: 'Crème', price: 100, quantity: 2, variant: '50 ml' }])
    expect(built.itemCount).toBe(3)
    expect(built).toMatchObject({ customerEmail: 'amina@paradhiver.test', discount: 20, shipping: 30, subtotal: 200, total: 210 })
  })

  it('laisse inconnus les montants absents au lieu de les inventer à zéro', () => {
    const built = buildOrderContext({ id: 1, total: 50 }, 'ORDER_CREATED')
    expect(built.subtotal).toBeUndefined()
    expect(built.shipping).toBeUndefined()
    expect(built.discount).toBeUndefined()
  })
})

describe('buildOrderEmail', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
  })

  it('envoie le HTML, le texte et le sujet de l’événement', () => {
    delete process.env.RESEND_ORDER_TEMPLATE
    const email = buildOrderEmail(ctx)
    expect(email.to).toBe('amina@paradhiver.test')
    expect(email.subject).toBe('Nous avons bien reçu votre commande PDH-261223-00T6')
    expect(email.html).toContain('Récapitulatif'.replace('é', '&eacute;'))
    expect(email.text).toContain('Total : 489,5 MAD')
    expect(email.resendTemplate).toBeUndefined()
  })

  it('l’adresse peut être forcée (relance)', () => {
    expect(buildOrderEmail(ctx, 'autre@paradhiver.test').to).toBe('autre@paradhiver.test')
  })

  it('avec RESEND_ORDER_TEMPLATE, le modèle Resend reste utilisable', () => {
    process.env.RESEND_ORDER_TEMPLATE = 'commande-mise-a-jour'
    const email = buildOrderEmail(ctx)
    expect(email.resendTemplate?.id).toBe('commande-mise-a-jour')
    expect(email.resendTemplate?.variables.ORDER_NUMBER).toBe('PDH-261223-00T6')
  })
})
