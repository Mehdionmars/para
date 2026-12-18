import Link from "next/link";
import type { ReactNode } from "react";

export type SpineAction = { href: string; label: string; external?: boolean; srContext?: string };

/** The underlined section link ("Voir tout"), internal or external. */
export function SpineLink({ action }: { action: SpineAction }) {
  const content = (
    <>
      {action.label}
      {action.srContext ? <span className="sr-only"> {action.srContext}</span> : null}
    </>
  );
  if (action.external) {
    return (
      <a href={action.href} className="spine-link link-hover" target="_blank" rel="noopener noreferrer">
        {content}
        <span className="sr-only"> (nouvel onglet)</span>
      </a>
    );
  }
  return (
    <Link href={action.href} className="spine-link link-hover">
      {content}
    </Link>
  );
}

/**
 * A home section's opening: heading, one line of deck, and on the right its
 * link and (on a rail) the scroll buttons. Same classes as RailSection so the
 * phone layout rules already written for it apply here unchanged.
 */
export function SpineHead({
  id,
  title,
  deck,
  action,
  children,
}: {
  id: string;
  title: string;
  deck?: string;
  action?: SpineAction;
  children?: ReactNode;
}) {
  return (
    <div className="mobile-section-head spine-head">
      <div>
        <h2 id={id} className="sec-title">
          {title}
        </h2>
        {deck ? <p className="sec-deck">{deck}</p> : null}
      </div>
      {action || children ? (
        <div className="mobile-rail-actions spine-head-actions">
          {action ? <SpineLink action={action} /> : null}
          {children ? <div className="spine-rail-buttons">{children}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
