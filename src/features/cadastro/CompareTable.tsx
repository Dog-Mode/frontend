"use client";

import { CheckIcon, MinusCircleIcon, NotEqualsIcon, QuestionIcon } from "@phosphor-icons/react";
import type { ComponentType } from "react";

import type { LinhaComparacao, Relacao } from "@/lib/api/tipos";

const RELACOES: Record<Relacao, { rotulo: string; classe: string; linha: string; Icone: ComponentType<{ size?: number; weight?: "bold"; "aria-hidden"?: boolean }> }> = {
  igual: { rotulo: "Igual", classe: "text-ok", linha: "", Icone: CheckIcon },
  diverge: { rotulo: "Diverge", classe: "text-danger", linha: "bg-danger-wash", Icone: NotEqualsIcon },
  ausente_candidato: { rotulo: "Ausente no candidato", classe: "text-warn", linha: "bg-warn-wash", Icone: MinusCircleIcon },
  proposto: { rotulo: "Valor proposto", classe: "text-warn", linha: "bg-warn-wash", Icone: QuestionIcon },
};

function Relacao({ r }: { r: Relacao }) {
  const { rotulo, classe, Icone } = RELACOES[r];
  return (
    <span className={`inline-flex items-center gap-1 text-caption font-semibold whitespace-nowrap ${classe}`}>
      <Icone size={14} weight="bold" aria-hidden />
      {rotulo}
    </span>
  );
}

function Valor({ v }: { v: string | null }) {
  return v ? <span className="type-code break-words text-text">{v}</span> : <span className="text-caption text-muted italic">não informado</span>;
}

export interface CompareTableProps {
  linhas: LinhaComparacao[];
  rotuloCandidato: string;
}

/** Side by side on wide screens; on phones, differences open first and equal rows fold away. */
export function CompareTable({ linhas, rotuloCandidato }: CompareTableProps) {
  const ordenadas = [...linhas].sort((a, b) => Number(b.decisivo) - Number(a.decisivo));
  // A row equal only by rule (different strings) stays open on phones, so the user sees both values.
  const diferencas = ordenadas.filter((l) => l.relacao !== "igual" || l.nota);
  const iguais = ordenadas.filter((l) => l.relacao === "igual" && !l.nota);
  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-left md:table">
        <caption className="sr-only">Comparação atributo a atributo entre o pedido e {rotuloCandidato}</caption>
        <thead>
          <tr className="border-b border-line text-caption text-muted">
            <th scope="col" className="w-[26%] py-2 pr-3 font-semibold [font-stretch:90%]">
              Atributo
            </th>
            <th scope="col" className="w-[28%] py-2 pr-3 font-semibold [font-stretch:90%]">
              Pedido
            </th>
            <th scope="col" className="w-[28%] py-2 pr-3 font-semibold [font-stretch:90%]">
              {rotuloCandidato}
            </th>
            <th scope="col" className="py-2 font-semibold [font-stretch:90%]">
              Relação
            </th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((l) => (
            <tr key={l.atributo} className={`border-b border-line last:border-b-0 ${RELACOES[l.relacao].linha}`}>
              <th scope="row" className="py-2 pr-3 align-top font-normal">
                <span className="type-code text-[12px] text-muted">{l.atributo}</span>
                {l.decisivo ? <span className="mt-0.5 block text-caption text-faint">decisivo</span> : null}
              </th>
              <td className="py-2 pr-3 align-top">
                <Valor v={l.pedido} />
              </td>
              <td className="py-2 pr-3 align-top">
                <Valor v={l.candidato} />
              </td>
              <td className="py-2 align-top">
                <Relacao r={l.relacao} />
                {l.nota ? <span className="mt-0.5 block text-caption text-muted">{l.nota}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-col gap-2 md:hidden">
        {diferencas.map((l) => (
          <div key={l.atributo} className={`rounded-2 border border-line p-3 ${RELACOES[l.relacao].linha}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="type-code text-[12px] text-muted">{l.atributo}</span>
              <Relacao r={l.relacao} />
            </div>
            {l.nota ? <p className="mb-2 text-caption text-muted">{l.nota}</p> : null}
            <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1">
              <dt className="text-caption text-muted">Pedido</dt>
              <dd>
                <Valor v={l.pedido} />
              </dd>
              <dt className="text-caption text-muted">{rotuloCandidato}</dt>
              <dd>
                <Valor v={l.candidato} />
              </dd>
            </dl>
          </div>
        ))}
        {iguais.length > 0 ? (
          <details className="rounded-2 border border-line">
            <summary className="cursor-pointer px-3 py-2.5 text-body font-semibold text-ok">
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon size={14} weight="bold" aria-hidden />
                {iguais.length} {iguais.length === 1 ? "atributo igual" : "atributos iguais"}
              </span>
            </summary>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-t border-line p-3">
              {iguais.map((l) => (
                <div key={l.atributo} className="contents">
                  <dt className="type-code text-[12px] text-muted">{l.atributo}</dt>
                  <dd className="type-code text-right text-text">{l.pedido}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}
      </div>
    </>
  );
}
