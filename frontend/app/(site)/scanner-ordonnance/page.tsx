import type { Metadata } from "next";
import { ActionLink, ActionRow, TextLink } from "@/components/institutional/PageBlocks";
import { Breadcrumb, PageHeader, PageShell, ProseColumn } from "@/components/institutional/PageShell";
import { whatsappHref } from "@/lib/contact";
import { absoluteUrl } from "@/lib/storefront/seo";

const TITLE = "Envoyer une ordonnance";
const DESCRIPTION =
  "Photographiez votre ordonnance et envoyez-la sur WhatsApp\u00a0: les pharmaciens de Para d'Hiver préparent votre commande, livrée partout au Maroc.";

const WHATSAPP_MESSAGE = "Bonjour Para d'Hiver, je vous envoie mon ordonnance pour préparer ma commande.";

export const metadata: Metadata = {
  title: `${TITLE} — Para d'Hiver`,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/scanner-ordonnance") },
  openGraph: {
    title: `${TITLE} — Para d'Hiver`,
    description: DESCRIPTION,
    url: absoluteUrl("/scanner-ordonnance"),
    siteName: "Para d'Hiver",
    locale: "fr_MA",
    type: "website",
  },
};

const RULE = "1px solid rgba(var(--pdh-ink-rgb), 0.16)";

/**
 * The footer's "Scanner ordonnance".
 *
 * There is no upload on the site: the prescription travels by WhatsApp, the
 * channel the pharmacists already answer on, and nothing is stored here. So the
 * page is three steps and one button, and it promises only what the shop has
 * said elsewhere — "nos pharmaciens préparent votre commande", delivery across
 * Morocco. It names no delay and makes no statement about which products an
 * ordonnance can cover.
 *
 * The steps are numbered because their order is the information.
 */
export default function ScannerOrdonnancePage() {
  const whatsapp = whatsappHref(WHATSAPP_MESSAGE);

  return (
    <PageShell>
      <Breadcrumb items={[{ label: TITLE }]} />
      <PageHeader
        title="Envoyez-nous votre ordonnance"
        lede="Photographiez votre ordonnance et envoyez-la sur WhatsApp&nbsp;: nos pharmaciens préparent votre commande."
      />

      <ProseColumn>
        <ol style={{ listStyle: "none", margin: "0 0 36px", padding: 0, borderBottom: RULE }}>
          <Step n={1} title="Photographiez votre ordonnance">
            À plat, bien éclairée, en entier&nbsp;: chaque ligne doit rester lisible. Une photo prise avec votre
            téléphone suffit.
          </Step>
          <Step n={2} title="Envoyez-la sur WhatsApp">
            Le bouton ci-dessous ouvre la conversation avec le comptoir, message déjà rédigé. Joignez la photo et
            ajoutez votre nom.
          </Step>
          <Step n={3} title="Nos pharmaciens préparent votre commande">
            Un pharmacien lit votre ordonnance et prépare votre commande, livrée partout au Maroc. Les frais de
            livraison sont détaillés sur la page <TextLink href="/livraison">Livraison</TextLink>.
          </Step>
        </ol>

        <ActionRow>
          {whatsapp && <ActionLink href={whatsapp}>Envoyer mon ordonnance sur WhatsApp</ActionLink>}
          <ActionLink href="/contact" variant={whatsapp ? "outline" : "solid"}>
            Autres moyens de nous joindre
          </ActionLink>
        </ActionRow>
      </ProseColumn>
    </PageShell>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li
      style={{
        display: "grid",
        gridTemplateColumns: "2.4ch minmax(0, 1fr)",
        columnGap: 16,
        padding: "22px 0",
        borderTop: RULE,
      }}
    >
      <span
        aria-hidden="true"
        style={{ fontFamily: "var(--font-alta)", fontWeight: 300, fontSize: 28, lineHeight: 1.05, color: "var(--pdh-plum)" }}
      >
        {n}
      </span>
      <div>
        <h2
          style={{
            fontFamily: "var(--font-alta)",
            fontWeight: 300,
            fontSize: "clamp(19px,2.2vw,23px)",
            lineHeight: 1.25,
            color: "var(--pdh-ink)",
            margin: "0 0 6px",
          }}
        >
          {title}
        </h2>
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.8 }}>{children}</p>
      </div>
    </li>
  );
}
