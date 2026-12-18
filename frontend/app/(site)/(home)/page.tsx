import { draftMode } from "next/headers";
import { Fragment, type ReactNode } from "react";
import { BrandsMarquee } from "@/components/home/BrandsMarquee";
import { BuilderBridge } from "@/components/home/BuilderBridge";
import { CampaignSection } from "@/components/home/CampaignSection";
import { CtaBanner } from "@/components/home/CtaBanner";
import { GuidanceCards } from "@/components/home/GuidanceCards";
import { CategoryTiles } from "@/components/layout/CategoryTiles";
import { CtaPair, type CtaTile } from "@/components/home/CtaPair";
import { DermoCorner } from "@/components/home/DermoCorner";
import { ImageCarousel } from "@/components/home/ImageCarousel";
import { InstagramGrid } from "@/components/home/InstagramGrid";
import { MarketingCarousel, type MarketingBannerData } from "@/components/home/MarketingCarousel";
import { Newsletter } from "@/components/home/Newsletter";
import { HomeSnowfall } from "@/components/home/HomeSnowfall";
import { PromotionsGrid } from "@/components/home/PromotionsGrid";
import { RailSection } from "@/components/home/RailSection";
import { RayonsGrid, type Rayon } from "@/components/home/RayonsGrid";
import { GiftPacks } from "@/components/home/spine/GiftPacks";
import { NewArrivals } from "@/components/home/spine/NewArrivals";
import { ProductShelf } from "@/components/home/spine/ProductShelf";
import { SeasonFavorites } from "@/components/home/spine/SeasonFavorites";
import { ServicesShowcase } from "@/components/home/spine/ServicesShowcase";
import { SocialTrends } from "@/components/home/spine/SocialTrends";
import { SummerEdit } from "@/components/home/SummerEdit";
import { TrustBar } from "@/components/home/TrustBar";
import { HeroCarousel } from "@/components/HeroCarousel";
import {
  BRANDS_FEATURED,
  CTA_BANNER_COPY,
  CTA_PAIR_1,
  CTA_PAIR_2,
  INSTAGRAM_SECTION,
  MARKETING_BANNERS,
  PROMOTIONS_GRID,
  RAILS,
  SECTION_ORDER,
  type RailDef,
  type SectionEntryKey,
  type SectionKey,
} from "@/data/home";
import { fetchLiveHomeContent, fetchPublishedHomeContent } from "@/lib/storefront/homeContent";
import { fetchHomeSpine, newArrivalsShelf } from "@/lib/storefront/homeSpine";
import { fetchInstagramPosts } from "@/lib/storefront/instagram";
import { fetchDiscountedProducts, fetchMegaMenuFeatured, fetchRailProducts } from "@/lib/storefront/products";
import { REAL_CATEGORY_BY_SLUG } from "@/lib/storefront/shopTaxonomy";
import { fetchCategoryCounts } from "@/lib/storefront/catalogue";
import { isCampaignLive } from "@/lib/storefront/marketingBanners";
import { CATEGORY_STRIP } from "@/data/nav";
import { fetchLiveNavigation, fetchPublishedNavigation } from "@/lib/storefront/siteChromeContent";
import {
  EMPTY_CATEGORY_TREE,
  fetchCategoryTree,
  findCategoryHrefInText,
} from "@/lib/storefront/categoryTree";

// Used only if the CMS's `sections` field is ever empty (e.g. before the
// Storefront Builder's first save) — mirrors the current default homepage
// order, with each of the 4 default rails as its own independent entry
// rather than one shared "rails" slot (no more tabs — each rail can move,
// hide and be edited on its own).
// Front-loads the short, commercial path requested for the homepage (hero
// → one banner → sélection du moment, its attached "conseils" editorial
// block, nouveautés, best sellers, promotions) before anything else —
// ctaPair1/ctaPair2 and the rest of the editorial sections still exist,
// just pushed after the core rails instead of stacking at the top.
const DEFAULT_ORDER: { key: SectionEntryKey; visible: boolean }[] = [
  "hero",
  "marketingBanner",
  "rail:saison",
  "rail:nouveautes",
  "rail:best",
  "promotionsGrid",
  "featuredPromo",
  "ctaPair1",
  "summerEdit",
  "campaign",
  "services",
  "imageCarousel",
  "dermoCorner",
  "rail:coup-de-coeur",
  "coffrets",
  "brandsFeatured",
  "brandsMarquee",
  "ctaPair2",
  "ctaBanner",
  "instagram",
  "newsletter",
  "trustBar",
].map((key) => ({ key: key as SectionEntryKey, visible: true }));

/**
 * Which movement of the page a section belongs to.
 *
 * The home page is a flat, CMS-ordered stack, and every section carried the
 * same vertical padding — so all ~14 of them read as equal blocks with the
 * identical 96px between each pair. Nothing grouped and nothing led.
 *
 * Naming the movement each section belongs to lets the render below wrap
 * consecutive same-movement sections into one band: the boundary between two
 * movements becomes the page's widest interval, and the commercial core gets
 * the tint that makes it outweigh the editorial sections beneath it.
 *
 * A key absent from this map falls back to "editorial", so a section added in
 * the CMS later still lands somewhere sensible without a deploy.
 */
type Movement = "opening" | "core" | "editorial" | "close";

const SECTION_MOVEMENT: Partial<Record<SectionKey, Movement>> = {
  // A shoppable grid: it belongs to the commercial core, with the rails.
  featuredPromo: "core",
  hero: "opening",
  promotionsGrid: "core",
  newsletter: "close",
  trustBar: "close",
  // `marketingBanner` is deliberately absent. It reads like an opening, but
  // the CMS order puts it well down the page, and pinning it to "opening"
  // there dropped an opening-movement island into the middle of the tail and
  // split the editorial sections in two. It belongs to whatever surrounds it.
};

/**
 * The shelves shown in "Nos rayons", in display order. Each slug is a real
 * /shop/<slug> page; REAL_CATEGORY_BY_SLUG gives the product category behind
 * it. A shelf with a known zero count is left out, so the grid never leads to
 * an empty page — it appears on its own once products are added.
 */
const RAYONS: { label: string; slug: string }[] = [
  { label: "Visage", slug: "visage" },
  { label: "Solaire", slug: "solaire" },
  { label: "Cheveux", slug: "cheveux" },
  { label: "Corps", slug: "corps" },
  { label: "Bébé & Maman", slug: "bebe-maman" },
  { label: "Hygiène", slug: "hygiene" },
  { label: "Maquillage", slug: "maquillage" },
  { label: "Compléments alimentaires", slug: "complements-alimentaires" },
  { label: "Bucco-dentaire", slug: "bucco-dentaire" },
];

function movementOf(key: SectionEntryKey): Movement {
  // Every product rail is part of the shop, whatever its key.
  if (key.startsWith("rail:")) return "core";
  return SECTION_MOVEMENT[key as SectionKey] ?? "editorial";
}

/**
 * A lone rail parked in the middle of the editorial sections is not a second
 * shop: banding it would cut the tail into more zones and make the widest
 * interval the page's most repeated one — the same flatness, one size up.
 * The shop is where rails stand *together*, so a core section with no core
 * neighbour joins the tail around it. It is still obviously a rail.
 */
function classifyMovements(entries: SectionEntryKey[]): Movement[] {
  const raw = entries.map(movementOf);
  return raw.map((movement, i) => {
    if (movement !== "core") return movement;
    const hasCoreNeighbour = raw[i - 1] === "core" || raw[i + 1] === "core";
    return hasCoreNeighbour ? "core" : "editorial";
  });
}

/** Consecutive entries of the same movement, in render order. */
function groupIntoMovements(entries: SectionEntryKey[]): { movement: Movement; keys: SectionEntryKey[] }[] {
  const movements = classifyMovements(entries);
  const runs: { movement: Movement; keys: SectionEntryKey[] }[] = [];
  entries.forEach((key, i) => {
    const movement = movements[i];
    const open = runs[runs.length - 1];
    if (open && open.movement === movement) open.keys.push(key);
    else runs.push({ movement, keys: [key] });
  });
  return runs;
}

/**
 * Sections the code can render that the stored order has not heard of yet.
 *
 * Payload backfills new keys into `sections` on read (see Home's afterRead
 * hook), which covers the live path. It does not cover the fallback one: when
 * the CMS is unreachable the order comes from the `data/home.ts` snapshot,
 * frozen at the last `sync-cms`, and a section added since simply never
 * renders. Mirroring the backfill here means a new block appears immediately,
 * in the same place the CMS would have put it, whether or not the CMS answers.
 */
const BACKFILL_AFTER: Partial<Record<SectionKey, SectionEntryKey>> = {
  featuredPromo: "promotionsGrid",
};

function withMissingSections(order: { key: SectionEntryKey; visible: boolean }[]) {
  const present = new Set(order.map((s) => s.key));
  const out = [...order];
  for (const [key, after] of Object.entries(BACKFILL_AFTER) as [SectionEntryKey, SectionEntryKey][]) {
    if (present.has(key)) continue;
    const at = out.findIndex((s) => s.key === after);
    out.splice(at === -1 ? out.length : at + 1, 0, { key, visible: true });
  }
  return out;
}

/** Every campaign that is Active, inside its date window and has a picture is
 * a slide of the banner carousel, in the order the CMS lists them. Read at
 * request time, so a campaign switches itself on and off on its dates. */
function liveCampaigns<T extends { img: string; active: boolean; startDate: string; endDate: string }>(banners: T[]): T[] {
  const now = Date.now();
  return banners.filter((banner) => banner.img && isCampaignLive(banner, now));
}

/**
 * Offers sit below the shelves, not above them.
 *
 * The homepage opens on the pharmacy and its aisles; the promotional blocks
 * (promotions grid, featured promo, banner) follow the last product rail. This
 * is done on the resolved order rather than in the CMS, so the Storefront
 * Builder keeps working as before and an editor cannot put a sale back on top
 * by accident. A page with no rail leaves the order as it is.
 *
 * Only a block placed above the last rail is moved. One the editor already put
 * below the shelves stays exactly where it was put: the rule is about keeping
 * offers off the top of the page, and pulling a carousel up from the foot of
 * the page to the last rail broke the order the editor chose.
 */
const PROMOTION_KEYS: SectionEntryKey[] = ["promotionsGrid", "featuredPromo", "marketingBanner"];

function relegatePromotions(keys: SectionEntryKey[]): SectionEntryKey[] {
  const lastRail = keys.reduce((at, key, i) => (key.startsWith("rail:") ? i : at), -1);
  if (lastRail === -1) return keys;
  const early = PROMOTION_KEYS.filter((key) => {
    const at = keys.indexOf(key);
    return at !== -1 && at < lastRail;
  });
  if (early.length === 0) return keys;
  const rest = keys.filter((key) => !early.includes(key));
  const insertAt = rest.reduce((at, key, i) => (key.startsWith("rail:") ? i : at), -1) + 1;
  return [...rest.slice(0, insertAt), ...early, ...rest.slice(insertAt)];
}

/**
 * Builder blocks the fixed spine replaces on this page.
 *
 * The seven spine sections (best sellers, trends, favourites, gift sets,
 * discounts, new arrivals, services) are code-owned and always in the same
 * order. A builder block that says the same thing again — another best-seller
 * or new-arrivals rail, the editorial coffret cards, the offers grid, the
 * featured-brands carousel, the services teaser — would repeat it lower down,
 * so it is not rendered here. Every other block keeps its builder order and
 * visibility, after the spine; none of them is deleted from the CMS.
 */
const SUPERSEDED_BY_SPINE = new Set<SectionEntryKey>([
  "rail:best",
  "rail:nouveautes",
  "coffrets",
  "promotionsGrid",
  "featuredPromo",
  "brandsFeatured",
  "services",
]);

function supersededBySpine(key: SectionEntryKey, rails: RailDef[]): boolean {
  if (SUPERSEDED_BY_SPINE.has(key)) return true;
  if (!key.startsWith("rail:")) return false;
  const rail = rails.find((r) => r.key === key.slice("rail:".length));
  if (!rail) return false;
  // Shop-wide only: a brand's own newest products are a different shelf.
  return rail.productSource === "bestSelling" || (rail.productSource === "latest" && !rail.brandFilterId);
}

export default async function HomePage() {
  // When the Storefront Builder's Preview is active (Next Draft Mode), pull
  // section order/visibility, rail config, CTA banners and Instagram config
  // live from the unpublished draft instead of the synced snapshot — see
  // lib/storefront/homeContent.ts for exactly which fields this covers.
  // Preview reads the unpublished draft, everyone else the published global.
  // This used to be `: null` outside preview, which sent every visitor to the
  // generated data/home.ts snapshot — so rails, bannières and coffrets edited
  // in the Storefront Builder only ever reached the previewer. The snapshot
  // stays the fallback below for when the CMS is unreachable.
  const isPreview = (await draftMode()).isEnabled;
  const live = isPreview
    ? await fetchLiveHomeContent().catch(() => null)
    : await fetchPublishedHomeContent().catch(() => null);

  // The quick-category strip is Navigation content, not Home content, but it
  // sits above the hero, so the page fetches it with the same draft/published rule.
  const navigation = isPreview
    ? await fetchLiveNavigation().catch(() => null)
    : await fetchPublishedNavigation().catch(() => null);
  const categoryStrip = navigation?.categoryStrip ?? CATEGORY_STRIP;

  const rails = live?.rails ?? RAILS;
  const brandsFeatured = live?.brandsFeatured ?? BRANDS_FEATURED;
  const marketingBanners: MarketingBannerData[] = live?.marketingBanners ?? MARKETING_BANNERS;
  const ctaPair1 = live?.ctaPair1 ?? CTA_PAIR_1;
  const ctaPair2 = live?.ctaPair2 ?? CTA_PAIR_2;
  const ctaBannerCopy = live?.ctaBannerCopy ?? CTA_BANNER_COPY;
  const instagramSection = live?.instagramSection ?? INSTAGRAM_SECTION;
  const sectionOrder = live?.sections ?? SECTION_ORDER;
  const heroSlides = live?.heroSlides;
  const promotionsGridCopy = live?.promotionsGrid;
  const campaignCopy = live?.campaignCopy;
  const campaignProducts = live?.campaignProducts;
  const dermoPicks = live?.dermoPicks;
  const dermoCornerCopy = live?.dermoCornerCopy;
  const imageCarouselCopy = live?.imageCarouselCopy;
  const imageCarouselProducts = live?.imageCarouselProducts;
  const summerEditCopy = live?.summerEditCopy;
  const summerEditActs = live?.summerEditActs;
  const brandsMarquee = live?.brandsMarquee;
  const trustBadges = live?.trustBadges;
  const newsletterCopy = live?.newsletterSection;

  // Only the rails still rendered below the spine are resolved.
  const tailRails = rails.filter((rail) => !supersededBySpine(`rail:${rail.key}` as SectionEntryKey, rails));

  // Rail copy/config is synced content (data/home.ts, or live draft above);
  // the actual products shown are resolved live against Payload/Postgres on
  // every request either way — a product with stock 0 never appears here.
  const [railProducts, instagramPosts, discounted, categoryCounts, spine] = await Promise.all([
    Promise.all(tailRails.map((rail) => fetchRailProducts(rail))),
    fetchInstagramPosts(instagramSection.postCount),
    // Same live resolution as the rails: an offer edited in the admin is
    // correct on the next request, not at the next sync-cms.
    fetchDiscountedProducts(promotionsGridCopy?.limit || 8).catch(() => null),
    fetchCategoryCounts().catch(() => new Map()),
    fetchHomeSpine({ featuredBrands: brandsFeatured }),
  ]);
  // The gift sets already show their saving in section 04; the offers grid
  // keeps every other real markdown.
  const giftPackIds = new Set(spine.giftPacks.map((p) => p.id));
  const promotionProducts = discounted?.filter((p) => !giftPackIds.has(p.id)) ?? null;
  const remisesCopy = { ...(promotionsGridCopy ?? PROMOTIONS_GRID), title: "Remises exceptionnelles" };
  const rayonImages = await Promise.all(
    RAYONS.map((r) => fetchMegaMenuFeatured(REAL_CATEGORY_BY_SLUG[r.slug]).catch(() => null)),
  );
  const rayons: Rayon[] = RAYONS.map((r, i) => {
    const count = categoryCounts.size > 0 ? (categoryCounts.get(REAL_CATEGORY_BY_SLUG[r.slug]) ?? 0) : null;
    return { ...r, count, image: rayonImages[i]?.image ?? "" };
  }).filter((r) => r.count !== 0);
  const railProductsByKey = new Map(tailRails.map((rail, i) => [rail.key, railProducts[i]]));
  const liveBanners = liveCampaigns(marketingBanners);

  /**
   * Each offer tile points at the category it talks about.
   *
   * `ctaUrl` is the CMS field and always wins — but its column is not
   * migrated yet, so until it is, the destination is read out of the tile's
   * own copy: "Révélez la beauté de vos cheveux" resolves to /shop/cheveux
   * against the real Categories tree. Before this, the href was hardcoded and
   * every tile led to the whole catalogue whatever it showed.
   *
   * The tree is the same fetch the navigation makes, deduplicated by Next's
   * request cache, so this costs no extra round trip. A tile whose copy names
   * no category keeps the catalogue link rather than being sent somewhere
   * plausible but wrong.
   */
  // Typed as CtaTile rather than inferred from the snapshot: data/home.ts is
  // regenerated by sync-cms and does not carry `ctaUrl` yet, so the inferred
  // shape has no such property to read.
  const categoryTree = await fetchCategoryTree().catch(() => EMPTY_CATEGORY_TREE);
  const withTileHrefs = (tiles: CtaTile[]): CtaTile[] =>
    tiles.map((tile) => ({
      ...tile,
      ctaUrl: tile.ctaUrl?.trim() || findCategoryHrefInText(categoryTree, tile.title, tile.eyebrow) || undefined,
    }));
  const offerTiles1 = withTileHrefs(ctaPair1);
  const offerTiles2 = withTileHrefs(ctaPair2);

  // Render order + visibility come from the CMS (edited in the Storefront
  // Builder at /dashboard/storefront). Fixed, singleton sections resolve via
  // this map; each product rail is its own independently orderable entry,
  // addressed as "rail:<railKey>" and resolved dynamically below instead of
  // being grouped under one shared "rails" slot.
  // The blocks the spine supersedes (see SUPERSEDED_BY_SPINE) have no entry.
  const sectionsByKey: Partial<Record<SectionKey, ReactNode>> = {
    hero: <HeroCarousel slides={heroSlides} />,
    marketingBanner: <MarketingCarousel banners={liveBanners} />,
    ctaPair1: <CtaPair tiles={offerTiles1} />,
    campaign: <CampaignSection copy={campaignCopy} products={campaignProducts} />,
    dermoCorner: <DermoCorner picks={dermoPicks} copy={dermoCornerCopy} />,
    imageCarousel: <ImageCarousel products={imageCarouselProducts} copy={imageCarouselCopy} />,
    summerEdit: <SummerEdit copy={summerEditCopy} acts={summerEditActs} />,
    brandsMarquee: <BrandsMarquee brands={brandsMarquee} />,
    ctaPair2: <CtaPair tiles={offerTiles2} title="Nos sélections" />,
    ctaBanner: <CtaBanner copy={ctaBannerCopy} />,
    instagram: <InstagramGrid posts={instagramPosts} config={instagramSection} />,
    newsletter: <Newsletter copy={newsletterCopy} />,
    trustBar: <TrustBar badges={trustBadges} />,
  };

  function renderSection(key: SectionEntryKey): ReactNode {
    if (key.startsWith("rail:")) {
      const railKey = key.slice("rail:".length);
      const rail = rails.find((r) => r.key === railKey);
      if (!rail) return null;
      return <RailSection rail={rail} products={railProductsByKey.get(railKey) ?? []} />;
    }
    return sectionsByKey[key as SectionKey] ?? null;
  }

  // In the Storefront Builder's preview every CMS block is wrapped so
  // BuilderBridge can outline it and select it on click. The wrapper has no
  // styles of its own; the spacing variables it sits between are inherited.
  function editable(key: SectionEntryKey, node: ReactNode): ReactNode {
    return isPreview ? <div data-builder-key={key}>{node}</div> : node;
  }

  const order = withMissingSections(sectionOrder.length > 0 ? sectionOrder : DEFAULT_ORDER);
  const visibleKeys = relegatePromotions(
    order
      .filter((s) => s.visible)
      .filter((s) => s.key !== "marketingBanner" || liveBanners.length > 0)
      // Every hero slide switched off in the Storefront Builder hides the
      // banner. `undefined` (CMS unreachable) still falls back to the snapshot.
      .filter((s) => s.key !== "hero" || heroSlides === undefined || heroSlides.length > 0)
      .filter((s) => !supersededBySpine(s.key, rails))
      .map((s) => s.key),
  );

  // Grouped from the order that actually renders, so reordering sections in
  // the Storefront Builder regroups the bands with no code change. The hero is
  // left out: it is pinned to the top of the page below, and the spine sits
  // between it and these.
  const movements = groupIntoMovements(visibleKeys.filter((key) => key !== "hero"));

  // The aisle index and the counter are fixed, code-owned blocks: not entries
  // in the Storefront Builder, so no ordering or hiding there can break the
  // page's spine. The index follows the hero (or opens the page when the hero
  // is hidden); the guidance cards open the closing movement (or close the
  // page when there is none). The counter ("Au comptoir") now opens the
  // footer, on every page, so it is not rendered here as well.
  // The Visage / Cheveux / Corps shelves are not shown on the homepage: the
  // page goes straight from the category tiles to the CMS-ordered sections.
  const hasHero = visibleKeys.includes("hero");
  const firstCloseRun = movements.findIndex((run) => run.movement === "close");

  return (
    <>
      <HomeSnowfall />

      {/* The banner carousel opens the page directly under the header,
          wherever the CMS order puts it; the round category tiles follow it
          (and only show on a phone — see .cat-tiles in globals.css). */}
      {isPreview ? <BuilderBridge /> : null}

      {hasHero ? editable("hero", sectionsByKey.hero) : null}

      <CategoryTiles categoryCounts={categoryCounts} strip={categoryStrip} />

      {/* The spine: seven fixed sections, always in this order, each fed only
          by live catalogue data and each removing itself when it has none. */}
      <div className="home-movement home-movement--core home-spine">
        <ProductShelf
          id="home-best-title"
          title={spine.bestSellers.ranked ? "Nos Best Sellers" : "Notre sélection"}
          deck={
            spine.bestSellers.ranked
              ? "Les soins les plus commandés sur la boutique."
              : "Une sélection parmi nos soins du moment."
          }
          action={{ href: "/catalogue", label: "Tout le catalogue" }}
          products={spine.bestSellers.products}
        />
        <SocialTrends brands={spine.trends.brands} aisles={spine.trends.aisles} instagramUrl={instagramSection.ctaUrl} />
        <SeasonFavorites tabs={spine.favorites} />
        <GiftPacks packs={spine.giftPacks} />
        <PromotionsGrid copy={remisesCopy} products={promotionProducts ?? undefined} />
        <NewArrivals
          products={newArrivalsShelf(spine.newArrivals.products, [...giftPackIds, ...(promotionProducts ?? []).map((p) => p.id)])}
          brands={spine.newArrivals.brands}
        />
        <ServicesShowcase services={spine.services} />
      </div>

      {movements.map((run, i) => {
        // classifyMovements has already demoted any stranded rail, so a run
        // that is still "core" here is the shop itself.
        const className = ["home-movement", run.movement === "core" ? "home-movement--core" : ""].filter(Boolean).join(" ");

        return (
          <div key={`${run.movement}-${i}`} className={className}>
            {i === firstCloseRun ? (
              <>
                <RayonsGrid rayons={rayons} />
                <GuidanceCards />
              </>
            ) : null}
            {run.keys.map((key) => (
              <Fragment key={key}>{editable(key, renderSection(key))}</Fragment>
            ))}
          </div>
        );
      })}

      {firstCloseRun === -1 ? (
        <div className="home-movement">
          <RayonsGrid rayons={rayons} />
          <GuidanceCards />
        </div>
      ) : null}
    </>
  );
}
