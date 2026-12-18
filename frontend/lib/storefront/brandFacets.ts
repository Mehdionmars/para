/**
 * The catalogue's brand filter, derived from what is actually on sale.
 *
 * It used to be `CATALOGUE_BRANDS`, a list curated once in the CMS and frozen
 * into data/catalogue.ts: La Roche-Posay, Avène, Bioderma, CeraVe and six other
 * names the shop does not stock. Intersected with real counts, the filter
 * offered one brand and left 192 of 216 products — Isdin, DCP, Héliabrine,
 * D-Biotic, all of them — unreachable from it.
 *
 * The facets aggregate (backend /api/catalogue/facets) already returns every
 * brand with at least one sellable product. These helpers only shape it, so a
 * brand appears the moment its first product is published and leaves with its
 * last, without anyone editing a list.
 */

export type BrandCount = { name: string; count: number };

/** Accent-, case- and whitespace-insensitive, so `?tag=heliabrine` still
 * finds "Héliabrine". */
function nameKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

/** Every brand with a sellable product, alphabetical in French order. */
export function brandFilterOptions(brands: readonly BrandCount[]): BrandCount[] {
  return brands
    .filter((b) => b.count > 0)
    .map(({ count, name }) => ({ count, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** The brand a free-text tag names, spelled as the CMS spells it — the
 * product query matches `brand.name` exactly. Undefined when the tag is not a
 * brand on sale. */
export function brandNamedBy(tag: string, brands: readonly { name: string }[]): string | undefined {
  const key = nameKey(tag);
  if (!key) return undefined;
  return brands.find((b) => nameKey(b.name) === key)?.name;
}
