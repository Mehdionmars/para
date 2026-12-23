import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

/**
 * The few pieces the footer's service pages (/conseils, /preoccupations,
 * /scanner-ordonnance) are made of, so that the three cannot drift apart.
 *
 * Nothing here is new: the button measurements are those of the buttons already
 * on /faq, /blog and /contact, the heading is the one InstitutionalDocument
 * sets over each CMS section, and the paragraph is the one RichText prints.
 * They are written out once because the originals are inline styles repeated
 * page by page, and there was no component to import.
 */

const BUTTON: CSSProperties = {
  display: "inline-block",
  padding: "12px 24px",
  borderRadius: 999,
  fontSize: 11.5,
  fontWeight: 600,
  letterSpacing: ".12em",
  textTransform: "uppercase",
};

/**
 * A filled button for the thing to do, an outlined one for the alternative.
 *
 * Internal paths go through next/link; anything else (https:, tel:, mailto:)
 * is a plain anchor, and a web address opens in a new tab.
 */
export function ActionLink({
  href,
  children,
  variant = "solid",
}: {
  href: string;
  children: ReactNode;
  variant?: "solid" | "outline";
}) {
  const solid = variant === "solid";
  const className = solid ? "btn-plum" : "link-hover";
  const style: CSSProperties = solid
    ? BUTTON
    : { ...BUTTON, border: "1px solid rgba(94,64,116,.24)", color: "var(--pdh-plum)" };

  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className} style={style}>
        {children}
      </Link>
    );
  }

  const web = /^https?:/i.test(href);
  return (
    <a
      href={href}
      className={className}
      style={style}
      {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

export function ActionRow({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "22px 0 0" }}>{children}</div>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2
      style={{
        fontFamily: "var(--font-alta)",
        fontWeight: 200,
        fontSize: "clamp(22px,2.6vw,30px)",
        color: "var(--pdh-ink)",
        margin: "0 0 14px",
      }}
    >
      {children}
    </h2>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <p style={{ margin: "0 0 14px", fontSize: 14.5, lineHeight: 1.8 }}>{children}</p>;
}

/** A link set inside running text, like the ones RichText prints. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="link-hover" style={{ color: "var(--pdh-plum)", textDecoration: "underline" }}>
      {children}
    </Link>
  );
}
