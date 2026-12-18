import { describe, expect, it } from "vitest";
import { brandFilterOptions, brandNamedBy } from "@/lib/storefront/brandFacets";

// The live facets on 2026-12-18, as /api/catalogue/facets returned them.
const LIVE = [
  { count: 1, name: "Björn Axén" },
  { count: 29, name: "D-Biotic" },
  { count: 35, name: "DCP" },
  { count: 12, name: "Ecrinal" },
  { count: 30, name: "Héliabrine" },
  { count: 2, name: "Herôme" },
  { count: 17, name: "HTCeutic" },
  { count: 50, name: "Isdin" },
  { count: 24, name: "La Roche-Posay" },
  { count: 16, name: "LCP" },
];

describe("brandFilterOptions", () => {
  it("offers every brand on sale, not a curated list", () => {
    const options = brandFilterOptions(LIVE);
    expect(options).toHaveLength(10);
    expect(options.reduce((sum, b) => sum + b.count, 0)).toBe(216);
    expect(options.map((b) => b.name)).toContain("Isdin");
  });

  it("drops a brand with nothing on sale", () => {
    expect(brandFilterOptions([...LIVE, { count: 0, name: "Novexpert" }]).map((b) => b.name)).not.toContain("Novexpert");
  });

  it("sorts in French alphabetical order, accents included", () => {
    const names = brandFilterOptions([{ count: 1, name: "Isdin" }, { count: 1, name: "Héliabrine" }, { count: 1, name: "Herôme" }]).map((b) => b.name);
    expect(names).toEqual(["Héliabrine", "Herôme", "Isdin"]);
  });

  it("returns nothing when the facets request failed", () => {
    expect(brandFilterOptions([])).toEqual([]);
  });
});

describe("brandNamedBy", () => {
  it("returns the CMS spelling whatever the case or accents of the tag", () => {
    expect(brandNamedBy("heliabrine", LIVE)).toBe("Héliabrine");
    expect(brandNamedBy("  LA ROCHE-POSAY ", LIVE)).toBe("La Roche-Posay");
  });

  it("does not treat a brand the shop does not sell as a brand", () => {
    expect(brandNamedBy("Avène", LIVE)).toBeUndefined();
  });

  it("leaves a need tag to the category mapping", () => {
    expect(brandNamedBy("Peaux sensibles", LIVE)).toBeUndefined();
    expect(brandNamedBy("", LIVE)).toBeUndefined();
  });
});
