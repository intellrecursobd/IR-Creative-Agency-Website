import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { siteContent } from "../../../../db/schema";
import { sameOrigin, verifyAdminRequest } from "../../../lib/admin-auth";
import { parseSiteContent } from "../../../lib/site-content";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (!(await verifyAdminRequest(request))) {
    return json({ error: "Please sign in again." }, 401);
  }

  try {
    const db = await getDb();
    const [stored] = await db
      .select({ payload: siteContent.payload })
      .from(siteContent)
      .where(eq(siteContent.id, "main"))
      .limit(1);
    if (!stored) return json({ content: null });
    return json({ content: parseSiteContent(JSON.parse(stored.payload)) });
  } catch (error) {
    console.error("Unable to load managed site content.", error);
    return json({ error: "Site content could not be loaded." }, 503);
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Save from this website." }, 403);
  if (!(await verifyAdminRequest(request))) {
    return json({ error: "Please sign in again." }, 401);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Invalid content update." }, 415);
  }

  let content;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).length > 1_000_000) {
      return json({ error: "The content update is too large." }, 413);
    }
    content = parseSiteContent(JSON.parse(body));
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Invalid site content." },
      400,
    );
  }

  try {
    const db = await getDb();
    await db
      .insert(siteContent)
      .values({
        id: "main",
        payload: JSON.stringify(content),
        updatedAt: new Date().toISOString(),
      })
      .onConflictDoUpdate({
        target: siteContent.id,
        set: {
          payload: JSON.stringify(content),
          updatedAt: new Date().toISOString(),
        },
      });
    return json({ success: true });
  } catch (error) {
    console.error("Unable to save managed site content.", error);
    return json({ error: "Site content could not be saved." }, 503);
  }
}
