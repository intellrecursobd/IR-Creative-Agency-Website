import { getWorkerEnv } from "../../db";

const SESSION_COOKIE = "irc_admin";
const SESSION_LIFETIME_SECONDS = 8 * 60 * 60;

export type AdminCredentials = {
  accounts: { email: string; password: string }[];
  sessionSecret: string;
};

export async function getAdminCredentials(): Promise<AdminCredentials> {
  const env = await getWorkerEnv();
  const primaryEmail = String(env.ADMIN_EMAIL || "pinkrahman@gmail.com").trim().toLowerCase();
  const primaryPassword = env.ADMIN_PASSWORD;
  const secondEmail = String(env.ADMIN_EMAIL_2 || "intellrecurso.bd@gmail.com")
    .trim()
    .toLowerCase();
  const secondPassword = env.ADMIN_PASSWORD_2;
  const sessionSecret = env.ADMIN_SESSION_SECRET;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primaryEmail) ||
    typeof primaryPassword !== "string" ||
    primaryPassword.length < 14 ||
    typeof sessionSecret !== "string" ||
    sessionSecret.length < 32
  ) {
    throw new Error(
      "Admin sign-in is not configured. Set ADMIN_PASSWORD (14+ characters) and ADMIN_SESSION_SECRET (32+ characters).",
    );
  }
  const accounts = [{ email: primaryEmail, password: primaryPassword }];
  if (secondPassword !== undefined) {
    if (
      typeof secondPassword !== "string" ||
      secondPassword.length < 14 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondEmail) ||
      secondEmail === primaryEmail
    ) {
      throw new Error(
        "The second admin account requires a unique email and ADMIN_PASSWORD_2 (14+ characters).",
      );
    }
    accounts.push({ email: secondEmail, password: secondPassword });
  }
  return { accounts, sessionSecret };
}

export async function verifyAdminRequest(request: Request): Promise<boolean> {
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token) return false;

  const credentials = await getAdminCredentials();
  let payload: string;
  let signature: string;
  let session: { email?: unknown; expires?: unknown };
  try {
    const [tokenPayload, tokenSignature, extra] = token.split(".");
    if (!tokenPayload || !tokenSignature || extra) return false;
    payload = tokenPayload;
    signature = tokenSignature;
    const data = decodeBase64Url(payload);
    session = JSON.parse(new TextDecoder().decode(data)) as {
      email?: unknown;
      expires?: unknown;
    };
  } catch {
    return false;
  }
  if (
    !credentials.accounts.some((account) => account.email === session.email) ||
    typeof session.expires !== "number" ||
    session.expires <= Math.floor(Date.now() / 1000)
  ) {
    return false;
  }

  let providedSignature: Uint8Array;
  try {
    providedSignature = decodeBase64Url(signature);
  } catch {
    return false;
  }
  const expected = await sign(payload, credentials.sessionSecret);
  return constantTimeEqual(expected, providedSignature);
}

export async function createAdminCookie(
  email: string,
  sessionSecret: string,
  secure: boolean,
): Promise<string> {
  const payload = encodeBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        email,
        expires: Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS,
      }),
    ),
  );
  const signature = encodeBase64Url(await sign(payload, sessionSecret));
  return `${SESSION_COOKIE}=${payload}.${signature}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_LIFETIME_SECONDS}${secure ? "; Secure" : ""}`;
}

export function expiredAdminCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}

export async function verifyPassword(candidate: string, expected: string, secret: string) {
  const [candidateHash, expectedHash] = await Promise.all([
    sign(candidate, secret),
    sign(expected, secret),
  ]);
  return constantTimeEqual(candidateHash, expectedHash);
}

async function sign(value: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)),
  );
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function encodeBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
