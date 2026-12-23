import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { isSubscribed } from '../../../../lib/notifications/pushSubscriptions'
import { withApiLog } from '../../../../lib/withApiLog'

export const maxDuration = 15

/**
 * Whether a browser's subscription is registered here, for the page's toggle.
 *
 * The browser keeps its own copy of a subscription long after the server has
 * pruned the row (an expired endpoint, a rotated key); trusting it would show
 * "enabled" for a phone that will never ring. The endpoint is the credential,
 * and the answer is a bare boolean, so nothing is disclosed.
 */
async function handlePOST(request: Request) {
  const payload = await getPayload({ config: configPromise })

  let body: { audience?: string; email?: string; endpoint?: string }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : ''
  if (!endpoint) return Response.json({ error: 'Endpoint requis.' }, { status: 400 })

  try {
    if (body.audience === 'staff') {
      return Response.json({ subscribed: await isSubscribed(payload, endpoint, { audience: 'staff' }) })
    }
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    if (!email) return Response.json({ error: 'Email requis.' }, { status: 400 })
    return Response.json({ subscribed: await isSubscribed(payload, endpoint, { audience: 'customer', email }) })
  } catch (err) {
    payload.logger.error({ err }, 'Statut d’abonnement push échoué')
    return Response.json({ error: 'Statut indisponible.' }, { status: 500 })
  }
}

export const POST = withApiLog('/api/push/status', handlePOST)
