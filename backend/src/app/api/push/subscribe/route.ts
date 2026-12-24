import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { parseSubscription, upsertSubscription, type SubscribeBody } from '../../../../lib/notifications/pushSubscriptions'
import { withApiLog } from '../../../../lib/withApiLog'

export const maxDuration = 15

/**
 * Registers a customer's browser for Web Push.
 *
 * Public, like the checkout: a subscribing browser has no session. The
 * endpoint URL is the natural identity of a subscription, so re-subscribing
 * refreshes the existing row instead of accumulating duplicates. Always stored
 * as a `customer` device; staff devices go through /api/push/subscribe-staff,
 * which requires a session.
 *
 * Messages reach a customer by the email they gave at checkout, so a
 * subscription without one can never be addressed and is refused.
 */
async function handlePOST(request: Request) {
  const payload = await getPayload({ config: configPromise })

  let body: SubscribeBody
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const sub = parseSubscription(body)
  if ('error' in sub) return Response.json({ error: sub.error }, { status: 400 })

  const email = body.email?.trim().toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Email requis.' }, { status: 400 })
  }

  // Same credential as /api/orders/track: the order number plus the email it
  // was placed with. Without it, anyone could subscribe their own phone under a
  // stranger's address and read that person's order updates.
  const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim().toUpperCase() : ''
  if (!orderNumber) return Response.json({ error: 'Numéro de commande requis.' }, { status: 400 })

  try {
    const match = await payload.db.pool.query(
      'SELECT 1 FROM orders WHERE order_number = $1 AND lower(customer_email) = $2 LIMIT 1',
      [orderNumber, email],
    )
    if (match.rowCount === 0) {
      return Response.json({ error: 'Aucune commande ne correspond à ce numéro et cet email.' }, { status: 404 })
    }

    await upsertSubscription(payload, sub, {
      audience: 'customer',
      email,
      userAgent: request.headers.get('user-agent'),
    })
    return Response.json({ ok: true })
  } catch (err) {
    payload.logger.error({ err }, 'Abonnement push non enregistré')
    return Response.json({ error: "Impossible d'enregistrer l'abonnement." }, { status: 500 })
  }
}

export const POST = withApiLog('/api/push/subscribe', handlePOST)
