import type { Payload, PayloadRequest } from 'payload'

import { addDays, casablancaNow } from '../bookings'
import { runSql, sql } from '../db/exec'
import { notifyBookingCustomer } from './bookingCustomer'
import {
  bookingDedupeKey,
  isReminderWindowOpen,
  reminderOccurrence,
  toldSinceWindowOpened,
  type BookingChange,
} from './bookingEvents'

/**
 * The reminder a customer gets the evening before their appointment.
 *
 * Every other appointment message answers something that *happened* — a
 * request, a confirmation, a cancellation — and is queued by the save that did
 * it. A reminder answers the passing of time, and nothing saves then. So it is
 * found by a sweep: the background worker (/api/jobs/tick) calls
 * `queueBookingReminders` on every tick, and what is due goes into the same
 * outbox as the other messages, drained a moment later.
 *
 * The sweep reads the bookings as they are *now* instead of scheduling
 * anything ahead. That keeps it simple and safe: there is nothing to undo when
 * a booking is cancelled or moved — at 18:00 it is just no longer a confirmed
 * booking for that slot — and nothing is lost if the worker was down at 18:00,
 * since the window stays open for hours.
 *
 * A reminder is due when:
 * - the booking is confirmed and has an email address;
 * - it is today or tomorrow, and the shop's clock reads between 18:00 the
 *   evening before and two hours before the slot (bookingEvents.ts);
 * - the customer has not been told about this appointment since that evening
 *   began: a confirmation or a move at 19:00 already says everything a
 *   reminder would, a minute later;
 * - this slot has no reminder yet (the dedupe key, unique in the database).
 *
 * Delivery re-checks the booking one last time — see retry.ts.
 */

/** The most reminders one sweep will queue. A guard against a bug, not a
 * quota: a real day has a handful. */
const MAX_PER_SWEEP = 100

export async function queueBookingReminders({
  now = new Date(),
  payload,
  req,
}: {
  /** The shop's clock. Only tests move it. */
  now?: Date
  payload: Payload
  /** Present when the sweep runs inside a transaction (tests, rehearsals). */
  req?: PayloadRequest
}): Promise<{ queued: number }> {
  const target = req ?? { payload }
  const today = casablancaNow(now).date

  // Today and tomorrow are the only days a window can be open on: it opens the
  // evening before and closes before the slot starts.
  const candidates = await runSql(
    target,
    sql`SELECT id, date, "time", customer_name, customer_email, service_id, service_title
          FROM bookings
         WHERE status = 'confirmed'
           AND COALESCE(customer_email, '') <> ''
           AND date IN (${today}, ${addDays(today, 1)})
         ORDER BY date, "time"
         LIMIT ${MAX_PER_SWEEP}`,
  )

  let queued = 0

  for (const row of candidates) {
    const id = Number(row.id)
    const email = String(row.customer_email ?? '').trim().toLowerCase()
    const slot = { date: String(row.date), time: String(row.time) }
    if (!email || !isReminderWindowOpen(slot, now)) continue

    const change: BookingChange = { event: 'BOOKING_REMINDER', occurrence: reminderOccurrence(slot) }

    // Already queued, which is the case on every tick after the first. Looked
    // up instead of left to the insert's ON CONFLICT, which would still draw an
    // id from the table's sequence each time it refused a row.
    const existing = await runSql(
      target,
      sql`SELECT 1 AS found FROM notifications WHERE dedupe_key = ${bookingDedupeKey(id, change)} LIMIT 1`,
    )
    if (existing[0]) continue

    // The last confirmation or move this address was sent for this booking,
    // unless it never got out (failed) — then the reminder is a second chance.
    const told = (
      await runSql(
        target,
        sql`SELECT extract(epoch FROM max(created_at))::float8 AS at
              FROM notifications
             WHERE recipient_type = 'customer'
               AND recipient_ref = ${email}
               AND dedupe_key LIKE ${`booking:${id}:%`}
               AND type IN ('BOOKING_CONFIRMED', 'BOOKING_RESCHEDULED')
               AND status IN ('pending', 'sent')`,
      )
    )[0]?.at
    const toldAt = told == null ? NaN : Number(told) * 1000
    if (toldSinceWindowOpened(slot.date, Number.isFinite(toldAt) ? new Date(toldAt) : null)) continue

    const outcome = await notifyBookingCustomer({
      booking: {
        customerEmail: email,
        customerName: String(row.customer_name ?? ''),
        date: slot.date,
        id,
        service: row.service_id == null ? null : Number(row.service_id),
        serviceTitle: row.service_title == null ? null : String(row.service_title),
        status: 'confirmed',
        time: slot.time,
      },
      change,
      now,
      payload,
      req,
    })
    if (outcome.created) queued += 1
  }

  return { queued }
}
