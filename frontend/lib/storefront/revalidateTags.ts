/**
 * Every tag the storefront attaches to a cached fetch, and so every tag the
 * CMS may ask it to purge (app/api/revalidate/route.ts).
 *
 * This is an allowlist, so a tag missing from it is not ignored — the whole
 * request is refused with a 400, and the cache it names never gets purged.
 * That has happened twice:
 *
 *   - `payment-settings`: the CMS asked for it on every save of the payment
 *     global, and the server log answered "Purge du cache storefront refusée
 *     (HTTP 400)" each time, so a corrected RIB or a newly enabled transfer
 *     sat behind a stale cache until it expired on its own.
 *   - `pages`, `faqs` and `posts`: the three editorial collections purge their
 *     tag on every save. None was listed, so a page written in the admin
 *     stayed hidden behind "document en cours de publication" for up to an
 *     hour, the length of its cache.
 *
 * `stores`, `services`, `collections-page` and `shipping-rules` are here ahead
 * of, or without, a hook that requests them: the list has to be a superset of
 * what any caller might legitimately ask for, or adding a hook on the CMS side
 * silently produces the same 400. tests/unit/revalidateTags.spec.ts reads the
 * storefront's own tag constants and fails when one is missing from this set.
 *
 * Kept as an explicit list rather than "anything the client sends" because the
 * endpoint is reachable from the public internet: revalidateTag on an
 * arbitrary string is a free way to force every request back to origin.
 */
export const ALLOWED_TAGS: ReadonlySet<string> = new Set([
  "collections-page",
  "faqs",
  "home",
  "navigation",
  "pages",
  "payment-settings",
  "posts",
  "services",
  "shipping-rules",
  "site-chrome",
  "stores",
  "theme",
]);
