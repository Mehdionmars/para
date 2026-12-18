"use client";

import { BadgeCheck, CreditCard, Stethoscope, Truck } from "lucide-react";
import { CloudinaryImage } from "@/components/CloudinaryImage";

/**
 * The catalogue's header: a compact hero and one reassurance strip. The
 * editorial banners, brands rail and service strip that used to close the
 * page are gone — the products are the page.
 */

const SHOT = (name: string) => `https://res.cloudinary.com/draqxinrp/image/upload/para-dhiver/${name}`;

// ---------------------------------------------------------------- hero

export function CatalogueHero({ intro, title }: { intro: string; title: string }) {
  return (
    <section className="cat-hero">
      <div className="cat-hero-copy">
        <div style={{ color: "var(--pdh-teal-text)", fontFamily: "var(--font-poppins)", fontSize: 10.5, letterSpacing: ".24em", textTransform: "uppercase" }}>
          Parapharmacie
        </div>
        <h1 style={{ fontFamily: "var(--font-alta)", fontSize: "clamp(24px,2.6vw,34px)", fontWeight: 200, lineHeight: 1.1, margin: "8px 0 0" }}>
          {title}
        </h1>
        <p style={{ fontSize: 13.5, lineHeight: 1.65, margin: "8px 0 0", maxWidth: 520, opacity: 0.66 }}>{intro}</p>
      </div>
      <div className="cat-hero-shot">
        <CloudinaryImage alt="" crop="fill" fill sizes="420px" src={SHOT("coffret-hall.png")} style={{ objectFit: "cover" }} />
      </div>
    </section>
  );
}

// --------------------------------------------------------- reassurance

/**
 * Why buy here, in four short promises.
 */
const PROMISES = [
  { icon: Stethoscope, label: "Conseils de nos pharmaciens" },
  { icon: BadgeCheck, label: "Produits authentiques" },
  { icon: Truck, label: "Livraison rapide partout au Maroc" },
  { icon: CreditCard, label: "Paiement sécurisé" },
];

export function ReassuranceStrip() {
  return (
    <ul className="cat-promises">
      {PROMISES.map(({ icon: Icon, label }) => (
        <li key={label} style={{ alignItems: "center", display: "flex", gap: 11, minWidth: 0 }}>
          <Icon aria-hidden="true" color="var(--pdh-plum)" size={19} strokeWidth={1.5} style={{ flex: "none" }} />
          <span style={{ fontSize: 12.5, lineHeight: 1.4 }}>{label}</span>
        </li>
      ))}
    </ul>
  );
}
