import { addDays, casablancaNow, isSlotInFuture, slotMinutes } from '../bookings'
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
 *
 * A reminder is the one event no save produces — see bookingReminders.ts. Its
 * occurrence is the slot it is about, so each appointment gets one, and an
 * appointment that moves gets one for its new slot.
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

/*
 * The reminder's window. The sweep that queues reminders is in
 * bookingReminders.ts; what it asks of the clock is decided here, in pure
 * functions, so every edge of it can be tested without a database.
 *
 * Times are the shop's wall clock (Casablanca), like every date in
 * lib/bookings.ts.
 */

/** Hour of the evening before at which a reminder becomes due. */
export const REMINDER_HOUR = 18

/** Reminders stop this many minutes before the appointment: past that, one is
 * noise — the customer is on the way, or has made other plans. */
export const REMINDER_CUTOFF_MINUTES = 120

/** A Casablanca date and a time of day as one number — minutes on the shop's
 * wall clock — so "is it past 18:00 the evening before" is a plain comparison. */
const wallMinutes = (date: string, minutes: number): number => Date.parse(`${date}T00:00:00Z`) / 60_000 + minutes

const shopMinutes = (at: Date): number => {
  const local = casablancaNow(at)
  return wallMinutes(local.date, local.minutes)
}

/** When the reminder of an appointment on `date` becomes due. */
export const reminderOpensAt = (date: string): number => wallMinutes(addDays(date, -1), REMINDER_HOUR * 60)

/** When it stops being worth sending. */
export const reminderClosesAt = (date: string, time: string): number =>
  wallMinutes(date, slotMinutes(time) - REMINDER_CUTOFF_MINUTES)

export function isReminderWindowOpen(slot: { date: string; time: string }, now: Date = new Date()): boolean {
  const at = shopMinutes(now)
  return at >= reminderOpensAt(slot.date) && at <= reminderClosesAt(slot.date, slot.time)
}

/** Whether the customer's last message about this appointment (a confirmation
 * or a move) came after the reminder window opened — in which case it already
 * serves as the reminder. */
export function toldSinceWindowOpened(date: string, lastTold: Date | null): boolean {
  return lastTold !== null && shopMinutes(lastTold) >= reminderOpensAt(date)
}

/** What makes one reminder distinct from another for the same booking: the
 * slot. A booking that moves is reminded about its new slot. */
export const reminderOccurrence = (slot: { date: string; time: string }): string => `${slot.date}T${slot.time}`
