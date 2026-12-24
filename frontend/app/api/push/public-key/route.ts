import { NextResponse } from "next/server";
import { CMS_URL } from "@/lib/dashboard/constants";

/** Proxy to the CMS: the VAPID public key a browser needs to subscribe. */
export async function GET() {
  try {
    const res = await fetch(`${CMS_URL}/api/push/public-key`, { cache: "no-store" });
    const data = await res.json().catch(() => ({ error: "Réponse invalide." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Service indisponible." }, { status: 503 });
  }
}
