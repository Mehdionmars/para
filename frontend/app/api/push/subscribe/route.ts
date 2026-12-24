import { NextResponse } from "next/server";
import { CMS_URL } from "@/lib/dashboard/constants";

/**
 * Proxy to the CMS customer push-subscription endpoint, like /api/checkout.
 * The order number + email check lives in backend/src/app/api/push/subscribe.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

  try {
    const res = await fetch(`${CMS_URL}/api/push/subscribe`, {
      body: JSON.stringify(body),
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": request.headers.get("user-agent") ?? "",
        ...(ip ? { "X-Forwarded-For": ip } : {}),
      },
      method: "POST",
    });
    const data = await res.json().catch(() => ({ error: "Réponse invalide." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Service indisponible. Réessayez." }, { status: 503 });
  }
}
