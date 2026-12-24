"use client";

import { Bell, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type PushMessage = { title: string; body?: string; url?: string; tag?: string };
type Popup = PushMessage & { id: number };

/** Dispatched on `window` for every push received while the site is open, so a
 * page can refresh its own data (the order tracker, the dashboard bell). */
export const PUSH_EVENT = "pdh:push";

const VISIBLE_MS = 10_000;
const MAX_STACK = 3;

/**
 * In-page pop-up for a push notification.
 *
 * The service worker always shows the system notification — a push that shows
 * nothing gets the subscription revoked — and also hands the message to every
 * open window of the site. This is what that window does with it: a card the
 * visitor cannot miss while they are looking at the page, where a banner on
 * the phone's lock screen is not where their eyes are.
 *
 * Nothing is drawn while the tab is hidden; the system notification covers
 * that case, and a card nobody sees would only pile up.
 *
 * Inline styles on purpose: the storefront and the dashboard do not share a
 * stylesheet, and this renders in both.
 */
export function PushPopup() {
  const [popups, setPopups] = useState<Popup[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const pending = timers.current;

    function onMessage(event: MessageEvent) {
      const data = event.data as { type?: string } & PushMessage;
      if (data?.type !== "pdh-push" || !data.title) return;

      window.dispatchEvent(new CustomEvent<PushMessage>(PUSH_EVENT, { detail: data }));
      if (document.visibilityState !== "visible") return;

      const id = nextId.current++;
      setPopups((prev) => {
        // The same tag replaces its card, like the system notification does.
        const kept = data.tag ? prev.filter((p) => p.tag !== data.tag) : prev;
        return [...kept, { body: data.body, id, tag: data.tag, title: data.title, url: data.url }].slice(-MAX_STACK);
      });
      pending.set(id, setTimeout(() => dismiss(id), VISIBLE_MS));
    }

    navigator.serviceWorker.addEventListener("message", onMessage);
    // Messages sent before a listener exists are queued; start delivery.
    navigator.serviceWorker.startMessages?.();
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, [dismiss]);

  if (popups.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        left: 0,
        padding: "max(12px, env(safe-area-inset-top)) 12px 0",
        pointerEvents: "none",
        position: "fixed",
        right: 0,
        top: 0,
        zIndex: 2147483000,
        alignItems: "flex-end",
      }}
    >
      {popups.map((p) => (
        <div
          key={p.id}
          role="status"
          data-testid="push-popup"
          style={{
            alignItems: "flex-start",
            background: "#fff",
            border: "1px solid rgba(0,0,0,.08)",
            borderRadius: 14,
            boxShadow: "0 12px 32px rgba(0,0,0,.18)",
            color: "#1a1a1a",
            display: "flex",
            gap: 12,
            maxWidth: 380,
            padding: "12px 14px",
            pointerEvents: "auto",
            width: "100%",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              alignItems: "center",
              background: "rgba(15,118,110,.12)",
              borderRadius: "50%",
              color: "#0f766e",
              display: "flex",
              flex: "none",
              height: 32,
              justifyContent: "center",
              width: 32,
            }}
          >
            <Bell size={16} />
          </span>
          <button
            type="button"
            onClick={() => {
              dismiss(p.id);
              if (p.url) window.location.assign(p.url);
            }}
            style={{
              background: "none",
              border: 0,
              color: "inherit",
              cursor: p.url ? "pointer" : "default",
              flex: 1,
              font: "inherit",
              minWidth: 0,
              padding: 0,
              textAlign: "left",
            }}
          >
            <span style={{ display: "block", fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{p.title}</span>
            {p.body && (
              <span style={{ display: "block", fontSize: 13, lineHeight: 1.45, marginTop: 2, opacity: 0.75 }}>
                {p.body}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Fermer la notification"
            onClick={() => dismiss(p.id)}
            style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", flex: "none", opacity: 0.5, padding: 2 }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
