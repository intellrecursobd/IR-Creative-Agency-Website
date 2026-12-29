import vinext from "vinext";
import { defineConfig } from "vite";
import hostingConfig from "./.openai/hosting.json";
import { sites } from "./build/sites-vite-plugin";

const CLOUDFLARE_D1_DATABASE_ID = "e1d38844-56fb-4550-89cf-c68c04b2c99c";

const { d1 } = hostingConfig;
const isStandaloneDeployment =
  process.env.CLOUDFLARE_STANDALONE_DEPLOYMENT === "true";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  routes: [
    "intellrecursocreative.com/*",
    "www.intellrecursocreative.com/*",
  ],
  send_email: [
    {
      name: "LEAD_EMAIL",
      destination_address: "intellrecurso.bd@gmail.com",
      allowed_sender_addresses: ["notifications@intellrecursocreative.com"],
    },
  ],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "ir-creative-agency",
          database_id: CLOUDFLARE_D1_DATABASE_ID,
          migrations_dir: "../../drizzle",
        },
      ]
    : [],
  images: { binding: "IMAGES" },
  vars: isStandaloneDeployment ? { STANDALONE_DEPLOYMENT: "true" } : {},
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: {
      host: "0.0.0.0",
      allowedHosts: ["terminal.local"],
      ...(isCodexSeatbeltSandbox
        ? { watch: { useFsEvents: false, usePolling: true } }
        : {}),
    },
    plugins: [
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: localBindingConfig,
      }),
    ],
  };
});
