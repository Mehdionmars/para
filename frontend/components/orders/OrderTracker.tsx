"use client";

import { Loader2, PackageSearch } from "lucide-react";
import { useEffect, useState } from "react";
import { PUSH_EVENT } from "@/components/notifications/PushPopup";
import { PushToggle } from "@/components/notifications/PushToggle";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/dashboard/orders-types";
import { clearTracking, readTracking, saveTracking } from "@/lib/orders/trackingMemory";

type TrackedOrder = {
  orderNumber: string;
  customerName: string;
  status: OrderStatus;
  createdAt: string;
  items: { name: string; price: number; quantity: number; variantLabel?: string | null; variantType?: string | null; sku?: string | null }[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  timeline: { status: OrderStatus; at: string }[];
};

const money = (n: number) => `${new Intl.NumberFormat("fr-MA").format(Math.round(n))} MAD`;

export function OrderTracker() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  /** Les identifiants acceptés par le serveur : c'est avec eux, et non avec les
   * champs que le client peut encore modifier, que les notifications s'activent. */
  const [verified, setVerified] = useState<{ email: string; orderNumber: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  /** Vrai dès qu'une consultation retenue a été réinjectée dans les champs. */
  const [remembered, setRemembered] = useState(false);

  useEffect(() => {
    // Après le montage, jamais pendant le rendu : le serveur n'a pas accès au
    // stockage du navigateur, et pré-remplir au premier rendu ferait diverger
    // l'hydratation. Le formulaire s'affiche donc vide puis se remplit.
    const saved = readTracking();
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrderNumber(saved.orderNumber);
    setEmail(saved.email);
    setRemembered(true);
  }, []);

  // Une notification push arrive pendant que la page est ouverte : le statut
  // affiché se met à jour tout seul, avec les identifiants déjà acceptés.
  useEffect(() => {
    if (!verified) return;
    async function refresh() {
      try {
        const res = await fetch("/api/orders/track", {
          body: JSON.stringify(verified),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        if (res.ok) setOrder(await res.json());
      } catch {
        // Le pop-up a déjà prévenu le client ; la mise à jour se fera au prochain essai.
      }
    }
    window.addEventListener(PUSH_EVENT, refresh);
    return () => window.removeEventListener(PUSH_EVENT, refresh);
  }, [verified]);
  function forget() {
    clearTracking();
    setOrderNumber("");
    setEmail("");
    setRemembered(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    setOrder(null);
    setVerified(null);
    try {
      const res = await fetch("/api/orders/track", {
        body: JSON.stringify({ email, orderNumber }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Commande introuvable.");
        return;
      }
      setOrder(data);
      setVerified({ email: email.trim(), orderNumber: data.orderNumber || orderNumber.trim() });
      // Uniquement ici : seule une consultation acceptée par le serveur est
      // retenue. Un numéro ou un email refusé sort par la branche ci-dessus et
      // laisse intacte la mémoire précédente — sinon une faute de frappe
      // effacerait ce que le client avait de bon.
      setRemembered(saveTracking({ email, orderNumber }));
    } catch {
      setError("Impossible de contacter le service. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "clamp(24px,3vw,36px)" }}>
      <form
        onSubmit={handleSubmit}
        style={{
          background: "#fff",
          border: "1px solid rgba(94,64,116,.12)",
          borderRadius: 18,
          padding: "clamp(20px,2.6vw,28px)",
        }}
      >
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
          <div>
            <label htmlFor="track-number" style={labelStyle}>
              Numéro de commande
            </label>
            <input
              id="track-number"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="PDH-260819-XXXX"
              autoComplete="off"
              style={{ ...inputStyle, textTransform: "uppercase" }}
            />
          </div>
          <div>
            <label htmlFor="track-email" style={labelStyle}>
              Email de la commande
            </label>
            <input
              id="track-email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.ma"
              autoComplete="email"
              style={inputStyle}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-plum"
          style={{
            marginTop: 16,
            width: "100%",
            maxWidth: 260,
            padding: 15,
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: ".14em",
            textTransform: "uppercase",
            cursor: loading ? "wait" : "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          {loading && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
          Suivre ma commande
        </button>

        {remembered && (
          // Une machine partagée est le cas courant ici : il faut pouvoir
          // retirer ses informations sans aller fouiller dans les réglages du
          // navigateur.
          <p style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 12.5, opacity: 0.65 }}>
              Vos informations sont conservées sur cet appareil pour la prochaine fois.
            </span>
            <button
              type="button"
              onClick={forget}
              className="link-hover"
              style={{
                background: "none",
                border: 0,
                color: "inherit",
                cursor: "pointer",
                fontSize: 12.5,
                padding: 0,
                textDecoration: "underline",
              }}
            >
              Oublier
            </button>
          </p>
        )}

        {error && (
          <p role="alert" style={{ marginTop: 12, fontSize: 13, color: "#9A3B3B" }}>
            {error}
          </p>
        )}
      </form>

      {order && (
        <div
          style={{
            background: "#fff",
            border: "1px solid rgba(94,64,116,.12)",
            borderRadius: 18,
            padding: "clamp(20px,2.6vw,28px)",
            display: "grid",
            gap: 24,
            gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
          }}
        >
          <div>
            <p style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", opacity: 0.5 }}>
              Commande {order.orderNumber}
            </p>
            <h2 style={{ fontFamily: "var(--font-jost)", fontWeight: 300, fontSize: 26, margin: "6px 0 4px" }}>
              {ORDER_STATUS_LABELS[order.status]}
            </h2>
            <p style={{ fontSize: 13, opacity: 0.65, margin: 0 }}>
              Passée le {new Date(order.createdAt).toLocaleDateString("fr-FR")} · {order.customerName}
            </p>

            <div style={{ marginTop: 22 }}>
              <OrderTimeline status={order.status} entries={order.timeline} />
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", opacity: 0.55, margin: "0 0 12px" }}>
              Détail
            </h3>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
              {order.items.map((item, i) => (
                <li key={`${item.name}-${item.variantLabel ?? ""}-${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13.5 }}>
                  <span style={{ minWidth: 0 }}>
                    {item.name} <span style={{ color: "#6a7178" }}>× {item.quantity}</span>
                    {/* Without this, two sizes of one product read as the
                        same line twice on the customer's own order. */}
                    {!!item.variantLabel && (
                      <span style={{ color: "#6a7178", display: "block", fontSize: 12, marginTop: 2 }}>
                        {item.variantType ? `${item.variantType} : ` : ""}
                        {item.variantLabel}
                        {item.sku ? ` · SKU ${item.sku}` : ""}
                      </span>
                    )}
                  </span>
                  <span style={{ whiteSpace: "nowrap" }}>{money(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid rgba(94,64,116,.12)", display: "grid", gap: 6, fontSize: 13 }}>
              <Row label="Sous-total" value={money(order.subtotal)} />
              {order.discount > 0 && <Row label="Réduction" value={`−${money(order.discount)}`} accent="#1F8A5C" />}
              <Row label="Livraison" value={order.shipping ? money(order.shipping) : "Offerte"} />
              <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, fontSize: 16, fontWeight: 600 }}>
                <span>Total</span>
                <span style={{ color: "var(--pdh-plum)" }}>{money(order.total)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {order && verified && (
        <div style={{ textAlign: "center" }}>
          <PushToggle audience="customer" email={verified.email} orderNumber={verified.orderNumber} />
        </div>
      )}

      {!order && !error && (
        <p style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, opacity: 0.6, margin: 0 }}>
          <PackageSearch size={16} aria-hidden="true" />
          Le numéro de commande figure dans l&apos;email de confirmation.
        </p>
      )}
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", color: accent, opacity: accent ? 1 : 0.7 }}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  letterSpacing: ".14em",
  textTransform: "uppercase",
  opacity: 0.55,
  marginBottom: 8,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 44,
  padding: "0 14px",
  borderRadius: 12,
  border: "1px solid rgba(94,64,116,.22)",
  fontSize: 13.5,
  background: "#fff",
};
