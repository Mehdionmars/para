import { formatBookingDate } from '../bookings'
import type { BookingSnapshot } from './bookingEvents'
import { BRAND, LOGO_URL, SHOP, capitalise, esc, storefrontUrl } from './emailTemplates'
import type { BookingCustomerEvent, EmailPayload } from './types'

/**
 * The customer's emails about their appointment.
 *
 * Same shell as the order emails (emailTemplates.ts): one centred table, inline
 * styles, a plain-text twin. Only the middle differs — instead of an order
 * number and its items, the date and time of the appointment, big, under a
 * badge that says where it stands (pending, confirmed, cancelled).
 *
 * The copy promises only what the storefront already does: the phone number
 * is the way to reach the shop, and no delay or opening hours are claimed.
 *
 * Every message is drawn from a BookingSnapshot, never from the live booking:
 * a retry must say what the first attempt said.
 */

/** The itinerary link the storefront's own store page uses. */
export const SHOP_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP.address)}`

type Tone = 'cancelled' | 'confirmed' | 'pending'

// Text/background pairs checked at 4.5:1 or better.
const TONES: Record<Tone, { bg: string; fg: string }> = {
  cancelled: { bg: '#F3E1DD', fg: '#8E2B1F' },
  confirmed: { bg: '#DCEFF3', fg: BRAND.tealDeep },
  pending: { bg: '#FBEBD0', fg: '#8A5A12' },
}

export type BookingEmailContent = {
  badge: { label: string; tone: Tone }
  /** The last line before the footer: how to reach the shop for this case. */
  closing: string
  cta?: { label: string; url: string }
  heading: string
  /** The sentence after the greeting. */
  message: string
  preheader: string
  rows: { label: string; strike?: boolean; value: string }[]
  /** "Samedi 17 octobre · 15:30", the line the eye goes to first. */
  slot: string
  /** Drawn struck through: the appointment it names no longer exists. */
  slotStruck?: boolean
  subject: string
}

const at = (date: string, time: string) => `${formatBookingDate(date)} à ${time}`

/** What each email says. One copy, shared by the HTML and the plain text, so
 * the two can never tell a customer different things. */
export function bookingEmailContent(event: BookingCustomerEvent, s: BookingSnapshot): BookingEmailContent {
  const when = at(s.date, s.time)
  const slot = `${capitalise(formatBookingDate(s.date))} · ${s.time}`
  const service = s.serviceTitle ? [{ label: 'Service', value: s.serviceTitle }] : []
  const place = { label: 'Lieu', value: `Para d'Hiver, ${SHOP.address}` }
  const itinerary = { label: "Voir l'itinéraire", url: SHOP_MAP_URL }

  switch (event) {
    case 'BOOKING_RECEIVED':
      return {
        badge: { label: 'En attente de confirmation', tone: 'pending' },
        closing: `Un changement ? Appelez-nous au ${SHOP.phone}.`,
        heading: 'Nous avons bien reçu votre demande',
        message:
          'Votre demande de rendez-vous est enregistrée et le créneau vous est réservé en attendant la réponse de notre équipe. Vous recevrez un nouvel email dès que votre demande aura été confirmée.',
        preheader: `${capitalise(when)} · en attente de confirmation`,
        rows: [...service, place],
        slot,
        subject: `Demande de rendez-vous reçue : ${when}`,
      }

    case 'BOOKING_CONFIRMED':
      return {
        badge: { label: 'Confirmé', tone: 'confirmed' },
        closing: `Un empêchement ? Prévenez-nous au ${SHOP.phone}.`,
        cta: itinerary,
        heading: 'Votre rendez-vous est confirmé',
        message: `Nous vous attendons chez Para d'Hiver, à Aïn Sebaâ, le ${when}.`,
        preheader: `${capitalise(when)}${s.serviceTitle ? ` · ${s.serviceTitle}` : ''}`,
        rows: [...service, place],
        slot,
        subject: `Rendez-vous confirmé : ${when}`,
      }

    case 'BOOKING_CANCELLED': {
      // A request that was never confirmed is a "demande", not a "rendez-vous":
      // telling someone their appointment is cancelled when they were still
      // waiting for an answer would read as a reversal.
      const request = s.previousStatus === 'pending'
      return {
        badge: { label: 'Annulé', tone: 'cancelled' },
        closing: `Si cette annulation vous surprend, appelez-nous au ${SHOP.phone}.`,
        cta: {
          label: 'Choisir un autre créneau',
          url: storefrontUrl(s.serviceId ? `/services/${s.serviceId}/reserver` : '/services'),
        },
        heading: request ? 'Votre demande de rendez-vous est annulée' : 'Votre rendez-vous est annulé',
        message: `${request ? 'Votre demande de rendez-vous' : 'Votre rendez-vous'} du ${when} est annulé${request ? 'e' : ''}. Vous pouvez choisir un autre créneau quand vous le souhaitez.`,
        preheader: `${capitalise(when)} · annulé`,
        rows: service,
        slot,
        slotStruck: true,
        subject: `${request ? 'Demande de rendez-vous annulée' : 'Rendez-vous annulé'} : ${when}`,
      }
    }

    case 'BOOKING_RESCHEDULED':
      return {
        badge: { label: 'Nouveau créneau', tone: 'confirmed' },
        closing: `Ce créneau ne vous convient pas ? Appelez-nous au ${SHOP.phone}.`,
        cta: itinerary,
        heading: 'Votre rendez-vous a été déplacé',
        message: `Votre rendez-vous a changé de créneau : il aura lieu le ${when}.`,
        preheader: `Nouveau créneau : ${when}`,
        rows: [
          ...service,
          place,
          ...(s.previousDate && s.previousTime
            ? [{ label: 'Ancien créneau', strike: true, value: `${capitalise(at(s.previousDate, s.previousTime))}` }]
            : []),
        ],
        slot,
        subject: `Rendez-vous déplacé : ${when}`,
      }

    // Sent the evening before (see bookingReminders.ts), but written with the
    // date and never with "demain": a retry can deliver it after midnight.
    case 'BOOKING_REMINDER':
      return {
        badge: { label: 'Rappel', tone: 'confirmed' },
        closing: `Un empêchement ? Prévenez-nous au ${SHOP.phone}.`,
        cta: itinerary,
        heading: 'Rappel de votre rendez-vous',
        message: `Nous vous rappelons votre rendez-vous chez Para d'Hiver, à Aïn Sebaâ, le ${when}.`,
        preheader: `${capitalise(when)}${s.serviceTitle ? ` · ${s.serviceTitle}` : ''}`,
        rows: [...service, place],
        slot,
        subject: `Rappel de votre rendez-vous : ${when}`,
      }
  }
}

/** "Bonjour Amina," — or a bare "Bonjour," when no usable name was given. */
function greeting(name: string): string {
  const n = name.trim()
  return n && n.toLowerCase() !== 'client' ? `Bonjour ${n},` : 'Bonjour,'
}

/** The label/value lines under the date, or nothing at all when there are none
 * (an empty table would still leave its padding behind). */
function rowsHtml(content: BookingEmailContent): string {
  if (content.rows.length === 0) return ''

  const rows = content.rows
    .map(
      (row) => `
                      <tr>
                        <td valign="top" width="104" style="padding:7px 12px 7px 0;font-size:11px;font-weight:700;letter-spacing:.12em;line-height:1.7;text-transform:uppercase;color:${BRAND.muted}">${esc(row.label)}</td>
                        <td valign="top" style="padding:7px 0;font-size:15px;line-height:1.5;${
                          row.strike
                            ? `color:${BRAND.muted};text-decoration:line-through`
                            : `font-weight:600;color:${BRAND.ink}`
                        }">${esc(row.value)}</td>
                      </tr>`,
    )
    .join('')

  return `
                      <tr>
                        <td style="padding:8px 18px 14px">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}
                          </table>
                        </td>
                      </tr>`
}

function layout(content: BookingEmailContent, snapshot: BookingSnapshot): string {
  const tone = TONES[content.badge.tone]

  const cta = content.cta
    ? `
          <tr>
            <td class="px" align="center" style="padding:30px 28px 6px">
              <table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:340px">
                <tr>
                  <td align="center" bgcolor="${BRAND.tealDeep}" style="background:${BRAND.tealDeep};border-radius:999px">
                    <a href="${esc(content.cta.url)}"
                       style="display:block;padding:17px 24px;font-size:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:999px">${esc(content.cta.label)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : ''

  const preheaderPad = '&#8199;&zwnj;'.repeat(60)

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(content.heading)}</title>
<style>
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
  @media only screen and (max-width: 480px) {
    .px { padding-left: 20px !important; padding-right: 20px !important; }
    .h1 { font-size: 22px !important; }
    .slot { font-size: 20px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};font-family:Helvetica,Arial,sans-serif;color:${BRAND.ink};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
  <!-- Preheader: shown in the inbox list, never in the message itself. -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${BRAND.page}">${esc(content.preheader)}${preheaderPad}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.page}" style="background:${BRAND.page}">
    <tr>
      <td align="center" style="padding:24px 12px 32px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">

          <tr>
            <td style="background:#ffffff;border:1px solid ${BRAND.border};border-radius:18px;overflow:hidden">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">

                <tr>
                  <td height="5" style="height:5px;line-height:5px;font-size:0;background:${BRAND.teal}" bgcolor="${BRAND.teal}">&nbsp;</td>
                </tr>

                <tr>
                  <td align="center" bgcolor="${BRAND.cream}" style="background:${BRAND.cream};padding:26px 24px 22px">
                    <a href="${esc(storefrontUrl())}" style="text-decoration:none;color:${BRAND.brown}">
                      <img src="${LOGO_URL}" width="92" height="92" alt="Para d&rsquo;Hiver"
                           style="display:block;margin:0 auto;border:0;outline:none;width:92px;height:92px;border-radius:50%;font-size:20px;line-height:92px;color:${BRAND.brown}">
                    </a>
                  </td>
                </tr>

                <tr>
                  <td class="px" style="padding:30px 28px 6px">
                    <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${BRAND.tealDeep}">Votre rendez-vous</p>
                    <h1 class="h1" style="margin:0 0 16px;font-size:25px;font-weight:600;line-height:1.3;color:${BRAND.brown}">${esc(content.heading)}</h1>
                    <p style="margin:0 0 8px;font-size:15px;line-height:1.7;color:${BRAND.ink}">${esc(greeting(snapshot.customerName))}</p>
                    <p style="margin:0 0 22px;font-size:15px;line-height:1.7;color:${BRAND.ink}">${esc(content.message)}</p>
                  </td>
                </tr>

                <tr>
                  <td class="px" style="padding:0 28px 8px">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.cream}"
                           style="background:${BRAND.cream};border:1px solid ${BRAND.border};border-radius:14px">
                      <tr>
                        <td style="padding:18px 18px ${content.rows.length ? 4 : 18}px">
                          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${tone.bg};font-size:11px;font-weight:700;letter-spacing:.12em;line-height:1.4;text-transform:uppercase;color:${tone.fg}">${esc(content.badge.label)}</span>
                          <p class="slot" style="margin:12px 0 0;font-size:22px;font-weight:700;letter-spacing:.02em;line-height:1.3;${
                            content.slotStruck ? `color:${BRAND.muted};text-decoration:line-through` : `color:${BRAND.brown}`
                          }">${esc(content.slot)}</p>
                        </td>
                      </tr>${rowsHtml(content)}
                    </table>
                  </td>
                </tr>
${cta}

                <tr>
                  <td class="px" style="padding:30px 28px 0">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BRAND.border}">
                      <tr>
                        <td style="padding:20px 0 28px;font-size:13.5px;line-height:1.7;color:${BRAND.muted}">
                          ${esc(content.closing).replace(esc(SHOP.phone), `<a href="${SHOP.phoneHref}" style="color:${BRAND.tealDeep};text-decoration:none;font-weight:600;white-space:nowrap">${SHOP.phone.replace(/ /g, '&nbsp;')}</a>`)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:22px 16px 0;font-size:12px;line-height:1.7;color:${BRAND.muted}">
              Para d&rsquo;Hiver &middot; ${esc(SHOP.address)}<br>
              <a href="${SHOP.site}" style="color:${BRAND.muted};text-decoration:underline">paradhiver.ma</a>
              &middot;
              <a href="${SHOP.instagram}" style="color:${BRAND.muted};text-decoration:underline">@paradhiver</a><br>
              Vous recevez cet email au sujet de votre rendez-vous chez Para d&rsquo;Hiver.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** The plain-text twin: what a client shows when it will not draw HTML, and
 * what spam filters compare the HTML against. */
function text(content: BookingEmailContent, snapshot: BookingSnapshot): string {
  return [
    greeting(snapshot.customerName),
    '',
    content.message,
    '',
    content.badge.label.toUpperCase(),
    content.slot,
    ...content.rows.map((r) => `${r.label} : ${r.value}`),
    ...(content.cta ? ['', `${content.cta.label} : ${content.cta.url}`] : []),
    '',
    content.closing,
    `Para d'Hiver · ${SHOP.address}`,
  ].join('\n')
}

/** The customer email for a booking event, whichever path delivers it. */
export function buildBookingEmail(event: BookingCustomerEvent, snapshot: BookingSnapshot, to: string): EmailPayload {
  const content = bookingEmailContent(event, snapshot)
  return {
    data: {
      customer: snapshot.customerName,
      date: formatBookingDate(snapshot.date),
      service: snapshot.serviceTitle,
      time: snapshot.time,
    },
    html: layout(content, snapshot),
    subject: content.subject,
    template: event.toLowerCase().replace(/_/g, '-'),
    text: text(content, snapshot),
    to,
  }
}
