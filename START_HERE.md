# IntellRecurso Creative — developer handoff

This ZIP contains the latest published source for IntellRecurso Creative, including the OVC, TVC, AVC & brand films, and influencer marketing additions.

## Main files

- `app/components/AgencySite.tsx` — page sections, work filters, service details and enquiry form.
- `app/lib/agency.ts` — service names, descriptions, deliverables and work cards.
- `app/globals.css` — styling and responsive layouts.
- `app/layout.tsx` — site title and search/social metadata.
- `app/api/enquiries/route.ts` — project enquiry endpoint.
- `app/inbox/page.tsx` — protected enquiry inbox.
- `public/` — images, fonts and media.
- `db/` and `drizzle/` — database schema and migrations.

## Setup

This is a React/Vinext project running on a Cloudflare Worker. It is not a static HTML export. The included scripts target Linux; Windows users can use WSL.

Requirements: Node.js >=22.13.0, npm, Git, curl, flock and GNU timeout.

```sh
npm run install:ci
npm run dev
```

Production build:

```sh
npm run build
```

The existing enquiry backend uses a Cloudflare D1 binding named `DB`. An independent deployment needs its own database and the included migrations. The inbox uses Sites-managed ChatGPT sign-in headers; a different hosting platform needs an equivalent authentication integration before exposing that inbox.
Enquiry notifications use the restricted Cloudflare Email Service binding `LEAD_EMAIL`. Before notifications can send, onboard `intellrecursocreative.com` for Email Sending and verify `intellrecurso.bd@gmail.com` as a destination address.

## Standalone Cloudflare deployment

The standalone Worker is configured for the `ir-creative-agency` D1 database and Cloudflare Images. Admin media is stored in a private Supabase Storage bucket. `/inbox` and `/admin/events` remain blocked because they rely on sign-in headers from the original Sites host. `/admin` is the content editor and uses its own password-based session.

From a Bash shell with Wrangler authenticated:

```sh
CLOUDFLARE_STANDALONE_DEPLOYMENT=true npx vinext build
npx wrangler d1 migrations apply ir-creative-agency --config dist/server/wrangler.json --remote
npx wrangler deploy --config dist/server/wrangler.json
```

The migrations create the enquiry and registration tables in D1. Cloudflare Images transformations may incur usage charges if requested.

## Admin content editor

The password-protected editor is at `/admin`. It can update homepage introduction text and hero image, services, portfolio projects, and project images/videos. Content and login throttling are saved in D1; uploaded media is stored in a private Supabase Storage bucket named `ir-creative-agency-media`. The current Supabase Free project allows files up to 50 MB; larger uploads require a higher project limit and a matching editor limit.

Create the private Supabase bucket, then set the Supabase project URL and service-role key as Worker secrets. Never expose the service-role key to the browser or place it in source code. The primary email defaults to `pinkrahman@gmail.com`; the second admin email defaults to `intellrecurso.bd@gmail.com`. Set `ADMIN_EMAIL` or `ADMIN_EMAIL_2` Worker variables if either should change. Set a separate unique password of at least 14 characters for each account; never place passwords in source code. Generate a session secret locally and enter each value when Wrangler prompts:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
npx wrangler secret put SUPABASE_URL --config dist/server/wrangler.json
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config dist/server/wrangler.json
npx wrangler secret put ADMIN_PASSWORD --config dist/server/wrangler.json
npx wrangler secret put ADMIN_PASSWORD_2 --config dist/server/wrangler.json
npx wrangler secret put ADMIN_SESSION_SECRET --config dist/server/wrangler.json
```

Apply migrations so the editor tables exist:

```sh
npx wrangler d1 migrations apply ir-creative-agency --config dist/server/wrangler.json --remote
```

The editor uses the existing Cloudflare D1 database binding. Keep the Supabase bucket private; media is served through the Worker with fixed media content types.

## Live deployment and custom domain

Public site: https://intellrecursocreative.com

`www.intellrecursocreative.com` permanently redirects to the apex domain, preserving the path and query string. Both hostnames are attached to the standalone Worker with Cloudflare routes; the existing proxied DNS records were left in place. The standalone Worker returns 404 for `/inbox` and `/admin/events`; `/admin` remains available for its separate password-protected content editor.

## Export information

Source commit: d0e055f654595c9d5e0da7e0b037ebc7f1fd312f
Export date: 26 November 2026

The archive contains tracked source and assets. It excludes Git credentials, dependency installations, runtime secrets and live database records. Do not treat this archive as a backup of submitted enquiries.
