"use client";

import { OriginTag } from "@/components/ui/OriginTag";
import type { ColunaBase, MaterialBase, Origem, RegistroCadastrado } from "@/lib/api/tipos";

export const COLUNAS: ColunaBase[] = [
  "CODIGO_MATERIAL",
  "DESCRICAO_CURTA",
  "DESCRICAO_LONGA",
  "UNIDADE_MEDIDA",
  "NCM",
  "GRUPO_MERCADORIA",
  "FABRICANTE",
  "REFERENCIA_FABRICANTE",
  "CENTRO",
  "STATUS",
  "DATA_CRIACAO",
  "USUARIO_CRIACAO",
  "ESTOQUE_ATUAL",
];

export interface MaterialRecordProps {
  registro: RegistroCadastrado;
  titulo: string;
}

/** The record as it stands in the base: one row per column, with its source and rule. */
export function MaterialRecord({ registro, titulo }: MaterialRecordProps) {
  return (
    <div className="overflow-hidden rounded-2 border border-line">
      <table className="w-full table-fixed border-collapse text-left">
        <caption className="sr-only">{titulo}</caption>
        <thead className="hidden bg-raised text-caption text-muted sm:table-header-group">
          <tr>
            <th scope="col" className="w-[30%] px-3 py-2 font-semibold [font-stretch:90%]">
              Coluna
            </th>
            <th scope="col" className="px-3 py-2 font-semibold [font-stretch:90%]">
              Valor gravado
            </th>
            <th scope="col" className="w-[26%] px-3 py-2 font-semibold [font-stretch:90%]">
              Origem
            </th>
          </tr>
        </thead>
        <tbody>
          {COLUNAS.map((c) => {
            const celula = registro[c];
            return (
              <tr key={c} className="grid grid-cols-1 border-t border-line first:border-t-0 sm:table-row sm:first:border-t">
                <th scope="row" className="px-3 pt-2.5 font-normal sm:py-2.5 sm:align-top">
                  <span className="type-code text-[12px] text-muted">{c}</span>
                </th>
                <td className="px-3 py-1 sm:py-2.5 sm:align-top">
                  {celula.valor ? (
                    <span className={`type-code break-words text-text ${c === "CODIGO_MATERIAL" ? "text-[15px] font-semibold" : ""}`}>
                      {celula.valor}
                    </span>
                  ) : (
                    <span className="text-caption text-muted italic">vazio</span>
                  )}
                </td>
                <td className="px-3 pb-2.5 sm:py-2.5 sm:align-top">
                  <span className="flex flex-col items-start gap-1">
                    <OriginTag origem={celula.origem} />
                    <span className="text-caption text-muted">{celula.regra}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Existing base row shown with the "Base" origin on every column. */
export function registroDaBase(m: MaterialBase, origem: Origem = "base"): RegistroCadastrado {
  return Object.fromEntries(
    COLUNAS.map((c) => [c, { valor: m[c], origem, regra: "como está na base de materiais" }]),
  ) as RegistroCadastrado;
}
