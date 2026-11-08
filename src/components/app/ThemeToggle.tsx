"use client";

import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";

import { gravarTema, type Tema } from "@/components/app/tema";

const ouvintes = new Set<() => void>();

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

// The inline head script already applied the stored theme to <html>; read it from there.
const lerAtual = (): Tema => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function ThemeToggle() {
  const tema = useSyncExternalStore(assinar, lerAtual, () => "dark" as Tema);
  const proximo: Tema = tema === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        gravarTema(proximo);
        ouvintes.forEach((f) => f());
      }}
      aria-label={proximo === "light" ? "Usar tema claro" : "Usar tema escuro"}
      className="inline-flex size-9 items-center justify-center rounded-2 border border-line text-muted transition-[color,border-color,transform] duration-(--d-fast) ease-standard hover:border-line-strong hover:text-text active:translate-y-px"
    >
      {tema === "dark" ? <SunIcon size={18} aria-hidden /> : <MoonIcon size={18} aria-hidden />}
    </button>
  );
}
