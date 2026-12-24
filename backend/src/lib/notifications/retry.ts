import type { Payload } from 'payload'

import { runSql, sql } from '../db/exec'
import { buildBookingEmail } from './bookingEmail'
import { readSnapshot, slotHasPassed, type BookingSnapshot } from './bookingEvents'
import { buildOrderContext, buildOrderEmail } from './orderEmail'
import { emailProvider, whatsappProvider } from './providers'
import { deliverPush, trackingUrl } from './push'
import { BOOKING_CUSTOMER_EVENTS, type BookingCustomerEvent, type EmailPayload, type OrderNotificationEvent } from './types'

/**
 * Re-attempts delivery of an existing notification.
 *
 * This never creates a row and never decides what to say. It takes a
 * notification that already exists — same id, same dedupeKey, same title and
 * body — and pushes it at the provider again. That is the whole point: a
 * retry must be indistinguishable from the first attempt as far as the
 * recipient is concerned, and must not be able to produce a second alert.
 *
 * It also cannot touch anything outside the notification: no order is
 * created, no stock moves. The only writes are to this one row's delivery
 * fields.
 *
 * The one thing it redraws is the customer's email, so that it arrives looking
 * like the one sent inline: an order's from the order itself (the checkout
 * defers that message to this path), an appointment's from the snapshot stored
 * with the row — never from the live booking, which may have moved on.
 *
 * A message about an appointment is never delivered once the appointment has
 * started: the row is closed as failed instead, so it neither goes out late
 * nor is picked up again. A reminder is held to more than that: it describes
 * the appointment as it stands when it goes out, so it is closed too if the
 * booking was cancelled or moved after the reminder was queued.
 */

export const MAX_ATTEMPTS = 3

export type RetryOutcome =
  | { ok: true; status: 'sent'; attempts: number }
  | { ok: false; reason: 'not-found' }
  | { ok: false; reason: 'already-sent' }
  | { ok: false; reason: 'max-attempts'; attempts: number }
  | { ok: false; reason: 'internal-channel' }
  | { ok: false; reason: 'no-recipient' }
  | { ok: false; reason: 'in-progress' }
  | { ok: false; status: 'pending' | 'failed'; attempts: number; error: string; reason: 'delivery-failed' }

type Row = {
  id: number
  channel: string
  status: string
  attempts: string | number | null
  title: string | null
  message: string | null
  customer_email: string | null
  order_id: number | null
  recipient_ref: string | null
  recipient_type: string | null
  metadata: unknown
  type: string
}

/** The appointment message a row carries: which event, and the appointment it
 * was written about. Null for every other row. */
function bookingMessageOf(row: Row): { event: BookingCustomerEvent; snapshot: BookingSnapshot } | null {
  if (row.recipient_type !== 'customer') return null
  if (!(BOOKING_CUSTOMER_EVENTS as readonly string[]).includes(row.type)) return null
  const snapshot = readSnapshot(row.metadata)
  return snapshot ? { event: row.type as BookingCustomerEvent, snapshot } : null
}

/** Closes a message that must not go out: failed, at the attempt ceiling, which
 * is what keeps the drain from selecting it again. */
async function closeUnsent(payload: Payload, id: number, error: string): Promise<RetryOutcome> {
  await runSql(
    { payload },
    sql`UPDATE notifications
           SET status = 'failed', error = ${error}, attempts = ${MAX_ATTEMPTS}, updated_at = now()
         WHERE id = ${id} AND status IN ('pending', 'failed')`,
  )
  return { attempts: MAX_ATTEMPTS, error, ok: false, reason: 'delivery-failed', status: 'failed' }
}

/** Whether the booking a reminder was written for is still confirmed, on the
 * same slot. Unlike the other messages, which say what was decided, a reminder
 * says what is true now. */
async function bookingStillHolds(payload: Payload, snapshot: BookingSnapshot): Promise<boolean> {
  const current = (
    await runSql({ payload }, sql`SELECT status, date, "time" FROM bookings WHERE id = ${snapshot.bookingId}`)
  )[0]
  return current?.status === 'confirmed' && current.date === snapshot.date && current.time === snapshot.time
}

/**
 * The designed email for a customer's order event, rebuilt from the order, or
 * null when this row is not one (staff alerts keep their stored text) or the
 * order can no longer be read — the stored text is then sent as before, which
 * beats sending nothing.
 */
async function orderEmailFor(payload: Payload, row: Row, to: string): Promise<EmailPayload | null> {
  if (row.recipient_type !== 'customer' || !row.order_id || !row.type.startsWith('ORDER_')) return null
  try {
    const order = await payload.findByID({ collection: 'orders', depth: 0, id: row.order_id, overrideAccess: true })
    return buildOrderEmail(buildOrderContext(order, row.type as OrderNotificationEvent), to)
  } catch (err) {
    payload.logger.warn({ err }, `Email de commande ${row.order_id} : mise en forme impossible, envoi du texte`)
    return null
  }
}

export async function retryNotificationDelivery({
  id,
  payload,
}: {
  id: number
  payload: Payload
}): Promise<RetryOutcome> {
  const rows = (await runSql(
    { payload },
    sql`SELECT id, channel, status, attempts, title, message, customer_email, order_id, recipient_ref, recipient_type,
               metadata, type
          FROM notifications WHERE id = ${id}`,
  )) as unknown as Row[]

  const row = rows[0]
  if (!row) return { ok: false, reason: 'not-found' }

  // Already delivered: retrying would be a duplicate message to a real
  // person, which is the one outcome this whole design exists to prevent.
  if (row.status === 'sent' || row.status === 'read') return { ok: false, reason: 'already-sent' }

  // The in-app channel has no external delivery — writing the row was the
  // delivery. There is nothing to retry.
  if (row.channel === 'internal') return { ok: false, reason: 'internal-channel' }

  const attempts = Number(row.attempts) || 0
  if (attempts >= MAX_ATTEMPTS) return { attempts, ok: false, reason: 'max-attempts' }

  // recipient_ref is authoritative: it records who this row was actually
  // addressed to when it was created. customer_email is the legacy fallback
  // for rows written before that column existed, and the env var is the last
  // resort for staff alerts whose address was never stored.
  const recipient =
    row.recipient_ref ||
    row.customer_email ||
    (row.recipient_type === 'staff' && row.channel === 'email'
      ? process.env.STOCK_ALERT_EMAIL?.trim() || ''
      : '')

  if (!recipient) return { ok: false, reason: 'no-recipient' }

  // An appointment message that missed its moment is closed, not sent late: a
  // confirmation for a slot already gone, or a cancellation of last week's
  // request, would only confuse. Closing it at the attempt ceiling is what
  // keeps the drain from selecting it again.
  const booking = bookingMessageOf(row)
  if (booking && slotHasPassed(booking.snapshot)) {
    return closeUnsent(payload, id, 'Rendez-vous passé : message non envoyé.')
  }
  if (booking?.event === 'BOOKING_REMINDER' && !(await bookingStillHolds(payload, booking.snapshot))) {
    return closeUnsent(payload, id, 'Rendez-vous annulé ou déplacé : rappel non envoyé.')
  }

  const nextAttempt = attempts + 1

  // Claims this attempt before contacting anyone. The UPDATE only matches while
  // `attempts` still holds the value read above, so when two callers race (the
  // drain and a dashboard "Relancer", or two overlapping ticks) exactly one
  // wins; the other finds the counter already moved and sends nothing. Without
  // it both would read the same pending row and both would message the
  // recipient. `last_attempt_at` doubles as the lease the drain honours.
  const claimed = await runSql(
    { payload },
    sql`UPDATE notifications
           SET attempts = ${nextAttempt}, last_attempt_at = now(), updated_at = now()
         WHERE id = ${id}
           AND status IN ('pending', 'failed')
           AND COALESCE(attempts, 0) = ${attempts}::numeric
         RETURNING id`,
  )
  if (!claimed[0]) return { ok: false, reason: 'in-progress' }
  const subject = row.title || 'Para d’Hiver'
  const text = row.message || ''

  let result:
    | { ok: true; skipped?: false }
    | { ok: false; skipped: true; reason: string }
    | { ok: false; skipped?: false; error: string }

  if (row.channel === 'email') {
    result = await emailProvider.send(
      (await orderEmailFor(payload, row, recipient)) ??
        (booking ? buildBookingEmail(booking.event, booking.snapshot, recipient) : null) ?? {
          data: { type: row.type },
          subject,
          template: row.type.toLowerCase().replace(/_/g, '-'),
          text,
          to: recipient,
        },
    )
  } else if (row.channel === 'whatsapp') {
    result = await whatsappProvider.send({ phone: recipient, template: row.type.toLowerCase(), variables: {} })
  } else {
    result = await deliverPush(
      payload,
      row.recipient_type === 'staff' ? { audience: 'staff' } : { audience: 'customer', email: recipient },
      {
        body: text,
        // Same tag as the first attempt (service.ts), so a delivery the push
        // service completed after we gave up replaces itself instead of stacking.
        tag: row.order_id ? `order-${row.order_id}` : undefined,
        title: subject,
        url: row.recipient_type === 'staff' ? undefined : trackingUrl(),
      },
    )
  }

  if (result.ok) {
    await runSql(
      { payload },
      sql`UPDATE notifications
             SET status = 'sent', sent_at = now(), error = NULL,
                 attempts = ${nextAttempt}, last_attempt_at = now(), updated_at = now()
           WHERE id = ${id}`,
    )
    return { attempts: nextAttempt, ok: true, status: 'sent' }
  }

  // An unconfigured provider is not a failure: nothing was attempted, so the
  // attempt counter still moves (the operator did ask) but the row stays
  // `pending` and is never marked sent.
  const status = result.skipped ? 'pending' : 'failed'
  const error = result.skipped ? result.reason : result.error

  await runSql(
    { payload },
    sql`UPDATE notifications
           SET status = ${status}::"enum_notifications_status", error = ${error},
               attempts = ${nextAttempt}, last_attempt_at = now(), updated_at = now()
         WHERE id = ${id}`,
  )

  return { attempts: nextAttempt, error, ok: false, reason: 'delivery-failed', status }
}
