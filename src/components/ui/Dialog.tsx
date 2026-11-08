"use client";

import * as RadixDialog from "@radix-ui/react-dialog";
import { XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export interface DialogProps {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: string;
  descricao?: string;
  children: ReactNode;
  /** "lateral" slides in from the right (batch item panel); "centro" is a modal card. */
  lado?: "centro" | "lateral";
}

/** Radix for focus trap, Escape and aria; every visual decision comes from the tokens. */
export function Dialog({ aberto, aoMudar, titulo, descricao, children, lado = "centro" }: DialogProps) {
  const posicao =
    lado === "lateral"
      ? "inset-y-0 right-0 h-dvh w-full max-w-[560px] border-l data-[state=open]:animate-[painel-entra_var(--d-slow)_var(--motion-standard)]"
      : "top-1/2 left-1/2 w-[calc(100%-2rem)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-3 border data-[state=open]:animate-[dialogo-entra_var(--d-slow)_var(--motion-standard)]";
  return (
    <RadixDialog.Root open={aberto} onOpenChange={aoMudar}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=open]:animate-[aparece_var(--d-base)_var(--motion-standard)]" />
        <RadixDialog.Content
          className={`fixed z-50 flex flex-col overflow-hidden border-line bg-surface shadow-float focus:outline-none ${posicao}`}
          aria-describedby={descricao ? undefined : undefined}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <RadixDialog.Title className="type-h2 text-text">{titulo}</RadixDialog.Title>
              {descricao ? (
                <RadixDialog.Description className="mt-1 text-body text-muted">{descricao}</RadixDialog.Description>
              ) : (
                <RadixDialog.Description className="sr-only">{titulo}</RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close
              aria-label="Fechar"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-1 text-muted hover:bg-raised hover:text-text"
            >
              <XIcon size={18} aria-hidden />
            </RadixDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
