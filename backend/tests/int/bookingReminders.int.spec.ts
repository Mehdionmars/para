// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { POST as tick } from '@/app/api/jobs/tick/route'
import { addDays, casablancaNow } from '@/lib/bookings'
import { notifyBookingCustomer } from '@/lib/notifications/bookingCustomer'
import { reminderOccurrence } from '@/lib/notifications/bookingEvents'
import * as reminders from '@/lib/notifications/bookingReminders'
import { MAX_ATTEMPTS, retryNotificationDelivery } from '@/lib/notifications/retry'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

type ResendBody = { html?: string; subject: string; text?: string; to: string[] }

type Row = {
  attempts: string
  dedupe_key: string
  error: string | null
  id: number
  metadata: Record<string, unknown>
  recipient_ref: string
  status: string
  title: string
  type: string
}

let payload: Payload
const realFetch = globalThis.fetch
const resend: ResendBody[] = []
const created: number[] = []
let counter = 0

/** Far enough ahead that the real clock never makes it a past slot, whenever
 * the suite runs. The sweep's clock is moved around it instead. */
const DAY = addDays(casablancaNow().date, 40)
const EVE = addDays(DAY, -1)

/**
 * The instant at which the shop's wall clock reads `hhmm` on `date`. Found by
 * trial, so it holds whatever offset Casablanca has that day (UTC+1, or UTC+0
 * during Ramadan).
 */
function shopAt(date: string, hhmm: string): Date {
  const minutes = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
  for (const offset of [60, 0]) {
    const at = new Date(Date.parse(`${date}T00:00:00Z`) + (minutes - offset) * 60_000)
    const local = casablancaNow(at)
    if (local.date === date && local.minutes === minutes) return at
  }
  throw new Error(`Heure de Casablanca introuvable : ${date} ${hhmm}`)
}

// One address per booking: the drain delivers whatever is pending anywhere in
// the database, so each test counts only the mail addressed to its own client.
const uniqueEmail = () => `rappel-${process.pid}-${++counter}@paradhiver.test`

async function make(over: Record<string, unknown> = {}) {
  const booking = await payload.create({
    collection: 'bookings',
    data: {
      customerEmail: uniqueEmail(),
      customerName: 'Amina Test',
      customerPhone: '0600000000',
      date: DAY,
      serviceTitle: 'Soin test',
      status: 'confirmed',
      time: '14:00',
      ...over,
    },
    overrideAccess: true,
  })
  created.push(booking.id)
  return booking
}

const rowsOf = async (bookingId: number): Promise<Row[]> =>
  (
    await payload.db.pool.query(
      `SELECT id, type, status, recipient_ref, dedupe_key, metadata, attempts, error, title
         FROM notifications WHERE recipient_type = 'customer' AND dedupe_key LIKE $1 ORDER BY id`,
      [`booking:${bookingId}:%`],
    )
  ).rows

const remindersOf = async (bookingId: number) => (await rowsOf(bookingId)).filter((r) => r.type === 'BOOKING_REMINDER')
const mailsTo = (address: string) => resend.filter((m) => m.to[0] === address)
const sweep = (now: Date) => reminders.queueBookingReminders({ now, payload })

const setStatus = (id: number, status: 'cancelled' | 'confirmed' | 'done' | 'pending') =>
  payload.update({ collection: 'bookings', data: { status }, id, overrideAccess: true })

/** Pretends the confirmation (or move) was queued at `at`. */
const stamp = (bookingId: number, type: 'BOOKING_CONFIRMED' | 'BOOKING_RESCHEDULED', at: Date, status = 'pending') =>
  payload.db.pool.query(
    `UPDATE notifications SET created_at = $3, status = $4::"enum_notifications_status", attempts = $5
      WHERE dedupe_key LIKE $1 AND type::text = $2`,
    [`booking:${bookingId}:%`, type, at, status, status === 'failed' ? MAX_ATTEMPTS : 0],
  )

const idSequence = async () =>
  Number((await payload.db.pool.query('SELECT last_value FROM notifications_id_seq')).rows[0].last_value)

const tickRequest = () =>
  new Request('http://localhost/api/jobs/tick', {
    headers: { authorization: 'Bearer rappel-test-secret' },
    method: 'POST',
  })

describe('Rendez-vous — rappel la veille', () => {
  beforeAll(async () => {
    process.env.RESEND_API_KEY = 're_test_key'
    process.env.EMAIL_FROM = "Para d'Hiver <contact@paradhiver.test>"
    process.env.JOBS_SECRET = 'rappel-test-secret'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).startsWith('https://api.resend.com')) {
        resend.push(JSON.parse(String(init?.body)) as ResendBody)
        return new Response(JSON.stringify({ id: 'msg_1' }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        })
      }
      return realFetch(input, init)
    })

    payload = await getPayload({ config: await config })
  })

  beforeEach(() => {
    resend.length = 0
  })

  afterEach(async () => {
    vi.useRealTimers()
    for (const id of created.splice(0)) {
      await payload.db.pool.query(`DELETE FROM notifications WHERE dedupe_key LIKE $1`, [`booking:${id}:%`])
      await payload.delete({ collection: 'bookings', id, overrideAccess: true }).catch(() => {})
    }
  })

  afterAll(() => {
    vi.restoreAllMocks()
  })

  describe('mise en file', () => {
    it('un rendez-vous confirmé reçoit son rappel le soir d’avant, avec son créneau et son service', async () => {
      const booking = await make()
      const result = await sweep(shopAt(EVE, '19:00'))

      expect(result).toEqual({ queued: 1 })
      const rows = await remindersOf(booking.id)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        dedupe_key: `booking:${booking.id}:BOOKING_REMINDER:${DAY}T14:00:email`,
        recipient_ref: booking.customerEmail,
        status: 'pending',
      })
      expect(rows[0].title).toMatch(/^Rappel de votre rendez-vous : .+ à 14:00$/)
      expect(rows[0].metadata).toMatchObject({ bookingId: booking.id, date: DAY, serviceTitle: 'Soin test', time: '14:00' })
      expect(mailsTo(booking.customerEmail!)).toHaveLength(0)
    })

    it('rien avant 18:00 la veille, le rappel dès 18:00', async () => {
      const booking = await make()

      expect(await sweep(shopAt(EVE, '17:59'))).toEqual({ queued: 0 })
      expect(await remindersOf(booking.id)).toHaveLength(0)

      expect(await sweep(shopAt(EVE, '18:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(booking.id)).toHaveLength(1)
    })

    it('un balayage par minute n’en met qu’un en file, et ne consomme pas un identifiant à chaque passage', async () => {
      const booking = await make()

      expect(await sweep(shopAt(EVE, '19:00'))).toEqual({ queued: 1 })
      const after = await idSequence()

      for (const minute of ['19:01', '19:02', '19:03', '23:00']) {
        expect(await sweep(shopAt(EVE, minute))).toEqual({ queued: 0 })
      }
      expect(await remindersOf(booking.id)).toHaveLength(1)
      expect(await idSequence()).toBe(after)
    })

    it('rien pour un rendez-vous en attente, annulé ou terminé', async () => {
      const pending = await make({ status: 'pending', time: '10:00' })
      const cancelled = await make({ status: 'cancelled', time: '11:00' })
      const done = await make({ status: 'done', time: '12:00' })

      expect(await sweep(shopAt(EVE, '19:00'))).toEqual({ queued: 0 })
      for (const booking of [pending, cancelled, done]) expect(await remindersOf(booking.id)).toHaveLength(0)
    })

    it('rien pour un rendez-vous confirmé sans adresse email', async () => {
      const booking = await make({ customerEmail: undefined })

      expect(await sweep(shopAt(EVE, '19:00'))).toEqual({ queued: 0 })
      expect(await rowsOf(booking.id)).toHaveLength(0)
    })

    it('ne regarde que le jour même et le lendemain', async () => {
      const soon = await make({ time: '10:00' })
      const later = await make({ date: addDays(DAY, 3), time: '10:00' })

      expect(await sweep(shopAt(EVE, '19:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(soon.id)).toHaveLength(1)
      expect(await remindersOf(later.id)).toHaveLength(0)
    })

    it('rattrape un balayage manqué la veille : le matin même, pour un rendez-vous de l’après-midi', async () => {
      const afternoon = await make({ time: '17:30' })
      const early = await make({ time: '09:30' })

      expect(await sweep(shopAt(DAY, '08:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(afternoon.id)).toHaveLength(1)
      // 09:30 se rappelait jusqu’à 07:30 : trop tard, on ne dérange plus.
      expect(await remindersOf(early.id)).toHaveLength(0)
    })

    it('se referme deux heures avant le rendez-vous', async () => {
      const booking = await make({ time: '14:00' })

      expect(await sweep(shopAt(DAY, '12:01'))).toEqual({ queued: 0 })
      expect(await remindersOf(booking.id)).toHaveLength(0)

      expect(await sweep(shopAt(DAY, '12:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(booking.id)).toHaveLength(1)
    })

    it('l’insertion lit la même horloge que le balayage : un créneau déjà commencé à cette heure-là ne reçoit rien', async () => {
      const booking = await make({ time: '14:00' })
      const change = { event: 'BOOKING_REMINDER' as const, occurrence: reminderOccurrence({ date: DAY, time: '14:00' }) }

      expect(await notifyBookingCustomer({ booking, change, now: shopAt(DAY, '14:30'), payload })).toEqual({
        created: false,
        reason: 'passed',
      })
      expect(await remindersOf(booking.id)).toHaveLength(0)

      expect(await notifyBookingCustomer({ booking, change, now: shopAt(DAY, '13:30'), payload })).toEqual({
        created: true,
      })
      expect(await remindersOf(booking.id)).toHaveLength(1)
    })

    it('un rendez-vous déplacé reçoit un rappel pour chaque créneau, et un seul chacun', async () => {
      const booking = await make({ time: '10:00' })
      await sweep(shopAt(EVE, '19:00'))

      await payload.update({ collection: 'bookings', data: { time: '15:30' }, id: booking.id, overrideAccess: true })
      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 1 })
      expect(await sweep(shopAt(EVE, '20:01'))).toEqual({ queued: 0 })

      expect((await remindersOf(booking.id)).map((r) => r.dedupe_key)).toEqual([
        `booking:${booking.id}:BOOKING_REMINDER:${DAY}T10:00:email`,
        `booking:${booking.id}:BOOKING_REMINDER:${DAY}T15:30:email`,
      ])
    })
  })

  describe('déjà prévenu depuis 18:00 la veille', () => {
    it('une confirmation envoyée après 18:00 la veille tient lieu de rappel', async () => {
      const booking = await make()
      await stamp(booking.id, 'BOOKING_CONFIRMED', shopAt(EVE, '19:30'))

      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 0 })
      expect(await remindersOf(booking.id)).toHaveLength(0)
    })

    it('une confirmation d’avant 18:00 la veille ne tient pas lieu de rappel', async () => {
      const booking = await make()
      await stamp(booking.id, 'BOOKING_CONFIRMED', shopAt(EVE, '17:59'))

      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(booking.id)).toHaveLength(1)
    })

    it('un déplacement annoncé après 18:00 la veille tient lieu de rappel', async () => {
      const booking = await make({ time: '10:00' })
      await payload.update({ collection: 'bookings', data: { time: '15:30' }, id: booking.id, overrideAccess: true })
      await stamp(booking.id, 'BOOKING_CONFIRMED', shopAt(addDays(EVE, -5), '10:00'))
      await stamp(booking.id, 'BOOKING_RESCHEDULED', shopAt(EVE, '19:30'))

      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 0 })
      expect(await remindersOf(booking.id)).toHaveLength(0)
    })

    it('une confirmation qui n’est jamais partie ne dispense pas du rappel : c’est une seconde chance', async () => {
      const booking = await make()
      await stamp(booking.id, 'BOOKING_CONFIRMED', shopAt(EVE, '19:30'), 'failed')

      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 1 })
      expect(await remindersOf(booking.id)).toHaveLength(1)
    })

    it('une confirmation partie à une autre adresse ne compte pas : la bonne adresse est rappelée', async () => {
      const booking = await make()
      await stamp(booking.id, 'BOOKING_CONFIRMED', shopAt(EVE, '19:30'), 'sent')
      const corrected = uniqueEmail()
      await payload.update({
        collection: 'bookings',
        data: { customerEmail: corrected },
        id: booking.id,
        overrideAccess: true,
      })

      expect(await sweep(shopAt(EVE, '20:00'))).toEqual({ queued: 1 })
      expect((await remindersOf(booking.id))[0].recipient_ref).toBe(corrected)
    })
  })

  describe('envoi par le drain', () => {
    const queueOne = async (over: Record<string, unknown> = {}) => {
      const booking = await make(over)
      await sweep(shopAt(EVE, '19:00'))
      const [row] = await remindersOf(booking.id)
      return { booking, row }
    }

    it('le rappel part avec la mise en page, la date, l’itinéraire et le numéro', async () => {
      const { booking, row } = await queueOne()

      const outcome = await retryNotificationDelivery({ id: row.id, payload })

      expect(outcome.ok).toBe(true)
      const [mail] = mailsTo(booking.customerEmail!)
      expect(mail.subject).toMatch(/^Rappel de votre rendez-vous : .+ à 14:00$/)
      expect(mail.html).toContain('<!doctype html>')
      expect(mail.html).toContain('Rappel de votre rendez-vous')
      expect(mail.html).toContain('Soin test')
      expect(mail.html).toContain("Voir l'itinéraire")
      expect(mail.html).toContain('href="tel:+212619969007"')
      expect(mail.html).not.toMatch(/pondez|pondant|demain/i)
      expect(mail.text).toContain('Bonjour Amina Test,')
      expect((await remindersOf(booking.id))[0].status).toBe('sent')
    })

    it.each(['cancelled', 'done', 'pending'] as const)(
      'un rendez-vous passé « %s » entre la mise en file et l’envoi : rien ne part, la ligne est close',
      async (status) => {
        const { booking, row } = await queueOne()
        await setStatus(booking.id, status)

        const outcome = await retryNotificationDelivery({ id: row.id, payload })

        expect(outcome).toMatchObject({ ok: false, reason: 'delivery-failed', status: 'failed' })
        expect(mailsTo(booking.customerEmail!).filter((m) => /^Rappel/.test(m.subject))).toHaveLength(0)

        const [closed] = await remindersOf(booking.id)
        expect(closed.status).toBe('failed')
        expect(Number(closed.attempts)).toBe(MAX_ATTEMPTS)
        expect(closed.error).toContain('annulé ou déplacé')

        // Close, donc plus jamais repris : ni par une relance, ni par le drain.
        const again = await retryNotificationDelivery({ id: row.id, payload })
        expect(!again.ok && again.reason).toBe('max-attempts')
      },
    )

    it('un rendez-vous déplacé entre la mise en file et l’envoi : le rappel de l’ancien créneau ne part pas', async () => {
      const { booking, row } = await queueOne({ time: '10:00' })
      await payload.update({ collection: 'bookings', data: { time: '15:30' }, id: booking.id, overrideAccess: true })

      const outcome = await retryNotificationDelivery({ id: row.id, payload })

      expect(outcome).toMatchObject({ ok: false, reason: 'delivery-failed', status: 'failed' })
      expect(mailsTo(booking.customerEmail!).filter((m) => /^Rappel/.test(m.subject))).toHaveLength(0)
    })

    it('un rappel déjà envoyé ne repart pas, même relancé', async () => {
      const { booking, row } = await queueOne()
      const sent = await retryNotificationDelivery({ id: row.id, payload })
      expect(sent.ok).toBe(true)

      const again = await retryNotificationDelivery({ id: row.id, payload })
      expect(!again.ok && again.reason).toBe('already-sent')
      expect(mailsTo(booking.customerEmail!).filter((m) => /^Rappel/.test(m.subject))).toHaveLength(1)
    })
  })

  describe('/api/jobs/tick', () => {
    it('met le rappel en file puis l’envoie dans le même passage, et le compte dans la réponse', async () => {
      const booking = await make()
      const own = booking.customerEmail!

      // Ce qui est déjà dû à l’horloge réelle part d’abord : la confirmation de ce rendez-vous.
      const flush = await tick(tickRequest())
      expect((await flush.json()).reminders).toEqual({ queued: 0 })
      resend.length = 0

      vi.useFakeTimers({ now: shopAt(EVE, '19:00'), toFake: ['Date'] })
      const first = await tick(tickRequest())
      expect(first.status).toBe(200)
      expect((await first.json()).reminders).toEqual({ queued: 1 })

      expect(mailsTo(own)).toHaveLength(1)
      expect(mailsTo(own)[0].subject).toMatch(/^Rappel de votre rendez-vous : /)
      expect((await remindersOf(booking.id)).map((r) => r.status)).toEqual(['sent'])

      // La minute suivante, rien de plus.
      vi.setSystemTime(shopAt(EVE, '19:01'))
      expect((await (await tick(tickRequest())).json()).reminders).toEqual({ queued: 0 })
      expect(mailsTo(own)).toHaveLength(1)
    })

    it('un balayage qui échoue est journalisé et n’empêche pas d’envoyer ce qui est déjà dû', async () => {
      const own = uniqueEmail()
      const booking = await make({ customerEmail: own, status: 'pending' })
      const sweepFails = vi.spyOn(reminders, 'queueBookingReminders').mockRejectedValue(new Error('balayage en panne'))

      try {
        const res = await tick(tickRequest())

        expect(res.status).toBe(200)
        expect((await res.json()).reminders).toEqual({ queued: 0 })
        expect(sweepFails).toHaveBeenCalledTimes(1)
        expect(mailsTo(own).map((m) => m.subject)).toEqual([expect.stringMatching(/^Demande de rendez-vous reçue : /)])
        expect((await rowsOf(booking.id)).map((r) => r.status)).toEqual(['sent'])
      } finally {
        sweepFails.mockRestore()
      }
    })

    it('sans fournisseur d’email, le balayage ne tourne pas : un rappel qui attend un fournisseur serait périmé', async () => {
      for (const key of ['RESEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_API_URL', 'EMAIL_API_KEY']) {
        vi.stubEnv(key, '')
      }
      const sweepRuns = vi.spyOn(reminders, 'queueBookingReminders').mockResolvedValue({ queued: 99 })

      try {
        const res = await tick(tickRequest())

        expect(res.status).toBe(200)
        expect((await res.json()).reminders).toEqual({ queued: 0 })
        expect(sweepRuns).not.toHaveBeenCalled()
      } finally {
        sweepRuns.mockRestore()
        vi.unstubAllEnvs()
      }
    })
  })
})
