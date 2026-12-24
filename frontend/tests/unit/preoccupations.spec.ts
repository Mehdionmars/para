import { describe, expect, it } from "vitest";

import { AISLE_GROUPS } from "@/lib/storefront/aisles";
import { PREOCCUPATIONS, visiblePreoccupations } from "@/lib/storefront/preoccupations";

describe("PREOCCUPATIONS", () => {
  it("only points at aisles that exist, so no concern leads to a page with no filter", () => {
    const aisles = new Set(AISLE_GROUPS.flatMap((g) => g.aisles.map((a) => a.slug)));
    expect(PREOCCUPATIONS.filter((p) => !aisles.has(p.slug))).toEqual([]);
  });

  it("lists each aisle once", () => {
    const slugs = PREOCCUPATIONS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("keeps the labels the pharmacy asked for", () => {
    expect(PREOCCUPATIONS.map((p) => p.label)).toEqual([
      "Acné et imperfections",
      "Sécheresse et déshydratation",
      "Sensibilité et rougeurs",
      "Taches pigmentaires",
      "Anti-âge",
      "Protection solaire",
      "Chute de cheveux",
    ]);
  });
});

describe("visiblePreoccupations", () => {
  it("lists every concern, without a number, when the counts are unknown", () => {
    const rows = visiblePreoccupations(new Map());
    expect(rows).toHaveLength(PREOCCUPATIONS.length);
    expect(rows.every((r) => r.count === undefined)).toBe(true);
  });

  it("hides a concern whose aisle is known to be empty, and carries the counts of the others", () => {
    const counts = new Map([
      ["purifiants", 15],
      ["solaire", 20],
      ["anti-age", 0],
    ]);
    const rows = visiblePreoccupations(counts);

    expect(rows.map((r) => r.slug)).toEqual(["purifiants", "solaire"]);
    expect(rows.map((r) => r.count)).toEqual([15, 20]);
  });
});
