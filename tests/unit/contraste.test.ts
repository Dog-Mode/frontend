import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** WCAG 2.x contrast of the design tokens (docs/design.md, section 2). */
const css = readFileSync(join(__dirname, "../../src/app/tokens.css"), "utf8");

function tema(seletor: string): Record<string, string> {
  const bloco = css.slice(css.indexOf(seletor));
  const corpo = bloco.slice(bloco.indexOf("{") + 1, bloco.indexOf("}"));
  return Object.fromEntries([...corpo.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

const TEXTOS = ["text", "text-muted", "text-faint", "accent", "accent-strong", "ok", "warn", "danger"];
const FUNDOS = ["bg", "surface", "surface-raised", "surface-sunken"];

describe.each([
  ["escuro", tema(':root[data-theme="dark"]')],
  ["claro", tema(':root[data-theme="light"]')],
])("tema %s", (_nome, t) => {
  it.each(TEXTOS.flatMap((x) => FUNDOS.map((f) => [x, f] as const)))("%s sobre %s ≥ 4,5:1", (x, f) => {
    expect(contraste(t[x]!, t[f]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("texto sobre o azul de destaque ≥ 4,5:1", () => {
    expect(contraste(t["accent-ink"]!, t.accent!)).toBeGreaterThanOrEqual(4.5);
  });

  it("contorno de campo ≥ 3:1 (componente de interface)", () => {
    expect(contraste(t["line-strong"]!, t.surface!)).toBeGreaterThanOrEqual(3);
  });
});
