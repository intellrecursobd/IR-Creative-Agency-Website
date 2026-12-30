import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setWorkerEnv } from "./cloudflare-workers-mock.mjs";

function emptyD1(content = null) {
  return {
    prepare() {
      return {
        bind() {
          return this;
        },
        async all() {
          return { results: [] };
        },
        async raw() {
          return content ? [[JSON.stringify(content)]] : [];
        },
        async run() {
          return { success: true };
        },
      };
    },
  };
}

test("renders production site metadata", async () => {
  setWorkerEnv({ DB: emptyD1() });
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  const response = await worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
      DB: emptyD1(),
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  const html = await response.text();
  assert.match(html, /<title>IntellRecurso Creative — Ideas with attitude\.<\/title>/i);
  assert.match(html, /id="services"/);
  assert.match(html, /id="contact"/);
  assert.match(html, /href="\/survey\/"/);
  assert.match(html, /Create your website/);
  assert.match(html, /gtm-bootstrap\.js/);
  assert.match(html, /GTM-N8X6PVTK/);
  assert.match(html, /href="\/survey\/privacy\.html"/);
  assert.match(html, /STUDIO CONCEPT/);
  assert.doesNotMatch(html, /Choose your|Enter the registry|Access menu|eclipse-ticket-bg/);
  assert.doesNotMatch(html, /name=["']codex-preview["']/i);
});

test("public survey pages load GTM and emit a GA4 lead event", async () => {
  const [surveyHtml, privacyHtml, thanksHtml, surveyScript, gtmBootstrap] =
    await Promise.all([
      readFile(new URL("../public/survey/index.html", import.meta.url), "utf8"),
      readFile(new URL("../public/survey/privacy.html", import.meta.url), "utf8"),
      readFile(new URL("../public/survey/thanks.html", import.meta.url), "utf8"),
      readFile(new URL("../public/survey/script.js", import.meta.url), "utf8"),
      readFile(new URL("../public/gtm-bootstrap.js", import.meta.url), "utf8"),
    ]);

  for (const html of [surveyHtml, privacyHtml, thanksHtml]) {
    assert.match(html, /gtm-bootstrap\.js/);
    assert.match(html, /GTM-N8X6PVTK/);
  }
  assert.match(surveyHtml, /YOUR BUSINESS DESERVES MORE/);
  assert.match(surveyHtml, /class="brand" href="\/"/);
  assert.match(surveyHtml, /FREE WEBSITE NEEDS SURVEY/);
  assert.match(surveyHtml, /name="business_type"/);
  assert.match(surveyHtml, /name="domain_status"/);
  assert.match(surveyHtml, /name="budget"/);
  assert.match(surveyHtml, /name="notes"/);
  assert.doesNotMatch(surveyHtml, /name="(?:business_type_other|domain_name)"/);
  assert.doesNotMatch(surveyHtml, /আপনার ব্যবসার ধরন লিখুন|আপনার ডোমেইন নাম/);
  assert.match(surveyHtml, /রেস্টুরেন্ট \/ ক্যাফে/);
  assert.doesNotMatch(surveyHtml, /WHY A WEBSITE\?|BUILT FOR SMALL BUSINESSES/);
  assert.doesNotMatch(surveyHtml, /name="(?:license|timeline)"/);
  assert.match(surveyScript, /gtag\('event', 'generate_lead'\)/);
  assert.match(gtmBootstrap, /GTM-N8X6PVTK/);
});

test("renders content saved by the admin editor", async () => {
  setWorkerEnv({
    DB: emptyD1({
      heroLines: ["Updated from the admin panel"],
      heroImageUrl: "",
      studioLead: "Managed studio copy",
      studioParagraphs: ["Managed paragraph."],
      services: [{ title: "Managed service", short: "Short", description: "Description", deliverables: [] }],
      concepts: [],
    }),
  });
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const response = await worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /Updated from the admin panel/);
  assert.match(html, /Managed service/);
});

test("redirects www requests to the canonical domain", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const response = await worker.fetch(
    new Request("https://www.intellrecursocreative.com/work?source=www"),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );

  assert.equal(response.status, 308);
  assert.equal(
    response.headers.get("location"),
    "https://intellrecursocreative.com/work?source=www",
  );
});

test("rejects invalid or cross-origin enquiries before storing data", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const env = { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const valid = { requestId: "12345678-1234-4234-8234-123456789012", name: "Test brand", email: "qa@example.com", brief: "We would like a fresh visual identity for our brand.", services: ["Brand strategy & identity"], consent: true };
  const cases = [
    { body: JSON.stringify({ ...valid, email: "invalid" }), status: 400 },
    { body: JSON.stringify({ ...valid, services: [] }), status: 400 },
    { body: JSON.stringify({ ...valid, consent: false }), status: 400 },
    { body: JSON.stringify({ ...valid, deadline: "2026-02-31" }), status: 400 },
    { body: "not json", status: 400 },
    { body: "x".repeat(12001), status: 413 },
    { body: JSON.stringify(valid), status: 403, origin: "https://unrelated.example" },
  ];
  for (const item of cases) {
    const response = await worker.fetch(new Request("http://localhost/api/enquiries", { method: "POST", headers: { "Content-Type": "application/json", ...(item.origin ? { Origin: item.origin } : {}) }, body: item.body }), env, ctx);
    assert.equal(response.status, item.status);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("protects the agency inbox from anonymous visitors", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const response = await worker.fetch(new Request("http://localhost/inbox"), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
  assert.ok([302, 303, 307, 308].includes(response.status));
  assert.match(response.headers.get("location") ?? "", /\/signin-with-chatgpt\?return_to=%2Finbox/);
});

test("blocks standalone private routes even when hosted-auth headers are spoofed", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const env = {
    ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    STANDALONE_DEPLOYMENT: "true",
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  for (const path of ["/inbox", "/admin/events"]) {
    const response = await worker.fetch(
      new Request(`http://localhost${path}`, {
        headers: { "oai-authenticated-user-email": "pinkrahman@gmail.com" },
      }),
      env,
      ctx,
    );
    assert.equal(response.status, 404);
  }

  const editor = await worker.fetch(
    new Request("http://localhost/admin", {
      headers: { "oai-authenticated-user-email": "pinkrahman@gmail.com" },
    }),
    env,
    ctx,
  );
  assert.ok([302, 303, 307, 308].includes(editor.status));
  assert.match(editor.headers.get("location") ?? "", /\/admin\/login/);
});

test("requires an admin session for content edits and media uploads", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const content = await worker.fetch(
    new Request("http://localhost/api/admin/content"),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    ctx,
  );
  const upload = await worker.fetch(
    new Request("http://localhost/api/admin/media", {
      method: "POST",
      headers: {
        Origin: "http://localhost",
        "Content-Type": "video/mp4",
        "Content-Length": "4",
      },
      body: "test",
    }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    ctx,
  );

  assert.equal(content.status, 401);
  assert.equal(upload.status, 401);
});

test("admin login issues a session that can upload a video to Supabase Storage", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const stored = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const bytes = await new Response(init.body).arrayBuffer();
    stored.push({ url, bytes, headers: new Headers(init.headers), method: init.method });
    return new Response(JSON.stringify({ Key: url.pathname }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    setWorkerEnv({
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "test-password-with-14-chars",
      ADMIN_EMAIL_2: "editor@example.com",
      ADMIN_PASSWORD_2: "second-test-password-with-14-chars",
      ADMIN_SESSION_SECRET: "test-session-secret-with-at-least-32-characters",
      DB: emptyD1(),
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
    });
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    const login = await worker.fetch(
      new Request("http://localhost/api/admin/login", {
        method: "POST",
        headers: { Origin: "http://localhost", "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@example.com", password: "test-password-with-14-chars" }),
      }),
      { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
      ctx,
    );
    assert.equal(login.status, 200);

    const secondLogin = await worker.fetch(
      new Request("http://localhost/api/admin/login", {
        method: "POST",
        headers: { Origin: "http://localhost", "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "editor@example.com",
          password: "second-test-password-with-14-chars",
        }),
      }),
      { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
      ctx,
    );
    const cookie = secondLogin.headers.get("set-cookie")?.split(";")[0];
    assert.equal(secondLogin.status, 200);
    assert.ok(cookie);

    const upload = await worker.fetch(
      new Request("http://localhost/api/admin/media", {
        method: "POST",
        headers: {
          Origin: "http://localhost",
          Cookie: cookie,
          "Content-Type": "video/mp4",
          "Content-Length": "4",
        },
        body: "data",
      }),
      { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
      ctx,
    );
    const result = await upload.json();

    assert.equal(upload.status, 200);
    assert.equal(result.kind, "video");
    assert.match(result.url, /^\/media\/uploads\/[a-f0-9-]+\.mp4$/);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].method, "POST");
    assert.match(stored[0].url.pathname, /^\/storage\/v1\/object\/ir-creative-agency-media\/uploads\/[a-f0-9-]+\.mp4$/);
    assert.equal(stored[0].headers.get("authorization"), "Bearer test-service-role-key");
    assert.equal(stored[0].bytes.byteLength, 4);

    const oversizedUpload = await worker.fetch(
      new Request("http://localhost/api/admin/media", {
        method: "POST",
        headers: {
          Origin: "http://localhost",
          Cookie: cookie,
          "Content-Type": "video/mp4",
          "Content-Length": String(50 * 1024 * 1024 + 1),
        },
        body: "data",
      }),
      { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
      ctx,
    );
    assert.equal(oversizedUpload.status, 413);
    assert.equal(stored.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("serves private Supabase media with byte-range support", async () => {
  const { default: worker } = await import(new URL("../dist/server/index.js", import.meta.url));
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const headers = new Headers(init.headers);
    requests.push({ url, headers });
    if (headers.has("range")) {
      return new Response("vide", {
        status: 206,
        headers: {
          "Content-Length": "4",
          "Content-Range": "bytes 2-5/10",
        },
      });
    }
    return new Response("image", { status: 200, headers: { "Content-Length": "5" } });
  };
  try {
    const env = {
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
    };
    const ctx = { waitUntil() {}, passThroughOnException() {} };
    const response = await worker.fetch(
      new Request("https://intellrecursocreative.com/media/uploads/123e4567-e89b-12d3-a456-426614174000.jpg"),
      env,
      ctx,
    );

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");

    const ranged = await worker.fetch(
      new Request("https://intellrecursocreative.com/media/uploads/123e4567-e89b-12d3-a456-426614174000.mp4", {
        headers: { Range: "bytes=2-5" },
      }),
      env,
      ctx,
    );
    assert.equal(ranged.status, 206);
    assert.equal(ranged.headers.get("content-range"), "bytes 2-5/10");
    assert.equal(requests[1].headers.get("authorization"), "Bearer test-service-role-key");

    const invalidRange = await worker.fetch(
      new Request("https://intellrecursocreative.com/media/uploads/123e4567-e89b-12d3-a456-426614174000.mp4", {
        headers: { Range: "bytes=not-a-range" },
      }),
      env,
      ctx,
    );
    assert.equal(invalidRange.status, 416);
    assert.equal(requests.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
