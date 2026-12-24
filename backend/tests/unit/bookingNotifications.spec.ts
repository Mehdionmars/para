import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildBookingEmail, bookingEmailContent, SHOP_MAP_URL } from '@/lib/notifications/bookingEmail'
import {
  bookingChange,
  bookingDedupeKey,
  bookingSnapshot,
  readSnapshot,
  slotHasPassed,
  type BookingDoc,
  type BookingSnapshot,
} from '@/lib/notifications/bookingEvents'
import { BOOKING_CUSTOMER_EVENTS, NOTIFICATION_EVENTS, type BookingCustomerEvent } from '@/lib/notifications/types'

// The links in the emails are built from FRONTEND_URL; pin it so the
// expectations do not depend on whatever the machine running the tests has.
const env = { ...process.env }
beforeAll(() => {
  process.env.FRONTEND_URL = 'https://paradhiver.ma'
})
afterAll(() => {
  process.env = { ...env }
})

const V1 = '2026-12-20T10:00:00.000Z'
const V2 = '2026-12-20T11:30:00.000Z'

const booking = (over: Partial<BookingDoc> = {}): BookingDoc => ({
  customerEmail: 'amina@paradhiver.test',
  customerName: 'Amina Test',
  date: '2026-12-26',
  id: 7,
  service: 3,
  serviceTitle: 'Soin du visage',
  status: 'pending',
  time: '15:30',
  updatedAt: V2,
  ...over,
})

describe('Rendez-vous — quel message pour quel changement', () => {
  it('une demande créée en attente est « reçue », une seule fois pour toute la vie du rendez-vous', () => {
    expect(bookingChange({ doc: booking(), operation: 'create' })).toEqual({
      event: 'BOOKING_RECEIVED',
      occurrence: 'once',
    })
  })

  it('un rendez-vous pris par téléphone et créé confirmé est confirmé', () => {
    expect(bookingChange({ doc: booking({ status: 'confirmed' }), operation: 'create' })).toEqual({
      event: 'BOOKING_CONFIRMED',
      occurrence: 'created',
    })
  })

  it('un rendez-vous créé annulé ou terminé ne dit rien', () => {
    expect(bookingChange({ doc: booking({ status: 'cancelled' }), operation: 'create' })).toBeNull()
    expect(bookingChange({ doc: booking({ status: 'done' }), operation: 'create' })).toBeNull()
  })

  it('passer en confirmé confirme, et retient le statut de départ', () => {
    const change = bookingChange({
      doc: booking({ status: 'confirmed' }),
      operation: 'update',
      previousDoc: booking({ status: 'pending', updatedAt: V1 }),
    })
    expect(change).toMatchObject({ event: 'BOOKING_CONFIRMED', previousStatus: 'pending' })
  })

  it('passer en annulé annule, qu’on parte d’une demande ou d’un rendez-vous confirmé', () => {
    for (const from of ['pending', 'confirmed']) {
      const change = bookingChange({
        doc: booking({ status: 'cancelled' }),
        operation: 'update',
        previousDoc: booking({ status: from, updatedAt: V1 }),
      })
      expect(change).toMatchObject({ event: 'BOOKING_CANCELLED', previousStatus: from })
    }
  })

  it('rouvrir (retour en attente) et terminer ne disent rien', () => {
    expect(
      bookingChange({ doc: booking({ status: 'pending' }), operation: 'update', previousDoc: booking({ status: 'cancelled' }) }),
    ).toBeNull()
    expect(
      bookingChange({ doc: booking({ status: 'done' }), operation: 'update', previousDoc: booking({ status: 'confirmed' }) }),
    ).toBeNull()
  })

  it('déplacer un rendez-vous confirmé annonce le nouveau créneau et rappelle l’ancien', () => {
    const change = bookingChange({
      doc: booking({ date: '2026-12-28', status: 'confirmed', time: '10:00' }),
      operation: 'update',
      previousDoc: booking({ date: '2026-12-26', status: 'confirmed', time: '15:30', updatedAt: V1 }),
    })
    expect(change).toMatchObject({
      event: 'BOOKING_RESCHEDULED',
      previousDate: '2026-12-26',
      previousTime: '15:30',
    })
  })

  it('déplacer en même temps qu’on confirme n’envoie que la confirmation, avec le nouveau créneau', () => {
    const change = bookingChange({
      doc: booking({ date: '2026-12-28', status: 'confirmed', time: '10:00' }),
      operation: 'update',
      previousDoc: booking({ date: '2026-12-26', status: 'pending', time: '15:30' }),
    })
    expect(change?.event).toBe('BOOKING_CONFIRMED')
  })

  it('déplacer une simple demande ne dit rien : le client n’a pas encore de créneau tenu', () => {
    expect(
      bookingChange({
        doc: booking({ time: '10:00' }),
        operation: 'update',
        previousDoc: booking({ time: '15:30' }),
      }),
    ).toBeNull()
  })

  it('modifier une note interne ne dit rien', () => {
    expect(
      bookingChange({
        doc: booking({ status: 'confirmed' }),
        operation: 'update',
        previousDoc: booking({ status: 'confirmed', updatedAt: V1 }),
      }),
    ).toBeNull()
  })

  it('une mise à jour sans état précédent ne devine rien', () => {
    expect(bookingChange({ doc: booking({ status: 'confirmed' }), operation: 'update' })).toBeNull()
    expect(bookingChange({ doc: booking({ status: 'confirmed' }), operation: 'update', previousDoc: null })).toBeNull()
  })
})

describe('Rendez-vous — clé d’idempotence', () => {
  const confirm = (previous: string) =>
    bookingChange({
      doc: booking({ status: 'confirmed' }),
      operation: 'update',
      previousDoc: booking({ status: 'pending', updatedAt: previous }),
    })!

  it('deux requêtes identiques parties de la même version partagent une clé : un seul message', () => {
    expect(bookingDedupeKey(7, confirm(V1))).toBe(bookingDedupeKey(7, confirm(V1)))
  })

  it('une seconde confirmation, après annulation et réouverture, a sa propre clé', () => {
    expect(bookingDedupeKey(7, confirm(V1))).not.toBe(bookingDedupeKey(7, confirm(V2)))
  })

  it('la clé distingue le rendez-vous et l’événement', () => {
    const received = bookingChange({ doc: booking(), operation: 'create' })!
    expect(bookingDedupeKey(7, confirm(V1))).not.toBe(bookingDedupeKey(8, confirm(V1)))
    expect(bookingDedupeKey(7, confirm(V1))).not.toBe(bookingDedupeKey(7, received))
  })

  it('ne recoupe jamais la clé de l’alerte envoyée à l’équipe', () => {
    const received = bookingChange({ doc: booking(), operation: 'create' })!
    // lib/notifications/booking.ts : `booking:<id>:BOOKING_REQUESTED:<canal>`
    expect(bookingDedupeKey(7, received)).toBe('booking:7:BOOKING_RECEIVED:once:email')
    expect(bookingDedupeKey(7, received)).not.toMatch(/BOOKING_REQUESTED/)
  })

  it('une date de version illisible ne casse pas la clé', () => {
    const change = bookingChange({
      doc: booking({ status: 'confirmed' }),
      operation: 'update',
      previousDoc: booking({ status: 'pending', updatedAt: 'pas une date' }),
    })!
    expect(bookingDedupeKey(7, change)).toBe('booking:7:BOOKING_CONFIRMED:v0:email')
  })
})

describe('Rendez-vous — instantané conservé avec le message', () => {
  const change = bookingChange({
    doc: booking({ date: '2026-12-28', status: 'confirmed', time: '10:00' }),
    operation: 'update',
    previousDoc: booking({ date: '2026-12-26', status: 'confirmed', time: '15:30' }),
  })!

  it('reprend le rendez-vous tel qu’il est au moment du changement', () => {
    expect(bookingSnapshot(booking({ date: '2026-12-28', time: '10:00' }), change)).toEqual({
      bookingId: 7,
      customerName: 'Amina Test',
      date: '2026-12-28',
      previousDate: '2026-12-26',
      previousTime: '15:30',
      serviceId: 3,
      serviceTitle: 'Soin du visage',
      time: '10:00',
    })
  })

  it('lit le service qu’il soit un identifiant ou un objet peuplé, ou absent', () => {
    expect(bookingSnapshot(booking({ service: { id: 9 } }), change).serviceId).toBe(9)
    expect(bookingSnapshot(booking({ service: null }), change).serviceId).toBeNull()
  })

  it('se relit tel quel depuis la base', () => {
    const snapshot = bookingSnapshot(booking({ date: '2026-12-28', time: '10:00' }), change)
    expect(readSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
  })

  it('refuse ce qui n’est pas un instantané : la ligne garde alors son texte', () => {
    expect(readSnapshot(null)).toBeNull()
    expect(readSnapshot('x')).toBeNull()
    expect(readSnapshot({})).toBeNull()
    expect(readSnapshot({ bookingId: 1, date: '26/12/2026', time: '15:30' })).toBeNull()
    expect(readSnapshot({ bookingId: 1, date: '2026-12-26', time: '3pm' })).toBeNull()
    expect(readSnapshot({ bookingId: '1', date: '2026-12-26', time: '15:30' })).toBeNull()
  })
})

describe('Rendez-vous — créneau déjà passé', () => {
  // 24 décembre 2026, 12:00 UTC = 13:00 à Casablanca.
  const now = new Date('2026-12-24T12:00:00Z')

  it('un créneau du jour qui n’a pas commencé est à venir, un créneau commencé est passé', () => {
    expect(slotHasPassed({ date: '2026-12-24', time: '14:00' }, now)).toBe(false)
    expect(slotHasPassed({ date: '2026-12-24', time: '12:00' }, now)).toBe(true)
  })

  it('la veille est passée, le lendemain est à venir', () => {
    expect(slotHasPassed({ date: '2026-12-23', time: '17:30' }, now)).toBe(true)
    expect(slotHasPassed({ date: '2026-12-25', time: '09:30' }, now)).toBe(false)
  })
})

const snap = (over: Partial<BookingSnapshot> = {}): BookingSnapshot => ({
  bookingId: 7,
  customerName: 'Amina Test',
  date: '2026-12-26',
  serviceId: 3,
  serviceTitle: 'Soin du visage',
  time: '15:30',
  ...over,
})

describe('Rendez-vous — ce que dit chaque email', () => {
  it('reçue : dit que ce n’est pas encore confirmé, et que le créneau est tenu', () => {
    const c = bookingEmailContent('BOOKING_RECEIVED', snap())
    expect(c.subject).toBe('Demande de rendez-vous reçue : samedi 26 décembre à 15:30')
    expect(c.badge).toEqual({ label: 'En attente de confirmation', tone: 'pending' })
    expect(c.message).toContain('le créneau vous est réservé')
    expect(c.message).toContain('nouvel email')
    expect(c.slot).toBe('Samedi 26 décembre · 15:30')
    expect(c.cta).toBeUndefined()
  })

  it('confirmée : annonce la date, l’heure et le lieu, avec l’itinéraire', () => {
    const c = bookingEmailContent('BOOKING_CONFIRMED', snap())
    expect(c.subject).toBe('Rendez-vous confirmé : samedi 26 décembre à 15:30')
    expect(c.heading).toBe('Votre rendez-vous est confirmé')
    expect(c.badge.tone).toBe('confirmed')
    expect(c.rows).toEqual([
      { label: 'Service', value: 'Soin du visage' },
      { label: 'Lieu', value: "Para d'Hiver, 4A Allée des Amandiers, Aïn Sebaâ, Casablanca 20000" },
    ])
    expect(c.cta).toEqual({ label: "Voir l'itinéraire", url: SHOP_MAP_URL })
  })

  it('annulée : une demande jamais confirmée reste une « demande », pas un « rendez-vous »', () => {
    const request = bookingEmailContent('BOOKING_CANCELLED', snap({ previousStatus: 'pending' }))
    expect(request.heading).toBe('Votre demande de rendez-vous est annulée')
    expect(request.message).toContain('Votre demande de rendez-vous du samedi 26 décembre à 15:30 est annulée.')
    expect(request.subject).toBe('Demande de rendez-vous annulée : samedi 26 décembre à 15:30')

    const confirmed = bookingEmailContent('BOOKING_CANCELLED', snap({ previousStatus: 'confirmed' }))
    expect(confirmed.heading).toBe('Votre rendez-vous est annulé')
    expect(confirmed.message).toContain('Votre rendez-vous du samedi 26 décembre à 15:30 est annulé.')
    expect(confirmed.subject).toBe('Rendez-vous annulé : samedi 26 décembre à 15:30')
  })

  it('annulée : propose de reprendre rendez-vous pour le même service', () => {
    const c = bookingEmailContent('BOOKING_CANCELLED', snap({ previousStatus: 'confirmed' }))
    expect(c.badge.tone).toBe('cancelled')
    expect(c.slotStruck).toBe(true)
    expect(c.cta?.url).toBe('https://paradhiver.ma/services/3/reserver')
    expect(bookingEmailContent('BOOKING_CANCELLED', snap({ serviceId: null })).cta?.url).toBe('https://paradhiver.ma/services')
  })

  it('déplacée : met le nouveau créneau en avant et barre l’ancien', () => {
    const c = bookingEmailContent(
      'BOOKING_RESCHEDULED',
      snap({ date: '2026-12-28', previousDate: '2026-12-26', previousTime: '15:30', time: '10:00' }),
    )
    expect(c.subject).toBe('Rendez-vous déplacé : lundi 28 décembre à 10:00')
    expect(c.slot).toBe('Lundi 28 décembre · 10:00')
    expect(c.rows).toContainEqual({ label: 'Ancien créneau', strike: true, value: 'Samedi 26 décembre à 15:30' })
  })

  it('sans service connu, aucune ligne « Service » vide', () => {
    const c = bookingEmailContent('BOOKING_CONFIRMED', snap({ serviceTitle: '' }))
    expect(c.rows.map((r) => r.label)).toEqual(['Lieu'])
  })

  it('chaque événement client a un contenu', () => {
    for (const event of BOOKING_CUSTOMER_EVENTS) {
      expect(bookingEmailContent(event, snap({ previousStatus: 'pending' })).subject).toBeTruthy()
    }
  })

  it('l’itinéraire est celui que la page des magasins du site propose déjà', () => {
    expect(SHOP_MAP_URL).toBe(
      'https://www.google.com/maps/search/?api=1&query=4A%20All%C3%A9e%20des%20Amandiers%2C%20A%C3%AFn%20Seba%C3%A2%2C%20Casablanca%2020000',
    )
  })
})

describe('Rendez-vous — mise en page de l’email', () => {
  const mail = (event: BookingCustomerEvent = 'BOOKING_CONFIRMED', s = snap()) =>
    buildBookingEmail(event, s, 'amina@paradhiver.test')

  it('porte le sujet, le destinataire, le HTML et le texte', () => {
    const m = mail()
    expect(m.to).toBe('amina@paradhiver.test')
    expect(m.subject).toBe('Rendez-vous confirmé : samedi 26 décembre à 15:30')
    expect(m.template).toBe('booking-confirmed')
    expect(m.html).toContain('<!doctype html>')
    expect(m.text).toContain('Samedi 26 décembre · 15:30')
  })

  it('reprend le gabarit des emails de commande : logo, couleurs de la marque, conteneur fluide', () => {
    const html = mail().html!
    expect(html).toMatch(/<img src="https:\/\/[^"]+logo[^"]*\.png"/)
    expect(html).toContain('alt="Para d&rsquo;Hiver"')
    expect(html).toContain('#F7EEE5')
    expect(html).toContain('#5A3B28')
    expect(html).toContain('#0A8A9F')
    expect(html).toContain('name="viewport"')
    expect(html).toMatch(/<table[^>]*width="100%"[^>]*max-width:600px/)
    expect(html).toContain('@media only screen and (max-width: 480px)')
    expect(html).not.toMatch(/width="(6\d\d|[7-9]\d\d)"/)
  })

  it('met la date et l’heure en évidence sous le badge d’état', () => {
    const html = mail().html!
    const badge = html.indexOf('>Confirmé<')
    const slot = html.indexOf('>Samedi 26 décembre · 15:30<')
    expect(badge).toBeGreaterThan(-1)
    expect(slot).toBeGreaterThan(badge)
    expect(html).toMatch(/class="slot"[^>]*font-size:22px/)
  })

  it('le bouton est une table pleine largeur plafonnée, avec l’itinéraire', () => {
    const html = mail().html!
    expect(html).toMatch(/<table[^>]*max-width:340px[\s\S]*?bgcolor="#00718A"[\s\S]*?Voir l'itinéraire/)
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=')
  })

  it('une demande reçue n’a pas de bouton', () => {
    expect(mail('BOOKING_RECEIVED').html).not.toContain('max-width:340px')
  })

  it('un rendez-vous annulé a son créneau barré, et un bouton pour en reprendre un', () => {
    const html = mail('BOOKING_CANCELLED', snap({ previousStatus: 'confirmed' })).html!
    expect(html).toMatch(/class="slot"[^>]*text-decoration:line-through/)
    expect(html).toContain('Choisir un autre créneau')
    expect(html).toContain('https://paradhiver.ma/services/3/reserver')
  })

  it('un rendez-vous déplacé affiche l’ancien créneau barré', () => {
    const html = mail(
      'BOOKING_RESCHEDULED',
      snap({ date: '2026-12-28', previousDate: '2026-12-26', previousTime: '15:30', time: '10:00' }),
    ).html!
    expect(html).toMatch(/text-decoration:line-through[^>]*>Samedi 26 décembre à 15:30</)
  })

  it('le numéro de téléphone du magasin est cliquable', () => {
    expect(mail().html).toContain('href="tel:+212619969007"')
  })

  it('salue par le nom, ou simplement « Bonjour, » quand le client est anonyme', () => {
    expect(mail().html).toContain('>Bonjour Amina Test,<')
    expect(mail('BOOKING_CONFIRMED', snap({ customerName: '' })).html).toContain('>Bonjour,<')
    expect(mail('BOOKING_CONFIRMED', snap({ customerName: 'client' })).html).toContain('>Bonjour,<')
  })

  it('échappe tout ce que le client ou l’équipe a saisi', () => {
    const html = mail(
      'BOOKING_CONFIRMED',
      snap({ customerName: '<script>alert(1)</script>', serviceTitle: '"><img src=x onerror=alert(1)>' }),
    ).html!
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;')
  })

  it('met en tête de l’aperçu de la boîte de réception la date et le service', () => {
    expect(mail().html).toMatch(/display:none[^>]*>Samedi 26 décembre à 15:30 · Soin du visage/)
  })

  it('ne promet rien d’inventé : ni horaires d’ouverture, ni « 7j/7 »', () => {
    for (const event of BOOKING_CUSTOMER_EVENTS) {
      const m = mail(event, snap({ previousStatus: 'pending' }))
      expect(m.html).not.toMatch(/7j\/7|24h|ouvert/i)
      expect(m.text).not.toMatch(/7j\/7|24h|ouvert/i)
    }
  })

  it('le texte brut dit la même chose que le HTML', () => {
    const text = mail().text
    expect(text).toContain('Bonjour Amina Test,')
    expect(text).toContain('CONFIRMÉ')
    expect(text).toContain('Service : Soin du visage')
    expect(text).toContain("Lieu : Para d'Hiver, 4A Allée des Amandiers")
    expect(text).toContain("Voir l'itinéraire : https://www.google.com/maps/")
    expect(text).toContain('06 19 96 90 07')
  })

  it('est déterministe : une relance renvoie exactement le même email', () => {
    expect(mail()).toEqual(mail())
  })
})

describe('Notifications — les nouveaux événements sont déclarés', () => {
  it('sont dans la liste qui nourrit l’énumération de la base', () => {
    for (const event of BOOKING_CUSTOMER_EVENTS) expect(NOTIFICATION_EVENTS).toContain(event)
  })
})
