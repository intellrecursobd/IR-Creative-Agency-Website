import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setWorkerEnv } from "./cloudflare-workers-mock.mjs";

function memoryD1() {
  const statements = [];
  const leads = [];
  const attempts = new Map();
  let nextLeadId = 1;
  function insertLead(params) {
    const [
      request_key,
      name,
      phone,
      business,
      platform,
      license,
      social,
      site_type,
      budget,
      timeline,
      notes,
    ] = params;
    if (leads.some((lead) => lead.request_key === request_key)) return null;
    const lead = {
      id: nextLeadId++,
      request_key,
      name,
      phone,
      business,
      platform,
      license,
      social,
      site_type,
      budget,
      timeline,
      notes,
      sheets_synced_at: null,
      sheets_sync_error: null,
      notification_sent_at: null,
      notification_error: null,
    };
    leads.push(lead);
    return lead;
  }
  function returnedLead(lead) {
    return [
      lead.id,
      lead.sheets_synced_at,
      lead.notification_sent_at,
      lead.name,
      lead.phone,
      lead.business,
      lead.platform,
      lead.license,
      lead.social,
      lead.site_type,
      lead.budget,
      lead.timeline,
      lead.notes,
    ];
  }
  return {
    leads,
    prepare(query) {
      let params = [];
      const statement = {
        bind(...values) {
          params = values;
          return this;
        },
        async all() {
          if (/INSERT INTO ["`]?survey_leads["`]?/i.test(query) && /RETURNING/i.test(query)) {
            const lead = insertLead(params);
            return {
              results: lead
                ? [{
                    id: lead.id,
                    sheets_synced_at: null,
                    notification_sent_at: null,
                    name: lead.name,
                    phone: lead.phone,
                    business: lead.business,
                    platform: lead.platform,
                    license: lead.license,
                    social: lead.social,
                    site_type: lead.site_type,
                    budget: lead.budget,
                    timeline: lead.timeline,
                    notes: lead.notes,
                  }]
                : [],
            };
          }
          if (/SELECT/i.test(query) && /survey_leads/i.test(query)) {
            const lead = leads.find((item) => item.request_key === params[0]);
            return {
              results: lead
                ? [{
                    id: lead.id,
                    sheets_synced_at: lead.sheets_synced_at,
                    notification_sent_at: lead.notification_sent_at,
                    name: lead.name,
                    phone: lead.phone,
                    business: lead.business,
                    platform: lead.platform,
                    license: lead.license,
                    social: lead.social,
                    site_type: lead.site_type,
                    budget: lead.budget,
                    timeline: lead.timeline,
                    notes: lead.notes,
                  }]
                : [],
            };
          }
          return { results: [] };
        },
        async run() {
          statements.push({ query, params });
          if (/UPDATE ["`]?survey_leads["`]?/i.test(query)) {
            const lead = leads.find((item) => item.id === params[params.length - 1]);
            if (lead) {
              if (/sheets_synced_at/i.test(query)) {
                lead.sheets_synced_at = params[0];
                lead.sheets_sync_error = params[1];
              } else if (/notification_sent_at/i.test(query)) {
                lead.notification_sent_at = params[0];
                lead.notification_error = params[1];
              } else if (/notification_error/i.test(query)) {
                lead.notification_error = params[0];
              } else {
                lead.sheets_sync_error = params[0];
              }
            }
          }
          return { success: true };
        },
        async raw() {
          if (/survey_rate_limits/i.test(query) && /RETURNING/i.test(query)) {
            const key = params[0];
            const count = (attempts.get(key) ?? 0) + 1;
            attempts.set(key, count);
            return [[count]];
          }
          if (/INSERT INTO ["`]?survey_leads["`]?/i.test(query) && /RETURNING/i.test(query)) {
            const lead = insertLead(params);
            return lead ? [returnedLead(lead)] : [];
          }
          if (/SELECT/i.test(query) && /survey_leads/i.test(query)) {
            const lead = leads.find((item) => item.request_key === params[0]);
            return lead ? [returnedLead(lead)] : [];
          }
          return [];
        },
      };
      return statement;
    },
  };
}

const ctx = { waitUntil() {}, passThroughOnException() {} };
const assets = {
  async fetch(request) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/survey/")) {
      return new Response("Not found", { status: 404 });
    }
    const file = url.pathname.slice("/survey/".length);
    if (!["index.html", "privacy.html", "script.js", "styles.css", "thanks.html"].includes(file)) {
      return new Response("Not found", { status: 404 });
    }
    const body = await readFile(new URL(`../dist/client/survey/${file}`, import.meta.url));
    const type = file.endsWith(".css")
      ? "text/css"
      : file.endsWith(".js")
        ? "text/javascript"
        : "text/html";
    return new Response(body, { headers: { "Content-Type": type } });
  },
};
const validLead = {
  name: "নাবিলা রহমান",
  submission_id: "00000000-0000-4000-8000-000000000001",
  phone: "01712345678",
  business: "অনলাইন পোশাকের দোকান",
  platform: "Facebook ও Instagram",
  license: "এখনো নেই",
  social: "https://instagram.com/example",
  site_type: "পণ্যের ক্যাটালগ ওয়েবসাইট",
  budget: "৳৫,০০০–৳১০,০০০",
  timeline: "১ মাসের মধ্যে",
  notes: "ক্যাটালগ ও যোগাযোগের তথ্য দরকার।",
  consent: true,
  website: "",
};

async function loadWorker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("leads-test", `${process.pid}-${Date.now()}-${Math.random()}`);
  return (await import(workerUrl.href)).default;
}

function postLead(payload, headers = {}) {
  return new Request("http://localhost/api/leads", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      "CF-Connecting-IP": "192.0.2.10",
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

test("survey route redirects to the static landing page", async () => {
  const worker = await loadWorker();
  const response = await worker.fetch(new Request("http://localhost/survey"), { ASSETS: assets }, ctx);

  assert.ok([302, 307].includes(response.status));
  assert.equal(response.headers.get("location"), "http://localhost/survey/index.html");
  const page = await worker.fetch(
    new Request("http://localhost/survey/index.html"),
    { ASSETS: assets },
    ctx,
  );
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="leadForm"/);
  assert.match(page.headers.get("content-type") ?? "", /text\/html/i);
});

test("lead endpoint rejects cross-origin, wrong content type, and oversized requests", async () => {
  const worker = await loadWorker();
  const env = { ASSETS: assets };
  const crossOrigin = await worker.fetch(
    postLead(validLead, { Origin: "https://attacker.example" }),
    env,
    ctx,
  );
  const wrongContentType = await worker.fetch(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "text/plain", Origin: "http://localhost" },
      body: "{}",
    }),
    env,
    ctx,
  );
  const oversized = await worker.fetch(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost" },
      body: `"${"x".repeat(16_384)}"`,
    }),
    env,
    ctx,
  );

  assert.equal(crossOrigin.status, 403);
  assert.equal(wrongContentType.status, 415);
  assert.equal(oversized.status, 413);
});

test("valid survey lead is saved and successful submissions are rate limited", async () => {
  const worker = await loadWorker();
  const db = memoryD1();
  const secret = "test-rate-limit-secret-with-at-least-32-characters";
  const emailNotifications = [];
  const emailBinding = { async send(message) { emailNotifications.push(message); } };
  setWorkerEnv({ DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding });
  const env = { ASSETS: assets, DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding };

  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const submissionId = `00000000-0000-4000-8000-${String(attempt).padStart(12, "0")}`;
    const response = await worker.fetch(
      postLead({ ...validLead, submission_id: submissionId }),
      env,
      ctx,
    );
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true });
  }

  const blocked = await worker.fetch(postLead(validLead), env, ctx);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "3600");
  assert.equal(db.leads.length, 20);
  assert.equal(db.leads[0].name, "নাবিলা রহমান");
  assert.equal(db.leads[0].phone, "01712345678");
  assert.equal(emailNotifications.length, 20);
});

test("Google Sheets sync retries idempotently after a webhook failure", async () => {
  const worker = await loadWorker();
  const db = memoryD1();
  const secret = "test-rate-limit-secret-with-at-least-32-characters";
  const emailNotifications = [];
  const emailBinding = { async send(message) { emailNotifications.push(message); } };
  setWorkerEnv({
    DB: db,
    LEAD_RATE_LIMIT_SECRET: secret,
    SHEETS_WEBHOOK_URL: "https://script.google.com/macros/s/test/exec",
    SHEETS_WEBHOOK_TOKEN: "test-webhook-token",
    LEAD_EMAIL: emailBinding,
  });
  const env = {
    ASSETS: assets,
    DB: db,
    LEAD_RATE_LIMIT_SECRET: secret,
    SHEETS_WEBHOOK_URL: "https://script.google.com/macros/s/test/exec",
    SHEETS_WEBHOOK_TOKEN: "test-webhook-token",
    LEAD_EMAIL: emailBinding,
  };
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  const syncedNames = [];
  globalThis.fetch = async (_url, init) => {
    attempts += 1;
    const payload = JSON.parse(init.body);
    assert.equal(payload.source, "ir-creative-survey");
    assert.equal(payload.token, "test-webhook-token");
    syncedNames.push(payload.lead.name);
    return Response.json({ ok: attempts > 1 }, { status: attempts > 1 ? 200 : 503 });
  };
  try {
    const first = await worker.fetch(postLead(validLead), env, ctx);
    assert.equal(first.status, 503);
    assert.equal(db.leads.length, 1);
    assert.ok(db.leads[0].sheets_sync_error);

    const retry = await worker.fetch(
      postLead({ ...validLead, name: "Changed after the first attempt" }),
      env,
      ctx,
    );
    assert.equal(retry.status, 201);
    assert.equal(db.leads.length, 1);
    assert.ok(db.leads[0].sheets_synced_at);
    assert.ok(db.leads[0].notification_sent_at);
    assert.equal(attempts, 2);
    assert.deepEqual(syncedNames, [validLead.name, validLead.name]);
    assert.equal(emailNotifications.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("email notification failure can be retried without duplicating the lead", async () => {
  const worker = await loadWorker();
  const db = memoryD1();
  const secret = "test-rate-limit-secret-with-at-least-32-characters";
  let attempts = 0;
  const emailBinding = {
    async send(message) {
      attempts += 1;
      assert.equal(message.to, "intellrecurso.bd@gmail.com");
      assert.match(message.subject, /^New website survey lead IR-SURVEY-/);
      assert.match(message.text, /01712345678/);
      if (attempts === 1) throw new Error("Temporary email service failure.");
    },
  };
  setWorkerEnv({ DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding });
  const env = { ASSETS: assets, DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding };
  try {
    const first = await worker.fetch(postLead(validLead), env, ctx);
    assert.equal(first.status, 503);
    assert.equal(db.leads.length, 1);
    assert.ok(db.leads[0].notification_error);

    const retry = await worker.fetch(postLead(validLead), env, ctx);
    assert.equal(retry.status, 201);
    assert.equal(db.leads.length, 1);
    assert.ok(db.leads[0].notification_sent_at);
    assert.equal(attempts, 2);
  } finally {
    setWorkerEnv({});
  }
});

test("honeypot submissions are acknowledged without storing lead data", async () => {
  const worker = await loadWorker();
  const db = memoryD1();
  const secret = "test-rate-limit-secret-with-at-least-32-characters";
  const emailBinding = { async send() {} };
  setWorkerEnv({ DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding });
  const env = { ASSETS: assets, DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding };
  const response = await worker.fetch(
    postLead({ ...validLead, website: "spam" }),
    env,
    ctx,
  );

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(db.leads.length, 0);
});

test("invalid survey fields are rejected without storing lead data", async () => {
  const worker = await loadWorker();
  const db = memoryD1();
  const secret = "test-rate-limit-secret-with-at-least-32-characters";
  const emailBinding = { async send() {} };
  setWorkerEnv({ DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding });
  const env = { ASSETS: assets, DB: db, LEAD_RATE_LIMIT_SECRET: secret, LEAD_EMAIL: emailBinding };
  const response = await worker.fetch(
    postLead({ ...validLead, phone: "not-a-phone" }),
    env,
    ctx,
  );

  assert.equal(response.status, 400);
  assert.equal(db.leads.length, 0);
});
