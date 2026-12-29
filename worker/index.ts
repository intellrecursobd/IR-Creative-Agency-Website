/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import {
  getSupabaseStorageConfig,
  supabaseObjectUrl,
  supabaseStorageHeaders,
} from "../app/lib/supabase-storage";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  STANDALONE_DEPLOYMENT?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.hostname === "www.intellrecursocreative.com") {
      url.hostname = "intellrecursocreative.com";
      return Response.redirect(url, 308);
    }

    if (
      env.STANDALONE_DEPLOYMENT === "true" &&
      ["/inbox", "/admin/events"].some(
        (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
      )
    ) {
      return new Response("Not Found", { status: 404 });
    }

    if (url.pathname.startsWith("/media/")) {
      if (request.method !== "GET") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "GET" },
        });
      }

      let key: string;
      try {
        key = decodeURIComponent(url.pathname.slice("/media/".length));
      } catch {
        return new Response("Not Found", { status: 404 });
      }
      if (!/^uploads\/[a-f0-9-]+\.(?:jpg|png|webp|avif|mp4|webm|mov)$/i.test(key)) {
        return new Response("Not Found", { status: 404 });
      }

      const rangeHeader = request.headers.get("range");
      if (rangeHeader && !/^bytes=(?:\d+-\d*|-\d+)$/.test(rangeHeader)) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: { "Accept-Ranges": "bytes" },
        });
      }
      const extension = key.split(".").pop()?.toLowerCase();
      const contentType = extension ? mediaContentTypes[extension] : undefined;
      if (!contentType) return new Response("Not Found", { status: 404 });

      try {
        const storage = getSupabaseStorageConfig(env);
        const storageResponse = await fetch(supabaseObjectUrl(storage, key), {
          headers: supabaseStorageHeaders(
            storage,
            rangeHeader ? { Range: rangeHeader } : undefined,
          ),
        });
        if (storageResponse.status === 404) {
          return new Response("Not Found", { status: 404 });
        }
        if (storageResponse.status === 416) {
          const headers = new Headers({ "Accept-Ranges": "bytes" });
          const contentRange = storageResponse.headers.get("content-range");
          if (contentRange && /^bytes \*\/\d+$/.test(contentRange)) {
            headers.set("Content-Range", contentRange);
          }
          return new Response("Range Not Satisfiable", { status: 416, headers });
        }
        if (!storageResponse.ok || (storageResponse.status !== 200 && storageResponse.status !== 206)) {
          console.error("Supabase Storage media request failed.", storageResponse.status);
          return new Response("Media storage is unavailable.", { status: 502 });
        }

        const headers = new Headers({
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": "inline",
          "Accept-Ranges": "bytes",
        });
        const contentLength = storageResponse.headers.get("content-length");
        if (contentLength && /^\d+$/.test(contentLength)) {
          headers.set("Content-Length", contentLength);
        }
        if (storageResponse.status === 206) {
          const contentRange = storageResponse.headers.get("content-range");
          if (!contentRange || !/^bytes \d+-\d+\/\d+$/.test(contentRange)) {
            return new Response("Media storage returned an invalid range.", { status: 502 });
          }
          headers.set("Content-Range", contentRange);
        }
        return new Response(storageResponse.body, {
          status: storageResponse.status,
          headers,
        });
      } catch (error) {
        console.error("Unable to retrieve uploaded admin media.", error);
        return new Response("Media storage is unavailable.", { status: 503 });
      }
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;

const mediaContentTypes: Record<string, string> = {
  avif: "image/avif",
  jpg: "image/jpeg",
  mov: "video/quicktime",
  mp4: "video/mp4",
  png: "image/png",
  webm: "video/webm",
  webp: "image/webp",
};
