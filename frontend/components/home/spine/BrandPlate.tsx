import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import type { SpineBrand } from "@/lib/storefront/homeSpine";
import { routes } from "@/lib/routes";

/** A brand's mark on a plate with one line under it, linking to its page. */
export function BrandPlate({ brand, meta }: { brand: SpineBrand; meta: string }) {
  return (
    <Link href={routes.brand(brand.slug)} className="spine-brand">
      <span className="spine-brand-mark">
        <BrandLogo logo={brand.logo} name={brand.name} slug={brand.slug} size="sm" />
      </span>
      <span className="spine-meta">{meta}</span>
    </Link>
  );
}
