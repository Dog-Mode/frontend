"use client";

import { CaretUpIcon, CheckCircleIcon, CircleDashedIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { StatusBadge, type Status } from "@/components/ui/StatusBadge";
import { itensSolicitacao, type Derivado, type EstadoCadastro } from "@/features/cadastro/estado";
import { LIMITE_DESCRICAO_CURTA } from "@/lib/pdm/descricao";

type Marca = "ok" | "falta" | "atencao";

interface Item {
  rotulo: string;
  marca: Marca;
  detalhe?: string;
  codigo?: boolean;
}

interface Grupo {
  titulo: string;
  itens: Item[];
}

function grupos(e: EstadoCadastro, d: Derivado): Grupo[] {
  const lista: Grupo[] = [
    { titulo: "Dados de cadastro", itens: itensSolicitacao(e.solicitacao).map(([rotulo, ok]) => ({ rotulo, marca: ok ? "ok" : "falta" })) },
  ];
  const classe: Item[] = [{ rotulo: e.classe ? e.classe.id : "Classe PDM", marca: e.classe ? "ok" : "falta", codigo: Boolean(e.classe) }];
  if (e.classe && (d.precisaSubtipo || e.subtipo)) classe.push({ rotulo: "Subtipo", marca: e.subtipo ? "ok" : "falta" });
  lista.push({ titulo: "Classe", itens: classe });
  if (e.classe) {
    lista.push({
      titulo: "Atributos obrigatórios",
      itens: d.atributos
        .filter((a) => a.exigido)
        .map((a) => ({
          rotulo: a.atributo.nome,
          codigo: true,
          marca: !a.valor ? "falta" : a.erroFormato ? "atencao" : "ok",
          detalhe: a.valor && a.erroFormato ? "fora do formato" : undefined,
        })),
    });
    const extras: Item[] = [];
    if (d.ncm) {
      extras.push({
        rotulo: "NCM",
        marca: d.ncm.estado === "derivado" ? "ok" : "atencao",
        detalhe: d.ncm.estado === "derivado" ? d.ncm.ncm : d.ncm.estado === "fiscal" ? "aguardando fiscal" : `depende de ${d.ncm.atributo}`,
      });
    }
    if (d.curta) {
      extras.push({
        rotulo: `Descrição curta até ${LIMITE_DESCRICAO_CURTA}`,
        marca: d.curta.truncada ? "atencao" : d.curta.texto ? "ok" : "falta",
        detalhe: d.curta.truncada ? "truncada" : undefined,
      });
    }
    lista.push({ titulo: "Regras do PDM", itens: extras });
  }
  return lista;
}

function statusDe(e: EstadoCadastro): { status: Status | null; texto: string } {
  if (e.desfecho?.tipo === "cadastrado") return { status: "CADASTRADO", texto: "Material gravado" };
  if (e.desfecho?.tipo === "codigo_usado") return { status: "JA_EXISTE", texto: "Código existente usado" };
  const c = e.checagem;
  if (c.fase === "buscando") return { status: "EM_PROCESSAMENTO", texto: "Checando duplicidade" };
  if (c.fase === "erro") return { status: c.codigo === "FALTA_INFORMACAO" ? "FALTA_INFORMACAO" : null, texto: "Checagem não concluída" };
  if (c.fase === "resultado") {
    if (c.resultado.tipo === "JA_EXISTE") return { status: "JA_EXISTE", texto: "Use o código encontrado" };
    if (c.resultado.tipo === "POSSIVEL_DUPLICATA") return { status: "POSSIVEL_DUPLICATA", texto: "Compare antes de decidir" };
    return { status: null, texto: "Pronto para cadastrar" };
  }
  return { status: null, texto: "Duplicidade ainda não checada" };
}

function IconeMarca({ m }: { m: Marca }) {
  if (m === "ok") return <CheckCircleIcon size={16} weight="fill" className="shrink-0 text-ok" aria-label="ok" />;
  if (m === "atencao") return <WarningCircleIcon size={16} weight="fill" className="shrink-0 text-warn" aria-label="atenção" />;
  return <CircleDashedIcon size={16} className="shrink-0 text-faint" aria-label="pendente" />;
}

function Medidor({ feitos, total }: { feitos: number; total: number }) {
  const pct = total > 0 ? Math.round((feitos / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="type-display text-text">
          {pct}
          <span className="text-h2 text-muted">%</span>
        </span>
        <span className="num text-caption text-muted">
          {feitos} de {total} itens
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Completude dos campos obrigatórios"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <motion.div
          className="h-full w-full origin-left rounded-full bg-accent"
          animate={{ scaleX: pct / 100 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

function Conteudo({ estado, derivado }: { estado: EstadoCadastro; derivado: Derivado }) {
  return (
    <div className="flex flex-col gap-4">
      {grupos(estado, derivado).map((g) => (
        <div key={g.titulo}>
          <h3 className="mb-1.5 text-caption font-semibold text-muted">{g.titulo}</h3>
          <ul className="flex flex-col gap-1">
            {g.itens.map((i) => (
              <li key={i.rotulo} className="flex min-w-0 items-center gap-2">
                <IconeMarca m={i.marca} />
                <span className={`min-w-0 flex-1 truncate ${i.codigo ? "type-code text-[12px]" : "text-body"} ${i.marca === "ok" ? "text-text" : "text-muted"}`}>
                  {i.rotulo}
                </span>
                {i.detalhe ? <span className="type-code shrink-0 text-[11px] text-muted">{i.detalhe}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export interface QualityGateProps {
  estado: EstadoCadastro;
  derivado: Derivado;
}

/** Side panel from 1024 px, a block under the form from 768, a bottom bar below that. */
export function QualityGate({ estado, derivado }: QualityGateProps) {
  const [aberto, setAberto] = useState(false);
  const { status, texto } = statusDe(estado);
  const itens = grupos(estado, derivado).flatMap((g) => g.itens);
  const pendencias = itens.filter((i) => i.marca === "falta").length;
  const alertas = itens.filter((i) => i.marca === "atencao").length;
  return (
    <>
      <aside aria-labelledby="porta-titulo" className="hidden md:block lg:sticky lg:top-[calc(var(--header-h)+16px)] lg:self-start">
        <div className="rounded-3 border border-line bg-surface">
          <div className="border-b border-line px-4 py-3.5">
            <h2 id="porta-titulo" className="type-h3 text-text">
              Porta de qualidade
            </h2>
            <p className="mt-0.5 text-caption text-muted">O cadastro só sai quando tudo aqui passa.</p>
          </div>
          <div className="flex flex-col gap-4 px-4 py-4">
            <Medidor feitos={derivado.completude.feitos} total={derivado.completude.total} />
            <div className="flex flex-wrap items-center gap-2 rounded-2 bg-raised px-3 py-2">
              {status ? <StatusBadge status={status} tamanho="sm" /> : null}
              <span className="text-body text-text">{texto}</span>
            </div>
            <Conteudo estado={estado} derivado={derivado} />
          </div>
        </div>
      </aside>

      <div data-barra-inferior className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        <AnimatePresence>
          {aberto ? (
            <motion.div
              key="folha"
              id="porta-folha"
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="max-h-[65dvh] overflow-y-auto border-t border-line bg-surface px-4 pt-4 pb-3 shadow-float"
            >
              <h2 className="type-h3 mb-3 text-text">Porta de qualidade</h2>
              <Conteudo estado={estado} derivado={derivado} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls="porta-folha"
          onClick={() => setAberto((a) => !a)}
          className="flex h-(--gate-bar-h) w-full items-center gap-3 border-t border-line bg-surface/95 px-4 text-left backdrop-blur-sm"
        >
          <span className="type-code-lg w-12 shrink-0 text-text">
            {derivado.completude.total ? Math.round((derivado.completude.feitos / derivado.completude.total) * 100) : 0}%
          </span>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
            <span className="sr-only">Porta de qualidade: </span>
            {status ? (
              <StatusBadge status={status} tamanho="sm" />
            ) : (
              <span className="truncate text-body font-semibold text-text">{texto}</span>
            )}
            <span className="truncate text-caption text-muted">
              {[
                pendencias > 0 ? `${pendencias} ${pendencias === 1 ? "pendência" : "pendências"}` : null,
                alertas > 0 ? `${alertas} ${alertas === 1 ? "alerta" : "alertas"}` : null,
              ]
                .filter(Boolean)
                .join(", ") || "tudo certo"}
            </span>
          </span>
          <CaretUpIcon size={18} aria-hidden className={`shrink-0 text-muted transition-transform duration-(--d-base) ${aberto ? "rotate-180" : ""}`} />
          <span className="sr-only">{aberto ? "Recolher" : "Expandir"}</span>
        </button>
      </div>
    </>
  );
}
