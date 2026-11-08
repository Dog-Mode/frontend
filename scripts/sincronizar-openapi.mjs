// Copies the cadastro-service OpenAPI (sibling submodule in DogMode) and regenerates the TS types.
// Usage: npm run api:tipos [-- <path to openapi.json>]
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const origem = resolve(process.argv[2] ?? resolve(raiz, "../cadastro-service/openapi.json"));
const destino = resolve(raiz, "openapi/cadastro-service.openapi.json");

if (!existsSync(origem)) {
  console.error(`OpenAPI not found at ${origem}. Pass the path: npm run api:tipos -- <openapi.json>`);
  process.exit(1);
}
copyFileSync(origem, destino);
try {
  const commit = execFileSync("git", ["log", "-1", "--format=%H", "--", "openapi.json"], { cwd: dirname(origem) }).toString().trim();
  if (commit) writeFileSync(resolve(raiz, "openapi/cadastro-service.commit"), `${commit}\n`);
} catch (e) {
  console.warn("Source commit not recorded:", e instanceof Error ? e.message : e);
}
execFileSync("npx", ["openapi-typescript", destino, "-o", resolve(raiz, "src/lib/api/gerado/cadastro-service.d.ts")], {
  cwd: raiz,
  stdio: "inherit",
  shell: process.platform === "win32",
});
