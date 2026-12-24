import type { Payload, PayloadRequest } from 'payload'

import { runSql, sql } from '../db/exec'
import { emailProvider } from './providers'
import { pushToStaff } from './push'

/**
 * Tells the shop a customer just ordered.
 *
 * The order events in service.ts already write an `internal` row for staff
 * and an `email` row for the customer. Nothing told the shop by email — the
 * owner had to be looking at the dashboard to know a sale had happened. This
 * closes that gap, the same way stock.ts and booking.ts already do for their
 * own events: one staff-addressed email, deduplicated, never reported as sent
 * when no provider could carry it.
 *
 * The email goes to ORDER_ALERT_EMAIL, or STOCK_ALERT_EMAIL when that is not
 * set — the shop's one staff mailbox in practice, same fallback chain as
 * booking.ts.
 *
 * ## Why this row carries no order_id
 *
 * `notifications_idempotency_idx` is UNIQUE on (order_id, type, channel), and
 * the customer's confirmation already holds (this order, ORDER_CREATED,
 * email). A staff row with the same order_id would collide with it and be
 * silently dropped by the ON CONFLICT.
 *
 * So the order stays out of the column and lives in `dedupe_key` and
 * `metadata` instead, which is what the partial unique index on dedupe_key
 * exists for — the same mechanism stock.ts uses for rows that are not about
 * an order at all. Nothing is lost: the staff member's clickable link to the
 * order is the `internal` row written by service.ts, which does carry
 * order_id, and the email body carries the dashboard URL directly.
 *
 * ## Why customer_email is left NULL
 *
 * retry.ts resolves a recipient as `recipient_ref || customer_email || the
 * staff env var`. Storing the shopper's address on a staff row would mean
 * that, the day ORDER_ALERT_EMAIL is empty, the drain quietly delivers an
 * internal alert — order totals and the customer's own phone number — to the
 * customer. Leaving the column NULL makes that outcome unreachable rather
 * than merely unlikely.
 */

export type NewOrderAlert = {
  orderId: number
  orderNumber: string
  customerName: string
  customerEmail: string
  customerPhone?: string | null
  total: number
  itemCount: number
}

const recipient = () => process.env.ORDER_ALERT_EMAIL?.trim() || process.env.STOCK_ALERT_EMAIL?.trim() || ''

const money = (n: number) => `${new Intl.NumberFormat('fr-MA').format(Math.round(n))} MAD`

/** Deep link to the order in the dashboard. ADMIN_URL matches payload.config.ts. */
const orderUrl = (orderId: number) =>
  `${(process.env.ADMIN_URL || 'http://localhost:3000').replace(/\/+$/, '')}/dashboard/orders/${orderId}`

/** Exported for the test: the body is the whole payload of a staff alert. */
export function renderOrderAlert(alert: NewOrderAlert): { title: string; message: string } {
  const articles = `${alert.itemCount} article${alert.itemCount > 1 ? 's' : ''}`
  const lines = [
    `${alert.customerName} vient de passer la commande ${alert.orderNumber}.`,
    '',
    `Total : ${money(alert.total)}`,
    `Articles : ${articles}`,
    `Email : ${alert.customerEmail}`,
    alert.customerPhone ? `Téléphone : ${alert.customerPhone}` : null,
    '',
    `À traiter dans le dashboard : ${orderUrl(alert.orderId)}`,
  ]
  return {
    message: lines.filter((l) => l !== null).join('\n'),
    title: `Nouvelle commande ${alert.orderNumber} — ${money(alert.total)}`,
  }
}

/**
 * @param defer Record the alert and let /api/jobs/tick deliver it, instead of
 * calling the provider inside the shopper's request. The checkout uses this
 * for the same reason it defers the customer's confirmation: a slow or
 * unreachable Resend must never sit on the critical path of a paid order.
 */
export async function notifyNewOrderStaff({
  alert,
  defer = false,
  payload,
  req,
}: {
  alert: NewOrderAlert
  defer?: boolean
  payload: Payload
  req?: PayloadRequest
}): Promise<void> {
  // Written on the caller's transaction when there is one — see lib/db/exec.ts
  // for why a separate connection deadlocks against the row being changed.
  const target = req ?? { payload }
  const { message, title } = renderOrderAlert(alert)
  const to = recipient()

  try {
    const inserted = await runSql(
      target,
      sql`INSERT INTO notifications
            (recipient_type, recipient_ref, type, channel, status, title, message, metadata, dedupe_key,
             updated_at, created_at)
          VALUES ('staff'::"enum_notifications_recipient_type", ${to || null},
                  'ORDER_CREATED'::"enum_notifications_type",
                  'email'::"enum_notifications_channel", 'pending', ${title}, ${message},
                  ${JSON.stringify({
                    itemCount: alert.itemCount,
                    orderId: alert.orderId,
                    orderNumber: alert.orderNumber,
                    total: alert.total,
                  })}::jsonb,
                  ${`order:${alert.orderId}:ORDER_CREATED:staff-email`}, now(), now())
          -- Restating the predicate is required: the dedupe index is PARTIAL
          -- (WHERE dedupe_key IS NOT NULL) and Postgres only matches an
          -- ON CONFLICT target to one when the statement repeats the condition.
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
          RETURNING id`,
    )

    const row = inserted[0]
    // No id means this order was already alerted on — a replayed checkout, not
    // a second sale.
    if (!row) return
    const id = Number(row.id)

    // Before the email checks: a shop with no alert mailbox still wants its
    // phone to ring. Dedupe is already settled by the INSERT above.
    pushToStaff(payload, {
      body: `${alert.customerName} · ${money(alert.total)} · ${alert.itemCount} article${alert.itemCount > 1 ? 's' : ''}`,
      tag: `order-${alert.orderId}`,
      title: `Nouvelle commande ${alert.orderNumber}`,
      url: orderUrl(alert.orderId),
    })

    if (!to) {
      await runSql(
        target,
        sql`UPDATE notifications
               SET error = 'ORDER_ALERT_EMAIL non configuré — alerte conservée en interne.', updated_at = now()
             WHERE id = ${id}`,
      )
      return
    }

    // Left `pending` with no error: that is exactly the state the drain
    // selects, and the row is already committed, so a crash here loses nothing.
    if (defer) return

    const result = await emailProvider.send({
      data: {
        customer: alert.customerName,
        itemCount: String(alert.itemCount),
        order: alert.orderNumber,
        total: money(alert.total),
      },
      subject: title,
      template: 'order-created-staff',
      text: message,
      to,
    })

    if (result.ok) {
      await runSql(
        target,
        sql`UPDATE notifications SET status = 'sent', sent_at = now(), updated_at = now() WHERE id = ${id}`,
      )
    } else {
      // `skipped` means no provider is configured: the alert is owed but
      // undeliverable, which is `pending` — never `sent`.
      const status = result.skipped ? 'pending' : 'failed'
      const detail = result.skipped ? result.reason : result.error
      await runSql(
        target,
        sql`UPDATE notifications
               SET status = ${status}::"enum_notifications_status", error = ${detail}, updated_at = now()
             WHERE id = ${id}`,
      )
    }
  } catch (err) {
    // The order is paid and stored; a failed alert must never undo it.
    payload.logger.error({ err }, `Alerte nouvelle commande non enregistrée pour ${alert.orderNumber}`)
  }
}
