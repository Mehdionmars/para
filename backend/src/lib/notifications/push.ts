import type { Payload } from 'payload'

import type { DeliveryResult } from './types'

/**
 * Web Push (VAPID) delivery.
 *
 * The sender half of what /api/push/subscribe collects. `web-push` is loaded
 * lazily so a deployment without VAPID keys never pays for it, and so the
 * module can be imported from anywhere without side effects.
 *
 * Required env (all three, or none — see lib/env.ts):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: or https:)
 *
 * ## Expired and invalid subscriptions
 *
 * A subscription stops working without telling us: the user clears site data,
 * revokes the permission, uninstalls the app, or the VAPID keys are rotated.
 * The push service only says so when we next send, so that is where it is
 * handled:
 *
 *   404 / 410        gone for good — deleted immediately.
 *   any other error  counted (`failure_count`, `failing_since`), reset by the
 *                    next success, and deleted once it has failed
 *                    FAILURE_LIMIT times across at least FAILURE_GRACE_DAYS.
 *                    Deleting on the first error would wipe every subscriber
 *                    during a push-service outage or a misconfigured key.
 *
 * `purgeStaleSubscriptions` (run by /api/jobs/tick) removes the ones that kept
 * failing but are never messaged again, so they cannot linger forever.
 */

const env = (key: string) => process.env[key]?.trim() || ''

/** Consecutive failures, over at least FAILURE_GRACE_DAYS, before a
 * subscription that is not reported gone is dropped. */
export const FAILURE_LIMIT = 3
export const FAILURE_GRACE_DAYS = 3
/** Failing this long is dropped by the periodic purge whatever the count. */
export const STALE_PURGE_DAYS = 14
/** A subscription this young is not deleted on a 404/410. FCM sometimes answers
 * "gone" for a token created seconds earlier (measured: 2 sends in 6, right after
 * subscribing in Chrome); deleting then would silently unsubscribe a customer who
 * just opted in, since a customer's first push follows within the drain's minute. */
export const FRESH_GRACE_MINUTES = 10

export const vapidMissing = () =>
  ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].filter((k) => !env(k))

export const vapidConfigured = () => vapidMissing().length === 0

export type PushSubscriptionKeys = { auth: string; endpoint: string; p256dh: string }

export type PushMessage = {
  title: string
  body: string
  /** Where a tap on the notification lands. */
  url?: string
  /** Same tag replaces the previous notification instead of stacking, which is
   * also what turns an accidental second delivery into a no-op on the phone. */
  tag?: string
}

export type PushTarget = { audience: 'customer'; email: string } | { audience: 'staff' }

export type SingleSendResult =
  | { state: 'sent' }
  | { state: 'gone' }
  | { state: 'error'; error: string; status?: number }

// One import shared by every concurrent send: a message fanned out to several
// devices starts all its sends at once, before the first import has resolved.
//
// web-push is CommonJS. Depending on the loader, the import resolves either to
// a namespace whose `default` is the API (Node, vitest) or to the API itself
// with no `default` at all (the bundled server build) — reading `.default`
// blindly threw "Cannot read properties of undefined (reading
// 'setVapidDetails')" in production while every unit test passed.
type WebPush = typeof import('web-push')
const importWebPush = () =>
  import('web-push').then((m): WebPush => ('default' in m ? (m as unknown as { default: WebPush }).default : m))
let webPushModule: ReturnType<typeof importWebPush> | undefined

async function loadWebPush() {
  const webpush = await (webPushModule ??= importWebPush())
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
  return webpush
}

/**
 * Sends one message to one subscription. `gone` means the push service says
 * the subscription no longer exists (404/410): the browser was uninstalled or
 * permission revoked, and the row should be deleted rather than retried.
 */
export async function sendWebPush(subscription: PushSubscriptionKeys, message: PushMessage): Promise<SingleSendResult> {
  if (!vapidConfigured()) return { error: 'VAPID non configuré.', state: 'error' }

  try {
    const webpush = await loadWebPush()
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: { auth: subscription.auth, p256dh: subscription.p256dh } },
      JSON.stringify({
        body: message.body.slice(0, 240),
        tag: message.tag,
        title: message.title.slice(0, 120),
        url: message.url,
      }),
      { TTL: 60 * 60 * 24, timeout: 10_000, urgency: 'normal' },
    )
    return { state: 'sent' }
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) return { state: 'gone' }
    const base = err instanceof Error ? err.message : 'Erreur inconnue'
    return { error: status ? `HTTP ${status} — ${base}` : base, state: 'error', status }
  }
}

type Row = { endpoint: string; p256dh: string; auth: string; fresh?: boolean }

const FRESH_SQL = `(created_at > now() - interval '${FRESH_GRACE_MINUTES} minutes') AS fresh`


/**
 * Sends to every subscription of an audience (all staff devices, or every
 * device a customer registered under their email) and keeps the subscription
 * table honest about which ones still work.
 *
 * No subscription is `skipped`, not `failed`: nothing was wrong, there was
 * simply nobody to reach, so the notification stays honestly `pending`.
 */
export async function deliverPush(payload: Payload, target: PushTarget, message: PushMessage): Promise<DeliveryResult> {
  if (!vapidConfigured()) {
    return { ok: false, reason: `Push non configuré (variables manquantes : ${vapidMissing().join(', ')}).`, skipped: true }
  }

  const client = await payload.db.pool.connect()
  let found: Row[]
  try {
    if (target.audience === 'staff') {
      found = (await client.query(`SELECT endpoint, p256dh, auth, ${FRESH_SQL} FROM push_subscriptions WHERE audience = 'staff'`)).rows
    } else {
      const email = target.email.trim().toLowerCase()
      if (!email) return { ok: false, reason: 'Aucune adresse pour retrouver un abonnement push.', skipped: true }
      found = (
        await client.query(
          `SELECT endpoint, p256dh, auth, ${FRESH_SQL} FROM push_subscriptions
            WHERE audience = 'customer' AND lower(customer_email) = $1`,
          [email],
        )
      ).rows
    }
  } finally {
    client.release()
  }

  // One send per endpoint, whatever the query returned: a device must never
  // be messaged twice for one notification.
  const rows = [...new Map(found.map((r) => [r.endpoint, r])).values()]
  if (rows.length === 0) return { ok: false, reason: 'Aucun appareil abonné aux notifications push.', skipped: true }

  const results = await Promise.all(
    rows.map(async (row): Promise<SingleSendResult> => {
      const result = await sendWebPush({ auth: row.auth, endpoint: row.endpoint, p256dh: row.p256dh }, message)
      // Too young to be believed: counted as a failure and retried by the drain,
      // which deletes it for good if it is still gone after the grace period.
      if (result.state === 'gone' && row.fresh) {
        return { error: `HTTP 410 — abonnement créé il y a moins de ${FRESH_GRACE_MINUTES} min, nouvel essai`, state: 'error', status: 410 }
      }
      return result
    }),
  )

  const endpointsWhere = (state: SingleSendResult['state']) =>
    rows.filter((_, i) => results[i].state === state).map((r) => r.endpoint)

  const sent = endpointsWhere('sent')
  const gone = endpointsWhere('gone')
  const failed = rows
    .map((row, i) => ({ endpoint: row.endpoint, result: results[i] }))
    .filter((r): r is { endpoint: string; result: { state: 'error'; error: string; status?: number } } => r.result.state === 'error')

  await recordOutcomes(payload, { failed, gone, sent })

  if (sent.length > 0) return { ok: true }
  if (failed.length > 0) return { error: failed[0].result.error, ok: false }
  return { ok: false, reason: 'Tous les abonnements push étaient expirés.', skipped: true }
}

/** Bookkeeping after a send. Never throws: delivery has already happened. */
async function recordOutcomes(
  payload: Payload,
  { failed, gone, sent }: { failed: { endpoint: string; result: { error: string } }[]; gone: string[]; sent: string[] },
): Promise<void> {
  const pool = payload.db.pool
  try {
    if (sent.length > 0) {
      await pool.query(
        `UPDATE push_subscriptions
            SET failure_count = 0, failing_since = NULL, last_error = NULL, last_used_at = now(), updated_at = now()
          WHERE endpoint = ANY($1::text[])`,
        [sent],
      )
    }

    if (gone.length > 0) {
      await pool.query('DELETE FROM push_subscriptions WHERE endpoint = ANY($1::text[])', [gone])
    }

    for (const { endpoint, result } of failed) {
      await pool.query(
        `UPDATE push_subscriptions
            SET failure_count = COALESCE(failure_count, 0) + 1,
                failing_since = COALESCE(failing_since, now()),
                last_error = left($2, 300),
                updated_at = now()
          WHERE endpoint = $1`,
        [endpoint, result.error],
      )
    }

    if (failed.length > 0) {
      await pool.query(
        `DELETE FROM push_subscriptions
          WHERE endpoint = ANY($1::text[])
            AND failure_count >= $2
            AND failing_since < now() - ($3 || ' days')::interval`,
        [failed.map((f) => f.endpoint), FAILURE_LIMIT, FAILURE_GRACE_DAYS],
      )
    }
  } catch (err) {
    payload.logger.warn({ err }, 'État des abonnements push non mis à jour')
  }
}

/** Housekeeping for /api/jobs/tick: drops subscriptions that have been failing
 * for STALE_PURGE_DAYS without anyone messaging them since. */
export async function purgeStaleSubscriptions(payload: Payload): Promise<number> {
  const res = await payload.db.pool.query(
    `DELETE FROM push_subscriptions WHERE failing_since < now() - ($1 || ' days')::interval`,
    [STALE_PURGE_DAYS],
  )
  return res.rowCount ?? 0
}

/**
 * Pushes an alert to the shop's staff devices without making the caller wait.
 *
 * Fire-and-forget on purpose: callers are a paid checkout, a stock write and a
 * booking, none of which may be slowed or failed by a push service. Callers
 * only invoke it after claiming the deduplicated notification row — and after
 * that row is committed — so neither a replayed request nor a rolled-back
 * transaction produces a push.
 */
export function pushToStaff(payload: Payload, message: PushMessage): void {
  if (!vapidConfigured()) return
  void deliverPush(payload, { audience: 'staff' }, message)
    .then((result) => {
      if (!result.ok && !result.skipped) payload.logger.warn(`Push staff échoué : ${result.error}`)
    })
    .catch((err) => payload.logger.error({ err }, 'Push staff en erreur'))
}

/** Where a customer's tap on an order notification lands. */
export const trackingUrl = () => `${(process.env.FRONTEND_URL || '').replace(/\/+$/, '')}/suivi-commande`
