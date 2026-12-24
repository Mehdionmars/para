import { NextResponse } from "next/server";
import { payloadFetch } from "@/lib/dashboard/payload";

/**
 * Registers the signed-in staff member's device for push alerts. Forwards the
 * session cookie to the CMS, which checks the staff role.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  try {
    const res = await payloadFetch("/api/push/subscribe-staff", {
      body: JSON.stringify(body),
      headers: { "User-Agent": request.headers.get("user-agent") ?? "" },
      method: "POST",
    });
    const data = await res.json().catch(() => ({ error: "Réponse invalide." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Service indisponible. Réessayez." }, { status: 503 });
  }
}
