// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }))
vi.mock('web-push', () => ({ default: { sendNotification, setVapidDetails: vi.fn() } }))

import config from '@/payload.config'
import { POST as tick } from '@/app/api/jobs/tick/route'
import { FAILURE_GRACE_DAYS, FAILURE_LIMIT } from '@/lib/notifications/push'
import { isSubscribed, renewSubscription, upsertSubscription } from '@/lib/notifications/pushSubscriptions'
import { retryNotificationDelivery } from '@/lib/notifications/retry'
import { notifyOrderEvent } from '@/lib/notifications/service'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

let payload: Payload
let orderId: number
const EMAIL = 'push-client@paradhiver.test'
const ENDPOINT = 'https://push.test.invalid/device-1'
const keys = { auth: 'auth-key', p256dh: 'p256dh-key' }
const httpError = (statusCode: number) => Object.assign(new Error('push service'), { statusCode })

const orderDoc = () => payload.findByID({ collection: 'orders', id: orderId, overrideAccess: true })

async function subscribe(endpoint = ENDPOINT, audience: 'customer' | 'staff' = 'customer', email: string | null = EMAIL) {
  await upsertSubscription(payload, { endpoint, ...keys }, { audience, email })
}

async function subscriptions() {
  const res = await payload.db.pool.query(
    `SELECT endpoint, audience, customer_email, failure_count, failing_since, last_error
       FROM push_subscriptions WHERE endpoint LIKE 'https://push.test.invalid/%' ORDER BY endpoint`,
  )
  return res.rows as {
    audience: string
    customer_email: string | null
    endpoint: string
    failing_since: Date | null
    failure_count: string
    last_error: string | null
  }[]
}

async function pushRows() {
  const res = await payload.db.pool.query(
    `SELECT id, status, attempts, last_attempt_at FROM notifications
      WHERE order_id = $1 AND channel = 'push' ORDER BY id`,
    [orderId],
  )
  return res.rows as { attempts: string | null; id: number; last_attempt_at: Date | null; status: string }[]
}

async function resetOrderNotifications() {
  await payload.db.pool.query('DELETE FROM notifications WHERE order_id = $1', [orderId])
}

describe('Notifications push', () => {
  beforeAll(async () => {
    process.env.VAPID_PUBLIC_KEY = 'pub'
    process.env.VAPID_PRIVATE_KEY = 'priv'
    process.env.VAPID_SUBJECT = 'mailto:test@paradhiver.test'
    process.env.JOBS_SECRET = 'push-test-secret'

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
        customerName: 'Client Push',
        items: [{ name: 'Article', price: 100, product: productId, quantity: 1 }],
        paymentMethod: 'cash_on_delivery',
        paymentStatus: 'pending',
        shipping: 0,
        status: 'pending',
        subtotal: 100,
        total: 100,
      },
      overrideAccess: true,
    })
    orderId = order.id
  })

  beforeEach(async () => {
    sendNotification.mockReset()
    sendNotification.mockResolvedValue({ statusCode: 201 })
    await payload.db.pool.query(`DELETE FROM push_subscriptions WHERE endpoint LIKE 'https://push.test.invalid/%'`)
    await resetOrderNotifications()
  })

  afterAll(async () => {
    await payload.db.pool.query(`DELETE FROM push_subscriptions WHERE endpoint LIKE 'https://push.test.invalid/%'`)
    await payload.delete({ collection: 'orders', id: orderId, overrideAccess: true }).catch(() => {})
  })

  describe('pas de doublon', () => {
    it('un même événement déclenché en parallèle ne pousse qu’une fois', async () => {
      await subscribe()
      const order = await orderDoc()

      const [a, b] = await Promise.all([
        notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order, payload }),
        notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order, payload }),
      ])

      expect(sendNotification).toHaveBeenCalledTimes(1)
      expect([a[0].status, b[0].status].sort()).toEqual(['duplicate', 'sent'])
      expect(await pushRows()).toHaveLength(1)
    })

    it('rejouer le même événement après coup ne repousse pas', async () => {
      await subscribe()
      const order = await orderDoc()

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order, payload })
      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order, payload })

      expect(sendNotification).toHaveBeenCalledTimes(1)
    })

    it('deux relances simultanées de la même ligne ne l’envoient qu’une fois', async () => {
      await subscribe()
      await notifyOrderEvent({ channels: ['push'], defer: true, event: 'ORDER_SHIPPED', order: await orderDoc(), payload })
      const [row] = await pushRows()

      const outcomes = await Promise.all([
        retryNotificationDelivery({ id: row.id, payload }),
        retryNotificationDelivery({ id: row.id, payload }),
      ])

      expect(sendNotification).toHaveBeenCalledTimes(1)
      expect(outcomes.filter((o) => o.ok)).toHaveLength(1)
      expect(outcomes.filter((o) => !o.ok && o.reason === 'in-progress' || !o.ok && o.reason === 'already-sent')).toHaveLength(1)
      expect(Number((await pushRows())[0].attempts)).toBe(1)
    })

    it('relancer une ligne déjà envoyée est refusé', async () => {
      await subscribe()
      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_SHIPPED', order: await orderDoc(), payload })
      const [row] = await pushRows()
      sendNotification.mockClear()

      const result = await retryNotificationDelivery({ id: row.id, payload })

      expect(!result.ok && result.reason).toBe('already-sent')
      expect(sendNotification).not.toHaveBeenCalled()
    })

    it('le drain ignore une ligne en cours d’envoi et reprend une ligne ancienne', async () => {
      await subscribe()
      const order = await orderDoc()
      await notifyOrderEvent({ channels: ['push'], defer: true, event: 'ORDER_CONFIRMED', order, payload })
      await notifyOrderEvent({ channels: ['push'], defer: true, event: 'ORDER_SHIPPED', order, payload })
      const [inFlight, stale] = await pushRows()
      await payload.db.pool.query(`UPDATE notifications SET last_attempt_at = now() WHERE id = $1`, [inFlight.id])
      await payload.db.pool.query(`UPDATE notifications SET last_attempt_at = now() - interval '10 minutes' WHERE id = $1`, [stale.id])

      const res = await tick(new Request('http://test/api/jobs/tick', { headers: { authorization: 'Bearer push-test-secret' }, method: 'POST' }))
      expect(res.status).toBe(200)

      const after = await pushRows()
      expect(after.find((r) => r.id === inFlight.id)?.status).toBe('pending')
      expect(Number(after.find((r) => r.id === inFlight.id)?.attempts ?? 0)).toBe(0)
      expect(after.find((r) => r.id === stale.id)?.status).toBe('sent')
      expect(sendNotification).toHaveBeenCalledTimes(1)
    })

    it('un envoi inline marque la ligne en cours, pour que le drain ne la double pas', async () => {
      const order = await orderDoc()
      // Aucun abonné : l'envoi inline s'achève « en attente », mais la ligne a été réservée.
      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order, payload })
      expect((await pushRows())[0].last_attempt_at).not.toBeNull()
    })

    it('un push levé depuis un hook de collection est laissé au drain', async () => {
      await subscribe()
      await payload.update({ collection: 'orders', data: { status: 'confirmed' }, id: orderId, overrideAccess: true })

      // Le hook tourne dans la transaction de la sauvegarde : rien n'est envoyé avant le commit.
      expect(sendNotification).not.toHaveBeenCalled()
      const rows = await pushRows()
      expect(rows).toHaveLength(1)
      expect(rows[0].status).toBe('pending')

      await retryNotificationDelivery({ id: rows[0].id, payload })
      expect(sendNotification).toHaveBeenCalledTimes(1)
    })

    it('envoie un tag stable, identique à la première tentative et à la relance', async () => {
      await subscribe()
      await notifyOrderEvent({ channels: ['push'], defer: true, event: 'ORDER_SHIPPED', order: await orderDoc(), payload })
      const [row] = await pushRows()
      await retryNotificationDelivery({ id: row.id, payload })

      expect(JSON.parse(sendNotification.mock.calls[0][1]).tag).toBe(`order-${orderId}`)
    })

    it('un appareil abonné deux fois n’existe qu’une fois', async () => {
      await subscribe()
      await subscribe()
      expect(await subscriptions()).toHaveLength(1)
    })
  })

  describe('abonnements expirés ou invalides', () => {
    it('supprime un abonnement ancien dont le service push répond 410', async () => {
      await subscribe()
      await payload.db.pool.query(`UPDATE push_subscriptions SET created_at = now() - interval '1 hour' WHERE endpoint = $1`, [ENDPOINT])
      sendNotification.mockRejectedValue(httpError(410))

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      expect(await subscriptions()).toHaveLength(0)
      // Rien n'a été livré : la ligne reste « en attente », jamais « envoyée ».
      expect((await pushRows())[0].status).toBe('pending')
    })

    it('garde un abonnement tout récent qui répond 410, et le retente', async () => {
      await subscribe()
      sendNotification.mockRejectedValue(httpError(410))

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      const [row] = await subscriptions()
      expect(row).toBeDefined()
      expect(Number(row.failure_count)).toBe(1)
      expect((await pushRows())[0].status).toBe('failed')

      // Une fois FCM revenu sur sa réponse, la relance livre et remet le compteur à zéro.
      sendNotification.mockResolvedValue({ statusCode: 201 })
      const result = await retryNotificationDelivery({ id: (await pushRows())[0].id, payload })
      expect(result.ok).toBe(true)
      expect(Number((await subscriptions())[0].failure_count)).toBe(0)
    })
    it('garde un abonnement après une erreur passagère, en la comptant', async () => {
      await subscribe()
      sendNotification.mockRejectedValue(httpError(503))

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      const [row] = await subscriptions()
      expect(Number(row.failure_count)).toBe(1)
      expect(row.failing_since).not.toBeNull()
      expect(row.last_error).toContain('503')
      expect((await pushRows())[0].status).toBe('failed')
    })

    it('supprime un abonnement en échec depuis plusieurs jours', async () => {
      await subscribe()
      await payload.db.pool.query(
        `UPDATE push_subscriptions SET failure_count = $1, failing_since = now() - ($2 || ' days')::interval
          WHERE endpoint = $3`,
        [FAILURE_LIMIT - 1, FAILURE_GRACE_DAYS + 1, ENDPOINT],
      )
      sendNotification.mockRejectedValue(httpError(403))

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      expect(await subscriptions()).toHaveLength(0)
    })

    it('ne supprime pas un abonnement qui échoue depuis peu, même après beaucoup d’échecs', async () => {
      await subscribe()
      await payload.db.pool.query(
        `UPDATE push_subscriptions SET failure_count = 10, failing_since = now() - interval '1 hour' WHERE endpoint = $1`,
        [ENDPOINT],
      )
      sendNotification.mockRejectedValue(httpError(503))

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      expect(await subscriptions()).toHaveLength(1)
    })

    it('remet les compteurs à zéro dès qu’un envoi réussit', async () => {
      await subscribe()
      await payload.db.pool.query(
        `UPDATE push_subscriptions SET failure_count = 2, failing_since = now() - interval '2 days', last_error = 'x' WHERE endpoint = $1`,
        [ENDPOINT],
      )

      await notifyOrderEvent({ channels: ['push'], event: 'ORDER_CONFIRMED', order: await orderDoc(), payload })

      const [row] = await subscriptions()
      expect(Number(row.failure_count)).toBe(0)
      expect(row.failing_since).toBeNull()
      expect(row.last_error).toBeNull()
    })

    it('la purge périodique supprime les abonnements en échec depuis plus de 14 jours', async () => {
      await subscribe()
      await subscribe('https://push.test.invalid/device-2')
      await payload.db.pool.query(
        `UPDATE push_subscriptions SET failure_count = 1, failing_since = now() - interval '20 days' WHERE endpoint = $1`,
        [ENDPOINT],
      )

      const res = await tick(new Request('http://test/api/jobs/tick', { headers: { authorization: 'Bearer push-test-secret' }, method: 'POST' }))
      const body = await res.json()

      expect(body.purged.pushSubscriptions).toBeGreaterThanOrEqual(1)
      expect((await subscriptions()).map((s) => s.endpoint)).toEqual(['https://push.test.invalid/device-2'])
    })

    it('renouvelle un abonnement que le navigateur a fait tourner, en gardant son destinataire', async () => {
      await subscribe()

      const ok = await renewSubscription(payload, ENDPOINT, { endpoint: 'https://push.test.invalid/device-1b', ...keys })

      expect(ok).toBe(true)
      const rows = await subscriptions()
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ audience: 'customer', customer_email: EMAIL, endpoint: 'https://push.test.invalid/device-1b' })
    })

    it('refuse de renouveler un abonnement inconnu : on ne crée rien de rien', async () => {
      const ok = await renewSubscription(payload, 'https://push.test.invalid/nope', { endpoint: 'https://push.test.invalid/new', ...keys })
      expect(ok).toBe(false)
      expect(await subscriptions()).toHaveLength(0)
    })

    it('indique si un abonnement est encore connu du serveur', async () => {
      await subscribe()
      expect(await isSubscribed(payload, ENDPOINT, { audience: 'customer', email: EMAIL.toUpperCase() })).toBe(true)
      expect(await isSubscribed(payload, ENDPOINT, { audience: 'customer', email: 'autre@paradhiver.test' })).toBe(false)
      expect(await isSubscribed(payload, ENDPOINT, { audience: 'staff' })).toBe(false)

      await payload.db.pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [ENDPOINT])
      expect(await isSubscribed(payload, ENDPOINT, { audience: 'customer', email: EMAIL })).toBe(false)
    })

    it('un appareil staff ne peut pas être rétrogradé en client par l’abonnement public', async () => {
      await subscribe(ENDPOINT, 'staff', null)
      await subscribe(ENDPOINT, 'customer', EMAIL)
      expect((await subscriptions())[0].audience).toBe('staff')
    })
  })
})
