"use client";

import * as Tabs from "@radix-ui/react-tabs";

import { CadastroIndividual } from "@/features/cadastro/CadastroIndividual";

const GATILHO =
  "relative inline-flex h-9 items-center px-3 text-body font-semibold text-muted transition-colors duration-(--d-fast) hover:text-text data-[state=active]:text-text data-[disabled]:cursor-not-allowed data-[disabled]:text-faint data-[disabled]:hover:text-faint";

export function CadastroTabs() {
  return (
    <Tabs.Root defaultValue="individual" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line">
        <div className="pb-3">
          <h1 className="type-h1 text-text">Cadastro de material</h1>
          <p className="mt-1 max-w-[72ch] text-body text-muted">
            Monte a especificação pelo PDM e confira se o material já existe antes de criar um código.
          </p>
        </div>
        <Tabs.List aria-label="Modo de cadastro" className="flex gap-1">
          <Tabs.Trigger value="individual" className={GATILHO}>
            Individual
            <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 bg-accent opacity-0 transition-opacity duration-(--d-fast) [[data-state=active]>&]:opacity-100" />
          </Tabs.Trigger>
          <Tabs.Trigger value="lote" disabled className={GATILHO}>
            Lote
            <span className="ml-1.5 text-caption font-normal">em breve</span>
          </Tabs.Trigger>
        </Tabs.List>
      </div>
      <Tabs.Content value="individual" className="focus-visible:outline-none">
        <CadastroIndividual />
      </Tabs.Content>
    </Tabs.Root>
  );
}
