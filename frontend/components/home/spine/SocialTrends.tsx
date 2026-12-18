import Link from "next/link";
import { CloudinaryImage } from "@/components/CloudinaryImage";
import type { SpineAisle, SpineBrand } from "@/lib/storefront/homeSpine";
import { routes } from "@/lib/routes";
import { BrandPlate } from "./BrandPlate";
import { SpineHead } from "./SpineHead";

const TITLE_ID = "home-tendances-title";

function productCount(n: number): string {
  return `${n} produit${n > 1 ? "s" : ""}`;
}

/**
 * Two halves, each dropped on its own when empty: the brands to follow, as
 * logos, and the aisles to browse, as image cards. The section leads to the
 * shop's Instagram account, which is where the "réseaux" in its name are.
 */
export function SocialTrends({
  brands,
  aisles,
  instagramUrl,
}: {
  brands: SpineBrand[];
  aisles: SpineAisle[];
  instagramUrl: string;
}) {
  if (brands.length === 0 && aisles.length === 0) return null;
  const handle = /instagram\.com\/([\w.]+)/i.exec(instagramUrl)?.[1];

  return (
    <section className="spine-sec spine-pad" aria-labelledby={TITLE_ID}>
      <SpineHead
        id={TITLE_ID}
        title="Tendances sur les réseaux"
        deck="Les marques et les rayons à suivre en ce moment, et nos conseils sur Instagram."
        action={instagramUrl ? { external: true, href: instagramUrl, label: handle ? `Suivre @${handle}` : "Nous suivre sur Instagram" } : undefined}
      />

      {brands.length > 0 ? (
        <div className="spine-block">
          <h3 className="spine-subhead">Les marques</h3>
          <ul className="spine-strip spine-strip--brands" aria-label="Marques tendance">
            {brands.map((brand) => (
              <li key={brand.slug}>
                <BrandPlate brand={brand} meta={productCount(brand.count)} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {aisles.length > 0 ? (
        <div className="spine-block">
          <h3 className="spine-subhead">Les rayons</h3>
          <ul className="spine-strip spine-strip--aisles" aria-label="Rayons tendance">
            {aisles.map((aisle) => (
              <li key={aisle.slug}>
                <Link href={routes.category(aisle.slug)} className="spine-aisle">
                  <span className="spine-aisle-shot">
                    <CloudinaryImage preset="productCard" src={aisle.image} alt="" fill sizes="(min-width: 1024px) 200px, 45vw" style={{ objectFit: "contain" }} />
                  </span>
                  <span className="spine-aisle-label">{aisle.label}</span>
                  <span className="spine-meta">{productCount(aisle.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
