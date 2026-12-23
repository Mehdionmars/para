import type { Payload } from 'payload'

export type SubscribeBody = {
  endpoint?: string
  keys?: { p256dh?: string; auth?: string }
  email?: string
  /** Customer subscriptions only: proves the email belongs to the subscriber. */
  orderNumber?: string
}

export type ParsedSubscription = { endpoint: string; p256dh: string; auth: string }

/** Validates what a browser's PushSubscription.toJSON() sends. */
export function parseSubscription(body: SubscribeBody): ParsedSubscription | { error: string } {
  const endpoint = body.endpoint?.trim()
  const p256dh = body.keys?.p256dh?.trim()
  const auth = body.keys?.auth?.trim()

  if (!endpoint || !p256dh || !auth) return { error: 'Abonnement incomplet.' }
  // Guards against an arbitrary URL being stored and later contacted by the
  // push sender.
  if (!/^https:\/\//i.test(endpoint)) return { error: 'Endpoint invalide.' }
  return { auth, endpoint, p256dh }
}

/**
 * Stores a subscription, refreshing the row when the endpoint is already known
 * (browsers re-issue the same endpoint on every page load once permission is
 * granted).
 *
 * `audience` can be raised to `staff` by an existing row but never lowered:
 * the public endpoint cannot demote a device a staff member registered.
 */
export async function upsertSubscription(
  payload: Payload,
  sub: ParsedSubscription,
  { audience, email, userAgent }: { audience: 'customer' | 'staff'; email?: string | null; userAgent?: string | null },
): Promise<void> {
  const client = await payload.db.pool.connect()
  try {
    await client.query(
      `INSERT INTO push_subscriptions
         (endpoint, p256dh, auth, audience, customer_email, user_agent, last_used_at, updated_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, now(), now(), now())
       ON CONFLICT (endpoint) DO UPDATE
         SET p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth,
             audience = CASE WHEN EXCLUDED.audience = 'staff' THEN 'staff' ELSE push_subscriptions.audience END,
             customer_email = COALESCE(EXCLUDED.customer_email, push_subscriptions.customer_email),
             failure_count = 0,
             failing_since = NULL,
             last_error = NULL,
             last_used_at = now(),
             updated_at = now()`,
      [
        sub.endpoint,
        sub.p256dh,
        sub.auth,
        audience,
        email?.trim().toLowerCase() || null,
        userAgent?.slice(0, 300) || null,
      ],
    )
  } finally {
    client.release()
  }
}

/**
 * Moves a subscription to a new endpoint when the browser rotated it
 * (`pushsubscriptionchange`). Knowing the old endpoint is the authorisation,
 * as for unsubscribing: it is an unguessable URL only that browser holds.
 * Audience and email carry over, so the service worker — which knows neither —
 * can renew on its own. Returns false for an endpoint we never stored, so this
 * cannot be used to create subscriptions out of thin air.
 */
export async function renewSubscription(
  payload: Payload,
  oldEndpoint: string,
  next: ParsedSubscription,
): Promise<boolean> {
  const res = await payload.db.pool.query(
    `WITH old AS (
       DELETE FROM push_subscriptions WHERE endpoint = $1
       RETURNING audience, customer_email, user_agent
     )
     INSERT INTO push_subscriptions
       (endpoint, p256dh, auth, audience, customer_email, user_agent, failure_count, last_used_at, updated_at, created_at)
     SELECT $2, $3, $4, old.audience, old.customer_email, old.user_agent, 0, now(), now(), now() FROM old
     ON CONFLICT (endpoint) DO UPDATE
       SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
           failure_count = 0, failing_since = NULL, last_error = NULL,
           last_used_at = now(), updated_at = now()
     RETURNING id`,
    [oldEndpoint, next.endpoint, next.p256dh, next.auth],
  )
  return (res.rowCount ?? 0) > 0
}

/**
 * Whether this browser's endpoint is registered for the given audience — and,
 * for a customer, under the given email. Lets the page show the real state
 * instead of trusting the browser's own copy, which outlives a row the server
 * has pruned.
 */
export async function isSubscribed(
  payload: Payload,
  endpoint: string,
  who: { audience: 'staff' } | { audience: 'customer'; email: string },
): Promise<boolean> {
  const res = await payload.db.pool.query(
    'SELECT audience, lower(customer_email) AS email FROM push_subscriptions WHERE endpoint = $1',
    [endpoint],
  )
  const row = res.rows[0] as { audience: string; email: string | null } | undefined
  if (!row) return false
  if (who.audience === 'staff') return row.audience === 'staff'
  return row.audience === 'customer' && row.email === who.email.trim().toLowerCase()
}