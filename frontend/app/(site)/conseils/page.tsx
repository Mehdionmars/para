import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionLink, ActionRow, Paragraph, SectionTitle, TextLink } from "@/components/institutional/PageBlocks";
import { Breadcrumb, PageHeader, PageShell, ProseColumn } from "@/components/institutional/PageShell";
import { whatsappHref } from "@/lib/contact";
import { absoluteUrl } from "@/lib/storefront/seo";
import { fetchStores } from "@/lib/storefront/stores";

const TITLE = "Conseils pharmaceutiques";
const DESCRIPTION =
  "Une question sur un soin, une association de produits ou votre routine\u00a0? Les pharmaciens de Para d'Hiver répondent au téléphone, sur WhatsApp ou au comptoir, à Aïn Sebaâ.";

/** The message the floating WhatsApp button already opens the chat with. */
const WHATSAPP_MESSAGE = "Bonjour Para d'Hiver, j'ai besoin d'un conseil concernant un produit.";

export const metadata: Metadata = {
  title: `${TITLE} — Para d'Hiver`,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/conseils") },
  openGraph: {
    title: `${TITLE} — Para d'Hiver`,
    description: DESCRIPTION,
    url: absoluteUrl("/conseils"),
    siteName: "Para d'Hiver",
    locale: "fr_MA",
    type: "website",
  },
};

const PREPARE = [
  "le produit, la marque ou la routine dont vous parlez\u00a0;",
  "votre type de peau ou de cheveux, et ce que vous voulez améliorer\u00a0;",
  "ce que vous utilisez déjà, y compris un traitement dermatologique en cours\u00a0;",
  "une grossesse, un allaitement ou une allergie connue.",
];

const WAYS_IN = [
  { href: "/preoccupations", label: "Soins par préoccupation" },
  { href: "/rituels", label: "Trouver son rituel" },
  { href: "/faq", label: "Questions fréquentes" },
];

/**
 * The footer's "Conseils pharmaceutiques": how to put a question to a
 * pharmacist, not a library of answers.
 *
 * A written health tip is a claim a pharmacist has to stand behind, and the
 * site has no way yet to record who validated what, so none is published here.
 * What the page can say truthfully is how to reach the people who give the
 * advice, and what helps them give it. The contact details are read live, like
 * /contact, so a corrected number reaches this page too.
 */
export default async function ConseilsPage() {
  const store = (await fetchStores())[0];
  const phone = store?.phone?.trim() ?? "";
  const callable = phone.replace(/[^\d+]/g, "");
  const hasPhone = callable.length >= 8 && !/compléter/i.test(phone);
  const whatsapp = whatsappHref(WHATSAPP_MESSAGE);

  return (
    <PageShell>
      <Breadcrumb items={[{ label: TITLE }]} />
      <PageHeader
        title={TITLE}
        lede="Une question sur un soin, une association de produits ou votre routine&nbsp;? Les pharmaciens de Para d'Hiver vous répondent au téléphone, sur WhatsApp ou au comptoir."
      />

      <ProseColumn>
        <section style={{ margin: "0 0 40px" }}>
          <SectionTitle>Poser votre question</SectionTitle>
          <Paragraph>
            Les pharmaciens sont joignables 7j/7 et leur conseil est gratuit. Écrivez-leur sur WhatsApp, appelez le
            comptoir ou passez à Aïn&nbsp;Sebaâ&nbsp;: toutes les coordonnées sont sur la page{" "}
            <TextLink href="/contact">Contact</TextLink>.
          </Paragraph>
          {(whatsapp || hasPhone) && (
            <ActionRow>
              {whatsapp && <ActionLink href={whatsapp}>Écrire sur WhatsApp</ActionLink>}
              {hasPhone && (
                <ActionLink href={`tel:${callable}`} variant="outline">
                  Appeler le comptoir
                </ActionLink>
              )}
            </ActionRow>
          )}
        </section>

        <section style={{ margin: "0 0 40px" }}>
          <SectionTitle>Pour une réponse plus précise</SectionTitle>
          <Paragraph>Plus le pharmacien en sait, plus sa réponse est juste. Si vous le pouvez, indiquez&nbsp;:</Paragraph>
          <ul style={{ margin: "0 0 14px", paddingInlineStart: 22, fontSize: 14.5, lineHeight: 1.8 }}>
            {PREPARE.map((line) => (
              <li key={line} style={{ margin: "0 0 6px" }}>
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section style={{ margin: "0 0 32px" }}>
          <SectionTitle>Pour choisir par vous-même</SectionTitle>
          <ul className="aisle-list" style={{ margin: "0 0 8px" }}>
            {WAYS_IN.map((way) => (
              <li key={way.href}>
                <Link className="aisle-row aisle-row--lead" href={way.href}>
                  <span className="aisle-row-name">{way.label}</span>
                  <span aria-hidden="true" className="aisle-row-arrow">
                    <ArrowRight size={16} strokeWidth={1.5} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, opacity: 0.72 }}>
          Un conseil donné par message ne remplace pas une consultation médicale. Pour un symptôme qui vous inquiète ou
          qui dure, consultez un médecin.
        </p>
      </ProseColumn>
    </PageShell>
  );
}
