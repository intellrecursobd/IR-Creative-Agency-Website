export const SUPABASE_MEDIA_BUCKET = "ir-creative-agency-media";

export interface SupabaseStorageEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export interface SupabaseStorageConfig {
  projectUrl: string;
  serviceRoleKey: string;
  bucket: string;
}

export function getSupabaseStorageConfig(env: SupabaseStorageEnv): SupabaseStorageConfig {
  const projectUrl = env.SUPABASE_URL?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!projectUrl || !serviceRoleKey) {
    throw new Error("Supabase Storage is not configured.");
  }

  const parsedUrl = new URL(projectUrl);
  if (
    (parsedUrl.protocol !== "https:" && parsedUrl.hostname !== "localhost") ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error("SUPABASE_URL must be a Supabase project origin.");
  }

  return {
    projectUrl: parsedUrl.origin,
    serviceRoleKey,
    bucket: SUPABASE_MEDIA_BUCKET,
  };
}

export function supabaseObjectUrl(config: SupabaseStorageConfig, key: string): string {
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `${config.projectUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${path}`;
}

export function supabaseStorageHeaders(
  config: SupabaseStorageConfig,
  headers?: HeadersInit,
): Headers {
  const result = new Headers(headers);
  result.set("apikey", config.serviceRoleKey);
  result.set("Authorization", `Bearer ${config.serviceRoleKey}`);
  return result;
}
