"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, type RefObject } from "react";
import { ProductCard } from "@/components/ProductCard";
import { Rail, type RailHandle } from "@/components/Rail";
import type { LiveProduct } from "@/lib/storefront/products";
import { SpineHead, type SpineAction } from "./SpineHead";

export function RailButtons({ railRef, noun = "Produits" }: { railRef: RefObject<RailHandle | null>; noun?: string }) {
  return (
    <>
      <button type="button" onClick={() => railRef.current?.scrollPrev()} aria-label={`${noun} précédents`} className="circle-btn">
        <ChevronLeft aria-hidden="true" size={16} />
      </button>
      <button type="button" onClick={() => railRef.current?.scrollNext()} aria-label={`${noun} suivants`} className="circle-btn">
        <ChevronRight aria-hidden="true" size={16} />
      </button>
    </>
  );
}

export function ProductRail({ products, ariaLabel, railRef }: { products: LiveProduct[]; ariaLabel: string; railRef: RefObject<RailHandle | null> }) {
  return (
    <Rail ref={railRef} ariaLabel={ariaLabel}>
      {products.map((product, i) => (
        <div key={product.id} role="listitem">
          <ProductCard product={product} variant="rail" delayMs={Math.min(i, 4) * 50} />
        </div>
      ))}
    </Rail>
  );
}

/** A titled product rail. Renders nothing when there is nothing to sell. */
export function ProductShelf({
  id,
  title,
  deck,
  action,
  products,
}: {
  id: string;
  title: string;
  deck?: string;
  action?: SpineAction;
  products: LiveProduct[];
}) {
  const railRef = useRef<RailHandle>(null);
  if (products.length === 0) return null;

  return (
    <section className="mobile-rail-section spine-sec" aria-labelledby={id}>
      <SpineHead id={id} title={title} deck={deck} action={action}>
        <RailButtons railRef={railRef} />
      </SpineHead>
      <ProductRail products={products} ariaLabel={title} railRef={railRef} />
    </section>
  );
}
