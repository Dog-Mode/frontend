"use client";

import { PaperclipIcon, XIcon } from "@phosphor-icons/react";
import { useId, useRef } from "react";

import { Field, Select, TextArea, descritoPor } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import type { Anexo, Urgencia } from "@/lib/api/tipos";
import { AREAS, CENTROS } from "@/lib/dominio/organizacao";
import type { Acao, DadosSolicitacao } from "@/features/cadastro/estado";

const URGENCIAS: Urgencia[] = ["NORMAL", "ALTA", "EMERGENCIAL"];
const LIMITE_ANEXO_TEXTO = 20_000;

export interface SolicitacaoSectionProps {
  dados: DadosSolicitacao;
  despachar: (a: Acao) => void;
}

export function SolicitacaoSection({ dados, despachar }: SolicitacaoSectionProps) {
  const id = useId();
  const arquivo = useRef<HTMLInputElement>(null);
  const set = (campo: keyof DadosSolicitacao, valor: DadosSolicitacao[keyof DadosSolicitacao]) =>
    despachar({ tipo: "solicitacao", campo, valor });
  const justificativaCurta = dados.justificativa.length > 0 && dados.justificativa.trim().length < 10;

  async function anexar(f: File | undefined) {
    if (!f) return;
    // Plain-text sheets travel as content (the cadastro-service splits "Chave: valor" lines);
    // other formats keep only their name in this screen.
    const texto = f.type.startsWith("text/") || /\.(txt|csv)$/i.test(f.name) ? (await f.text()).slice(0, LIMITE_ANEXO_TEXTO) : null;
    const anexo: Anexo = { nome: f.name, tipo: "FICHA TECNICA", conteudo: texto };
    set("anexo", anexo);
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field id={`${id}-centro`} rotulo="Centro solicitante" obrigatorio>
        <Select id={`${id}-centro`} value={dados.centro} onChange={(e) => set("centro", e.target.value)} required>
          <option value="">Selecione</option>
          {CENTROS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field id={`${id}-area`} rotulo="Área solicitante" obrigatorio>
        <Select id={`${id}-area`} value={dados.area} onChange={(e) => set("area", e.target.value)} required>
          <option value="">Selecione</option>
          {AREAS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </Field>
      <div className="md:col-span-2">
        <Segmented
          nome="urgencia"
          rotulo="Urgência"
          obrigatorio
          opcoes={URGENCIAS}
          valor={dados.urgencia}
          onChange={(v) => set("urgencia", v as Urgencia)}
        />
      </div>
      <Field
        id={`${id}-just`}
        rotulo="Justificativa e aplicação"
        obrigatorio
        className="md:col-span-2"
        erro={justificativaCurta ? "Escreva pelo menos 10 caracteres: onde o material será usado e por quê." : null}
        dica="Contexto da compra. Não substitui os atributos técnicos e não entra na descrição do material."
      >
        <TextArea
          id={`${id}-just`}
          value={dados.justificativa}
          maxLength={1000}
          invalido={justificativaCurta}
          aria-describedby={descritoPor(`${id}-just`, justificativaCurta ? "x" : null, "x")}
          placeholder="Ex.: reposição da bomba da barragem, parada programada de março"
          onChange={(e) => set("justificativa", e.target.value)}
        />
      </Field>
      <div className="md:col-span-2">
        <p className="mb-1.5 text-body font-semibold text-text">
          Ficha técnica ou catálogo <span className="font-normal text-muted">(opcional)</span>
        </p>
        {dados.anexo ? (
          <div className="flex min-h-10 items-center gap-2 rounded-2 border border-line bg-raised px-3 py-2">
            <PaperclipIcon size={16} aria-hidden className="shrink-0 text-muted" />
            <span className="type-code min-w-0 flex-1 truncate">{dados.anexo.nome}</span>
            <span className="hidden text-caption text-muted sm:inline">
              {dados.anexo.conteudo ? `${dados.anexo.conteudo.length} caracteres lidos` : "arquivo anexado"}
            </span>
            <button
              type="button"
              onClick={() => set("anexo", null)}
              aria-label={`Remover anexo ${dados.anexo.nome}`}
              className="inline-flex size-8 items-center justify-center rounded-1 text-muted hover:text-text"
            >
              <XIcon size={16} aria-hidden />
            </button>
          </div>
        ) : (
          <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-2 border border-dashed border-line-strong px-3 py-2 text-body text-muted transition-colors duration-(--d-fast) hover:border-accent hover:text-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <PaperclipIcon size={16} aria-hidden />
            <span>Anexar arquivo (PDF, imagem ou texto)</span>
            <input
              ref={arquivo}
              type="file"
              accept=".pdf,.txt,.csv,.png,.jpg,.jpeg,.xlsx"
              className="sr-only"
              onChange={(e) => void anexar(e.target.files?.[0])}
            />
          </label>
        )}
      </div>
    </div>
  );
}
