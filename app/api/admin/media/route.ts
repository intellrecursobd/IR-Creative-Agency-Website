import { getWorkerEnv } from "../../../../db";
import {
  sameOrigin,
  verifyAdminRequest,
} from "../../../lib/admin-auth";
import {
  getSupabaseStorageConfig,
  supabaseObjectUrl,
  supabaseStorageHeaders,
} from "../../../lib/supabase-storage";

export const dynamic = "force-dynamic";
const MAX_UPLOAD_SIZE = 50 * 1024 * 1024;
const mediaTypes: Record<string, { extension: string; kind: "image" | "video" }> = {
  "image/avif": { extension: "avif", kind: "image" },
  "image/jpeg": { extension: "jpg", kind: "image" },
  "image/png": { extension: "png", kind: "image" },
  "image/webp": { extension: "webp", kind: "image" },
  "video/mp4": { extension: "mp4", kind: "video" },
  "video/quicktime": { extension: "mov", kind: "video" },
  "video/webm": { extension: "webm", kind: "video" },
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Upload from this website." }, 403);
  if (!(await verifyAdminRequest(request))) {
    return json({ error: "Please sign in again." }, 401);
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim() ?? "";
  const mediaType = mediaTypes[contentType];
  if (!mediaType) return json({ error: "Choose an image or video file." }, 415);

  const declaredSize = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(declaredSize) || declaredSize < 1) {
    return json({ error: "The upload size could not be verified." }, 411);
  }
  if (declaredSize > MAX_UPLOAD_SIZE) {
    return json({ error: "Files must be 50 MB or smaller." }, 413);
  }
  const body = request.body;
  if (!body) return json({ error: "The upload has no file data." }, 400);

  try {
    const env = await getWorkerEnv();
    const storage = getSupabaseStorageConfig(env);
    const key = `uploads/${crypto.randomUUID()}.${mediaType.extension}`;
    const stored = await fetch(supabaseObjectUrl(storage, key), {
      method: "POST",
      headers: supabaseStorageHeaders(storage, {
        "Cache-Control": "max-age=31536000",
        "Content-Length": String(declaredSize),
        "Content-Type": contentType,
      }),
      body,
    });
    if (!stored.ok) {
      throw new Error(`Supabase Storage returned HTTP ${stored.status}.`);
    }

    return json({ url: `/media/${key}`, kind: mediaType.kind });
  } catch (error) {
    console.error("Unable to store uploaded admin media.", error);
    return json({ error: "The file could not be uploaded." }, 503);
  }
}
