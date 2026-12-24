// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { notifyNewOrderStaff, renderOrderAlert } from '@/lib/notifications/orderAlert'
import { retryNotificationDelivery } from '@/lib/notifications/retry'
import { notifyOrderEvent } from '@/lib/notifications/service'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

/**
 * Staff alert for a new order.
 *
 * What is actually being guarded here is the pair of deliberate NULLs in
 * orderAlert.ts: `order_id`, which would otherwise collide with the customer's
 * confirmation on notifications_idempotency_idx, and `customer_email`, which
 * would otherwise let retry.ts deliver an internal alert to the shopper. Both
 * are invisible in the happy path and only surface as a bug in production, so
 * they get an assertion each.
 */

let payload: Payload
let orderId: number

const STAFF = 'staff-test@paradhiver.test'
const CUSTOMER = 'client-test@paradhiver.test'

/** Restored in afterAll: the suite shares one process with the other int files. */
const savedEnv: Record<string, string | undefined> = {}
const EMAIL_ENV = ['ORDER_ALERT_EMAIL', 'STOCK_ALERT_EMAIL', 'RESEND_API_KEY', 'EMAIL_API_URL', 'EMAIL_API_KEY', 'EMAIL_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']

const dedupeKey = () => `order:${orderId}:ORDER_CREATED:staff-email`

type Row = {
  id: number
  channel: string
  status: string
  order_id: number | null
  customer_email: string | null
  recipient_type: string | null
  recipient_ref: string | null
  error: string | null
}

async function staffRow(): Promise<Row | undefined> {
  const res = await payload.db.pool.query(
    `SELECT id, channel, status, order_id, customer_email, recipient_type, recipient_ref, error
       FROM notifications WHERE dedupe_key = $1`,
    [dedupeKey()],
  )
  return res.rows[0] as Row | undefined
}

async function rowsForOrder(): Promise<Row[]> {
  const res = await payload.db.pool.query(
    `SELECT id, channel, status, order_id, customer_email, recipient_type, recipient_ref, error
       FROM notifications
      WHERE order_id = $1 OR dedupe_key = $2
      ORDER BY id`,
    [orderId, dedupeKey()],
  )
  return res.rows as Row[]
}

const alert = () => ({
  customerEmail: CUSTOMER,
  customerName: 'Nadia T.',
  customerPhone: '0612345678',
  itemCount: 3,
  orderId,
  orderNumber: 'PD-TEST-001',
  total: 420,
})

describe('Alerte staff — nouvelle commande', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })

    for (const k of EMAIL_ENV) savedEnv[k] = process.env[k]
    // No transport, for the whole file. vitest.setup.ts loads backend/.env,
    // which carries a live RESEND_API_KEY — without this the non-deferred
    // path would put real mail on the wire from a test run.
    for (const k of EMAIL_ENV) delete process.env[k]

    const res = await payload.db.pool.query(
      `INSERT INTO orders (customer_name, customer_email, subtotal, total, updated_at, created_at)
       VALUES ('Nadia T.', $1, 420, 420, now(), now()) RETURNING id`,
      [CUSTOMER],
    )
    orderId = Number(res.rows[0].id)
  })

  afterAll(async () => {
    if (orderId) {
      // notifications_order_fk is ON DELETE CASCADE, so this takes the
      // customer rows with it; the staff row carries no order_id and is
      // deleted on its own key.
      await payload.db.pool.query(`DELETE FROM notifications WHERE dedupe_key = $1`, [dedupeKey()])
      await payload.db.pool.query(`DELETE FROM orders WHERE id = $1`, [orderId])
    }
    for (const k of EMAIL_ENV) {
      if (savedEnv[k] === undefined) delete process.env[k]
      else process.env[k] = savedEnv[k]
    }
  })

  beforeEach(async () => {
    await payload.db.pool.query(`DELETE FROM notifications WHERE dedupe_key = $1`, [dedupeKey()])
    await payload.db.pool.query(`DELETE FROM notifications WHERE order_id = $1`, [orderId])
  })

  // ------------------------------------------------------------ rédaction

  it('le corps porte le numéro, le total, le client et le lien dashboard', () => {
    const { message, title } = renderOrderAlert(alert())
    expect(title).toContain('PD-TEST-001')
    expect(title).toContain('420 MAD')
    expect(message).toContain('Nadia T.')
    expect(message).toContain('0612345678')
    expect(message).toContain(CUSTOMER)
    expect(message).toContain(`/dashboard/orders/${orderId}`)
  })

  // ------------------------------------------------------------ création

  it('crée une ligne staff/email adressée à ORDER_ALERT_EMAIL', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })

    const row = await staffRow()
    expect(row).toBeDefined()
    expect(row!.channel).toBe('email')
    expect(row!.recipient_type).toBe('staff')
    expect(row!.recipient_ref).toBe(STAFF)
    // Déféré : la ligne est due, le drain la portera. Jamais « sent » ici.
    expect(row!.status).toBe('pending')
    expect(row!.error).toBeNull()
  })

  it('order_id reste NULL — sinon collision avec la confirmation client', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    expect((await staffRow())!.order_id).toBeNull()
  })

  it('customer_email reste NULL — pas de fuite possible vers le client', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    expect((await staffRow())!.customer_email).toBeNull()
  })

  // ---------------------------------------------------------- idempotence

  it('rejouer le même checkout ne crée pas une seconde alerte', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })

    const res = await payload.db.pool.query(`SELECT count(*)::int AS n FROM notifications WHERE dedupe_key = $1`, [
      dedupeKey(),
    ])
    expect(res.rows[0].n).toBe(1)
  })

  // ------------------------------------------------------------ coexistence

  it('coexiste avec la confirmation client sur la même commande', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF

    // La vraie ligne client, écrite par le chemin de production.
    await notifyOrderEvent({
      channels: ['email'],
      defer: true,
      event: 'ORDER_CREATED',
      order: { customerEmail: CUSTOMER, customerName: 'Nadia T.', id: orderId, orderNumber: 'PD-TEST-001', total: 420 },
      payload,
    })
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })

    const rows = await rowsForOrder()
    const customer = rows.find((r) => r.recipient_type === 'customer')
    const staff = rows.find((r) => r.recipient_type === 'staff')

    // Deux lignes ORDER_CREATED/email pour une même commande : c'est
    // exactement ce que l'index unique (order_id, type, channel) interdit, et
    // ce que order_id NULL rend possible.
    expect(customer).toBeDefined()
    expect(staff).toBeDefined()
    expect(customer!.recipient_ref).toBe(CUSTOMER)
    expect(staff!.recipient_ref).toBe(STAFF)
    expect(customer!.id).not.toBe(staff!.id)
  })

  it("l'alerte staff n'altère pas la confirmation client déjà écrite", async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    await notifyOrderEvent({
      channels: ['email'],
      defer: true,
      event: 'ORDER_CREATED',
      order: { customerEmail: CUSTOMER, customerName: 'Nadia T.', id: orderId, orderNumber: 'PD-TEST-001', total: 420 },
      payload,
    })
    const before = (await rowsForOrder()).find((r) => r.recipient_type === 'customer')

    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    const after = (await rowsForOrder()).find((r) => r.recipient_type === 'customer')

    expect(after).toEqual(before)
  })

  // ------------------------------------------------- résolution destinataire

  it('ORDER_ALERT_EMAIL prime sur STOCK_ALERT_EMAIL', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    process.env.STOCK_ALERT_EMAIL = 'repli@paradhiver.test'
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    expect((await staffRow())!.recipient_ref).toBe(STAFF)
  })

  it('repli sur STOCK_ALERT_EMAIL quand ORDER_ALERT_EMAIL est absente', async () => {
    delete process.env.ORDER_ALERT_EMAIL
    process.env.STOCK_ALERT_EMAIL = 'repli@paradhiver.test'
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })
    expect((await staffRow())!.recipient_ref).toBe('repli@paradhiver.test')
  })

  it('sans aucune adresse : ligne conservée, pending, motif enregistré', async () => {
    delete process.env.ORDER_ALERT_EMAIL
    delete process.env.STOCK_ALERT_EMAIL
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })

    const row = await staffRow()
    expect(row).toBeDefined()
    expect(row!.recipient_ref).toBeNull()
    expect(row!.status).toBe('pending')
    expect(row!.status).not.toBe('sent')
    expect(row!.error).toContain('ORDER_ALERT_EMAIL')
  })

  // --------------------------------------------------- non-fuite au retry

  it('sans adresse staff, le retry refuse plutôt que de viser le client', async () => {
    delete process.env.ORDER_ALERT_EMAIL
    delete process.env.STOCK_ALERT_EMAIL
    await notifyNewOrderStaff({ alert: alert(), defer: true, payload })

    // retry.ts résout `recipient_ref || customer_email || STOCK_ALERT_EMAIL`.
    // Les deux premiers sont NULL sur cette ligne par construction : il ne
    // reste aucun chemin par lequel l'adresse du client pourrait être prise.
    const outcome = await retryNotificationDelivery({ id: (await staffRow())!.id, payload })
    expect(outcome.ok).toBe(false)
    expect(outcome).toMatchObject({ reason: 'no-recipient' })

    const row = await staffRow()
    expect(row!.status).toBe('pending')
    expect(row!.customer_email).toBeNull()
  })

  it('sans provider configuré, un envoi direct reste pending et jamais sent', async () => {
    process.env.ORDER_ALERT_EMAIL = STAFF
    // defer absent : le chemin qui appelle réellement le provider. Aucun
    // transport n'est configuré (cf. beforeAll), donc rien ne part.
    await notifyNewOrderStaff({ alert: alert(), payload })

    const row = await staffRow()
    expect(row!.status).toBe('pending')
    expect(row!.status).not.toBe('sent')
    expect(row!.error).toContain('Email non configuré')
  })
})
