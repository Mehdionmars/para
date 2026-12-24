import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { STAFF_ROLES, userHasRole } from '../../../../access/roles'
import { parseSubscription, upsertSubscription, type SubscribeBody } from '../../../../lib/notifications/pushSubscriptions'
import { withApiLog } from '../../../../lib/withApiLog'

export const maxDuration = 15

/**
 * Registers a staff member's device for Web Push: new orders, low stock and
 * booking requests. Requires a staff session, which is what separates it from
 * the public /api/push/subscribe — otherwise anyone could subscribe to the
 * shop's internal alerts.
 */
async function handlePOST(request: Request) {
  const payload = await getPayload({ config: configPromise })
  const { user } = await payload.auth({ headers: request.headers })

  if (!userHasRole(user, ...STAFF_ROLES)) {
    return Response.json({ error: 'Non autorisé.' }, { status: 403 })
  }

  let body: SubscribeBody
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const sub = parseSubscription(body)
  if ('error' in sub) return Response.json({ error: sub.error }, { status: 400 })

  try {
    await upsertSubscription(payload, sub, {
      audience: 'staff',
      email: null,
      userAgent: request.headers.get('user-agent'),
    })
    return Response.json({ ok: true })
  } catch (err) {
    payload.logger.error({ err }, 'Abonnement push staff non enregistré')
    return Response.json({ error: "Impossible d'enregistrer l'abonnement." }, { status: 500 })
  }
}

export const POST = withApiLog('/api/push/subscribe-staff', handlePOST)
