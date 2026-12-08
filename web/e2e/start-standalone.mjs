// Starts the production build the way the Docker image does (`node .next/standalone/server.js`,
// D-01) for the Playwright suite (W-04, Q-06). `next start` is not supported with
// `output: "standalone"`, so the static assets are copied next to the standalone server first,
// as the image build does. Usage: node e2e/start-standalone.mjs <port>
import { cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone");
const server = join(standalone, "server.js");
if (!existsSync(server)) {
  console.error("no standalone build: run `pnpm build` first");
  process.exit(1);
}
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) cpSync(join(root, "public"), join(standalone, "public"), { recursive: true });

process.env.PORT = process.argv[2] ?? process.env.PORT ?? "3000";
process.env.HOSTNAME = "localhost"; // Git Bash and some shells set HOSTNAME to the machine name
await import(pathToFileURL(server).href);
