import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ALLOWED_TAGS } from "@/lib/storefront/revalidateTags";

/**
 * Every `export const FOO_TAG = "tag"` in the storefront's data layer: the
 * names the CMS has to be able to purge.
 *
 * Read from the sources rather than imported, because several of those modules
 * pull in the rest of the storefront and a unit test has no business loading it.
 */
function storefrontTags(): { file: string; name: string; tag: string }[] {
  const dir = path.resolve(__dirname, "../../lib/storefront");
  const found: { file: string; name: string; tag: string }[] = [];

  for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f))) {
    const source = readFileSync(path.join(dir, file), "utf8");
    for (const match of source.matchAll(/export const ([A-Z_]+_TAG)\s*=\s*"([^"]+)"/g)) {
      found.push({ file, name: match[1], tag: match[2] });
    }
  }
  return found;
}

describe("ALLOWED_TAGS", () => {
  it("finds the tags the storefront attaches to its cached fetches", () => {
    // A guard on the guard: if the pattern above stops matching, the next test
    // would pass over an empty list.
    expect(storefrontTags().length).toBeGreaterThanOrEqual(10);
  });

  it("lists every one of them, or the CMS's purge for it is refused with a 400", () => {
    const missing = storefrontTags().filter(({ tag }) => !ALLOWED_TAGS.has(tag));
    expect(missing).toEqual([]);
  });

  it("covers the three editorial collections, which purge on every save", () => {
    for (const tag of ["pages", "faqs", "posts"]) expect(ALLOWED_TAGS.has(tag)).toBe(true);
  });
});
