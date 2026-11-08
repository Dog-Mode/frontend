"use client";

import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import type { ArquivoEnviado } from "@/lib/api/tipos";

export type EstadoEnvio =
  | { fase: "vazio" }
  | { fase: "enviando"; nome: string }
  | { fase: "enviado"; arquivo: ArquivoEnviado }
  | { fase: "erro"; nome: string; mensagem: string };

export interface EnvioArquivoProps {
  id: string;
  titulo: string;
  descricao: ReactNode;
  icone: ReactNode;
  aceita: string;
  estado: EstadoEnvio;
  desabilitado?: boolean;
  aoEscolher: (arquivo: File) => void;
}

function tamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("pt-BR")} KB`;
}

/** A drop-free file picker: the whole card is the label, so keyboard and screen readers just work. */
export function EnvioArquivo({ id, titulo, descricao, icone, aceita, estado, desabilitado, aoEscolher }: EnvioArquivoProps) {
  const ocupado = estado.fase === "enviando";
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={`${id}-titulo`} className="text-body font-semibold text-text">
        {titulo}
        <span className="ml-1 text-muted" aria-hidden>
          *
        </span>
        <span className="sr-only"> (obrigatório)</span>
      </span>
      <label
        className={`flex min-h-32 flex-col items-start justify-center gap-2 rounded-3 border px-4 py-4 transition-[border-color,background-color] duration-(--d-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
          desabilitado || ocupado ? "cursor-not-allowed" : "cursor-pointer hover:border-accent"
        } ${
          estado.fase === "enviado"
            ? "border-accent/60 bg-accent-wash"
            : estado.fase === "erro"
              ? "border-danger/60 bg-danger-wash"
              : "border-dashed border-line-strong bg-surface"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <span className="text-accent">{icone}</span>
          <span className="text-body font-semibold text-text">
            {estado.fase === "vazio" ? "Escolher arquivo" : estado.fase === "enviando" ? "Enviando…" : "Trocar arquivo"}
          </span>
        </span>
        {estado.fase === "vazio" ? <span className="text-caption text-muted">{descricao}</span> : null}
        {estado.fase === "enviando" ? (
          <span className="flex items-center gap-2 text-caption text-muted">
            <span aria-hidden className="size-3 animate-spin rounded-full border-2 border-current border-r-transparent" />
            <span className="type-code truncate">{estado.nome}</span>
          </span>
        ) : null}
        {estado.fase === "enviado" ? (
          <span className="flex min-w-0 items-center gap-1.5 text-caption text-ok">
            <CheckCircleIcon size={16} weight="bold" aria-hidden className="shrink-0" />
            <span className="type-code truncate text-text">{estado.arquivo.nome}</span>
            <span className="num shrink-0 text-muted">· {tamanho(estado.arquivo.bytes)} · enviado</span>
          </span>
        ) : null}
        {estado.fase === "erro" ? (
          <span role="alert" className="flex items-start gap-1.5 text-caption text-danger">
            <WarningCircleIcon size={16} weight="bold" aria-hidden className="mt-px shrink-0" />
            <span>
              <span className="type-code">{estado.nome}</span>: {estado.mensagem}
            </span>
          </span>
        ) : null}
        <input
          id={id}
          type="file"
          accept={aceita}
          aria-labelledby={`${id}-titulo`}
          className="sr-only"
          disabled={desabilitado || ocupado}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) aoEscolher(f);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
