"use client";

import { StatusBadge, rotuloStatus } from "@/components/ui/StatusBadge";
import type { StatusLote } from "@/lib/api/tipos";

export const ORDEM_STATUS: StatusLote[] = ["CADASTRADO", "JA_EXISTE", "POSSIVEL_DUPLICATA", "FALTA_INFORMACAO", "FORA_DO_PDM", "SERVICO"];

export interface ContadoresProps {
  contagem: Record<StatusLote, number>;
  total: number;
  filtro: StatusLote | null;
  aoFiltrar: (s: StatusLote | null) => void;
}

/** One counter per outcome; pressing it filters the table, pressing it again shows every row. */
export function Contadores({ contagem, total, filtro, aoFiltrar }: ContadoresProps) {
  return (
    <div role="group" aria-label="Filtrar por status" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
      <button
        type="button"
        aria-pressed={filtro === null}
        onClick={() => aoFiltrar(null)}
        className={`flex flex-col items-start gap-1.5 rounded-2 border px-3 py-2.5 text-left transition-[border-color,background-color] duration-(--d-fast) ${
          filtro === null ? "border-accent bg-accent-wash" : "border-line bg-surface hover:border-line-strong"
        }`}
      >
        <span className="text-caption font-semibold text-muted">Todos</span>
        <span className="num type-code-lg text-text">{total}</span>
      </button>
      {ORDEM_STATUS.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={filtro === s}
          aria-label={`${rotuloStatus(s)}: ${contagem[s]}`}
          onClick={() => aoFiltrar(filtro === s ? null : s)}
          disabled={contagem[s] === 0 && filtro !== s}
          className={`flex flex-col items-start gap-1.5 rounded-2 border px-3 py-2.5 text-left transition-[border-color,background-color,opacity] duration-(--d-fast) disabled:cursor-not-allowed disabled:opacity-60 ${
            filtro === s ? "border-accent bg-accent-wash" : "border-line bg-surface hover:border-line-strong"
          }`}
        >
          <StatusBadge status={s} tamanho="sm" />
          <span className="num type-code-lg text-text">{contagem[s]}</span>
        </button>
      ))}
    </div>
  );
}
