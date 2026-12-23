import { NextResponse } from "next/server";
import { CMS_URL } from "@/lib/dashboard/constants";

/** Proxy to the CMS: moves a subscription to the endpoint the browser rotated to. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  try {
    const res = await fetch(`${CMS_URL}/api/push/renew`, {
      body: JSON.stringify(body),
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const data = await res.json().catch(() => ({ error: "Réponse invalide." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Service indisponible. Réessayez." }, { status: 503 });
  }
}