import type { Payload } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }))
vi.mock('web-push', () => ({ default: { sendNotification, setVapidDetails: vi.fn() } }))

import { deliverPush, FAILURE_GRACE_DAYS, FAILURE_LIMIT, purgeStaleSubscriptions, sendWebPush } from '@/lib/notifications/push'

type Sub = { endpoint: string; p256dh: string; auth: string; fresh?: boolean }
const sub = (n: number): Sub => ({ auth: `a${n}`, endpoint: `https://push.example/${n}`, p256dh: `k${n}` })

/** A payload whose pool answers the SELECT with `rows` and records every other statement. */
function fakePayload(rows: Sub[]) {
  const statements: { sql: string; params: unknown[] }[] = []
  const pool = {
    connect: async () => ({
      query: async () => ({ rows }),
      release: () => {},
    }),
    query: async (sql: string, params: unknown[] = []) => {
      statements.push({ params, sql })
      return { rowCount: 0, rows: [] }
    },
  }
  const logger = { error: vi.fn(), warn: vi.fn() }
  return { payload: { db: { pool }, logger } as unknown as Payload, statements }
}

const httpError = (statusCode: number) => Object.assign(new Error('push service said no'), { statusCode })
const message = { body: 'corps', tag: 'order-1', title: 'titre' }

describe('Web Push', () => {
  beforeEach(() => {
    sendNotification.mockReset()
    process.env.VAPID_PUBLIC_KEY = 'pub'
    process.env.VAPID_PRIVATE_KEY = 'priv'
    process.env.VAPID_SUBJECT = 'mailto:test@paradhiver.test'
  })

  it('envoie exactement un message par appareil', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 })
    const { payload } = fakePayload([sub(1), sub(2)])

    const result = await deliverPush(payload, { audience: 'staff' }, message)

    expect(result).toEqual({ ok: true })
    expect(sendNotification).toHaveBeenCalledTimes(2)
  })

  it("n'écrit jamais deux fois au même appareil, même si la requête le renvoie deux fois", async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 })
    const { payload } = fakePayload([sub(1), sub(1)])

    await deliverPush(payload, { audience: 'staff' }, message)

    expect(sendNotification).toHaveBeenCalledTimes(1)
  })

  it('transmet le tag, pour qu’une livraison en double se remplace sur le téléphone', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 })
    const { payload } = fakePayload([sub(1)])

    await deliverPush(payload, { audience: 'staff' }, message)

    expect(JSON.parse(sendNotification.mock.calls[0][1]).tag).toBe('order-1')
  })

  it('supprime un abonnement expiré (410) et ne le compte pas comme un échec', async () => {
    sendNotification.mockRejectedValue(httpError(410))
    const { payload, statements } = fakePayload([sub(1)])

    const result = await deliverPush(payload, { audience: 'staff' }, message)

    expect(result).toMatchObject({ ok: false, skipped: true })
    const deletion = statements.find((s) => s.sql.startsWith('DELETE'))
    expect(deletion?.params).toEqual([[sub(1).endpoint]])
    expect(statements.some((s) => s.sql.includes('COALESCE(failure_count, 0) + 1'))).toBe(false)
  })

  it('ne supprime pas un abonnement tout récent qui répond 410 : FCM peut répondre « inconnu » à un jeton créé à l’instant', async () => {
    sendNotification.mockRejectedValue(httpError(410))
    const { payload, statements } = fakePayload([{ ...sub(1), fresh: true }])

    const result = await deliverPush(payload, { audience: 'customer', email: 'a@b.co' }, message)

    expect(result).toMatchObject({ ok: false })
    expect('error' in result && result.error).toContain('nouvel essai')
    expect(statements.some((s) => s.sql.includes('DELETE FROM push_subscriptions WHERE endpoint = ANY'))).toBe(false)
    expect(statements.some((s) => s.sql.includes('COALESCE(failure_count, 0) + 1'))).toBe(true)
  })
  it('supprime aussi sur 404', async () => {
    sendNotification.mockRejectedValue(httpError(404))
    const { payload, statements } = fakePayload([sub(1)])

    await deliverPush(payload, { audience: 'staff' }, message)

    expect(statements.some((s) => s.sql.startsWith('DELETE'))).toBe(true)
  })

  it('compte une autre erreur sans supprimer sur-le-champ', async () => {
    sendNotification.mockRejectedValue(httpError(503))
    const { payload, statements } = fakePayload([sub(1)])

    const result = await deliverPush(payload, { audience: 'staff' }, message)

    expect(result).toMatchObject({ ok: false })
    expect('error' in result && result.error).toContain('HTTP 503')
    const count = statements.find((s) => s.sql.includes('COALESCE(failure_count, 0) + 1'))
    expect(count?.params[0]).toBe(sub(1).endpoint)
    // Le DELETE de purge est conditionné par le nombre d'échecs ET leur durée.
    const purge = statements.find((s) => s.sql.startsWith('DELETE'))
    expect(purge?.sql).toContain('failure_count >=')
    expect(purge?.sql).toContain('failing_since <')
    expect(purge?.params.slice(1)).toEqual([FAILURE_LIMIT, FAILURE_GRACE_DAYS])
  })

  it('un seul appareil joignable suffit : succès, les autres sont suivis', async () => {
    sendNotification
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(httpError(410))
      .mockRejectedValueOnce(httpError(500))
    const { payload, statements } = fakePayload([sub(1), sub(2), sub(3)])

    const result = await deliverPush(payload, { audience: 'staff' }, message)

    expect(result).toEqual({ ok: true })
    expect(statements.some((s) => s.sql.includes('failure_count = 0'))).toBe(true)
    expect(statements.some((s) => s.sql.includes('COALESCE(failure_count, 0) + 1'))).toBe(true)
  })

  it('remet les compteurs à zéro après un envoi réussi', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 })
    const { payload, statements } = fakePayload([sub(1)])

    await deliverPush(payload, { audience: 'staff' }, message)

    const reset = statements.find((s) => s.sql.includes('failure_count = 0'))
    expect(reset?.params).toEqual([[sub(1).endpoint]])
  })

  it('aucun abonné : en attente, pas en échec', async () => {
    const { payload } = fakePayload([])
    const result = await deliverPush(payload, { audience: 'customer', email: 'a@b.co' }, message)
    expect(result).toMatchObject({ ok: false, skipped: true })
    expect(sendNotification).not.toHaveBeenCalled()
  })

  it('sans clés VAPID : en attente, rien n’est envoyé', async () => {
    delete process.env.VAPID_PRIVATE_KEY
    const { payload } = fakePayload([sub(1)])
    const result = await deliverPush(payload, { audience: 'staff' }, message)
    expect(result).toMatchObject({ ok: false, skipped: true })
    expect(sendNotification).not.toHaveBeenCalled()
  })

  it('sendWebPush distingue expiré, erreur et succès', async () => {
    sendNotification.mockResolvedValueOnce({ statusCode: 201 })
    expect(await sendWebPush(sub(1), message)).toEqual({ state: 'sent' })

    sendNotification.mockRejectedValueOnce(httpError(410))
    expect(await sendWebPush(sub(1), message)).toEqual({ state: 'gone' })

    sendNotification.mockRejectedValueOnce(httpError(403))
    expect(await sendWebPush(sub(1), message)).toMatchObject({ state: 'error', status: 403 })
  })

  it('fonctionne aussi quand le module web-push est exposé sans export default (build serveur)', async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 201 })
    vi.resetModules()
    // Le build serveur résout un module CommonJS en l'API elle-même, sans `default`.
    vi.doMock('web-push', () => ({ sendNotification: send, setVapidDetails: vi.fn() }))
    const fresh = await import('@/lib/notifications/push')

    expect(await fresh.sendWebPush(sub(1), message)).toEqual({ state: 'sent' })
    expect(send).toHaveBeenCalledTimes(1)
    vi.doUnmock('web-push')
  })
  it('la purge périodique ne touche que les abonnements en échec', async () => {
    const { payload, statements } = fakePayload([])
    await purgeStaleSubscriptions(payload)
    expect(statements[0].sql).toContain('failing_since <')
  })
})
