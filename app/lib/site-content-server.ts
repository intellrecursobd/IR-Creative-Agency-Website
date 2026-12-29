import { eq } from "drizzle-orm";
import { getDb } from "../../db";
import { siteContent } from "../../db/schema";
import { DEFAULT_SITE_CONTENT, parseSiteContent } from "./site-content";

export async function getSiteContent() {
  const db = await getDb();
  const [stored] = await db
    .select({ payload: siteContent.payload })
    .from(siteContent)
    .where(eq(siteContent.id, "main"))
    .limit(1);

  return stored ? parseSiteContent(JSON.parse(stored.payload)) : DEFAULT_SITE_CONTENT;
}
