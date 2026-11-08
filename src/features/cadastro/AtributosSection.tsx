"use client";

import { InfoIcon, LockSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useId } from "react";

import { Field, Select, TextInput } from "@/components/ui/Field";
import { OriginTag } from "@/components/ui/OriginTag";
import { Segmented } from "@/components/ui/Segmented";
import type { Acao, AtributoTela, EstadoCadastro } from "@/features/cadastro/estado";
import type { NcmDerivado } from "@/lib/pdm/ncm";
import type { ClassePdm } from "@/lib/pdm/types";

function Derivado({ rotulo, valor, detalhe, children }: { rotulo: string; valor?: string; detalhe: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2 border border-line bg-raised px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-caption font-semibold text-muted">
          <LockSimpleIcon size={12} aria-hidden />
          {rotulo}
          <span className="sr-only"> (somente leitura)</span>
        </span>
        <OriginTag origem="pdm" detalhe={detalhe} />
      </div>
      {children ?? <p className="type-code-lg mt-1.5 truncate text-text">{valor}</p>}
    </div>
  );
}

function NcmDatum({ ncm }: { ncm: NcmDerivado }) {
  return (
    <Derivado rotulo="NCM" detalhe={`aba NCM_REFERENCIA: ${ncm.regra}`}>
      {ncm.estado === "derivado" ? (
        <p className="type-code-lg mt-1.5 text-text">{ncm.ncm}</p>
      ) : ncm.estado === "pendente_atributo" ? (
        <p className="mt-1.5 text-body text-muted">
          Depende de <span className="type-code text-text">{ncm.atributo}</span>
        </p>
      ) : (
        <p className="mt-1.5 flex items-center gap-1 text-body text-warn">
          <WarningCircleIcon size={14} weight="bold" aria-hidden />
          Aguardando fiscal
        </p>
      )}
      {ncm.estado !== "derivado" ? (
        <p className="type-code mt-1 truncate text-[11px] text-faint" title={ncm.candidatos.join(", ")}>
          {ncm.candidatos.join("  ")}
        </p>
      ) : null}
    </Derivado>
  );
}

function CampoAtributo({ a, despachar }: { a: AtributoTela; despachar: (x: Acao) => void }) {
  const id = useId();
  const { atributo } = a;
  const set = (valor: string) => despachar({ tipo: "atributo", nome: atributo.nome, valor });
  const obrigatorio = a.exigido;

  if (a.estado === "pendente") {
    return (
      <div className="flex min-w-0 flex-col gap-1.5 opacity-80">
        <span className="text-body font-semibold text-muted">{atributo.nome}</span>
        <p className="flex min-h-10 items-center gap-1.5 rounded-2 border border-dashed border-line px-3 text-caption text-muted">
          <InfoIcon size={14} aria-hidden className="shrink-0" />
          Depende de <span className="type-code text-text">{a.depende}</span> ({atributo.quando})
        </p>
      </div>
    );
  }

  if (atributo.valores.length > 0 && atributo.valores.length <= 4) {
    return (
      <Segmented
        nome={atributo.nome}
        rotulo={atributo.nome}
        obrigatorio={obrigatorio}
        opcoes={atributo.valores}
        valor={a.valor}
        codigo
        onChange={set}
      />
    );
  }

  if (atributo.valores.length > 0) {
    return (
      <Field id={id} rotulo={atributo.nome} obrigatorio={obrigatorio} dica={`${atributo.valores.length} valores permitidos pelo PDM`}>
        <Select id={id} value={a.valor} onChange={(e) => set(e.target.value)} className="font-mono text-[14px]" aria-describedby={`${id}-dica`}>
          <option value="">Selecione</option>
          {atributo.valores.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  const dica = a.transformacoes.length > 0 ? `Normalizado para ${a.valor} (${a.transformacoes.join("; ")}). Original guardado: ${a.original}` : atributo.formato;
  return (
    <Field id={id} rotulo={atributo.nome} obrigatorio={obrigatorio} erro={a.valor ? a.erroFormato : null} dica={dica}>
      <TextInput
        id={id}
        value={a.original}
        invalido={Boolean(a.valor && a.erroFormato)}
        onChange={(e) => set(e.target.value)}
        aria-describedby={a.valor && a.erroFormato ? `${id}-erro` : `${id}-dica`}
        className="font-mono text-[15px] uppercase placeholder:normal-case"
        spellCheck={false}
        autoComplete="off"
        placeholder="Digite como no pedido"
      />
    </Field>
  );
}

export interface AtributosSectionProps {
  classe: ClassePdm;
  estado: EstadoCadastro;
  atributos: AtributoTela[];
  ncm: NcmDerivado;
  despachar: (a: Acao) => void;
}

export function AtributosSection({ classe, estado, atributos, ncm, despachar }: AtributosSectionProps) {
  const id = useId();
  const visiveis = atributos.filter((a) => a.estado !== "nao_aplica");
  const obrigatorios = visiveis.filter((a) => a.exigido || (a.estado === "pendente" && a.atributo.obrigatorio));
  const opcionais = visiveis.filter((a) => !obrigatorios.includes(a));
  const foraDeUso = atributos.filter((a) => a.estado === "nao_aplica");
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-2 sm:grid-cols-3">
        <Derivado rotulo="Grupo de mercadoria" valor={`${classe.grupo}`} detalhe={`GRUPO_MERCADORIA da classe: ${classe.grupoDescricao ?? ""}`}>
          <p className="mt-1.5 flex min-w-0 items-baseline gap-2">
            <span className="type-code-lg text-text">{classe.grupo}</span>
            <span className="truncate text-caption text-muted">{classe.grupoDescricao}</span>
          </p>
        </Derivado>
        <Derivado rotulo="Unidade" detalhe="UNIDADE_PADRAO da classe (regra 11)">
          <p className="mt-1.5 flex min-w-0 items-baseline gap-2">
            <span className="type-code-lg text-text">{classe.unidade}</span>
            <span className="truncate text-caption text-muted">{classe.unidadeDescricao}</span>
          </p>
        </Derivado>
        <NcmDatum ncm={ncm} />
      </div>

      <div>
        <h3 className="type-h3 mb-3 text-text">Atributos obrigatórios</h3>
        <div className="grid gap-x-4 gap-y-4 md:grid-cols-2">
          {obrigatorios.map((a) => (
            <CampoAtributo key={a.atributo.nome} a={a} despachar={despachar} />
          ))}
        </div>
      </div>

      {opcionais.length > 0 ? (
        <details className="group rounded-2 border border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-body font-semibold text-text hover:bg-raised">
            <span>
              Atributos opcionais <span className="font-normal text-muted">({opcionais.length})</span>
            </span>
            <span aria-hidden className="text-muted transition-transform duration-(--d-base) group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="grid gap-x-4 gap-y-4 border-t border-line p-3 md:grid-cols-2">
            {opcionais.map((a) => (
              <CampoAtributo key={a.atributo.nome} a={a} despachar={despachar} />
            ))}
          </div>
        </details>
      ) : null}

      {!classe.porReferencia ? (
        <div>
          <h3 className="type-h3 text-text">Fabricante e referência</h3>
          <p className="mt-0.5 mb-3 text-caption text-muted">
            Informação complementar: nesta classe o item é definido pelos atributos e a referência fica fora da descrição (regra 8 do PDM).
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id={`${id}-fab`} rotulo="Fabricante">
              <TextInput
                id={`${id}-fab`}
                value={estado.fabricante}
                onChange={(e) => despachar({ tipo: "complemento", campo: "fabricante", valor: e.target.value })}
                className="uppercase"
                autoComplete="off"
              />
            </Field>
            <Field id={`${id}-ref`} rotulo="Referência do fabricante" dica="Hífens, barras e sufixos são preservados como digitados.">
              <TextInput
                id={`${id}-ref`}
                value={estado.referencia}
                onChange={(e) => despachar({ tipo: "complemento", campo: "referencia", valor: e.target.value })}
                aria-describedby={`${id}-ref-dica`}
                className="font-mono text-[15px] uppercase"
                spellCheck={false}
                autoComplete="off"
              />
            </Field>
          </div>
        </div>
      ) : null}

      {foraDeUso.length > 0 ? (
        <p className="text-caption text-muted">
          Não se aplicam a este item: <span className="type-code">{foraDeUso.map((a) => a.atributo.nome).join(", ")}</span>
        </p>
      ) : null}
    </div>
  );
}
