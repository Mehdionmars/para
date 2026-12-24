import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CatalogueView } from "@/components/catalogue/CatalogueView";
import { MEGA_MENU, NAV_ITEMS } from "@/data/nav";
import type { Category } from "@/data/products";
import { routes } from "@/lib/routes";
import { fetchCategoryNameBySlug } from "@/lib/storefront/categories";
import { fetchCategoryTree, findCategoryBanner } from "@/lib/storefront/categoryTree";
import { REAL_CATEGORY_BY_SLUG } from "@/lib/storefront/shopTaxonomy";
import { fetchAllBrandsWithCounts } from "@/lib/storefront/catalogue";

/**
 * A dozen mega-menu entries point at /shop/<brand> — avene, bioderma, cerave,
 * la-roche-posay, vichy and the rest — while the brand pages themselves live
 * at /marques/<brand>. Those slugs are not product categories, so they fell
 * through to the "bientôt disponible" state even though a working page with
 * the right products already existed one route away.
 *
 * Resolved against the Brands collection rather than a hard-coded list, so a
 * brand added in the CMS is routed without a code change.
 */
async function brandRedirect(slug: string): Promise<string | null> {
  if (slug === "marques") return routes.brands();
  const brands = await fetchAllBrandsWithCounts();
  return brands.some((b) => b.slug === slug) ? routes.brand(slug) : null;
}

// Products.category is a fixed 5-value enum — narrower than the full
// Categories-CMS nav taxonomy. Only these slugs have a real, direct product
// filter; "quick" filters reuse the catalogue's existing quick-filter pills
// rather than a second filtering implementation; anything else renders an
// honest "no products yet" state (see CatalogueView's forcedEmptyCategoryLabel).
// A slug works here independently of whether it's also in the main nav
// (NAV_ITEMS) — e.g. "solaire" has a real product filter and a working
// /shop/solaire page but isn't a top-level nav entry, used instead as a
// standalone link target (marketing banners, etc.).
// (moved to lib/storefront/shopTaxonomy.ts — the home page needs it too)

/**
 * The aisle slugs that now have a real product filter of their own.
 *
 * These are the values Products.subCategory stores, and they are the same
 * slugs the mega menu has always linked to — /shop/nettoyants and its
 * siblings were reachable and empty long before a product pointed at one.
 *
 * The list is duplicated from backend/src/collections/Products.ts rather
 * than imported: the two apps are separate deploy targets with no shared
 * package, the same arrangement CATEGORY_OPTIONS already lives under. A slug
 * present here but not in the CMS simply returns nothing, which is the
 * honest empty state; the reverse hides an aisle, so the backend list is the
 * one to read when adding.
 */
const SUB_CATEGORY_SLUGS = new Set([
  "solaire",
  "purifiants",
  "chute-de-cheveux",
  "anti-age",
  "peaux-seches",
  "anti-taches",
  "peelings-doux",
  "cremes-cicatrisantes",
  "nettoyants",
  "laits-corps",
  "shampoings-traitants",
  "soins-mains-pieds",
  "peaux-sensibles",
  "hygiene-intime",
  "apres-epilation",
  "apres-shampoings",
  "demaquillants",
  "masques-capillaires",
  "cheveux-ongles",
]);

const QUICK_FILTER_BY_SLUG: Record<string, string> = {
  nouveautes: "Nouveautés",
  soldes: "−25% sélection soin",
};

/**
 * What a quick-filter page says while nothing matches it.
 *
 * "Nouveautés" lists the products an editor has flagged with the "Nouveauté"
 * badge, and today none is: the page is empty on purpose, not by accident. It
 * says so, rather than "aucun produit ne correspond à ces filtres" — filters
 * the visitor never chose.
 */
const EMPTY_NOTICE_BY_SLUG: Record<string, string> = {
  nouveautes: "Aucune nouveauté pour le moment. Revenez bientôt, ou parcourez toute la sélection.",
};

function findNavItem(slug: string) {
  return NAV_ITEMS.find((item) => item.href === `/shop/${slug}`);
}

/**
 * The mega menu links to roughly eighty /shop/* slugs — sub-categories
 * ("nettoyants", "eaux-micellaires"), needs ("peaux-seches"), and campaign
 * pages ("ventes-flash") — none of which are top-level NAV_ITEMS. Every one
 * of them hit `notFound()`, so a link the operator configured in the CMS
 * returned a hard 404 rather than a page.
 *
 * Recognising them here doesn't invent a product filter that doesn't exist:
 * the slug still has no category, so the page renders the "not online yet"
 * state with the aisle selector. A configured link now leads somewhere.
 */
function findMegaLink(slug: string) {
  for (const menu of Object.values(MEGA_MENU)) {
    for (const column of menu.columns) {
      const hit = column.links.find((l) => l.href === `/shop/${slug}`);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** Resolves a slug to its display label, trying the nav entry first (so an
 * existing nav item's exact wording still wins), then the category of that
 * slug in the CMS, then the category/quick-filter value for slugs that only
 * exist as a direct product filter, not a nav entry. */
async function resolveLabel(slug: string): Promise<string | null> {
  return (
    findNavItem(slug)?.label ??
    (await fetchCategoryNameBySlug(slug)) ??
    REAL_CATEGORY_BY_SLUG[slug] ??
    QUICK_FILTER_BY_SLUG[slug] ??
    findMegaLink(slug)?.label ??
    null
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const label = await resolveLabel(slug);
  if (!label) return { title: "Catalogue — Para d'Hiver" };
  const title = `${label} — Para d'Hiver`;
  const description = `Découvrez notre sélection ${label} : soins dermocosmétiques et parapharmacie en ligne au Maroc, livrés partout au pays.`;
  return {
    title,
    description,
    alternates: { canonical: routes.category(slug) },
    openGraph: { title, description },
  };
}

export default async function ShopCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { slug } = await params;
  const { q } = await searchParams;

  const brandTarget = await brandRedirect(slug);
  if (brandTarget) redirect(brandTarget);

  const label = await resolveLabel(slug);
  if (!label) notFound();

  // An aisle wins over the broad category when a slug is both — "solaire" is
  // in each list, and the narrower filter is the one the visitor asked for.
  const subCategory = SUB_CATEGORY_SLUGS.has(slug) ? slug : "";

  const banner = findCategoryBanner(await fetchCategoryTree(), slug);

  return (
    <CatalogueView
      initialQuery={q ?? ""}
      initialCategory={subCategory ? "" : REAL_CATEGORY_BY_SLUG[slug] || (QUICK_FILTER_BY_SLUG[slug] ? "" : label)}
      initialSubCategory={subCategory}
      initialQuick={QUICK_FILTER_BY_SLUG[slug] || ""}
      emptyNotice={EMPTY_NOTICE_BY_SLUG[slug]}
      pageImage={banner}
      pageTitle={label}
    />
  );
}
