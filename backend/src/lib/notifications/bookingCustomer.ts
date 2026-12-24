import type { Payload, PayloadRequest } from 'payload'

import { runSql, sql } from '../db/exec'
import { buildBookingEmail } from './bookingEmail'
import {
  bookingDedupeKey,
  bookingSnapshot,
  slotHasPassed,
  type BookingChange,
  type BookingDoc,
} from './bookingEvents'

/**
 * Tells the customer what happened to their appointment: one row in the
 * notifications outbox, delivered a moment later by /api/jobs/tick.
 *
 * Same machinery as the order emails — a row per message, a unique key in the
 * database settling who wins a race, the drain doing the sending — with three
 * differences that come from what a booking is:
 *
 * - **Always deferred.** Called from the Bookings collection hook, which runs
 *   inside the transaction that changes the status. Delivering from there
 *   could message a customer about a change that is then rolled back, and
 *   would make the dashboard button wait for the mail provider. The row is
 *   committed with the change; the drain sends it.
 *
 * - **The message is stored, not rebuilt.** The row carries a snapshot of the
 *   appointment (date, time, service). A retry draws the email from it, so it
 *   says what the first attempt said even if the booking was moved since.
 *
 * - **Never in the way.** A failing insert inside a transaction aborts the
 *   whole transaction, status change included. The insert therefore runs under
 *   a savepoint that is rolled back on error: a notification problem costs one
 *   email, never the confirmation the operator just clicked.
 */

type Outcome = { created: boolean; reason?: 'duplicate' | 'error' | 'no-email' | 'passed' }

export async function notifyBookingCustomer({
  booking,
  change,
  now = new Date(),
  payload,
  req,
}: {
  booking: BookingDoc
  change: BookingChange
  /** The clock the "has it started" check reads. Only tests move it. */
  now?: Date
  payload: Payload
  /** Present when called from a collection hook: the row is then written on
   * that request's transaction, so it commits or rolls back with the change. */
  req?: PayloadRequest
}): Promise<Outcome> {
  const email = String(booking.customerEmail ?? '').trim().toLowerCase()
  // No address, nothing to send: the customer is reached by phone, as the
  // booking page says.
  if (!email) return { created: false, reason: 'no-email' }

  const snapshot = bookingSnapshot(booking, change)
  // A message about an appointment that has already started is worth nothing:
  // the shop closing a request nobody answered, a late confirmation.
  if (slotHasPassed(snapshot, now)) return { created: false, reason: 'passed' }

  const target = req ?? { payload }

  // Opened only when there is a transaction to protect. Outside one,
  // SAVEPOINT is refused by Postgres, which is how this finds out.
  let nested = false
  if (req) {
    try {
      await runSql(target, sql`SAVEPOINT booking_customer_notification`)
      nested = true
    } catch {
      nested = false
    }
  }

  try {
    const mail = buildBookingEmail(change.event, snapshot, email)

    const inserted = await runSql(
      target,
      sql`INSERT INTO notifications
            (customer_email, recipient_type, recipient_ref, type, channel, status,
             title, message, metadata, dedupe_key, updated_at, created_at)
          VALUES (${email}, 'customer'::"enum_notifications_recipient_type", ${email},
                  ${change.event}::"enum_notifications_type",
                  'email'::"enum_notifications_channel", 'pending',
                  ${mail.subject}, ${mail.text}, ${JSON.stringify(snapshot)}::jsonb,
                  ${bookingDedupeKey(booking.id, change)}, now(), now())
          -- The predicate is repeated on purpose: the dedupe index is a PARTIAL
          -- unique index (WHERE dedupe_key IS NOT NULL), and Postgres only
          -- matches an ON CONFLICT target to it when the statement restates
          -- the same condition.
          ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
          RETURNING id`,
    )

    if (nested) await runSql(target, sql`RELEASE SAVEPOINT booking_customer_notification`)
    return inserted[0] ? { created: true } : { created: false, reason: 'duplicate' }
  } catch (err) {
    if (nested) await runSql(target, sql`ROLLBACK TO SAVEPOINT booking_customer_notification`).catch(() => {})
    payload.logger.error({ err }, `Message client non enregistré (${change.event}, rendez-vous ${booking.id})`)
    return { created: false, reason: 'error' }
  }
}
