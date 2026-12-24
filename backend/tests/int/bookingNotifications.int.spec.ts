// @vitest-environment node
import { commitTransaction, createLocalReq, getPayload, initTransaction, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { POST as tick } from '@/app/api/jobs/tick/route'
import { bookableDates } from '@/lib/bookings'
import { notifyBookingCustomer } from '@/lib/notifications/bookingCustomer'
import { bookingChange } from '@/lib/notifications/bookingEvents'
import { MAX_ATTEMPTS, retryNotificationDelivery } from '@/lib/notifications/retry'

vi.setConfig({ hookTimeout: 90_000, testTimeout: 60_000 })

type ResendBody = { html?: string; subject: string; text?: string; to: string[] }

let payload: Payload
const EMAIL = 'rdv-client@paradhiver.test'
const realFetch = globalThis.fetch
const resend: ResendBody[] = []
let resendStatus = 200
const created: number[] = []

/** An open day far enough ahead that its slots are in the future whenever the
 * suite runs. */
const futureDay = () => bookableDates()[3]
const PAST_DAY = '2020-01-06'

type Row = {
  attempts: string
  dedupe_key: string
  error: string | null
  id: number
  metadata: Record<string, unknown>
  recipient_ref: string
  recipient_type: string
  status: string
  title: string
  type: string
}

async function make(over: Record<string, unknown> = {}) {
  const booking = await payload.create({
    collection: 'bookings',
    data: {
      customerEmail: EMAIL,
      customerName: 'Amina Test',
      customerPhone: '0600000000',
      date: futureDay(),
      serviceTitle: 'Soin test',
      status: 'pending',
      time: '10:00',
      ...over,
    },
    overrideAccess: true,
  })
  created.push(booking.id)
  return booking
}

const setStatus = (id: number, status: 'cancelled' | 'confirmed' | 'done' | 'pending') =>
  payload.update({ collection: 'bookings', data: { status }, id, overrideAccess: true })

const rowsOf = async (bookingId: number): Promise<Row[]> =>
  (
    await payload.db.pool.query(
      `SELECT id, type, status, recipient_type, recipient_ref, dedupe_key, metadata, attempts, error, title
         FROM notifications WHERE recipient_type = 'customer' AND dedupe_key LIKE $1 ORDER BY id`,
      [`booking:${bookingId}:%`],
    )
  ).rows

const types = async (bookingId: number) => (await rowsOf(bookingId)).map((r) => r.type)
const mailsTo = (address: string) => resend.filter((m) => m.to[0] === address)
const mails = () => mailsTo(EMAIL)

describe('Rendez-vous — messages au client', () => {
  beforeAll(async () => {
    process.env.RESEND_API_KEY = 're_test_key'
    process.env.EMAIL_FROM = "Para d'Hiver <contact@paradhiver.test>"
    process.env.JOBS_SECRET = 'rdv-test-secret'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).startsWith('https://api.resend.com')) {
        if (resendStatus === 200) resend.push(JSON.parse(String(init?.body)) as ResendBody)
        return new Response(JSON.stringify(resendStatus === 200 ? { id: 'msg_1' } : { message: 'boom' }), {
          headers: { 'Content-Type': 'application/json' },
          status: resendStatus,
        })
      }
      return realFetch(input, init)
    })

    payload = await getPayload({ config: await config })
  })

  beforeEach(() => {
    resend.length = 0
    resendStatus = 200
  })

  afterAll(async () => {
    vi.restoreAllMocks()
    for (const id of created) {
      await payload.db.pool.query(`DELETE FROM notifications WHERE dedupe_key LIKE $1`, [`booking:${id}:%`])
      await payload.delete({ collection: 'bookings', id, overrideAccess: true }).catch(() => {})
    }
  })

  describe('mise en file', () => {
    it('une demande créée avec un email met en file « reçue » pour le client, sans rien envoyer encore', async () => {
      const booking = await make()
      const rows = await rowsOf(booking.id)

      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        dedupe_key: `booking:${booking.id}:BOOKING_RECEIVED:once:email`,
        recipient_ref: EMAIL,
        recipient_type: 'customer',
        status: 'pending',
        type: 'BOOKING_RECEIVED',
      })
      expect(rows[0].metadata).toMatchObject({
        bookingId: booking.id,
        customerName: 'Amina Test',
        date: futureDay(),
        serviceTitle: 'Soin test',
        time: '10:00',
      })
      expect(Number(rows[0].attempts)).toBe(0)
      expect(resend).toHaveLength(0)
    })

    it('sans email, personne n’est écrit : le client est joint par téléphone', async () => {
      const booking = await make({ customerEmail: undefined })
      await setStatus(booking.id, 'confirmed')
      await setStatus(booking.id, 'cancelled')
      expect(await rowsOf(booking.id)).toHaveLength(0)
    })

    it('confirmer puis annuler met en file un message pour chacun', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      await setStatus(booking.id, 'cancelled')
      expect(await types(booking.id)).toEqual(['BOOKING_RECEIVED', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED'])
    })

    it('annuler, rouvrir puis reconfirmer prévient chaque fois : le client ne reste pas sur « annulé »', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      await setStatus(booking.id, 'cancelled')
      await setStatus(booking.id, 'pending')
      await setStatus(booking.id, 'confirmed')

      const rows = await rowsOf(booking.id)
      expect(rows.map((r) => r.type)).toEqual([
        'BOOKING_RECEIVED',
        'BOOKING_CONFIRMED',
        'BOOKING_CANCELLED',
        'BOOKING_CONFIRMED',
      ])
      const confirmed = rows.filter((r) => r.type === 'BOOKING_CONFIRMED').map((r) => r.dedupe_key)
      expect(new Set(confirmed).size).toBe(2)
    })

    it('rouvrir et terminer ne disent rien', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      const before = (await rowsOf(booking.id)).length
      await setStatus(booking.id, 'done')
      await setStatus(booking.id, 'pending')
      expect(await rowsOf(booking.id)).toHaveLength(before)
    })

    it('une note interne ne dit rien', async () => {
      const booking = await make()
      const before = (await rowsOf(booking.id)).length
      await payload.update({ collection: 'bookings', data: { staffNote: 'RAS' }, id: booking.id, overrideAccess: true })
      expect(await rowsOf(booking.id)).toHaveLength(before)
    })

    it('déplacer un rendez-vous confirmé met en file « déplacé », avec l’ancien créneau', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      await payload.update({ collection: 'bookings', data: { time: '14:00' }, id: booking.id, overrideAccess: true })

      const row = (await rowsOf(booking.id)).find((r) => r.type === 'BOOKING_RESCHEDULED')
      expect(row).toBeDefined()
      expect(row?.metadata).toMatchObject({ previousTime: '10:00', time: '14:00' })
    })

    it('un créneau déjà passé ne met rien en file : confirmer ou annuler une vieille demande est silencieux', async () => {
      const booking = await make({ date: PAST_DAY })
      await setStatus(booking.id, 'cancelled')
      expect(await rowsOf(booking.id)).toHaveLength(0)
    })

    it('rejouer le même changement ne crée pas de second message', async () => {
      const booking = await make()
      const change = bookingChange({
        doc: { ...booking, status: 'confirmed' },
        operation: 'update',
        previousDoc: booking,
      })!

      const first = await notifyBookingCustomer({ booking: { ...booking, status: 'confirmed' }, change, payload })
      const again = await notifyBookingCustomer({ booking: { ...booking, status: 'confirmed' }, change, payload })

      expect(first).toEqual({ created: true })
      expect(again).toEqual({ created: false, reason: 'duplicate' })
      expect((await rowsOf(booking.id)).filter((r) => r.type === 'BOOKING_CONFIRMED')).toHaveLength(1)
    })
  })

  describe('une panne de notification ne bloque jamais l’enregistrement', () => {
    it('un insert refusé par la base n’annule pas ce qui a été écrit dans la même transaction', async () => {
      const booking = await make()
      const req = await createLocalReq({}, payload)
      await initTransaction(req)

      await payload.update({
        collection: 'bookings',
        data: { staffNote: 'écrit dans la transaction' },
        id: booking.id,
        overrideAccess: true,
        req,
      })

      // Un octet nul est refusé par Postgres : le vrai cas d'un INSERT qui échoue en pleine transaction.
      const poisoned = { ...booking, customerEmail: 'a\u0000b@paradhiver.test', status: 'confirmed' }
      const outcome = await notifyBookingCustomer({
        booking: poisoned,
        change: bookingChange({ doc: poisoned, operation: 'update', previousDoc: booking })!,
        payload,
        req,
      })
      expect(outcome).toEqual({ created: false, reason: 'error' })

      await commitTransaction(req)
      const after = await payload.findByID({ collection: 'bookings', id: booking.id, overrideAccess: true })
      expect(after.staffNote).toBe('écrit dans la transaction')
    })
  })

  describe('envoi par le drain', () => {
    const deliver = async (bookingId: number, type: string) => {
      const row = (await rowsOf(bookingId)).find((r) => r.type === type)!
      return { outcome: await retryNotificationDelivery({ id: row.id, payload }), row }
    }

    it('la demande reçue part avec la mise en page, le créneau et la mention « en attente »', async () => {
      const booking = await make()
      const { outcome, row } = await deliver(booking.id, 'BOOKING_RECEIVED')

      expect(outcome.ok).toBe(true)
      expect(mails()).toHaveLength(1)
      const [mail] = mails()
      expect(mail.subject).toMatch(/^Demande de rendez-vous reçue : /)
      expect(mail.html).toContain('<!doctype html>')
      expect(mail.html).toContain('En attente de confirmation')
      expect(mail.html).toContain('Soin test')
      expect(mail.html).toContain('Nous avons bien reçu votre demande')
      expect(mail.text).toContain('Bonjour Amina Test,')
      expect((await rowsOf(booking.id)).find((r) => r.id === row.id)?.status).toBe('sent')
    })

    it('la confirmation annonce un rendez-vous confirmé, avec l’itinéraire', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      await deliver(booking.id, 'BOOKING_CONFIRMED')

      const [mail] = mails()
      expect(mail.subject).toMatch(/^Rendez-vous confirmé : /)
      expect(mail.html).toContain('Votre rendez-vous est confirmé')
      expect(mail.html).toContain("Voir l'itinéraire")
    })

    it('l’annulation d’une demande parle d’une demande ; celle d’un rendez-vous confirmé, d’un rendez-vous', async () => {
      const request = await make()
      await setStatus(request.id, 'cancelled')
      await deliver(request.id, 'BOOKING_CANCELLED')

      const confirmed = await make({ time: '11:00' })
      await setStatus(confirmed.id, 'confirmed')
      await setStatus(confirmed.id, 'cancelled')
      await deliver(confirmed.id, 'BOOKING_CANCELLED')

      expect(mails()[0].html).toContain('Votre demande de rendez-vous est annulée')
      expect(mails()[1].html).toContain('Votre rendez-vous est annulé')
    })

    it('le message dit ce qui a été décidé, même si le rendez-vous a bougé depuis', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      // Déplacé APRÈS la mise en file de la confirmation, avant son envoi.
      await payload.update({ collection: 'bookings', data: { time: '15:30' }, id: booking.id, overrideAccess: true })

      await deliver(booking.id, 'BOOKING_CONFIRMED')

      const [mail] = mails()
      expect(mail.html).toContain('10:00')
      expect(mail.html).not.toContain('15:30')
    })

    it('une relance après échec renvoie exactement le même email', async () => {
      const booking = await make()
      await setStatus(booking.id, 'confirmed')
      const row = (await rowsOf(booking.id)).find((r) => r.type === 'BOOKING_CONFIRMED')!

      resendStatus = 500
      const failed = await retryNotificationDelivery({ id: row.id, payload })
      expect(failed.ok).toBe(false)
      expect(mails()).toHaveLength(0)

      resendStatus = 200
      const retried = await retryNotificationDelivery({ id: row.id, payload })
      expect(retried.ok).toBe(true)
      expect(mails()).toHaveLength(1)

      const again = await retryNotificationDelivery({ id: row.id, payload })
      expect(!again.ok && again.reason).toBe('already-sent')
      expect(mails()).toHaveLength(1)
    })

    it('un message dont le rendez-vous est passé n’est jamais envoyé : la ligne est close', async () => {
      const inserted = await payload.db.pool.query(
        `INSERT INTO notifications
           (customer_email, recipient_type, recipient_ref, type, channel, status, title, message, metadata,
            dedupe_key, attempts, updated_at, created_at)
         VALUES ($1, 'customer', $1, 'BOOKING_CONFIRMED', 'email', 'pending', 'Titre', 'Corps',
                 $2::jsonb, 'booking:999999:BOOKING_CONFIRMED:passed:email', 0, now(), now())
         RETURNING id`,
        [EMAIL, JSON.stringify({ bookingId: 999999, customerName: 'X', date: PAST_DAY, serviceTitle: 'S', time: '10:00' })],
      )
      created.push(999999)
      const id = Number(inserted.rows[0].id)

      const outcome = await retryNotificationDelivery({ id, payload })

      expect(outcome).toMatchObject({ ok: false, reason: 'delivery-failed', status: 'failed' })
      expect(mails()).toHaveLength(0)
      const row = (await rowsOf(999999)).find((r) => r.id === id)!
      expect(row.status).toBe('failed')
      expect(Number(row.attempts)).toBe(MAX_ATTEMPTS)
      expect(row.error).toContain('Rendez-vous passé')
    })

    it('le drain de /api/jobs/tick envoie les messages en file, une seule fois', async () => {
      // Une adresse à part : le drain emporte aussi tout ce que les autres
      // tests ont laissé en attente, et ne doit pas fausser ce décompte.
      const own = 'rdv-drain@paradhiver.test'
      const booking = await make({ customerEmail: own })
      await setStatus(booking.id, 'confirmed')

      const request = () =>
        new Request('http://localhost/api/jobs/tick', {
          headers: { authorization: 'Bearer rdv-test-secret' },
          method: 'POST',
        })

      const first = await tick(request())
      expect(first.status).toBe(200)
      expect(mailsTo(own).map((m) => m.subject)).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^Demande de rendez-vous reçue : /),
          expect.stringMatching(/^Rendez-vous confirmé : /),
        ]),
      )
      expect(mailsTo(own)).toHaveLength(2)
      expect((await rowsOf(booking.id)).map((r) => r.status)).toEqual(['sent', 'sent'])

      await tick(request())
      expect(mailsTo(own)).toHaveLength(2)
    })
  })
})
