// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { retryNotificationDelivery } from '@/lib/notifications/retry'
import { notifyOrderEvent } from '@/lib/notifications/service'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

type ResendBody = { html?: string; subject: string; template?: unknown; text?: string; to: string[] }

let payload: Payload
let orderId: number
const EMAIL = 'mise-en-page@paradhiver.test'
const realFetch = globalThis.fetch
const resend: ResendBody[] = []

const orderDoc = () => payload.findByID({ collection: 'orders', id: orderId, overrideAccess: true })
const emailRow = async (type: string) =>
  Number(
    (
      await payload.db.pool.query(
        `SELECT id FROM notifications WHERE order_id = $1 AND channel = 'email' AND type = $2::"enum_notifications_type"`,
        [orderId, type],
      )
    ).rows[0].id,
  )

describe('Email de commande — mise en page sur tous les chemins d’envoi', () => {
  beforeAll(async () => {
    process.env.RESEND_API_KEY = 're_test_key'
    process.env.EMAIL_FROM = "Para d'Hiver <commandes@paradhiver.test>"
    delete process.env.RESEND_ORDER_TEMPLATE

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).startsWith('https://api.resend.com')) {
        resend.push(JSON.parse(String(init?.body)) as ResendBody)
        return new Response(JSON.stringify({ id: 'msg_1' }), { headers: { 'Content-Type': 'application/json' }, status: 200 })
      }
      return realFetch(input, init)
    })

    payload = await getPayload({ config: await config })

    const products = await payload.find({
      collection: 'products',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      sort: 'id',
      where: { isPublished: { equals: true } },
    })
    const productId = (products.docs[0] as { id: number }).id

    const order = await payload.create({
      collection: 'orders',
      data: {
        customerEmail: EMAIL,
        customerName: 'Amina Test',
        items: [
          { name: 'Crème mains réparatrice', price: 89, product: productId, quantity: 2, variantLabel: '75 ml' },
          { name: 'Sérum visage', price: 120, product: productId, quantity: 1 },
        ],
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'pending',
        shipping: 0,
        status: 'pending',
        subtotal: 298,
        total: 298,
      },
      overrideAccess: true,
    })
    orderId = order.id
  })

  beforeEach(async () => {
    resend.length = 0
    await payload.db.pool.query('DELETE FROM notifications WHERE order_id = $1', [orderId])
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    await payload.db.pool.query('DELETE FROM notifications WHERE order_id = $1', [orderId])
    await payload.delete({ collection: 'orders', id: orderId, overrideAccess: true }).catch(() => {})
  })

  it('la confirmation du checkout, différée puis envoyée par le drain, a la mise en page et le récapitulatif', async () => {
    await notifyOrderEvent({ channels: ['email'], defer: true, event: 'ORDER_CREATED', order: await orderDoc(), payload })
    expect(resend).toHaveLength(0)

    const result = await retryNotificationDelivery({ id: await emailRow('ORDER_CREATED'), payload })

    expect(result.ok).toBe(true)
    expect(resend).toHaveLength(1)
    const [mail] = resend
    expect(mail.to).toEqual([EMAIL])
    expect(mail.subject).toBe(`Nous avons bien reçu votre commande ${(await orderDoc()).orderNumber}`)
    expect(mail.html).toContain('<!doctype html>')
    expect(mail.html).toContain('Crème mains réparatrice')
    expect(mail.html).toContain('75 ml')
    expect(mail.html).toContain('2 &times; 89 MAD')
    expect(mail.html).toContain('Sérum visage')
    expect(mail.html).toContain('Suivre ma commande')
    expect(mail.html).toContain('298 MAD')
    expect(mail.text).toContain('Total : 298 MAD')
    expect(mail.template).toBeUndefined()
  })

  it('l’envoi immédiat d’un changement de statut et celui du drain produisent le même courriel', async () => {
    await notifyOrderEvent({ channels: ['email'], event: 'ORDER_PREPARING', order: await orderDoc(), payload })
    expect(resend).toHaveLength(1)
    const inline = resend[0]

    await payload.db.pool.query('DELETE FROM notifications WHERE order_id = $1', [orderId])
    await notifyOrderEvent({ channels: ['email'], defer: true, event: 'ORDER_PREPARING', order: await orderDoc(), payload })
    await retryNotificationDelivery({ id: await emailRow('ORDER_PREPARING'), payload })

    expect(resend).toHaveLength(2)
    expect(resend[1]).toEqual(inline)
  })

  it('une ligne sans commande liée garde son texte enregistré, sans mise en page', async () => {
    const res = await payload.db.pool.query(
      `INSERT INTO notifications (type, channel, status, title, message, customer_email, attempts, dedupe_key, updated_at, created_at)
       VALUES ('ORDER_CREATED', 'email', 'failed', 'Titre', 'Corps enregistré', $1, 0, 'order-email-legacy', now(), now())
       RETURNING id`,
      [EMAIL],
    )
    try {
      const result = await retryNotificationDelivery({ id: Number(res.rows[0].id), payload })

      expect(result.ok).toBe(true)
      expect(resend).toHaveLength(1)
      expect(resend[0].html).toBeUndefined()
      expect(resend[0].text).toBe('Corps enregistré')
      expect(resend[0].subject).toBe('Titre')
    } finally {
      await payload.db.pool.query(`DELETE FROM notifications WHERE dedupe_key = 'order-email-legacy'`)
    }
  })
})
