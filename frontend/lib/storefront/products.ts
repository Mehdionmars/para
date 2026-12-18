// Server-only: live product data for storefront rails, fetched directly from
// Payload on every request — NOT data/products.ts, which is a point-in-time
// snapshot written by `npm run sync-cms`. A price/stock/image edit made in
// the CMS shows up here on the next page load, no re-sync needed.
import { CMS_URL } from "@/lib/dashboard/constants";
import { mediaSrc } from "@/lib/mediaSrc";
import { stockStatus } from "@/lib/dashboard/products-types";
import { reflowDescription } from "@/lib/storefront/descriptionText";
import { resolveBadgesForDoc, type ResolvedBadge } from "@/lib/productBadges";
import type { Category, Product } from "@/data/products";
import type { RailDef } from "@/data/home";
import type { StockState } from "./catalogue";

/** `gallery` holds the *alternate* shots only (the hero is `image`), and is
 *  absent for the many products that have just one photograph. */
export type LiveProduct = Product & { image: string; gallery?: string[] };

/** Re-exported so existing importers keep working; defined once in lib/productBadges. */
export type { ResolvedBadge };

export type PayloadMediaRef =
  | { url?: string; width?: number | null; height?: number | null }
  | number
  | null
  | undefined;

/**
 * The uploaded image's own dimensions, when Payload resolved the media
 * document rather than returning a bare id.
 *
 * Needed wherever a frame should take the picture's shape instead of
 * imposing one. Payload stores width and height on every upload, and they
 * were simply being dropped alongside the url — see resolveMediaUrl below.
 */
export function resolveMediaSize(ref: PayloadMediaRef): { width: number; height: number } | null {
  if (!ref || typeof ref !== "object") return null;
  const width = Number(ref.width);
  const height = Number(ref.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return { width, height };
}
export type PayloadBrandRef = { id?: number; name?: string; slug?: string | null } | number | null | undefined;

export type PayloadBadge = {
  enabled?: boolean | null;
  type?: string | null;
  text?: string | null;
  bgColor?: string | null;
  textColor?: string | null;
  priority?: number | null;
};

export type PayloadProductDoc = {
  id: number;
  slug?: string | null;
  name: string;
  brand?: PayloadBrandRef;
  category: string;
  size?: string | null;
  price: number;
  oldPrice?: number | null;
  badges?: PayloadBadge[] | null;
  rating?: number | null;
  reviews?: number | null;
  tint?: string | null;
  description?: string | null;
  image?: PayloadMediaRef;
  /** Lives on the base doc, not just the detail one: Payload returns these
   *  rows on list queries too, and the bundle upsell reads the second image
   *  for its hover swap. Most products have none — hence optional. */
  gallery?: { image?: PayloadMediaRef }[] | null;
  createdAt: string;
  featured?: boolean | null;
  subCategory?: string | null;
  /** Ids at depth 0, documents at depth ≥ 1. */
  relatedProducts?: (number | { id: number })[] | null;
};

export type PayloadVariantRow = {
  /** Payload's own array-row id (a varchar). Stable across edits to the row,
   * which is what makes it usable as a cart and order-line identity. */
  id?: string | null;
  image?: PayloadMediaRef;
  optionValue?: string | null;
  sku?: string | null;
  barcode?: string | null;
  /** Null in "same-price" mode — the product's own price applies. */
  price?: number | null;
  oldPrice?: number | null;
  stock?: number | null;
  lowStockThreshold?: number | null;
  active?: boolean | null;
};

/** The extra fields only the product detail page needs (gallery, live
 * inventory, variants) on top of what rails already read. */
export type PayloadProductDetailDoc = PayloadProductDoc & {
  hasVariants?: boolean | null;
  variantOptionType?: string | null;
  variantPricingMode?: "same-price" | "per-variant" | null;
  variants?: PayloadVariantRow[] | null;
  updatedAt?: string;
  stock?: number | null;
  lowStockThreshold?: number | null;
  sku?: string | null;
  barcode?: string | null;
  isPublished?: boolean | null;
  discontinued?: boolean | null;
};

// Badge labels/colours/priorities and the whole resolution rule now live in
// lib/productBadges.core.mjs, shared with the ProductBadges component and with
// scripts/sync-cms.mjs — this file used to keep its own copy of both.

/**
 * A browser-usable URL for a CMS media reference.
 *
 * The mapping itself lives in lib/mediaSrc so the dashboard, which resolves
 * media through entirely different code paths, cannot drift from it — it
 * already had: the catalogue table handed Payload's relative URL straight to
 * next/image, which answered 400.
 */
export function resolveMediaUrl(media: PayloadMediaRef): string {
  if (!media || typeof media !== "object" || !media.url) return "";
  return mediaSrc(media.url);
}

export function resolveBrandName(brand: PayloadBrandRef): string {
  return brand && typeof brand === "object" && brand.name ? brand.name : "";
}

/** The brand's slug as stored in the CMS, or undefined. Never derived from
 * the name: a slug an editor changed would then link to a page that 404s. */
export function resolveBrandSlug(brand: PayloadBrandRef): string | undefined {
  return brand && typeof brand === "object" && brand.slug ? brand.slug : undefined;
}

/**
 * An editor's explicitly configured badges win; only when none are enabled
 * (or none resolve to real text) does a single badge get computed from real
 * signals — a genuine discount, "featured", or recency — never random.
 *
 * The rule itself is shared with the snapshot generator (see
 * lib/productBadges.core.mjs) so a product cannot wear one badge set on a
 * live page and a different one in data/products.ts.
 */
export function resolveBadges(doc: PayloadProductDoc): ResolvedBadge[] {
  return resolveBadgesForDoc(doc);
}

function toLiveProduct(doc: PayloadProductDoc): LiveProduct {
  return {
    badges: resolveBadges(doc),
    brand: resolveBrandName(doc.brand),
    brandSlug: resolveBrandSlug(doc.brand),
    cat: doc.category as Category,
    desc: doc.description || "",
    id: doc.id,
    slug: doc.slug || String(doc.id),
    image: resolveMediaUrl(doc.image),
    gallery: (doc.gallery || []).map((row) => resolveMediaUrl(row.image)).filter(Boolean),
    name: doc.name,
    old: doc.oldPrice && doc.oldPrice > doc.price ? doc.oldPrice : 0,
    price: doc.price,
    rating: doc.rating ?? 5,
    reviews: doc.reviews ?? 0,
    size: doc.size || "",
    tint: doc.tint || "#F2F2F2",
  };
}

// Every eligibility rule a homepage rail applies, in one place — mirrors the
// "why is this product excluded" reasons shown in the dashboard.
const BASE_ELIGIBILITY: Record<string, unknown>[] = [
  { isPublished: { equals: true } },
  { discontinued: { not_equals: true } },
  { stock: { greater_than: 0 } },
];

function sortParam(sortOrder: RailDef["sortOrder"]): string {
  switch (sortOrder) {
    case "price-asc":
      return "price";
    case "price-desc":
      return "-price";
    case "name-asc":
      return "name";
    case "rating-desc":
      return "-rating";
    default:
      return "-createdAt";
  }
}

/**
 * Same query as `fetchProducts`, but `null` means "the CMS could not be
 * reached" where `[]` means "the CMS answered, and nothing matched".
 *
 * Most callers do not care — a rail with no products and a rail whose fetch
 * failed both fall back the same way. One does: the promotions block hides
 * itself when there are genuinely no offers, and must NOT hide itself just
 * because the CMS blinked, or an unreachable backend silently deletes a
 * section from the page.
 */
async function fetchProductsOrNull(
  where: Record<string, unknown>,
  limit: number,
  sort: string,
): Promise<PayloadProductDoc[] | null> {
  const params = new URLSearchParams();
  params.set("where", JSON.stringify(where));
  params.set("limit", String(limit));
  params.set("depth", "1");
  params.set("sort", sort);

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, { cache: "no-store" });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json();
  return data.docs || [];
}

async function fetchProducts(where: Record<string, unknown>, limit: number, sort: string): Promise<PayloadProductDoc[]> {
  return (await fetchProductsOrNull(where, limit, sort)) ?? [];
}

/** Real order-quantity ranking from the PII-free aggregate endpoint — never
 * a fabricated "sales" number. Empty when no non-cancelled orders exist yet. */
async function fetchBestSellingRanking(limit: number): Promise<number[]> {
  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/homepage/best-selling?limit=${limit * 3}`, { cache: "no-store" });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const data = await res.json();
  return (data.ranked as { productId: number; quantity: number }[]).map((r) => r.productId);
}

/** The "no eligible products for this rail's configured source" case —
 * falls back to the broadest honest query (any in-stock, published,
 * non-discontinued product, newest first) rather than an empty section. */
async function fetchFallback(limit: number): Promise<PayloadProductDoc[]> {
  return fetchProducts({ and: BASE_ELIGIBILITY }, limit, "-createdAt");
}

/** Resolves one rail's products live against Payload/Postgres. Always
 * `cache: "no-store"` — this is specifically the data whose freshness on
 * refresh matters (price/stock/image edits), unlike the rest of the page's
 * synced editorial copy. */
export async function fetchRailProducts(rail: RailDef): Promise<LiveProduct[]> {
  const limit = rail.limit || 8;
  let docs: PayloadProductDoc[] = [];

  if (rail.productSource === "manual") {
    if (rail.productIds.length) {
      const and = [...BASE_ELIGIBILITY, { id: { in: rail.productIds } }];
      const found = await fetchProducts({ and }, rail.productIds.length, "-createdAt");
      const byId = new Map(found.map((d) => [d.id, d]));
      // Payload's `in` doesn't preserve request order — restore the curator's own picked order.
      docs = rail.productIds.map((id) => byId.get(id)).filter((d): d is PayloadProductDoc => Boolean(d));
    }
  } else if (rail.productSource === "bestSelling") {
    const ranking = await fetchBestSellingRanking(limit);
    if (ranking.length) {
      const and = [...BASE_ELIGIBILITY, { id: { in: ranking } }];
      const found = await fetchProducts({ and }, ranking.length, "-createdAt");
      const byId = new Map(found.map((d) => [d.id, d]));
      docs = ranking
        .map((id) => byId.get(id))
        .filter((d): d is PayloadProductDoc => Boolean(d))
        .slice(0, limit);
    }
    // No real sales yet (new store, or every past order was cancelled/refunded)
    // — falls through to the generic fallback below rather than inventing a ranking.
  } else {
    // "brand" has no extra clause of its own — brandFilterId below is the
    // whole point of that source. "promotion" means a real discount is set
    // (oldPrice only ever holds a value when there's a genuine markdown,
    // same convention `computeBadge` above already relies on).
    const and = [...BASE_ELIGIBILITY];
    if (rail.brandFilterId) and.push({ brand: { equals: rail.brandFilterId } });
    if (rail.productSource === "featured") and.push({ featured: { equals: true } });
    if (rail.productSource === "category" && rail.category) and.push({ category: { equals: rail.category } });
    if (rail.productSource === "promotion") and.push({ oldPrice: { greater_than: 0 } });
    docs = await fetchProducts({ and }, limit, sortParam(rail.sortOrder));
  }

  if (docs.length === 0) {
    docs = await fetchFallback(limit);
  }

  return docs.map(toLiveProduct);
}

/**
 * The products the "Les offres du moment" block is allowed to show: live,
 * genuinely discounted, in stock.
 *
 * Deliberately no `fetchFallback`. A rail with nothing to show falls back to
 * the broadest honest query, because a rail promises a selection. This block
 * promises a *discount*, and padding it with full-price products is precisely
 * the bug it used to have — it rendered `PRODUCTS.slice(0, 8)` off the static
 * snapshot and called eight full-price arrivals "nos meilleures offres".
 * Nothing on sale returns nothing, and the section removes itself.
 *
 * Payload cannot compare two columns in a `where`, so `oldPrice > 0` is the
 * query and the real `oldPrice > price` test happens on the mapped result —
 * `toLiveProduct` already zeroes `old` when it does not exceed `price`.
 */
export async function fetchDiscountedProducts(limit: number): Promise<LiveProduct[] | null> {
  const and = [...BASE_ELIGIBILITY, { oldPrice: { greater_than: 0 } }];
  const docs = await fetchProductsOrNull({ and }, Math.max(limit * 2, limit), "-createdAt");
  // Unreachable CMS: hand back null so the caller keeps its own fallback
  // rather than reading an empty list as "nothing is on sale".
  if (docs === null) return null;
  return (
    docs
      .map(toLiveProduct)
      .filter((p) => p.old > p.price)
      // A third of the catalogue has no photograph yet. Nothing is hidden, but
      // the ones that have one lead, so the grid does not open on placeholders.
      .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)))
      .slice(0, limit)
  );
}

/**
 * The newest in-stock products of one broad category, or of the whole shop when
 * `category` is omitted.
 *
 * Deliberately no `fetchFallback`. A rail promises a selection and may pad it;
 * a shelf is labelled "Visage", so padding it with hair care is a lie the
 * shopper can see. An empty answer (or an unreachable CMS) returns [] and the
 * shelf removes itself. Products with a photograph lead, since a third of the
 * catalogue has none yet and a shelf should not open on placeholders.
 */
export async function fetchShelfProducts(category: string | null, limit: number): Promise<LiveProduct[]> {
  const and: Record<string, unknown>[] = [...BASE_ELIGIBILITY];
  if (category) and.push({ category: { equals: category } });
  const docs = await fetchProducts({ and }, limit * 3, "-createdAt");
  return docs
    .map(toLiveProduct)
    .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)))
    .slice(0, limit);
}

/**
 * One real product to headline a category in the mega menu: the editor's
 * "featured" flag wins, then the newest in-stock product, and only a product
 * with a photograph qualifies — a menu card with a grey box is worse than no
 * card. Cached and tagged like the rest of the navigation, because the header
 * renders on every page and must not hit the CMS once per category per view.
 */
export async function fetchMegaMenuFeatured(categoryName: string): Promise<LiveProduct | null> {
  const params = new URLSearchParams();
  params.set("where", JSON.stringify({ and: [...BASE_ELIGIBILITY, { category: { equals: categoryName } }] }));
  params.set("limit", "12");
  params.set("depth", "1");
  params.set("sort", "-featured,-createdAt");

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, {
      next: { revalidate: 3600, tags: ["navigation", "products"] },
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const docs = (data?.docs ?? []) as PayloadProductDoc[];
  return docs.map(toLiveProduct).find((p) => p.image) ?? null;
}

/**
 * The products behind the "featured + promo banner" block.
 *
 * `featured` is an editor's flag on the product itself, so the block follows
 * what the shop actually promotes rather than a second list to keep in sync.
 * When nothing is flagged it falls back to the newest in-stock products —
 * unlike the promotions block, which must stay empty rather than lie, a
 * "selection" with no explicit picks is still honestly a selection.
 */
export async function fetchFeaturedProducts(limit: number, { fallback = true }: { fallback?: boolean } = {}): Promise<LiveProduct[]> {
  const and = [...BASE_ELIGIBILITY, { featured: { equals: true } }];
  const featured = await fetchProducts({ and }, limit, "-createdAt");
  const docs = featured.length > 0 || !fallback ? featured : await fetchFallback(limit);
  return docs.map(toLiveProduct).slice(0, limit);
}

/**
 * The shop's real best sellers, in order of quantity ordered, or null when
 * there are fewer than `minimum` of them still on sale.
 *
 * Null rather than a padded list: the caller titles the section from this,
 * and "Nos Best Sellers" over products nobody has bought is exactly the claim
 * the home page must not make. A short real ranking is not padded either.
 */
export async function fetchBestSellingProducts(limit: number, minimum = 4): Promise<LiveProduct[] | null> {
  const ranking = await fetchBestSellingRanking(limit).catch(() => []);
  if (ranking.length < minimum) return null;
  const found = await fetchProducts({ and: [...BASE_ELIGIBILITY, { id: { in: ranking } }] }, ranking.length, "-createdAt");
  const byId = new Map(found.map((d) => [d.id, d]));
  const docs = ranking
    .map((id) => byId.get(id))
    .filter((d): d is PayloadProductDoc => Boolean(d))
    .slice(0, limit);
  return docs.length >= minimum ? docs.map(toLiveProduct) : null;
}

/**
 * The in-stock products of one aisle (`subCategory`) or one broad category,
 * the editor's featured picks first, then the newest. Products with a
 * photograph lead, keeping that order among themselves. No fallback: a tab
 * labelled "Taches" padded with shampoo would be a visible lie.
 */
export async function fetchAisleProducts(
  filter: { subCategory: string } | { category: string },
  limit: number,
): Promise<LiveProduct[]> {
  const clause = "subCategory" in filter ? { subCategory: { equals: filter.subCategory } } : { category: { equals: filter.category } };
  const docs = await fetchProducts({ and: [...BASE_ELIGIBILITY, clause] }, limit * 3, "-featured,-createdAt");
  return docs
    .map(toLiveProduct)
    .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)))
    .slice(0, limit);
}

/** A product sold as a set: "Pack Repair", "Coffret découverte". Whole words
 * only, so "Package" or "Packshot" in a name is not a gift set. */
const GIFT_PACK_NAME = /\b(pack|coffret)s?\b/i;

/**
 * Real gift sets from the catalogue: published, in stock, named as a pack or a
 * coffret, at their live price. Never the CMS's editorial coffret cards, which
 * describe sets that are not products and cannot be added to a cart.
 */
export async function fetchGiftPacks(limit: number): Promise<LiveProduct[]> {
  const and = [...BASE_ELIGIBILITY, { or: [{ name: { like: "pack" } }, { name: { like: "coffret" } }] }];
  const docs = await fetchProducts({ and }, Math.min(limit * 4, 100), "-createdAt");
  return docs
    .filter((d) => GIFT_PACK_NAME.test(d.name))
    .map(toLiveProduct)
    .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)))
    .slice(0, limit);
}

/**
 * How many products an aisle holds and one photograph to show it by.
 *
 * Cached and tagged like the mega menu's picture: this is page furniture, not
 * a price, and the home page asks for several aisles on every view. Null when
 * the CMS cannot answer.
 */
export async function fetchAisleCover(subCategory: string): Promise<{ count: number; image: string } | null> {
  const params = new URLSearchParams();
  params.set("where", JSON.stringify({ and: [...BASE_ELIGIBILITY, { subCategory: { equals: subCategory } }] }));
  params.set("limit", "12");
  params.set("depth", "1");
  params.set("sort", "-featured,-createdAt");

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, { next: { revalidate: 3600, tags: ["products"] } });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data) return null;
  const docs = (data.docs ?? []) as PayloadProductDoc[];
  const image = docs.map(toLiveProduct).find((p) => p.image)?.image ?? "";
  return { count: Number(data.totalDocs) || docs.length, image };
}

/** Resolves a specific, curator-picked set of products live (same eligibility
 * rules and order-preservation as a manual rail) — used for the campaign
 * block's product picks and the dermo corner's per-product highlights. */
export async function fetchProductsByIds(ids: number[]): Promise<LiveProduct[]> {
  if (ids.length === 0) return [];
  const and = [...BASE_ELIGIBILITY, { id: { in: ids } }];
  const found = await fetchProducts({ and }, ids.length, "-createdAt");
  const byId = new Map(found.map((d) => [d.id, d]));
  return ids.map((id) => byId.get(id)).filter((d): d is PayloadProductDoc => Boolean(d)).map(toLiveProduct);
}

// ---- product detail page ------------------------------------------------

/** Thrown when Payload itself is unreachable/erroring, as opposed to
 * answering "no such product". The detail page must tell these apart: the
 * first is a 500 (a real outage we should surface), the second a 404.
 * Collapsing them would make every CMS hiccup look like a deleted product
 * and quietly de-index the whole catalogue. */
export class CmsUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Payload CMS is unreachable");
    this.name = "CmsUnavailableError";
    this.cause = cause;
  }
}

/** One selectable option (a contenance, a format, a shade…) as the PDP
 * needs it: price already resolved for the product's pricing mode, stock
 * and identifiers always its own. */
export type LiveVariant = {
  /** The `products_variants` row id. The cart, the checkout and the order
   * line all key on it — never on the option's label, which an editor can
   * rename without that meaning "a different product". */
  id: string;
  optionValue: string;
  sku: string;
  price: number;
  old: number;
  stock: number;
  stockState: StockState;
  /** This option's own photo. Empty when the row has none, in which case the
   * product's gallery stands. */
  image: string;
};

export type LiveProductDetail = Product & {
  image: string;
  /** Hero image first, then the CMS gallery rows. Never empty. */
  gallery: string[];
  stock: number;
  stockState: StockState;
  sku: string;
  updatedAt: string;
  /** Empty when the product has no variants — the PDP then shows no
   * option selector at all rather than an invented one. */
  variants: LiveVariant[];
  /** Label for the selector, e.g. "Contenance". Empty when no variants. */
  variantOptionLabel: string;
  /** True when every variant shares the product's price, so the displayed
   * amount must not change as the shopper switches option. */
  sameVariantPrice: boolean;
  /** The aisle under `cat`, or null when the product has none. */
  subCategory: string | null;
  /** "Produits associés (routine)", in the editor's order. */
  relatedIds: number[];
};

/** A product page is only served for a product the storefront actually
 * sells — same visibility rule the catalogue applies, so unpublishing or
 * discontinuing one in Payload takes its page down on the next request
 * without a rebuild. */
const DETAIL_VISIBLE = [{ isPublished: { equals: true } }, { discontinued: { not_equals: true } }];

const NO_PHOTO_PLACEHOLDER = "/assets/product-placeholder.svg";

/** Human label for the selector, from the CMS's option-type enum. */
const VARIANT_OPTION_LABELS: Record<string, string> = {
  contenance: "Contenance",
  format: "Format",
  taille: "Taille",
  couleur: "Couleur",
  parfum: "Parfum",
  pack: "Pack",
  autre: "Option",
};

function toLiveProductDetail(doc: PayloadProductDetailDoc): LiveProductDetail {
  const hero = resolveMediaUrl(doc.image) || NO_PHOTO_PLACEHOLDER;
  const galleryImages = (doc.gallery || []).map((row) => resolveMediaUrl(row.image)).filter(Boolean);
  const stock = doc.stock ?? 0;

  // "same-price" is the default and the fallback for a null: a variant row
  // without its own price must never render as 0 MAD.
  const sameVariantPrice = (doc.variantPricingMode ?? "same-price") !== "per-variant";

  const variants: LiveVariant[] = doc.hasVariants
    ? (doc.variants || [])
        // A row with no id could not be told apart from another in the cart
        // or on an order, so it is not offered for sale at all.
        .filter((v) => v.active !== false && v.optionValue && v.id)
        .map((v) => {
          const variantStock = v.stock ?? 0;
          const price = sameVariantPrice ? doc.price : (v.price ?? doc.price);
          const old = sameVariantPrice
            ? doc.oldPrice && doc.oldPrice > doc.price
              ? doc.oldPrice
              : 0
            : v.oldPrice && v.price && v.oldPrice > v.price
              ? v.oldPrice
              : 0;
          return {
            id: String(v.id),
            image: resolveMediaUrl(v.image) || "",
            old,
            optionValue: String(v.optionValue),
            price,
            sku: v.sku || doc.sku || "",
            stock: variantStock,
            stockState: stockStatus({ lowStockThreshold: v.lowStockThreshold ?? 5, stock: variantStock }),
          };
        })
    : [];

  return {
    sameVariantPrice,
    variantOptionLabel: variants.length ? VARIANT_OPTION_LABELS[doc.variantOptionType || "contenance"] || "Option" : "",
    variants,
    badges: resolveBadges(doc),
    brand: resolveBrandName(doc.brand),
    brandSlug: resolveBrandSlug(doc.brand),
    cat: doc.category as Category,
    // Line breaks kept for the product page, PDF hard wraps rejoined.
    desc: reflowDescription(doc.description),
    gallery: [hero, ...galleryImages],
    id: doc.id,
    image: hero,
    name: doc.name,
    old: doc.oldPrice && doc.oldPrice > doc.price ? doc.oldPrice : 0,
    price: doc.price,
    rating: doc.rating ?? 5,
    relatedIds: (doc.relatedProducts || [])
      .map((r) => (typeof r === "object" && r !== null ? r.id : r))
      .filter((id): id is number => Number.isInteger(id)),
    reviews: doc.reviews ?? 0,
    size: doc.size || "",
    sku: doc.sku || "",
    slug: doc.slug || String(doc.id),
    stock,
    subCategory: doc.subCategory ?? null,
    stockState: stockStatus({ lowStockThreshold: doc.lowStockThreshold ?? 5, stock }),
    tint: doc.tint || "#F2F2F2",
    updatedAt: doc.updatedAt || doc.createdAt,
  };
}

/** One product, resolved live against Payload by its `slug` (never by id —
 * see fetchProductByLegacyId for the old numeric-URL redirect path).
 *
 * `cache: "no-store"`: this page shows price, stock and availability, the
 * data a shopper acts on and where being stale is actively harmful. Slower-
 * moving page furniture (similar products) is cached separately below.
 *
 * Returns null when Payload answers but has no matching visible product
 * (→ 404); throws CmsUnavailableError when Payload can't be reached at all. */
export async function fetchProductBySlug(slug: string): Promise<LiveProductDetail | null> {
  const params = new URLSearchParams();
  params.set("where", JSON.stringify({ and: [...DETAIL_VISIBLE, { slug: { equals: slug } }] }));
  params.set("limit", "1");
  params.set("depth", "2");

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, { cache: "no-store" });
  } catch (err) {
    throw new CmsUnavailableError(err);
  }
  if (!res.ok) throw new CmsUnavailableError(`HTTP ${res.status}`);

  const data = await res.json();
  const doc = (data.docs || [])[0] as PayloadProductDetailDoc | undefined;
  return doc ? toLiveProductDetail(doc) : null;
}

/** Old links used the numeric id (`/produit/123`). Resolves one so the page
 * can permanent-redirect to the product's real slug instead of 404ing a URL
 * that may still be bookmarked, shared or indexed. */
export async function fetchProductByLegacyId(param: string): Promise<LiveProductDetail | null> {
  if (!/^\d+$/.test(param)) return null;

  const params = new URLSearchParams();
  params.set("where", JSON.stringify({ and: [...DETAIL_VISIBLE, { id: { equals: Number(param) } }] }));
  params.set("limit", "1");
  params.set("depth", "2");

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, { cache: "no-store" });
  } catch (err) {
    throw new CmsUnavailableError(err);
  }
  if (!res.ok) throw new CmsUnavailableError(`HTTP ${res.status}`);

  const data = await res.json();
  const doc = (data.docs || [])[0] as PayloadProductDetailDoc | undefined;
  return doc ? toLiveProductDetail(doc) : null;
}

/** Same-category suggestions for the "Vous aimerez aussi" rail. Unlike the
 * product itself this is editorial filler, not data a shopper transacts on,
 * so it's cached for 5 minutes instead of fetched fresh on every hit. */
/**
 * What "Complétez votre routine" proposes on a product page, in order:
 *
 * 1. the editor's picks ("Produits associés (routine)" on the product);
 * 2. products from the same aisle — same category *and* sub-category;
 * 3. products from the same category.
 *
 * Every one of these is a product backend/src/lib/routineOffer.ts accepts in
 * a lot with this product (a pick, or the same category), which is what lets
 * the block preview a discount checkout will actually grant. The aisle step
 * requires the category too: a few products carry a sub-category that does
 * not match their broad category, and those would be previewed and refused.
 */
export async function fetchRoutineSuggestions(
  product: { id: number; cat: string; subCategory: string | null; relatedIds: number[] },
  limit = 4,
): Promise<LiveProduct[]> {
  const picks = product.relatedIds.filter((id) => id !== product.id);
  const picked = picks.length > 0 ? (await fetchProductsByIds(picks)).slice(0, limit) : [];

  const exclude = [product.id, ...picked.map((p) => p.id)];
  const sameCategory = async (extra: Record<string, unknown>[], count: number): Promise<LiveProduct[]> => {
    if (count <= 0) return [];
    const docs = await fetchProducts(
      { and: [...BASE_ELIGIBILITY, { category: { equals: product.cat } }, { id: { not_in: exclude } }, ...extra] },
      count,
      "-createdAt",
    );
    return docs.map(toLiveProduct);
  };

  const sameAisle = product.subCategory
    ? await sameCategory([{ subCategory: { equals: product.subCategory } }], limit - picked.length)
    : [];
  exclude.push(...sameAisle.map((p) => p.id));
  const sameShelf = await sameCategory([], limit - picked.length - sameAisle.length);

  return [...picked, ...sameAisle, ...sameShelf];
}

export async function fetchSimilarProducts(product: { id: number; cat: string }, limit = 4): Promise<LiveProduct[]> {
  const where = {
    and: [...BASE_ELIGIBILITY, { category: { equals: product.cat } }, { id: { not_equals: product.id } }],
  };
  const params = new URLSearchParams();
  params.set("where", JSON.stringify(where));
  params.set("limit", String(limit));
  params.set("depth", "1");
  params.set("sort", "-createdAt");

  let res: Response;
  try {
    res = await fetch(`${CMS_URL}/api/products?${params.toString()}`, { next: { revalidate: 300 } });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const data = await res.json();
  return ((data.docs || []) as PayloadProductDoc[]).map(toLiveProduct);
}
