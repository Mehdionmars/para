"use client";

import { useRef } from "react";
import type { RailHandle } from "@/components/Rail";
import type { SpineNewBrand } from "@/lib/storefront/homeSpine";
import type { LiveProduct } from "@/lib/storefront/products";
import { ProductRail, RailButtons } from "./ProductShelf";
import { SpineHead } from "./SpineHead";
import { BrandPlate } from "./BrandPlate";

const TITLE_ID = "home-nouveautes-title";

/**
 * The newest products, by the date they were added, and below them the brands
 * that genuinely joined the shop recently. Each half disappears on its own.
 */
export function NewArrivals({ products, brands }: { products: LiveProduct[]; brands: SpineNewBrand[] }) {
  const railRef = useRef<RailHandle>(null);
  if (products.length === 0 && brands.length === 0) return null;

  return (
    <section className="mobile-rail-section spine-sec" aria-labelledby={TITLE_ID}>
      <SpineHead
        id={TITLE_ID}
        title="Nouveautés"
        deck="Les derniers soins arrivés à la pharmacie."
        action={{ href: "/shop/nouveautes", label: "Toutes les nouveautés" }}
      >
        {products.length > 0 ? <RailButtons railRef={railRef} /> : null}
      </SpineHead>

      {products.length > 0 ? <ProductRail products={products} ariaLabel="Nouveaux produits" railRef={railRef} /> : null}

      {brands.length > 0 ? (
        <div className="spine-block">
          <h3 className="spine-subhead">Nouvelles marques</h3>
          <ul className="spine-strip spine-strip--brands" aria-label="Nouvelles marques">
            {brands.map((brand) => (
              <li key={brand.slug}>
                <BrandPlate brand={brand} meta={brand.since} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
