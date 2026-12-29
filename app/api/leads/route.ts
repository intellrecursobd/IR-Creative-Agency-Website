import { eq, lt, sql } from "drizzle-orm";
import { getDb, getWorkerEnv } from "../../../db";
import { surveyLeads, surveyRateLimits } from "../../../db/schema";
import { buildSurveyLeadNotification } from "../../lib/survey-lead-email.mjs";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 16_384;
const MAX_SUBMISSIONS_PER_HOUR = 20;

const platformOptions = [
  "শুধু Facebook",
  "শুধু Instagram",
  "Facebook ও Instagram",
  "অন্যান্য",
];
const licenseOptions = ["আছে", "এখনো নেই", "প্রক্রিয়াধীন"];
const siteTypeOptions = [
  "ব্যবসার পরিচিতিমূলক ওয়েবসাইট",
  "পণ্যের ক্যাটালগ ওয়েবসাইট",
  "অনলাইন অর্ডার / ই-কমার্স",
  "বুকিং / সার্ভিস ওয়েবসাইট",
  "এখনো নিশ্চিত নই",
];
const budgetOptions = [
  "৳৫,০০০-এর নিচে",
  "৳৫,০০০–৳১০,০০০",
  "৳১০,০০০–৳২০,০০০",
  "৳২০,০০০-এর বেশি",
  "আগে পরামর্শ চাই",
];
const timelineOptions = [
  "যত দ্রুত সম্ভব",
  "১ মাসের মধ্যে",
  "১–৩ মাসের মধ্যে",
  "শুধু তথ্য নিচ্ছি",
];

function json(data: unknown, status = 200, extraHeaders?: HeadersInit) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

function field(
  payload: Record<string, unknown>,
  key: string,
  maxLength: number,
): string | null {
  const value = payload[key];
  if (value === undefined) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length <= maxLength ? trimmed : null;
}

function isOption(value: string, options: string[], required = true) {
  return required ? options.includes(value) : !value || options.includes(value);
}

async function readLimitedBody(request: Request) {
  const contentLength = request.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_BODY_BYTES) {
    return null;
  }

  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(decoder.decode(value, { stream: true }));
  }
  chunks.push(decoder.decode());
  return chunks.join("");
}

async function getRateLimitKey(secret: string, ip: string, hour: number) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${hour}:${ip}`),
    ),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return json({ ok: false, error: "JSON is required." }, 415);
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ ok: false, error: "Invalid request origin." }, 403);
  }

  let payload: Record<string, unknown>;
  try {
    const body = await readLimitedBody(request);
    if (body === null) {
      return json({ ok: false, error: "Request is too large." }, 413);
    }

    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ ok: false, error: "Invalid survey response." }, 400);
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Invalid survey response." }, 400);
  }

  const suppliedRequestKey = payload.submission_id;
  if (
    suppliedRequestKey !== undefined &&
    (typeof suppliedRequestKey !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        suppliedRequestKey,
      ))
  ) {
    return json({ ok: false, error: "Invalid submission identifier." }, 400);
  }
  const requestKey =
    typeof suppliedRequestKey === "string" ? suppliedRequestKey : crypto.randomUUID();

  try {
    const env = await getWorkerEnv();
    const rateLimitSecret = env.LEAD_RATE_LIMIT_SECRET;
    if (typeof rateLimitSecret !== "string" || rateLimitSecret.length < 32) {
      throw new Error(
        "Survey rate limiting is not configured. Set LEAD_RATE_LIMIT_SECRET to a secret of at least 32 characters.",
      );
    }

    const db = await getDb();
    const now = Math.floor(Date.now() / 1000);
    await db
      .delete(surveyRateLimits)
      .where(lt(surveyRateLimits.createdAt, now - 86_400));

    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    if (clientIp.length > 64 || /[\s,]/.test(clientIp)) {
      return json({ ok: false, error: "Invalid request address." }, 400);
    }
    const hour = Math.floor(now / 3600);
    const key = await getRateLimitKey(rateLimitSecret, clientIp, hour);
    const [limit] = await db
      .insert(surveyRateLimits)
      .values({ key })
      .onConflictDoUpdate({
        target: surveyRateLimits.key,
        set: { attempts: sql`${surveyRateLimits.attempts} + 1` },
      })
      .returning({ attempts: surveyRateLimits.attempts });

    if (!limit || limit.attempts > MAX_SUBMISSIONS_PER_HOUR) {
      return json(
        { ok: false, error: "Please try again later." },
        429,
        { "Retry-After": "3600" },
      );
    }

    if (
      payload.website !== undefined &&
      typeof payload.website !== "string"
    ) {
      return json({ ok: false, error: "Invalid survey response." }, 400);
    }
    if (typeof payload.website === "string" && payload.website.trim()) {
      return json({ ok: true }, 201);
    }

    const name = field(payload, "name", 100);
    const phone = field(payload, "phone", 18);
    const business = field(payload, "business", 120);
    const platform = field(payload, "platform", 80);
    const license = field(payload, "license", 40);
    const social = field(payload, "social", 250);
    const siteType = field(payload, "site_type", 100);
    const budget = field(payload, "budget", 50);
    const timeline = field(payload, "timeline", 50);
    const notes = field(payload, "notes", 1000);

    if (
      [name, phone, business, platform, license, social, siteType, budget, timeline, notes].some(
        (value) => value === null,
      )
    ) {
      return json({ ok: false, error: "Please check the survey field lengths." }, 400);
    }

    const cleanName = name ?? "";
    const cleanPhone = (phone ?? "").replace(/[\s()-]/g, "");
    const cleanBusiness = business ?? "";
    const cleanPlatform = platform ?? "";
    const cleanLicense = license ?? "";
    const cleanSocial = social ?? "";
    const cleanSiteType = siteType ?? "";
    const cleanBudget = budget ?? "";
    const cleanTimeline = timeline ?? "";
    const cleanNotes = notes ?? "";

    if (
      cleanName.length < 2 ||
      cleanBusiness.length < 2 ||
      !/^(?:\+?8801[3-9]\d{8}|01[3-9]\d{8})$/.test(cleanPhone) ||
      !isOption(cleanPlatform, platformOptions) ||
      !isOption(cleanLicense, licenseOptions, false) ||
      !isOption(cleanSiteType, siteTypeOptions) ||
      !isOption(cleanBudget, budgetOptions) ||
      !isOption(cleanTimeline, timelineOptions, false) ||
      payload.consent !== true
    ) {
      return json({ ok: false, error: "Please check the required survey fields." }, 400);
    }

    if (cleanSocial) {
      try {
        const url = new URL(cleanSocial);
        if (
          !["http:", "https:"].includes(url.protocol) ||
          !url.hostname ||
          url.username ||
          url.password
        ) {
          throw new Error("Invalid social URL.");
        }
      } catch {
        return json({ ok: false, error: "Please enter a valid page URL." }, 400);
      }
    }

    const values = {
      requestKey,
      name: cleanName,
      phone: cleanPhone,
      business: cleanBusiness,
      platform: cleanPlatform,
      license: cleanLicense,
      social: cleanSocial,
      siteType: cleanSiteType,
      budget: cleanBudget,
      timeline: cleanTimeline,
      notes: cleanNotes,
    };
    const leadSelection = {
      id: surveyLeads.id,
      sheetsSyncedAt: surveyLeads.sheetsSyncedAt,
      notificationSentAt: surveyLeads.notificationSentAt,
      name: surveyLeads.name,
      phone: surveyLeads.phone,
      business: surveyLeads.business,
      platform: surveyLeads.platform,
      license: surveyLeads.license,
      social: surveyLeads.social,
      siteType: surveyLeads.siteType,
      budget: surveyLeads.budget,
      timeline: surveyLeads.timeline,
      notes: surveyLeads.notes,
    };
    const [insertedLead] = await db
      .insert(surveyLeads)
      .values(values)
      .onConflictDoNothing({ target: surveyLeads.requestKey })
      .returning(leadSelection);
    const [lead] = insertedLead
      ? [insertedLead]
      : await db
          .select(leadSelection)
          .from(surveyLeads)
          .where(eq(surveyLeads.requestKey, requestKey))
          .limit(1);

    if (!lead) {
      throw new Error("Unable to resolve the saved survey submission.");
    }

    const webhookUrl = env.SHEETS_WEBHOOK_URL;
    const webhookToken = env.SHEETS_WEBHOOK_TOKEN;
    if (Boolean(webhookUrl) !== Boolean(webhookToken)) {
      throw new Error("Google Sheets webhook configuration is incomplete.");
    }

    let sheetsSyncFailed = false;
    if (webhookUrl && webhookToken && !lead.sheetsSyncedAt) {
      try {
        const sheetResponse = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "ir-creative-survey",
            token: webhookToken,
            submissionId: String(lead.id),
            lead: {
              name: lead.name,
              phone: lead.phone,
              business: lead.business,
              platform: lead.platform,
              license: lead.license,
              social: lead.social,
              site_type: lead.siteType,
              budget: lead.budget,
              timeline: lead.timeline,
              notes: lead.notes,
            },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const sheetResult: unknown = await sheetResponse.json();
        if (
          !sheetResponse.ok ||
          !sheetResult ||
          typeof sheetResult !== "object" ||
          !("ok" in sheetResult) ||
          sheetResult.ok !== true
        ) {
          throw new Error("Google Sheets did not confirm the submission.");
        }
        await db
          .update(surveyLeads)
          .set({ sheetsSyncedAt: new Date().toISOString(), sheetsSyncError: null })
          .where(eq(surveyLeads.id, lead.id));
      } catch (error) {
        await db
          .update(surveyLeads)
          .set({
            sheetsSyncError:
              error instanceof Error ? error.message.slice(0, 250) : "Unknown sync error.",
          })
          .where(eq(surveyLeads.id, lead.id));
        console.error("Survey lead was saved but could not sync to Google Sheets.", error);
        sheetsSyncFailed = true;
      }
    }

    let notificationFailed = false;
    if (!lead.notificationSentAt) {
      try {
        await env.LEAD_EMAIL.send(
          buildSurveyLeadNotification(
            {
              name: lead.name,
              phone: lead.phone,
              business: lead.business,
              platform: lead.platform,
              license: lead.license,
              social: lead.social,
              siteType: lead.siteType,
              budget: lead.budget,
              timeline: lead.timeline,
              notes: lead.notes,
            },
            `IR-SURVEY-${lead.id}`,
          ),
        );
      } catch (error) {
        await db
          .update(surveyLeads)
          .set({
            notificationError:
              error instanceof Error ? error.message.slice(0, 250) : "Unknown notification error.",
          })
          .where(eq(surveyLeads.id, lead.id));
        console.error("Survey lead was saved but its email notification failed.", {
          leadId: lead.id,
          error,
        });
        notificationFailed = true;
      }

      if (!notificationFailed) {
        try {
          await db
            .update(surveyLeads)
            .set({ notificationSentAt: new Date().toISOString(), notificationError: null })
            .where(eq(surveyLeads.id, lead.id));
        } catch (error) {
          console.error(
            "Survey email was sent, but its delivery status could not be recorded.",
            { leadId: lead.id, error },
          );
        }
      }
    }

    if (sheetsSyncFailed || notificationFailed) {
      return json(
        {
          ok: false,
          error: "Your response was saved, but a delivery notification failed. Please retry shortly.",
        },
        503,
      );
    }

    return json({ ok: true }, 201);
  } catch (error) {
    console.error("Unable to process website survey submission.", error);
    return json(
      { ok: false, error: "The survey could not be saved. Please try again later." },
      503,
    );
  }
}
