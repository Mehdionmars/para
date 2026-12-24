"use client";

import { Bell, BellOff, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Props =
  | { audience: "customer"; email: string; orderNumber: string }
  | { audience: "staff" };

type Status = "checking" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "busy";

function urlBase64ToUint8Array(base64: string) {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/**
 * Turns Web Push on or off for this browser.
 *
 * `customer` subscribes under the order's email (the server checks the order
 * number belongs to it); `staff` goes through the dashboard session and
 * receives the shop's alerts. Permission is only asked on a click, never on
 * page load: browsers silence sites that prompt unprompted.
 */
export function PushToggle(props: Props) {
  const [status, setStatus] = useState<Status>("checking");
  const [error, setError] = useState("");
  const staff = props.audience === "staff";

  const email = props.audience === "customer" ? props.email : "";
  const serverKnows = useCallback(
    async (endpoint: string) => {
      const res = await fetch("/api/push/status", {
        body: JSON.stringify(staff ? { audience: "staff", endpoint } : { audience: "customer", email, endpoint }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!res.ok) throw new Error("status");
      return Boolean((await res.json()).subscribed);
    },
    [staff, email],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        if (!cancelled) setStatus(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setStatus("denied");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) {
        if (!cancelled) setStatus("off");
        return;
      }
      // The browser keeps its subscription after the server has pruned it (an
      // expired endpoint, rotated keys), so "enabled" is the server's call. If
      // it cannot be asked, trust the browser rather than flip to "off".
      const registered = await serverKnows(sub.endpoint).catch(() => true);
      if (!cancelled) setStatus(registered ? "on" : "off");
    })().catch(() => !cancelled && setStatus("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [serverKnows]);

  const enable = useCallback(async () => {
    setError("");
    setStatus("busy");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }

      const keyRes = await fetch("/api/push/public-key", { cache: "no-store" });
      const key = (await keyRes.json().catch(() => null))?.publicKey as string | undefined;
      if (!keyRes.ok || !key) throw new Error("Les notifications ne sont pas disponibles pour le moment.");

      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const reg = await navigator.serviceWorker.ready;
      // Always a fresh subscription. One the browser still holds but the server
      // no longer knows is probably dead (expired or signed with other keys),
      // and re-registering it would only bring back an endpoint that fails.
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const sub = await reg.pushManager.subscribe({
        applicationServerKey: urlBase64ToUint8Array(key),
        userVisibleOnly: true,
      });

      const json = sub.toJSON();
      const res = await fetch(staff ? "/api/dashboard-push/subscribe" : "/api/push/subscribe", {
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          ...(props.audience === "customer" ? { email: props.email, orderNumber: props.orderNumber } : {}),
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!res.ok) {
        // Not kept half-subscribed: the browser would believe it is registered
        // while the server has no row for it.
        await sub.unsubscribe().catch(() => {});
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Activation impossible.");
      }
      setStatus("on");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation impossible.");
      setStatus("off");
    }
  }, [props, staff]);

  const disable = useCallback(async () => {
    setError("");
    setStatus("busy");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await fetch("/api/push/unsubscribe", {
          body: JSON.stringify({ endpoint }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }).catch(() => {});
      }
      setStatus("off");
    } catch {
      setError("Désactivation impossible.");
      setStatus("on");
    }
  }, []);

  if (status === "checking") return null;

  const hint: Record<string, string> = {
    denied: "Les notifications sont bloquées dans les réglages de votre navigateur.",
    "ios-install": "Sur iPhone, ajoutez d'abord ce site à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis rouvrez-le.",
    unsupported: "Ce navigateur ne permet pas les notifications.",
  };

  if (status in hint) {
    return (
      <p style={{ fontSize: 12.5, opacity: 0.65, lineHeight: 1.6, margin: "14px auto 0", maxWidth: 420 }}>
        {hint[status]}
      </p>
    );
  }

  const on = status === "on";
  const busy = status === "busy";

  return (
    <div style={{ marginTop: 14 }}>
      <button
        type="button"
        onClick={on ? disable : enable}
        disabled={busy}
        aria-pressed={on}
        style={{
          alignItems: "center",
          background: on ? "transparent" : "var(--pdh-teal-text, #0f766e)",
          border: "1px solid var(--pdh-teal-text, #0f766e)",
          borderRadius: 999,
          color: on ? "var(--pdh-teal-text, #0f766e)" : "#fff",
          cursor: busy ? "wait" : "pointer",
          display: "inline-flex",
          fontSize: 13,
          fontWeight: 600,
          gap: 8,
          opacity: busy ? 0.7 : 1,
          padding: "10px 20px",
        }}
      >
        {busy ? (
          <Loader2 aria-hidden="true" size={15} className="animate-spin" />
        ) : on ? (
          <BellOff aria-hidden="true" size={15} />
        ) : (
          <Bell aria-hidden="true" size={15} />
        )}
        {on
          ? "Désactiver les notifications"
          : staff
            ? "Activer les notifications sur cet appareil"
            : "Être notifié de l'avancement de ma commande"}
      </button>
      <div role="status" aria-live="polite" style={{ color: "#b91c1c", fontSize: 12.5, minHeight: 18, marginTop: 6 }}>
        {error}
      </div>
    </div>
  );
}
