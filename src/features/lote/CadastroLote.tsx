"use client";

import { DownloadSimpleIcon, FileXlsIcon, StopIcon, TableIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Contadores, ORDEM_STATUS } from "@/features/lote/Contadores";
import { PainelItem } from "@/features/lote/PainelItem";
import { TabelaLote, type ItemTabela } from "@/features/lote/TabelaLote";
import { usePortas } from "@/lib/api/portas";
import { ErroPorta, type Candidato, type LinhaPlanilha, type ResultadoLinha, type Solicitacao, type StatusLote } from "@/lib/api/tipos";
import { ErroPlanilha, lerArquivo } from "@/lib/lote/planilha";

// Rows in flight at once: enough to keep the screen moving, few enough not to flood the API.
const PARALELO = 4;

type Fase = "vazio" | "lendo" | "processando" | "concluido";

function solicitacao(l: LinhaPlanilha): Solicitacao {
  const urgencia = l.urgencia === "ALTA" || l.urgencia === "EMERGENCIAL" ? l.urgencia : "NORMAL";
  return { centro: l.centro, area: l.area, urgencia, justificativa: l.texto, anexo: null };
}

function csv(resultados: Array<ResultadoLinha | null>, linhas: LinhaPlanilha[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const cab = ["LINHA", "ID_PEDIDO", "CENTRO", "STATUS", "CLASSE", "CODIGO_MATERIAL", "RESULTADO", "RESOLUCAO", "TEXTO_SOLICITACAO"];
  const corpo = linhas.map((l, i) => {
    const r = resultados[i];
    return [String(l.linha), l.id, l.centro, r?.status ?? "NAO_PROCESSADO", r?.classe?.id ?? "", r?.codigo ?? "", r?.mensagem ?? "", r?.resolucao ?? "", l.texto]
      .map(esc)
      .join(",");
  });
  return [cab.join(","), ...corpo].join("\r\n");
}

export function CadastroLote() {
  const portas = usePortas();
  const [fase, setFase] = useState<Fase>("vazio");
  const [origem, setOrigem] = useState("");
  const [linhas, setLinhas] = useState<LinhaPlanilha[]>([]);
  const [resultados, setResultados] = useState<Array<ResultadoLinha | null>>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<StatusLote | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erroPainel, setErroPainel] = useState<string | null>(null);
  const controle = useRef<AbortController | null>(null);

  const processar = useCallback(
    async (todas: LinhaPlanilha[]) => {
      if (!portas) return;
      controle.current?.abort();
      const atual = new AbortController();
      controle.current = atual;
      setResultados(new Array(todas.length).fill(null));
      setFase("processando");
      let proxima = 0;
      const trabalhador = async () => {
        while (!atual.signal.aborted && proxima < todas.length) {
          const i = proxima;
          proxima += 1;
          try {
            const r = await portas.lote.processar(todas[i]!, null, atual.signal);
            setResultados((rs) => rs.map((x, j) => (j === i ? r : x)));
          } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") return;
            console.error("Batch row %d failed", i, e);
            const mensagem = e instanceof ErroPorta ? e.message : "Falha técnica ao processar a linha";
            setResultados((rs) =>
              rs.map((x, j) =>
                j === i
                  ? {
                      linha: todas[i]!,
                      status: "FALTA_INFORMACAO",
                      classe: null,
                      subtipo: null,
                      valores: {},
                      pendentes: [],
                      mensagem,
                      checagem: null,
                      especificacao: null,
                      codigo: null,
                      familia: null,
                      resolucao: null,
                    }
                  : x,
              ),
            );
          }
        }
      };
      await Promise.all(Array.from({ length: PARALELO }, trabalhador));
      if (!atual.signal.aborted) setFase("concluido");
    },
    [portas],
  );

  useEffect(() => () => controle.current?.abort(), []);

  async function carregar(origemNome: string, obter: () => Promise<LinhaPlanilha[]>) {
    setErro(null);
    setFiltro(null);
    setFase("lendo");
    try {
      const lidas = await obter();
      if (lidas.length === 0) throw new ErroPlanilha("Nenhuma linha com texto de solicitação.");
      setOrigem(origemNome);
      setLinhas(lidas);
      void processar(lidas);
    } catch (e) {
      setFase("vazio");
      setErro(e instanceof ErroPlanilha ? e.message : "Não foi possível ler o arquivo.");
      if (!(e instanceof ErroPlanilha)) console.error("Batch load failed", e);
    }
  }

  const contagem = useMemo(() => {
    const c = Object.fromEntries(ORDEM_STATUS.map((s) => [s, 0])) as Record<StatusLote, number>;
    for (const r of resultados) if (r) c[r.status] += 1;
    return c;
  }, [resultados]);
  const feitos = resultados.filter(Boolean).length;
  const familias = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of resultados) if (r?.status === "FORA_DO_PDM" && r.familia) m.set(r.familia, (m.get(r.familia) ?? 0) + 1);
    return m;
  }, [resultados]);
  const itens: ItemTabela[] = linhas
    .map((linha, indice) => ({ indice, linha, resultado: resultados[indice] ?? null }))
    .filter((x) => !filtro || x.resultado?.status === filtro);

  const atualizar = (i: number, r: ResultadoLinha) => setResultados((rs) => rs.map((x, j) => (j === i ? r : x)));

  async function acao(fn: () => Promise<void>) {
    setOcupado(true);
    setErroPainel(null);
    try {
      await fn();
    } catch (e) {
      console.error("Batch panel action failed", e);
      setErroPainel(e instanceof ErroPorta ? e.message : "A ação não foi concluída.");
    } finally {
      setOcupado(false);
    }
  }

  const atual = aberto !== null ? (resultados[aberto] ?? null) : null;

  return (
    <div className="flex flex-col gap-5">
      {fase === "vazio" || fase === "lendo" ? (
        <section aria-labelledby="lote-envio" className="rounded-3 border border-line bg-surface p-4 md:p-6">
          <h2 id="lote-envio" className="type-h2 text-text">
            Enviar planilha de pedidos
          </h2>
          <p className="mt-1 max-w-[72ch] text-body text-muted">
            Uma solicitação por linha. Cada linha passa pelo mesmo fluxo do cadastro individual: classe, atributos, checagem de duplicidade e decisão.
          </p>
          <label className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-3 border border-dashed border-line-strong px-4 py-6 text-center transition-colors duration-(--d-fast) hover:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <FileXlsIcon size={28} aria-hidden className="text-accent" />
            <span className="text-body font-semibold text-text">{fase === "lendo" ? "Lendo a planilha…" : "Escolher arquivo .xlsx ou .csv"}</span>
            <span className="text-caption text-muted">
              Colunas: <span className="type-code">ID_PEDIDO</span>, <span className="type-code">TEXTO_SOLICITACAO</span>; também lidas{" "}
              <span className="type-code">CENTRO, AREA_SOLICITANTE, CANAL, URGENCIA, TIPO_ANEXO, CONTEUDO_ANEXO</span>
            </span>
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              disabled={fase === "lendo" || !portas}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void carregar(f.name, () => lerArquivo(f));
                e.target.value = "";
              }}
            />
          </label>
          {portas?.modo === "mock" ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                icone={<TableIcon size={16} aria-hidden />}
                disabled={fase === "lendo"}
                onClick={() => {
                  const exemplo = portas.lote.exemplo();
                  if (exemplo) void carregar("02_pedidos_cadastro (desafio)", () => exemplo);
                }}
              >
                Usar os 520 pedidos do desafio
              </Button>
              <span className="text-caption text-muted">Planilha 02_pedidos_cadastro, como entregue.</span>
            </div>
          ) : null}
          {erro ? (
            <p role="alert" className="mt-3 flex items-center gap-1.5 text-body text-danger">
              <WarningCircleIcon size={16} weight="bold" aria-hidden />
              {erro}
            </p>
          ) : null}
        </section>
      ) : (
        <>
          <section aria-labelledby="lote-progresso" className="flex flex-col gap-3 rounded-3 border border-line bg-surface p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="lote-progresso" className="type-h2 text-text">
                  {fase === "processando" ? "Processando o lote" : "Lote processado"}
                </h2>
                <p className="type-code mt-0.5 truncate text-muted">{origem}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {fase === "processando" ? (
                  <Button
                    icone={<StopIcon size={16} aria-hidden />}
                    onClick={() => {
                      controle.current?.abort();
                      setFase("concluido");
                    }}
                  >
                    Parar
                  </Button>
                ) : null}
                <Button
                  icone={<DownloadSimpleIcon size={16} aria-hidden />}
                  onClick={() => {
                    const url = URL.createObjectURL(new Blob(["﻿", csv(resultados, linhas)], { type: "text/csv" }));
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "resultado-lote.csv";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Exportar resultado
                </Button>
                <Button
                  variante="ghost"
                  onClick={() => {
                    controle.current?.abort();
                    setFase("vazio");
                    setLinhas([]);
                    setResultados([]);
                  }}
                >
                  Novo lote
                </Button>
              </div>
            </div>
            <div role="progressbar" aria-label="Linhas processadas" aria-valuemin={0} aria-valuemax={linhas.length} aria-valuenow={feitos} className="h-1.5 overflow-hidden rounded-full bg-line">
              <motion.div
                className="h-full w-full origin-left rounded-full bg-accent"
                animate={{ scaleX: linhas.length ? feitos / linhas.length : 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <p className="num type-code text-muted" aria-live="polite">
              <span className="text-text">{feitos}</span> de {linhas.length} pedidos
            </p>
          </section>

          <Contadores contagem={contagem} total={linhas.length} filtro={filtro} aoFiltrar={setFiltro} />

          <TabelaLote
            itens={itens}
            aoAbrir={(i) => {
              setErroPainel(null);
              setAberto(i);
            }}
          />
        </>
      )}

      <PainelItem
        resultado={atual}
        repetidos={atual?.familia ? (familias.get(atual.familia) ?? 0) : 0}
        ocupado={ocupado}
        erro={erroPainel}
        aoFechar={() => setAberto(null)}
        aoReprocessar={(complemento) =>
          void acao(async () => {
            if (!portas || aberto === null || !atual) return;
            const r = await portas.lote.processar(atual.linha, complemento, undefined);
            atualizar(aberto, { ...r, resolucao: r.status === "FALTA_INFORMACAO" ? null : "Reprocessado com as respostas da cadastrista" });
          })
        }
        aoUsar={(c: Candidato) =>
          void acao(async () => {
            if (!portas || aberto === null || !atual?.checagem) return;
            await portas.cadastro.usarCodigo(atual.checagem.checagem, c.material.CODIGO_MATERIAL, "Confirmado pela cadastrista no lote");
            atualizar(aberto, {
              ...atual,
              status: "JA_EXISTE",
              codigo: c.material.CODIGO_MATERIAL,
              mensagem: `Usar ${c.material.CODIGO_MATERIAL}`,
              resolucao: `É este: ${c.material.CODIGO_MATERIAL}, confirmado pela cadastrista`,
            });
          })
        }
        aoCadastrarDiferente={(c, justificativa) =>
          void acao(async () => {
            if (!portas || aberto === null || !atual?.checagem || !atual.especificacao) return;
            const r = await portas.cadastro.cadastrar(atual.checagem.checagem, atual.especificacao, solicitacao(atual.linha), {
              codigo: c.material.CODIGO_MATERIAL,
              justificativa,
            });
            const codigo = r.registro.CODIGO_MATERIAL.valor;
            atualizar(aberto, { ...atual, status: "CADASTRADO", codigo, mensagem: `Código ${codigo}`, resolucao: `Diferente de ${c.material.CODIGO_MATERIAL}: ${justificativa}` });
          })
        }
        aoDevolver={(motivo) => {
          if (aberto === null || !atual) return;
          atualizar(aberto, { ...atual, resolucao: `Devolvido ao solicitante: ${motivo}` });
        }}
      />
    </div>
  );
}
