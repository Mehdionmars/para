import { isSlotInFuture } from '../bookings'
import type { BookingCustomerEvent } from './types'

/**
 * What a booking change means for the customer, decided in one place.
 *
 * Pure on purpose — no database, no clock beyond the slot check — so the whole
 * decision table is unit-tested, and the collection hook that applies it stays
 * a few lines long.
 */

/** The part of a booking a customer message reads. Every field is optional:
 * the hook receives the stored document, the drain a snapshot, and none of
 * them is guaranteed to carry everything. */
export type BookingDoc = {
  id: number
  customerEmail?: string | null
  customerName?: string | null
  date?: string | null
  service?: number | { id: number } | null
  serviceTitle?: string | null
  status?: string | null
  time?: string | null
  updatedAt?: string | null
}

/**
 * One event worth telling the customer about.
 *
 * `occurrence` is what makes a second, genuine occurrence of the same event
 * possible. A booking can be confirmed, cancelled by mistake, reopened and
 * confirmed again: the customer must hear about the second confirmation, or
 * they would stay convinced the appointment is cancelled. It is the version
 * the change started from (`previousDoc.updatedAt`) — two identical requests
 * racing on the same version share it and collapse into one message, while a
 * later change starts from a newer version and does not.
 */
export type BookingChange = {
  event: BookingCustomerEvent
  occurrence: string
  previousStatus?: string | null
  previousDate?: string
  previousTime?: string
}

/** What is stored with the notification, and what its email is drawn from.
 * A snapshot rather than a reference: a retry must say what the first attempt
 * said, even if the booking has moved on since. */
export type BookingSnapshot = {
  bookingId: number
  customerName: string
  date: string
  time: string
  serviceId: number | null
  serviceTitle: string
  previousStatus?: string | null
  previousDate?: string
  previousTime?: string
}

const version = (doc: BookingDoc | null | undefined): string => {
  const at = doc?.updatedAt ? new Date(doc.updatedAt).getTime() : NaN
  return Number.isFinite(at) ? String(at) : 'v0'
}

/**
 * The customer-facing event a save produces, or null when it produces none.
 *
 *   created as pending        → BOOKING_RECEIVED   (once per booking, ever)
 *   created as confirmed      → BOOKING_CONFIRMED  (a booking taken by phone)
 *   any status → confirmed    → BOOKING_CONFIRMED
 *   any status → cancelled    → BOOKING_CANCELLED
 *   confirmed, date/time moved → BOOKING_RESCHEDULED
 *
 * Reopening (→ pending) and closing (→ done) say nothing: the first is the
 * shop correcting itself, the second needs no message to someone who was
 * there. Saves that touch neither the status nor the slot (a staff note) say
 * nothing either.
 */
export function bookingChange({
  doc,
  operation,
  previousDoc,
}: {
  doc: BookingDoc
  operation: 'create' | 'update'
  previousDoc?: BookingDoc | null
}): BookingChange | null {
  const to = doc.status

  if (operation === 'create') {
    if (to === 'pending') return { event: 'BOOKING_RECEIVED', occurrence: 'once' }
    if (to === 'confirmed') return { event: 'BOOKING_CONFIRMED', occurrence: 'created' }
    return null
  }

  // An update with no "before" cannot be told from a change: say nothing
  // rather than guess.
  if (!previousDoc) return null
  const from = previousDoc.status

  if (from !== to) {
    if (to === 'confirmed') return { event: 'BOOKING_CONFIRMED', occurrence: version(previousDoc), previousStatus: from }
    if (to === 'cancelled') return { event: 'BOOKING_CANCELLED', occurrence: version(previousDoc), previousStatus: from }
    return null
  }

  const moved = previousDoc.date !== doc.date || previousDoc.time !== doc.time
  if (to === 'confirmed' && moved) {
    return {
      event: 'BOOKING_RESCHEDULED',
      occurrence: version(previousDoc),
      previousDate: previousDoc.date ?? undefined,
      previousTime: previousDoc.time ?? undefined,
    }
  }

  return null
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/

export function bookingSnapshot(doc: BookingDoc, change: BookingChange): BookingSnapshot {
  const service = typeof doc.service === 'object' && doc.service ? doc.service.id : doc.service
  return {
    bookingId: doc.id,
    customerName: String(doc.customerName ?? '').trim(),
    date: String(doc.date ?? ''),
    serviceId: typeof service === 'number' ? service : null,
    serviceTitle: String(doc.serviceTitle ?? '').trim(),
    time: String(doc.time ?? ''),
    ...(change.previousStatus ? { previousStatus: change.previousStatus } : {}),
    ...(change.previousDate ? { previousDate: change.previousDate } : {}),
    ...(change.previousTime ? { previousTime: change.previousTime } : {}),
  }
}

/** A stored snapshot read back from the notifications table, or null when it
 * is not one — the row then keeps the plain text it was written with. */
export function readSnapshot(metadata: unknown): BookingSnapshot | null {
  if (!metadata || typeof metadata !== 'object') return null
  const m = metadata as Record<string, unknown>
  if (typeof m.bookingId !== 'number') return null
  if (typeof m.date !== 'string' || !DATE_RE.test(m.date)) return null
  if (typeof m.time !== 'string' || !TIME_RE.test(m.time)) return null

  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    bookingId: m.bookingId,
    customerName: text(m.customerName),
    date: m.date,
    serviceId: typeof m.serviceId === 'number' ? m.serviceId : null,
    serviceTitle: text(m.serviceTitle),
    time: m.time,
    ...(typeof m.previousStatus === 'string' ? { previousStatus: m.previousStatus } : {}),
    ...(typeof m.previousDate === 'string' && DATE_RE.test(m.previousDate) ? { previousDate: m.previousDate } : {}),
    ...(typeof m.previousTime === 'string' && TIME_RE.test(m.previousTime) ? { previousTime: m.previousTime } : {}),
  }
}

/** A message about an appointment that has already started is worth nothing —
 * a confirmation for yesterday, a cancellation of last week's request. */
export const slotHasPassed = (snapshot: Pick<BookingSnapshot, 'date' | 'time'>, now: Date = new Date()): boolean =>
  !isSlotInFuture(snapshot.date, snapshot.time, now)

/** The dedupe key of one customer message. Unique in the database, which is
 * what makes a replayed save send nothing the second time. */
export const bookingDedupeKey = (bookingId: number, change: Pick<BookingChange, 'event' | 'occurrence'>): string =>
  `booking:${bookingId}:${change.event}:${change.occurrence}:email`
