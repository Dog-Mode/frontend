"use client";

import { CaretRightIcon } from "@phosphor-icons/react";

import { StatusBadge } from "@/components/ui/StatusBadge";
import type { LinhaPlanilha, ResultadoLinha } from "@/lib/api/tipos";

export interface ItemTabela {
  indice: number;
  linha: LinhaPlanilha;
  resultado: ResultadoLinha | null;
}

export interface TabelaLoteProps {
  itens: ItemTabela[];
  aoAbrir: (indice: number) => void;
}

const centro = (c: string) => c.split(" - ")[0] || "—";

function Resultado({ r }: { r: ResultadoLinha | null }) {
  if (!r) return <span className="text-caption text-muted">na fila</span>;
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {r.codigo ? <span className="type-code text-text">{r.codigo}</span> : null}
      <span className="line-clamp-2 text-caption text-muted">{r.resolucao ?? r.mensagem}</span>
    </span>
  );
}

/** Table from 768 px; on phones each request is a card. Every row opens the side panel. */
export function TabelaLote({ itens, aoAbrir }: TabelaLoteProps) {
  if (itens.length === 0) {
    return <p className="rounded-2 border border-dashed border-line-strong px-4 py-6 text-center text-body text-muted">Nenhuma linha neste filtro.</p>;
  }
  return (
    <>
      <div className="hidden overflow-hidden rounded-3 border border-line md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Pedidos do lote e o resultado de cada um</caption>
          <thead className="bg-raised text-caption text-muted">
            <tr>
              <th scope="col" className="w-[13%] px-3 py-2 font-semibold [font-stretch:90%]">
                Linha e ID
              </th>
              <th scope="col" className="w-[7%] px-3 py-2 font-semibold [font-stretch:90%]">
                Centro
              </th>
              <th scope="col" className="w-[9%] px-3 py-2 font-semibold [font-stretch:90%]">
                Canal
              </th>
              <th scope="col" className="px-3 py-2 font-semibold [font-stretch:90%]">
                Solicitação
              </th>
              <th scope="col" className="w-[9%] px-3 py-2 font-semibold [font-stretch:90%]">
                Classe
              </th>
              <th scope="col" className="w-[17%] px-3 py-2 font-semibold [font-stretch:90%]">
                Status
              </th>
              <th scope="col" className="w-[19%] px-3 py-2 font-semibold [font-stretch:90%]">
                Resultado ou pendência
              </th>
            </tr>
          </thead>
          <tbody>
            {itens.map(({ indice, linha, resultado }) => (
              <tr key={indice} className="border-t border-line align-top transition-colors duration-(--d-fast) hover:bg-raised">
                <th scope="row" className="px-3 py-2.5 font-normal">
                  <button
                    type="button"
                    onClick={() => aoAbrir(indice)}
                    className="flex flex-col items-start rounded-1 text-left hover:text-accent-strong"
                    aria-label={`Abrir ${linha.id}`}
                  >
                    <span className="type-code text-[12px] text-muted">L{linha.linha}</span>
                    <span className="type-code text-text underline decoration-line-strong underline-offset-2">{linha.id}</span>
                  </button>
                </th>
                <td className="type-code px-3 py-2.5 text-muted">{centro(linha.centro)}</td>
                <td className="px-3 py-2.5 text-caption text-muted">{linha.canal}</td>
                <td className="px-3 py-2.5">
                  <span className="line-clamp-2 text-body text-text">{linha.texto || linha.conteudoAnexo}</span>
                </td>
                <td className="type-code px-3 py-2.5 text-muted">{resultado?.classe?.id ?? "—"}</td>
                <td className="px-3 py-2.5">{resultado ? <StatusBadge status={resultado.status} tamanho="sm" /> : <StatusBadge status="EM_PROCESSAMENTO" tamanho="sm" />}</td>
                <td className="px-3 py-2.5">
                  <Resultado r={resultado} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2 md:hidden">
        {itens.map(({ indice, linha, resultado }) => (
          <li key={indice}>
            <button
              type="button"
              onClick={() => aoAbrir(indice)}
              className="flex w-full flex-col gap-2 rounded-2 border border-line bg-surface p-3 text-left transition-colors duration-(--d-fast) hover:border-line-strong"
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="type-code text-text">{linha.id}</span>
                {resultado ? <StatusBadge status={resultado.status} tamanho="sm" /> : <StatusBadge status="EM_PROCESSAMENTO" tamanho="sm" />}
              </span>
              <span className="line-clamp-2 text-body text-text">{linha.texto || linha.conteudoAnexo}</span>
              <span className="flex w-full items-end justify-between gap-2">
                <Resultado r={resultado} />
                <CaretRightIcon size={16} aria-hidden className="shrink-0 text-muted" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
