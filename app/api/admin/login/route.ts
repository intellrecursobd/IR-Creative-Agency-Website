import { eq, lt } from "drizzle-orm";
import { getDb } from "../../../../db";
import { adminLoginAttempts } from "../../../../db/schema";
import {
  createAdminCookie,
  getAdminCredentials,
  sameOrigin,
  verifyPassword,
} from "../../../lib/admin-auth";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function attemptKey(address: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(address),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function timestamp(value: string) {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const result = Date.parse(normalized);
  return Number.isFinite(result) ? result : 0;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Sign in from this website." }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Invalid sign-in request." }, 415);
  }

  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).length > 4096) {
      return json({ error: "Invalid sign-in request." }, 413);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      return json({ error: "Check your email and password." }, 400);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json({ error: "Check your email and password." }, 400);
    }

    const input = payload as Record<string, unknown>;
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (email.length > 254 || password.length > 1024) {
      return json({ error: "Check your email and password." }, 400);
    }

    const credentials = await getAdminCredentials();
    const db = await getDb();
    const key = await attemptKey(request.headers.get("cf-connecting-ip") ?? "local");
    const now = new Date();
    const cutoff = now.getTime() - 15 * 60 * 1000;
    await db
      .delete(adminLoginAttempts)
      .where(lt(adminLoginAttempts.updatedAt, new Date(cutoff).toISOString()));
    const [attempt] = await db
      .select()
      .from(adminLoginAttempts)
      .where(eq(adminLoginAttempts.key, key))
      .limit(1);

    if (
      attempt &&
      attempt.failures >= 5 &&
      timestamp(attempt.updatedAt) > cutoff
    ) {
      return json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, 429);
    }

    let authenticatedEmail: string | null = null;
    for (const account of credentials.accounts) {
      const passwordMatches = await verifyPassword(
        password,
        account.password,
        credentials.sessionSecret,
      );
      if (email === account.email && passwordMatches) authenticatedEmail = account.email;
    }
    if (!authenticatedEmail) {
      const failures =
        attempt && timestamp(attempt.updatedAt) > cutoff
          ? attempt.failures + 1
          : 1;
      await db
        .insert(adminLoginAttempts)
        .values({ key, failures, updatedAt: now.toISOString() })
        .onConflictDoUpdate({
          target: adminLoginAttempts.key,
          set: { failures, updatedAt: now.toISOString() },
        });
      return json({ error: "Check your email and password." }, 401);
    }

    await db
      .delete(adminLoginAttempts)
      .where(eq(adminLoginAttempts.key, key));
    const secure = new URL(request.url).protocol === "https:";
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Set-Cookie": await createAdminCookie(
          authenticatedEmail,
          credentials.sessionSecret,
          secure,
        ),
      },
    });
  } catch (error) {
    console.error("Admin sign-in failed because the service was unavailable.", error);
    return json({ error: "Sign-in is temporarily unavailable." }, 503);
  }
}
