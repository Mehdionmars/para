/**
 * The seven concerns /preoccupations is built around.
 *
 * Every one is an aisle that already exists — a value of Products.subCategory
 * with its own /shop/<slug> page — so this page creates no URL of its own for a
 * concern and cannot compete with the aisle it points at: each need keeps one
 * canonical page, the catalogue's. That was the whole reason for choosing an
 * index over seven pages of prose (docs/audit/2026-12-20-analyse-architecture-
 * contenus.md, option A).
 *
 * The labels are the wording the pharmacy asked for. They differ from the
 * aisles' own ("Acné et imperfections" here, "Acné & imperfections" in
 * AISLE_GROUPS), and the aisles' are left alone because the mega menu and the
 * catalogue use them.
 *
 * No description is written under any of them: a line about what helps with
 * acné is health advice, and this site publishes none without a pharmacist's
 * validation.
 */
export type Preoccupation = { slug: string; label: string };

export const PREOCCUPATIONS: Preoccupation[] = [
  { slug: "purifiants", label: "Acné et imperfections" },
  { slug: "peaux-seches", label: "Sécheresse et déshydratation" },
  { slug: "peaux-sensibles", label: "Sensibilité et rougeurs" },
  { slug: "anti-taches", label: "Taches pigmentaires" },
  { slug: "anti-age", label: "Anti-âge" },
  { slug: "solaire", label: "Protection solaire" },
  { slug: "chute-de-cheveux", label: "Chute de cheveux" },
];

export type PreoccupationRow = Preoccupation & { count?: number };

/**
 * The concerns to show, with how many products stand behind each.
 *
 * Same contract as the home page's aisle index: an empty map means the count
 * request failed ("unknown"), so every concern is listed without a number; a
 * known zero hides the row, so the page never leads to an empty shelf.
 */
export function visiblePreoccupations(counts: Map<string, number>): PreoccupationRow[] {
  const known = counts.size > 0;
  return PREOCCUPATIONS.map((p) => ({ ...p, count: known ? (counts.get(p.slug) ?? 0) : undefined })).filter(
    (p) => !known || (p.count ?? 0) > 0,
  );
}
