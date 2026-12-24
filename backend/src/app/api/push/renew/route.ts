import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { parseSubscription, renewSubscription, type SubscribeBody } from '../../../../lib/notifications/pushSubscriptions'
import { withApiLog } from '../../../../lib/withApiLog'

export const maxDuration = 15

type RenewBody = SubscribeBody & { oldEndpoint?: string }

/**
 * Called by the service worker when the browser rotates a subscription
 * (`pushsubscriptionchange`). The browser invalidated the old endpoint on its
 * own; without this the server would keep messaging a dead URL until the push
 * service answered 410. See renewSubscription for why knowing the old endpoint
 * is enough authorisation.
 */
async function handlePOST(request: Request) {
  const payload = await getPayload({ config: configPromise })

  let body: RenewBody
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const oldEndpoint = typeof body.oldEndpoint === 'string' ? body.oldEndpoint.trim() : ''
  if (!oldEndpoint) return Response.json({ error: 'Ancien endpoint requis.' }, { status: 400 })

  const sub = parseSubscription(body)
  if ('error' in sub) return Response.json({ error: sub.error }, { status: 400 })

  try {
    const renewed = await renewSubscription(payload, oldEndpoint, sub)
    if (!renewed) return Response.json({ error: 'Abonnement inconnu.' }, { status: 404 })
    return Response.json({ ok: true })
  } catch (err) {
    payload.logger.error({ err }, 'Renouvellement de l’abonnement push échoué')
    return Response.json({ error: "Impossible de renouveler l'abonnement." }, { status: 500 })
  }
}

export const POST = withApiLog('/api/push/renew', handlePOST)
