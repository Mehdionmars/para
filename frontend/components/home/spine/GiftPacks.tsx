import Link from "next/link";
import { CloudinaryImage } from "@/components/CloudinaryImage";
import { money } from "@/data/products";
import { discountPercentage } from "@/lib/productBadges";
import { routes } from "@/lib/routes";
import type { LiveProduct } from "@/lib/storefront/products";
import { SpineHead } from "./SpineHead";

const TITLE_ID = "home-coffrets-title";

/**
 * Gift sets that are real products: the price is the live one, and the saving
 * is shown only when the product carries a genuine old price.
 */
export function GiftPacks({ packs }: { packs: LiveProduct[] }) {
  if (packs.length === 0) return null;

  return (
    <section className="spine-sec spine-pad" aria-labelledby={TITLE_ID}>
      <SpineHead
        id={TITLE_ID}
        title="Nos coffrets cadeaux"
        deck="Des soins réunis en un seul coffret, à offrir ou à s'offrir."
      />

      <ul className="spine-strip spine-strip--gifts" aria-label="Coffrets cadeaux">
        {packs.map((pack) => {
          const saving = pack.old > pack.price ? pack.old - pack.price : 0;
          const pct = discountPercentage(pack.price, pack.old || null);
          return (
            <li key={pack.id}>
              <article className="spine-gift">
                <div className="spine-gift-shot">
                  <CloudinaryImage preset="productCard" src={pack.image} alt="" fill sizes="(min-width: 1024px) 380px, 78vw" style={{ objectFit: "contain" }} />
                </div>
                <div className="spine-gift-body">
                  <div className="spine-gift-info">
                    {pack.brand ? <p className="spine-gift-brand">{pack.brand}</p> : null}
                    <h3 className="spine-gift-name">{pack.name}</h3>
                    <p className="spine-gift-price">
                      <span className="spine-gift-now">{money(pack.price)}</span>
                      {saving > 0 ? (
                        <>
                          <span className="sr-only">au lieu de</span>
                          <s className="spine-gift-was">{money(pack.old)}</s>
                        </>
                      ) : null}
                    </p>
                    {saving > 0 ? (
                      <p className="spine-gift-saving">
                        Vous économisez {money(saving)}
                        {pct ? ` (−${pct} %)` : ""}
                      </p>
                    ) : null}
                  </div>
                  <Link href={routes.product(pack.slug)} className="spine-gift-cta">
                    Découvrir le coffret<span className="sr-only"> {pack.name}</span>
                  </Link>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
