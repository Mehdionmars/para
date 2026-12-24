import { cents, money } from './money'
import type { NotificationContext, OrderLine, OrderNotificationEvent } from './types'

/**
 * Branded HTML bodies for customer emails.
 *
 * Written as tables with inline styles rather than modern CSS: email clients
 * are not browsers. Outlook renders through Word's engine, Gmail strips
 * <style> blocks in some contexts, and flexbox/grid are unreliable across the
 * set. A single centred table with inline styles is the one layout that
 * survives everywhere, which is why this looks a decade out of date on
 * purpose.
 *
 * It is fluid first (100% wide, capped at 600px), so a phone shows it
 * correctly even where the <style> block below is dropped — Gmail does that
 * for accounts added to its app over IMAP. The media query only tightens the
 * margins and the type where it is honoured.
 *
 * Every message also ships a plain-text alternative (renderEmailText below)
 * — some clients show it, and spam filters weigh its absence.
 */

export const BRAND = {
  border: '#E6D9C8',
  brown: '#5A3B28',
  cream: '#F7EEE5',
  ink: '#3A2E26',
  muted: '#7A6A5E',
  page: '#EFE6DA',
  teal: '#0A8A9F',
  // The turquoise of the logo is too light for white text (4:1). This one is
  // the same hue, dark enough for the button label and small turquoise text.
  tealDeep: '#00718A',
} as const

export const SHOP = {
  address: '4A Allée des Amandiers, Aïn Sebaâ, Casablanca 20000',
  instagram: 'https://instagram.com/paradhiver',
  phone: '06 19 96 90 07',
  phoneHref: 'tel:+212619969007',
  site: 'https://paradhiver.ma',
} as const

/** Absolute and PNG: most mail clients do not render SVG, and none resolve a
 * relative path. Twice the displayed size so it stays sharp on a phone. */
export const LOGO_URL = 'https://res.cloudinary.com/draqxinrp/image/upload/w_192,f_png/para-dhiver/logo-transparent.png'

/** Escapes interpolated values. A customer name is user-supplied and ends up
 * inside markup — never trust it raw. */
export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function storefrontUrl(path = ''): string {
  const base = (process.env.FRONTEND_URL || 'https://paradhiver.ma').replace(/\/$/, '')
  return `${base}${path}`
}

export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "Bonjour Amina," — or a bare "Bonjour," when no real name was given (the
 * checkout stores the word "client" in that case, which reads badly). */
function greeting(ctx: NotificationContext): string {
  const name = ctx.customerName?.trim()
  return name && name.toLowerCase() !== 'client' ? `Bonjour ${name},` : 'Bonjour,'
}

const plural = (n: number) => `${n} article${n > 1 ? 's' : ''}`

/** The money lines under the items. Only what is known and what applies: a
 * zero discount is not worth a line, a zero shipping is worth saying. */
function breakdown(ctx: NotificationContext): { label: string; value: string; accent?: boolean }[] {
  const rows: { label: string; value: string; accent?: boolean }[] = []
  if (ctx.subtotal !== undefined) rows.push({ label: 'Sous-total', value: money(ctx.subtotal) })
  if (ctx.discount) rows.push({ accent: true, label: 'Remise', value: `−${money(ctx.discount)}` })
  if (ctx.shipping !== undefined) rows.push({ label: 'Livraison', value: ctx.shipping > 0 ? money(ctx.shipping) : 'Offerte' })
  // A lone subtotal equal to the total says nothing the total does not.
  return rows.length > 1 || (rows.length === 1 && rows[0].label !== 'Sous-total') ? rows : []
}

const totalLabel = (ctx: NotificationContext) => (ctx.event === 'ORDER_REFUNDED' ? 'Montant remboursé' : 'Total')

function lineTotal(line: OrderLine): number {
  return cents(line.price * line.quantity)
}

function itemsHtml(ctx: NotificationContext): string {
  const lines = ctx.lines ?? []
  if (lines.length === 0) return ''

  const rows = lines
    .map(
      (line, i) => `
              <tr>
                <td valign="top" style="padding:14px 0;${i > 0 ? `border-top:1px solid ${BRAND.border};` : ''}font-size:15px;line-height:1.45;color:${BRAND.ink}">
                  <span style="font-weight:600">${esc(line.name)}</span>${
                    line.variant ? `<br><span style="font-size:13px;color:${BRAND.muted}">${esc(line.variant)}</span>` : ''
                  }<br><span style="font-size:13px;color:${BRAND.muted}">${line.quantity} &times; ${esc(money(line.price))}</span>
                </td>
                <td align="right" valign="top" style="padding:14px 0 14px 14px;${i > 0 ? `border-top:1px solid ${BRAND.border};` : ''}font-size:15px;line-height:1.45;font-weight:600;color:${BRAND.ink};white-space:nowrap">
                  ${esc(money(lineTotal(line)))}
                </td>
              </tr>`,
    )
    .join('')

  const extra = breakdown(ctx)
    .map(
      (row) => `
              <tr>
                <td style="padding:4px 0;font-size:14px;line-height:1.5;color:${BRAND.muted}">${esc(row.label)}</td>
                <td align="right" style="padding:4px 0 4px 14px;font-size:14px;line-height:1.5;color:${row.accent ? BRAND.tealDeep : BRAND.muted};white-space:nowrap">${esc(row.value)}</td>
              </tr>`,
    )
    .join('')

  return `
          <tr>
            <td class="px" style="padding:6px 28px 0">
              <p style="margin:0 0 2px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${BRAND.tealDeep}">R&eacute;capitulatif</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid ${BRAND.brown}">${rows}
              </table>${
                extra
                  ? `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BRAND.border};margin-top:2px">${extra}
              </table>`
                  : ''
              }
            </td>
          </tr>`
}

/**
 * Renders the customer's order message in the Para d'Hiver shell.
 *
 * @param preheader - The grey line clients show next to the subject in the
 *   inbox list. Left unset it leaks the first words of the layout, so it is
 *   set deliberately and hidden in the body.
 */
function layout({
  content,
  ctx,
  preheader,
}: {
  content: OrderEmailContent
  ctx: NotificationContext
  preheader: string
}): string {
  const cta = content.cta
    ? `
          <tr>
            <td class="px" align="center" style="padding:30px 28px 6px">
              <table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:340px">
                <tr>
                  <td align="center" bgcolor="${BRAND.tealDeep}" style="background:${BRAND.tealDeep};border-radius:999px">
                    <a href="${esc(storefrontUrl(content.cta.path))}"
                       style="display:block;padding:17px 24px;font-size:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:999px">${esc(content.cta.label)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : ''

  // Same height of whitespace after the preheader, so the inbox preview is
  // the preheader and nothing of the body that follows.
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
    .num { font-size: 20px !important; }
    .total { font-size: 26px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};font-family:Helvetica,Arial,sans-serif;color:${BRAND.ink};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
  <!-- Preheader: shown in the inbox list, never in the message itself. -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${BRAND.page}">${esc(preheader)}${preheaderPad}</div>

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
                    <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${BRAND.tealDeep}">Votre commande</p>
                    <h1 class="h1" style="margin:0 0 16px;font-size:25px;font-weight:600;line-height:1.3;color:${BRAND.brown}">${esc(content.heading)}</h1>
                    <p style="margin:0 0 8px;font-size:15px;line-height:1.7;color:${BRAND.ink}">${esc(greeting(ctx))}</p>
                    <p style="margin:0 0 22px;font-size:15px;line-height:1.7;color:${BRAND.ink}">${esc(capitalise(content.message))}</p>
                  </td>
                </tr>

                <tr>
                  <td class="px" style="padding:0 28px 24px">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.cream}"
                           style="background:${BRAND.cream};border:1px solid ${BRAND.border};border-radius:14px">
                      <tr>
                        <td style="padding:16px 18px">
                          <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${BRAND.muted}">Num&eacute;ro de commande</p>
                          <p class="num" style="margin:0;font-size:22px;font-weight:700;letter-spacing:.04em;line-height:1.3;color:${BRAND.brown}">${esc(ctx.orderNumber)}</p>
                          <p style="margin:4px 0 0;font-size:13px;line-height:1.5;color:${BRAND.muted}">${esc(plural(ctx.itemCount))}</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
${itemsHtml(ctx)}

                <tr>
                  <td class="px" style="padding:16px 28px 0">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.brown}"
                           style="background:${BRAND.brown};border-radius:14px">
                      <tr>
                        <td valign="middle" style="padding:20px 20px;font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${BRAND.cream}">${esc(totalLabel(ctx))}</td>
                        <td class="total" align="right" valign="middle" style="padding:18px 20px 18px 0;font-size:28px;font-weight:700;line-height:1.2;color:#ffffff;white-space:nowrap">${esc(money(ctx.total))}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
${cta}

                <tr>
                  <td class="px" style="padding:30px 28px 0">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${BRAND.border}">
                      <tr>
                        <td style="padding:20px 0 28px;font-size:13.5px;line-height:1.7;color:${BRAND.muted}">
                          Une question&nbsp;? R&eacute;pondez simplement &agrave; cet email ou appelez-nous au
                          <a href="${SHOP.phoneHref}" style="color:${BRAND.tealDeep};text-decoration:none;font-weight:600;white-space:nowrap">${SHOP.phone.replace(/ /g, '&nbsp;')}</a>.
                          Nos pharmaciens sont joignables 7j/7.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <tr>
                  <td align="center" bgcolor="${BRAND.cream}" style="background:${BRAND.cream};padding:20px 20px;font-size:12px;line-height:1.6;color:${BRAND.muted}">
                    Livraison partout au Maroc &middot; Produits authentiques &middot; Paiement &agrave; la livraison ou par carte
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
              Vous recevez cet email suite &agrave; votre commande sur notre site.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * Returns the HTML body for a customer-facing order event, or null when the
 * event has no customer message (nothing is invented to fill a gap).
 */
export function renderEmailHtml(ctx: NotificationContext): string | null {
  const content = orderEmailContent(ctx)
  if (!content) return null
  return layout({ content, ctx, preheader: content.preheader })
}

/**
 * The plain-text alternative of the same message: what a client shows when it
 * will not draw HTML, and what spam filters compare the HTML against.
 */
export function renderEmailText(ctx: NotificationContext): string | null {
  const content = orderEmailContent(ctx)
  if (!content) return null

  const lines = (ctx.lines ?? []).map(
    (l) =>
      `- ${l.name}${l.variant ? ` (${l.variant})` : ''} — ${l.quantity} × ${money(l.price)} = ${money(lineTotal(l))}`,
  )

  return [
    greeting(ctx),
    '',
    `${capitalise(content.message)}`,
    '',
    `Commande : ${ctx.orderNumber} (${plural(ctx.itemCount)})`,
    ...(lines.length ? ['', ...lines] : []),
    ...breakdown(ctx).map((r) => `${r.label} : ${r.value}`),
    `${totalLabel(ctx)} : ${money(ctx.total)}`,
    ...(content.cta ? ['', `${content.cta.label} : ${storefrontUrl(content.cta.path)}`] : []),
    '',
    `Une question ? Répondez à cet email ou appelez-nous au ${SHOP.phone}.`,
    `Para d'Hiver · ${SHOP.address}`,
  ].join('\n')
}

type OrderEmailContent = {
  heading: string
  /** The body sentence, without the greeting: the HTML layout prefixes the
   * customer's name, the Resend template has its own "Bonjour …" line. */
  message: string
  preheader: string
  /** Only for orders still on their way; a closed order is not tracked. */
  cta?: { label: string; path: string }
}

/**
 * What each order email says — one copy, shared by the built-in HTML layout
 * and the Resend template, so the two can never tell a customer different
 * things. Null for an event with no customer message.
 */
export function orderEmailContent(ctx: NotificationContext): OrderEmailContent | null {
  const track = { label: 'Suivre ma commande', path: '/suivi-commande' }

  const copy: Partial<Record<OrderNotificationEvent, OrderEmailContent>> = {
    ORDER_CANCELLED: {
      heading: 'Votre commande a été annulée',
      message: `votre commande ${ctx.orderNumber} a été annulée et les articles ont été remis en stock. Si vous n'êtes pas à l'origine de cette annulation, répondez à cet email.`,
      preheader: `Commande ${ctx.orderNumber} annulée`,
    },
    ORDER_CONFIRMED: {
      cta: track,
      heading: 'Votre commande est confirmée',
      message: 'nous avons confirmé votre commande. Nous la préparons dans nos locaux et vous préviendrons dès son expédition.',
      preheader: `Commande ${ctx.orderNumber} confirmée · ${money(ctx.total)}`,
    },
    ORDER_CREATED: {
      cta: track,
      heading: 'Merci pour votre commande',
      message: "nous avons bien reçu votre commande. Vous recevrez un message dès qu'elle sera confirmée par notre équipe.",
      preheader: `Commande ${ctx.orderNumber} reçue · ${money(ctx.total)}`,
    },
    ORDER_DELIVERED: {
      heading: 'Votre commande a été livrée',
      message: "votre commande vous a été remise. Merci de votre confiance — nous serions heureux d'avoir votre avis sur vos produits.",
      preheader: `Commande ${ctx.orderNumber} livrée`,
    },
    ORDER_PREPARING: {
      cta: track,
      heading: 'Votre commande est en préparation',
      message: 'nos pharmaciens préparent actuellement votre commande. Elle partira très prochainement.',
      preheader: `Commande ${ctx.orderNumber} en préparation`,
    },
    ORDER_REFUNDED: {
      heading: 'Votre remboursement a été traité',
      message: `le remboursement de votre commande a été traité pour un montant de ${money(ctx.total)}.`,
      preheader: `Remboursement de la commande ${ctx.orderNumber}`,
    },
    ORDER_RETURNED: {
      heading: 'Nous avons reçu votre retour',
      message: 'votre retour a bien été enregistré. Le remboursement suit sous quelques jours.',
      preheader: `Retour de la commande ${ctx.orderNumber} enregistré`,
    },
    ORDER_SHIPPED: {
      cta: track,
      heading: 'Votre commande est en route',
      message: 'votre commande vient de quitter notre parapharmacie. Vous pouvez suivre son acheminement à tout moment.',
      preheader: `Commande ${ctx.orderNumber} expédiée`,
    },
  }

  return copy[ctx.event] ?? null
}

/**
 * The variables of the Resend template "commande-mise-a-jour" for an order
 * event, or null when the event has no customer message.
 *
 * Every value is HTML-escaped here. The template inserts them with triple
 * braces, and Resend's documentation does not say whether it escapes them:
 * a customer name is user-supplied and must never reach the markup raw.
 *
 * The template always draws a button. A closed order (cancelled, delivered,
 * refunded, returned) is not tracked, so its button leads somewhere useful
 * instead — never "Suivre ma commande".
 */
export function resendTemplateVariables(ctx: NotificationContext): Record<string, string> | null {
  const content = orderEmailContent(ctx)
  if (!content) return null

  const closedCta =
    ctx.event === 'ORDER_DELIVERED'
      ? { label: 'Découvrir nos produits', path: '/catalogue' }
      : { label: 'Nous contacter', path: '/contact' }
  const cta = content.cta ?? closedCta
  const message = capitalise(content.message)
  const items = plural(ctx.itemCount)

  const vars: Record<string, string> = {
    CTA_LABEL: esc(cta.label),
    CTA_URL: esc(storefrontUrl(cta.path)),
    EYEBROW: 'Votre commande',
    HEADING: esc(content.heading),
    ITEM_COUNT: esc(items),
    MESSAGE: esc(message),
    ORDER_NUMBER: esc(ctx.orderNumber),
    ORDER_TOTAL: esc(money(ctx.total)),
    PREHEADER: esc(content.preheader),
  }
  // Left out when unknown, so the template's own fallback ("cher client")
  // greets the customer instead of an empty "Bonjour ,".
  if (ctx.customerName?.trim()) vars.CUSTOMER_NAME = esc(ctx.customerName.trim())
  return vars
}
