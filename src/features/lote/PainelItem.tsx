"use client";

import { ArrowCounterClockwiseIcon, ArrowUUpLeftIcon, LightbulbIcon } from "@phosphor-icons/react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { OriginTag } from "@/components/ui/OriginTag";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CompareTable } from "@/features/cadastro/CompareTable";
import type { Candidato, ResultadoLinha } from "@/lib/api/tipos";
import { CHAVE_SUBTIPO, rotuloClasse, subtipos } from "@/lib/pdm/classe";

/** Repeats of one out-of-PDM family that make the system suggest a new PDM class. */
export const LIMITE_FAMILIA = 3;

export interface PainelItemProps {
  resultado: ResultadoLinha | null;
  repetidos: number;
  ocupado: boolean;
  erro: string | null;
  aoFechar: () => void;
  aoReprocessar: (complemento: Record<string, string>) => void;
  aoUsar: (c: Candidato) => void;
  aoCadastrarDiferente: (c: Candidato, justificativa: string) => void;
  aoDevolver: (motivo: string) => void;
}

function Respostas({ r, ocupado, aoReprocessar }: { r: ResultadoLinha; ocupado: boolean; aoReprocessar: PainelItemProps["aoReprocessar"] }) {
  const id = useId();
  const [valores, setValores] = useState<Record<string, string>>({});
  const classe = r.classe;
  const completo = r.pendentes.every((p) => valores[p]?.trim());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (completo) aoReprocessar(Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, v.trim().toUpperCase()])));
      }}
      className="flex flex-col gap-3 rounded-2 border border-warn/40 p-3"
    >
      <p className="text-body text-text">Responda para reprocessar a linha com o contexto preservado.</p>
      {r.pendentes.map((p) => {
        const atributo = classe?.atributos.find((a) => a.nome === p);
        const sub = p === CHAVE_SUBTIPO && classe ? subtipos(classe) : null;
        const opcoes = sub?.opcoes ?? atributo?.valores ?? [];
        const campo = `${id}-${p}`;
        const rotulo = sub ? (sub.tipo === "SUBSTANTIVO" ? "SUBSTANTIVO" : "TIPO") : p;
        return (
          <Field key={p} id={campo} rotulo={rotulo} obrigatorio dica={opcoes.length ? undefined : atributo?.formato}>
            {opcoes.length > 0 ? (
              <Select id={campo} value={valores[p] ?? ""} onChange={(e) => setValores({ ...valores, [p]: e.target.value })} className="font-mono text-[14px]">
                <option value="">Selecione</option>
                {opcoes.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            ) : (
              <TextInput
                id={campo}
                value={valores[p] ?? ""}
                onChange={(e) => setValores({ ...valores, [p]: e.target.value })}
                className="font-mono text-[15px] uppercase"
                aria-describedby={`${campo}-dica`}
              />
            )}
          </Field>
        );
      })}
      <div>
        <Button type="submit" variante="primary" disabled={!completo} carregando={ocupado} icone={<ArrowCounterClockwiseIcon size={16} aria-hidden />}>
          Reprocessar linha
        </Button>
      </div>
    </form>
  );
}

function Comparacao({ r, ocupado, aoUsar, aoCadastrarDiferente }: Pick<PainelItemProps, "ocupado" | "aoUsar" | "aoCadastrarDiferente"> & { r: ResultadoLinha }) {
  const id = useId();
  const [indice, setIndice] = useState(0);
  const [justificativa, setJustificativa] = useState("");
  const candidatos = r.checagem?.tipo === "POSSIVEL_DUPLICATA" ? r.checagem.candidatos : r.checagem?.tipo === "JA_EXISTE" ? [r.checagem.candidato] : [];
  const c = candidatos[indice];
  if (!c) return null;
  const curta = justificativa.trim().length < 15;
  return (
    <div className="flex flex-col gap-3">
      {candidatos.length > 1 ? (
        <div role="tablist" aria-label="Candidatos" className="flex flex-wrap gap-1">
          {candidatos.map((x, i) => (
            <button
              key={x.material.CODIGO_MATERIAL}
              role="tab"
              type="button"
              aria-selected={i === indice}
              onClick={() => setIndice(i)}
              className={`type-code h-8 rounded-2 border px-2.5 ${i === indice ? "border-accent bg-accent-wash text-text" : "border-line text-muted hover:text-text"}`}
            >
              {x.material.CODIGO_MATERIAL}
            </button>
          ))}
        </div>
      ) : null}
      <div className="rounded-2 border border-line p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="type-code-lg text-text">{c.material.CODIGO_MATERIAL}</span>
          <OriginTag origem="base" />
        </div>
        <p className="type-code mt-1 break-words text-muted">{c.material.DESCRICAO_LONGA}</p>
        <p className="mt-1 text-caption text-muted">{c.motivo}</p>
      </div>
      <CompareTable linhas={c.comparacao} rotuloCandidato={c.material.CODIGO_MATERIAL} />
      {r.status === "POSSIVEL_DUPLICATA" && !r.resolucao ? (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <div>
            <Button variante="primary" carregando={ocupado} onClick={() => aoUsar(c)}>
              É este
            </Button>
          </div>
          <Field
            id={`${id}-just`}
            rotulo="Justificativa para cadastrar como diferente"
            erro={justificativa && curta ? "Escreva pelo menos 15 caracteres, citando o atributo que diferencia." : null}
          >
            <TextArea id={`${id}-just`} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={1000} />
          </Field>
          <div>
            <Button disabled={curta || ocupado} onClick={() => aoCadastrarDiferente(c, justificativa.trim())}>
              É diferente: cadastrar
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PainelItem(p: PainelItemProps) {
  const r = p.resultado;
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog
      aberto={Boolean(r)}
      aoMudar={(a) => (a ? null : p.aoFechar())}
      lado="lateral"
      titulo={r ? `Pedido ${r.linha.id}` : "Pedido"}
      descricao={r ? `Linha ${r.linha.linha} da planilha, canal ${r.linha.canal}, urgência ${r.linha.urgencia}` : undefined}
    >
      {r ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            {r.resolucao ? <span className="text-caption text-muted">{r.resolucao}</span> : null}
          </div>

          <section aria-labelledby="painel-original" className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h3 id="painel-original" className="type-h3 text-text">
                Texto original
              </h3>
              <OriginTag origem="pedido" detalhe="preservado como chegou" />
            </div>
            <blockquote className="rounded-2 border-l-2 border-line-strong bg-raised px-3 py-2 text-body whitespace-pre-wrap text-text">
              {r.linha.texto || "sem texto"}
            </blockquote>
            {r.linha.conteudoAnexo ? (
              <pre className="type-code max-h-40 overflow-auto rounded-2 border border-line px-3 py-2 text-[12px] whitespace-pre-wrap text-muted">
                {r.linha.conteudoAnexo}
              </pre>
            ) : null}
          </section>

          {r.classe ? (
            <section aria-labelledby="painel-lido" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="painel-lido" className="type-h3 text-text">
                  Lido do pedido
                </h3>
                <span className="type-code text-[12px] text-muted">{r.classe.id}</span>
                <span className="text-caption text-muted">{rotuloClasse(r.classe)}</span>
                {r.subtipo ? <span className="type-code text-[12px] text-text">{r.subtipo}</span> : null}
              </div>
              {Object.keys(r.valores).length > 0 ? (
                <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1.5 rounded-2 border border-line p-3">
                  {Object.entries(r.valores).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="type-code text-[12px] text-muted">{k}</dt>
                      <dd className="type-code break-words text-text">{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-caption text-muted">Nenhum atributo reconhecido no texto.</p>
              )}
            </section>
          ) : null}

          {r.status === "FALTA_INFORMACAO" && r.pendentes.length > 0 && !r.resolucao ? (
            <Respostas key={r.linha.id + r.pendentes.join()} r={r} ocupado={p.ocupado} aoReprocessar={p.aoReprocessar} />
          ) : null}

          {r.status === "POSSIVEL_DUPLICATA" || r.status === "JA_EXISTE" ? (
            <Comparacao key={r.linha.id} r={r} ocupado={p.ocupado} aoUsar={p.aoUsar} aoCadastrarDiferente={p.aoCadastrarDiferente} />
          ) : null}

          {r.status === "CADASTRADO" && r.especificacao ? (
            <section className="flex flex-col gap-2 rounded-2 border border-ok/40 p-3">
              <p className="type-code-lg text-text">{r.codigo}</p>
              <p className="type-code break-words text-muted">{r.especificacao.descricaoLonga}</p>
              <p className="text-caption text-muted">
                Gravado pelo lote: especificação completa e nenhum material com os mesmos atributos decisivos.
              </p>
            </section>
          ) : null}

          {r.status === "FORA_DO_PDM" ? (
            <section className="flex flex-col gap-2 rounded-2 border border-line p-3">
              <p className="text-body text-text">{r.mensagem}.</p>
              <p className="text-caption text-muted">
                {p.repetidos} {p.repetidos === 1 ? "pedido" : "pedidos"} da família <span className="type-code">{r.familia}</span> neste lote.
              </p>
              {p.repetidos >= LIMITE_FAMILIA ? (
                <p className="flex items-start gap-1.5 text-caption font-semibold text-warn">
                  <LightbulbIcon size={14} weight="bold" aria-hidden className="mt-px shrink-0" />
                  Família recorrente: sugerir uma classe nova no PDM.
                </p>
              ) : null}
            </section>
          ) : null}

          {r.status === "SERVICO" ? <p className="rounded-2 border border-line p-3 text-body text-text">{r.mensagem}</p> : null}

          {(r.status === "FORA_DO_PDM" || r.status === "SERVICO" || r.status === "FALTA_INFORMACAO") && !r.resolucao ? (
            <section className="flex flex-col gap-2 border-t border-line pt-4">
              <Field id="painel-devolver" rotulo="Devolver ao solicitante" dica="O motivo vai junto com o pedido e fica registrado.">
                <TextInput
                  id="painel-devolver"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder={r.status === "SERVICO" ? "Abrir pedido de serviço em compras" : "Ex.: informe a classe de resistência"}
                  aria-describedby="painel-devolver-dica"
                />
              </Field>
              <div>
                <Button
                  icone={<ArrowUUpLeftIcon size={16} aria-hidden />}
                  disabled={!motivo.trim()}
                  onClick={() => {
                    p.aoDevolver(motivo.trim());
                    setMotivo("");
                  }}
                >
                  Devolver
                </Button>
              </div>
            </section>
          ) : null}

          {p.erro ? (
            <p role="alert" className="text-body text-danger">
              {p.erro}
            </p>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}
