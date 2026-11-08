import type { Metadata, Viewport } from "next";

import "./globals.css";

import { AppHeader } from "@/components/app/AppHeader";
import { Providers } from "@/components/app/Providers";
import { SCRIPT_TEMA } from "@/components/app/tema";

export const metadata: Metadata = {
  title: { default: "Materiais", template: "%s · Materiais" },
  description: "Cadastro e saneamento de materiais pelo PDM.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#14181f" },
    { media: "(prefers-color-scheme: light)", color: "#eef1f5" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-2 focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-ink"
        >
          Pular para o conteúdo
        </a>
        <Providers>
          <AppHeader />
          <main id="conteudo" className="mx-auto w-full max-w-[1320px] px-4 pt-6 pb-24 md:px-6 md:pt-8">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
