"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ThemeToggle } from "@/components/app/ThemeToggle";
import { AuthControl } from "@/components/app/AuthControl";
import { usePortas } from "@/lib/api/portas";

const NAV = [
  { href: "/cadastro", rotulo: "Cadastro" },
  { href: "/saneamento", rotulo: "Saneamento" },
];

/** The mark: a scribed line over layout blue, the gesture of the whole interface. */
function Marca() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <rect x="1" y="1" width="22" height="22" rx="3" fill="var(--accent)" />
      <path d="M5 16.5h14M5 12h9M5 7.5h5" stroke="var(--accent-ink)" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

export function AppHeader() {
  const caminho = usePathname();
  const portas = usePortas();
  return (
    // data-modo is not shown: it tells e2e tests the data adapter is ready, without a visible badge.
    <header data-modo={portas?.modo} className="sticky top-0 z-30 h-(--header-h) border-b border-line bg-bg/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1320px] items-center gap-2 px-4 sm:gap-4 md:gap-6 md:px-6">
        <Link href="/cadastro" className="flex items-center gap-2.5 rounded-1" aria-label="Materiais: início">
          <Marca />
          <span className="type-h3 hidden text-text sm:inline">Materiais</span>
        </Link>
        <nav aria-label="Principal" className="flex h-full items-stretch gap-1">
          {NAV.map((item) => {
            const ativo = caminho?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={ativo ? "page" : undefined}
                className={`relative flex items-center px-1.5 text-body font-semibold transition-colors duration-(--d-fast) sm:px-2.5 ${
                  ativo ? "text-text" : "text-muted hover:text-text"
                }`}
              >
                {item.rotulo}
                {ativo ? <span aria-hidden className="absolute inset-x-2.5 bottom-0 h-0.5 bg-accent" /> : null}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {(portas?.modo === "api" || caminho?.startsWith("/saneamento")) && !portas?.testePdmLocal && <AuthControl />}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
