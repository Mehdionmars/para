// Server-only: the data behind the home page's seven fixed sections.
//
// Every list here is read live from Payload and every one of them may come
// back empty. An empty list removes its section (or its tab, or its half of a
// section); nothing is padded with invented products, brands or numbers.
import type { BrandFeatured } from "@/data/home";
import { mediaSrc } from "@/lib/mediaSrc";
import { CMS_URL } from "@/lib/dashboard/constants";
import { AISLE_GROUPS } from "@/lib/storefront/aisles";
import { fetchAllBrandsWithCounts, type StorefrontBrand } from "@/lib/storefront/catalogue";
import {
  fetchAisleCover,
  fetchAisleProducts,
  fetchBestSellingProducts,
  fetchFeaturedProducts,
  fetchGiftPacks,
  fetchShelfProducts,
  type LiveProduct,
} from "@/lib/storefront/products";
import { fetchServices } from "@/lib/storefront/services";

export type SpineBrand = { name: string; slug: string; logo: string | null; count: number };
export type SpineNewBrand = SpineBrand & { since: string };
export type SpineAisle = { slug: string; label: string; count: number; image: string };
export type SpineFavoriteTab = { key: string; label: string; href: string; products: LiveProduct[] };
export type SpineService = { id: number; title: string; sub: string; img: string; price: number; duration: string };

export type HomeSpineData = {
  /** `ranked` is true only when the list is a real sales ranking. */
  bestSellers: { ranked: boolean; products: LiveProduct[] };
  trends: { brands: SpineBrand[]; aisles: SpineAisle[] };
  favorites: SpineFavoriteTab[];
  giftPacks: LiveProduct[];
  /** Newest first, longer than one shelf; see `newArrivalsShelf`. */
  newArrivals: { products: LiveProduct[]; brands: SpineNewBrand[] };
  services: SpineService[];
};

const SHELF_SIZE = 8;

/**
 * The concerns behind "Les favoris de la saison", each pointing at the aisle
 * that actually holds it. "Éclat" has no aisle of its own (it shares
 * `anti-taches` with Taches), so it is not offered rather than duplicated.
 */
const FAVORITE_TABS: { key: string; label: string; href: string; filter: { subCategory: string } | { category: string } }[] = [
  { key: "hydratation", label: "Hydratation", href: "/shop/peaux-seches", filter: { subCategory: "peaux-seches" } },
  { key: "taches", label: "Taches", href: "/shop/anti-taches", filter: { subCategory: "anti-taches" } },
  { key: "rides", label: "Rides", href: "/shop/anti-age", filter: { subCategory: "anti-age" } },
  { key: "bebe", label: "Bébé", href: "/shop/bebe-maman", filter: { category: "Baby & Mom" } },
];

/** The aisles shown under "Tendances sur les réseaux", in display order. */
const TREND_AISLES = ["purifiants", "chute-de-cheveux", "solaire", "peelings-doux", "cremes-cicatrisantes", "peaux-sensibles"];
const TREND_AISLE_MIN_PRODUCTS = 3;
const TREND_BRANDS_MAX = 6;

/** A brand is "new" for this long after it was created in the CMS. */
const NEW_BRAND_WINDOW_DAYS = 90;
const NEW_BRANDS_MAX = 6;

/**
 * The services the home page presents, by what they are rather than by id, so
 * a service recreated in the CMS still matches. The first three that exist
 * are shown; "Atelier future maman" takes its place as soon as it is created.
 */
const SERVICE_PICKS = [/[ée]pilation/i, /make-?up|maquillage/i, /future maman|grossesse|prénatal/i, /soins? (de |du )?visage/i];
const SERVICES_MAX = 3;

const AISLE_LABELS = new Map(AISLE_GROUPS.flatMap((g) => g.aisles.map((a) => [a.slug, a.label] as const)));

function toSpineBrand(b: StorefrontBrand): SpineBrand {
  return { count: b.productCount, logo: b.logo ? mediaSrc(b.logo) : null, name: b.name, slug: b.slug };
}

/**
 * Real sales first. With fewer than four best sellers still on sale the
 * section becomes an editorial selection — the editor's featured products,
 * then recent ones from across the shop — and is titled as one. `exclude`
 * only shapes that selection; a real ranking is shown as it is.
 */
async function resolveBestSellers(exclude: Set<number>): Promise<HomeSpineData["bestSellers"]> {
  const ranked = await fetchBestSellingProducts(SHELF_SIZE).catch(() => null);
  if (ranked) return { products: ranked, ranked: true };

  const [featured, recent] = await Promise.all([
    fetchFeaturedProducts(SHELF_SIZE, { fallback: false }).catch(() => []),
    fetchShelfProducts(null, 40).catch(() => []),
  ]);
  const picked = new Map(featured.filter((p) => !exclude.has(p.id)).map((p) => [p.id, p]));

  // One product per category in turn, so the top-up is not eight sunscreens
  // because the last import happened to be the solar range.
  const byCategory = new Map<string, LiveProduct[]>();
  for (const p of recent) {
    if (picked.has(p.id) || exclude.has(p.id) || !p.image) continue;
    byCategory.set(p.cat, [...(byCategory.get(p.cat) ?? []), p]);
  }
  const queues = [...byCategory.values()];
  while (picked.size < SHELF_SIZE && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && picked.size < SHELF_SIZE) picked.set(next.id, next);
    }
  }
  // The editor's picks still lead, but a pick with no photograph yet does not
  // open the page's first shelf on a placeholder.
  const products = [...picked.values()].sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)));
  return { products, ranked: false };
}

/**
 * The brands to follow: the ones the editor features in the Storefront
 * Builder that currently have something on sale, topped up to six with the
 * brands holding the most products.
 */
function resolveTrendBrands(featured: BrandFeatured[], withProducts: StorefrontBrand[]): SpineBrand[] {
  const bySlug = new Map(withProducts.map((b) => [b.slug, b]));
  const chosen = featured.map((f) => bySlug.get(f.slug)).filter((b): b is StorefrontBrand => Boolean(b));
  const seen = new Set(chosen.map((b) => b.slug));
  // Topped up to a full row, so the grid never ends on empty columns.
  for (const b of [...withProducts].sort((a, b) => b.productCount - a.productCount)) {
    if (chosen.length >= TREND_BRANDS_MAX) break;
    if (!seen.has(b.slug)) {
      chosen.push(b);
      seen.add(b.slug);
    }
  }
  return chosen.slice(0, TREND_BRANDS_MAX).map(toSpineBrand);
}

async function resolveTrendAisles(): Promise<SpineAisle[]> {
  const covers = await Promise.all(TREND_AISLES.map((slug) => fetchAisleCover(slug).catch(() => null)));
  return TREND_AISLES.flatMap((slug, i) => {
    const cover = covers[i];
    const label = AISLE_LABELS.get(slug);
    if (!cover || !label || !cover.image || cover.count < TREND_AISLE_MIN_PRODUCTS) return [];
    return [{ count: cover.count, image: cover.image, label, slug }];
  });
}

/**
 * Brands created in the CMS in the last 90 days that already have a product
 * on sale, newest first.
 *
 * When every brand on sale is "new", the dates are the catalogue's import
 * date rather than arrivals, and calling the whole shop new would be false:
 * the list is dropped.
 */
async function resolveNewBrands(withProducts: StorefrontBrand[]): Promise<SpineNewBrand[]> {
  if (withProducts.length === 0) return [];
  const since = new Date(Date.now() - NEW_BRAND_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams();
  params.set("where", JSON.stringify({ createdAt: { greater_than: since } }));
  params.set("sort", "-createdAt");
  params.set("limit", "50");
  params.set("depth", "0");

  let docs: { id: number; createdAt?: string }[] = [];
  try {
    const res = await fetch(`${CMS_URL}/api/brands?${params.toString()}`, { next: { revalidate: 600, tags: ["brands"] } });
    if (!res.ok) return [];
    docs = ((await res.json()) as { docs?: typeof docs }).docs ?? [];
  } catch {
    return [];
  }

  const byId = new Map(withProducts.map((b) => [b.id, b]));
  const fresh = docs.filter((d) => byId.has(d.id) && d.createdAt);
  if (fresh.length >= withProducts.length) return [];

  // Formatted here, on the server, so the client never re-renders a date in
  // its own locale or time zone and mismatches the HTML it was sent.
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "Africa/Casablanca", year: "numeric" });
  return fresh.slice(0, NEW_BRANDS_MAX).map((d) => ({
    ...toSpineBrand(byId.get(d.id)!),
    since: `Depuis ${month.format(new Date(d.createdAt!))}`,
  }));
}

async function resolveServices(): Promise<SpineService[]> {
  const all = await fetchServices().catch(() => []);
  const picked: SpineService[] = [];
  for (const pattern of SERVICE_PICKS) {
    if (picked.length >= SERVICES_MAX) break;
    const s = all.find((x) => pattern.test(x.title) && !picked.some((p) => p.id === x.id));
    if (s) picked.push({ duration: s.duration, id: s.id, img: s.img, price: s.price, sub: s.sub, title: s.title });
  }
  return picked;
}

/**
 * The new-arrivals shelf, minus the products another section of the page
 * already shows. Order is kept, so it is still "newest first" — of what the
 * visitor has not just seen.
 */
export function newArrivalsShelf(products: LiveProduct[], shown: Iterable<number>): LiveProduct[] {
  const skip = new Set(shown);
  return products.filter((p) => !skip.has(p.id)).slice(0, SHELF_SIZE);
}

export async function fetchHomeSpine({ featuredBrands }: { featuredBrands: BrandFeatured[] }): Promise<HomeSpineData> {
  const [newProducts, brandsWithProducts, aisles, favoriteLists, giftPacks, services] = await Promise.all([
    // More than one shelf's worth: the page drops the ones the offers grid
    // already shows before keeping eight.
    fetchShelfProducts(null, SHELF_SIZE * 3).catch(() => []),
    fetchAllBrandsWithCounts().catch(() => []),
    resolveTrendAisles(),
    Promise.all(FAVORITE_TABS.map((t) => fetchAisleProducts(t.filter, SHELF_SIZE).catch(() => []))),
    fetchGiftPacks(6).catch(() => []),
    resolveServices(),
  ]);

  const [bestSellers, newBrands] = await Promise.all([
    // The fallback selection does not repeat what sections 04 and 06 show.
    resolveBestSellers(new Set([...newProducts, ...giftPacks].map((p) => p.id))),
    resolveNewBrands(brandsWithProducts),
  ]);

  return {
    bestSellers,
    favorites: FAVORITE_TABS.map(({ key, label, href }, i) => ({ href, key, label, products: favoriteLists[i] })).filter(
      (tab) => tab.products.length > 0,
    ),
    giftPacks,
    newArrivals: { brands: newBrands, products: newProducts },
    services,
    trends: { aisles, brands: resolveTrendBrands(featuredBrands, brandsWithProducts) },
  };
}
