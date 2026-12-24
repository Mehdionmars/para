import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionLink, ActionRow, Paragraph, SectionTitle } from "@/components/institutional/PageBlocks";
import { Breadcrumb, PageHeader, PageShell, ProseColumn } from "@/components/institutional/PageShell";
import { routes } from "@/lib/routes";
import { fetchAisleCounts } from "@/lib/storefront/catalogue";
import { visiblePreoccupations } from "@/lib/storefront/preoccupations";
import { absoluteUrl } from "@/lib/storefront/seo";

const TITLE = "Soins par préoccupation";
const DESCRIPTION =
  "Acné, sécheresse, sensibilité, taches, anti-âge, protection solaire, chute de cheveux : choisissez votre préoccupation et ouvrez le rayon correspondant.";

export const metadata: Metadata = {
  title: `${TITLE} — Para d'Hiver`,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/preoccupations") },
  openGraph: {
    title: `${TITLE} — Para d'Hiver`,
    description: DESCRIPTION,
    url: absoluteUrl("/preoccupations"),
    siteName: "Para d'Hiver",
    locale: "fr_MA",
    type: "website",
  },
};

/**
 * The footer's "Préoccupations": the seven concerns, each opening the aisle
 * that already holds its products.
 *
 * An index, not seven pages. A page of prose per concern would sit on the same
 * products and the same words as /shop/<aisle> and compete with it; here every
 * concern has one canonical page and this is only the way in. It also leaves
 * out the thing that would need a pharmacist's validation: there is no line
 * under any concern about what helps with it.
 *
 * Counts come from the same request as the catalogue's aisle index. A failed
 * one lists every concern with no number; a known zero drops the row.
 */
export default async function PreoccupationsPage() {
  const counts = await fetchAisleCounts().catch(() => new Map<string, number>());
  const rows = visiblePreoccupations(counts);

  return (
    <PageShell>
      <Breadcrumb items={[{ label: "Préoccupations" }]} />
      <PageHeader
        title={TITLE}
        lede="Choisissez ce que vous cherchez à régler : chaque entrée ouvre le rayon correspondant du catalogue, avec les produits disponibles."
      />

      <ProseColumn>
        {rows.length > 0 && (
          <ul className="aisle-list" style={{ margin: "0 0 44px" }}>
            {rows.map((row) => (
              <li key={row.slug}>
                <Link className="aisle-row aisle-row--lead" href={routes.category(row.slug)}>
                  <span className="aisle-row-name">{row.label}</span>
                  {row.count ? (
                    <span className="aisle-row-count">{`${row.count} produit${row.count > 1 ? "s" : ""}`}</span>
                  ) : null}
                  <span aria-hidden="true" className="aisle-row-arrow">
                    <ArrowRight size={16} strokeWidth={1.5} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <section>
          <SectionTitle>Une hésitation ?</SectionTitle>
          <Paragraph>
            Votre préoccupation n&apos;est pas dans la liste, ou vous hésitez entre deux rayons : les pharmaciens vous
            conseillent avant que vous commandiez.
          </Paragraph>
          <ActionRow>
            <ActionLink href="/conseils">Demander conseil</ActionLink>
            <ActionLink href={routes.catalogue()} variant="outline">
              Tout le catalogue
            </ActionLink>
          </ActionRow>
        </section>
      </ProseColumn>
    </PageShell>
  );
}
