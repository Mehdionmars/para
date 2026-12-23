import { vapidConfigured } from '../../../../lib/notifications/push'
import { withApiLog } from '../../../../lib/withApiLog'

/**
 * The VAPID public key a browser needs to subscribe. Public by design — it is
 * the half of the key pair that identifies the server to the push service; the
 * private half never leaves the environment. Served at runtime rather than
 * baked into the frontend bundle, so rotating keys needs no rebuild.
 */
async function handleGET() {
  if (!vapidConfigured()) return Response.json({ error: 'Push non configuré.' }, { status: 503 })
  return Response.json({ publicKey: process.env.VAPID_PUBLIC_KEY!.trim() })
}

export const GET = withApiLog('/api/push/public-key', handleGET)
