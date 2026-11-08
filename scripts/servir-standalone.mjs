// Serves the standalone build exactly as the container does (node server.js), after copying the
// static assets next to it, which `next build` leaves out of .next/standalone.
// Usage: npm run build && npm run start:standalone   (PORT from the environment, default 3000)
import { cpSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = resolve(raiz, ".next/standalone");
if (!existsSync(resolve(standalone, "server.js"))) {
  console.error("No standalone build found. Run `npm run build` first.");
  process.exit(1);
}
cpSync(resolve(raiz, ".next/static"), resolve(standalone, ".next/static"), { recursive: true });
if (existsSync(resolve(raiz, "public"))) cpSync(resolve(raiz, "public"), resolve(standalone, "public"), { recursive: true });
process.chdir(standalone);
await import(pathToFileURL(resolve(standalone, "server.js")).href);
