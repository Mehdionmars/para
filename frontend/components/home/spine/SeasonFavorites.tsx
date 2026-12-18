"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { RailHandle } from "@/components/Rail";
import type { SpineFavoriteTab } from "@/lib/storefront/homeSpine";
import { ProductRail, RailButtons } from "./ProductShelf";
import { SpineHead } from "./SpineHead";

const TITLE_ID = "home-favoris-title";
const PANEL_ID = "home-favoris-panel";

/**
 * One rail, switched by concern. Tabs with no product never reach this
 * component (see fetchHomeSpine), so every tab opens on products.
 */
export function SeasonFavorites({ tabs }: { tabs: SpineFavoriteTab[] }) {
  const [active, setActive] = useState(0);
  const railRef = useRef<RailHandle>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  if (tabs.length === 0) return null;
  const index = Math.min(active, tabs.length - 1);
  const current = tabs[index];

  // WAI-ARIA tabs: arrows move and select, Home/End jump to the ends.
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = tabs.length - 1;
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className="mobile-rail-section spine-sec" aria-labelledby={TITLE_ID}>
      <SpineHead
        id={TITLE_ID}
        title="Les favoris de la saison"
        deck="Nos soins pour passer l'hiver, rangés par besoin."
        action={{ href: current.href, label: "Voir toute la sélection", srContext: current.label }}
      >
        <RailButtons railRef={railRef} />
      </SpineHead>

      <div role="tablist" aria-label="Choisir un besoin" className="spine-tabs">
        {tabs.map((tab, i) => (
          <button
            key={tab.key}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`home-favoris-tab-${tab.key}`}
            aria-selected={i === index}
            aria-controls={PANEL_ID}
            tabIndex={i === index ? 0 : -1}
            className="spine-tab"
            onClick={() => setActive(i)}
            onKeyDown={onKeyDown}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={PANEL_ID} aria-labelledby={`home-favoris-tab-${current.key}`}>
        {/* Keyed on the tab so the rail starts from its first card again. */}
        <ProductRail key={current.key} products={current.products} ariaLabel={`Favoris : ${current.label}`} railRef={railRef} />
      </div>
    </section>
  );
}
