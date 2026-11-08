"use client";

import { BookOpenTextIcon, BroomIcon, FileXlsIcon, PlugsConnectedIcon, PlugsIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { Andamento } from "@/features/saneamento/Andamento";
import { EnvioArquivo, type EstadoEnvio } from "@/features/saneamento/EnvioArquivo";
import { EtapasSaneamento } from "@/features/saneamento/EtapasSaneamento";
import { Resultado } from "@/features/saneamento/Resultado";
import { usePortas } from "@/lib/api/portas";
import { ErroPorta, type FontesSaneamento, type ModoSaneamento, type PassoAgente, type Saneamento, type SaudeSaneamento } from "@/lib/api/tipos";

// The service answers in milliseconds; two seconds keeps the timeline lively without flooding it.
const INTERVALO_MS = 2000;
// sessionStorage key: a reload in the middle of a run resumes following it instead of losing it.
const CHAVE_SESSAO = "saneamento:atual";
const MODOS: Record<string, ModoSaneamento> = { "Com agente (IA)": "agente", "Direto, sem IA": "direto" };
const ROTULO_MODO = Object.fromEntries(Object.entries(MODOS).map(([r, m]) => [m, r])) as Record<ModoSaneamento, string>;

type Servico = { fase: "carregando" } | { fase: "ok"; saude: SaudeSaneamento } | { fase: "erro"; mensagem: string };

function lerSessao(): string | null {
  try {
    return sessionStorage.getItem(CHAVE_SESSAO);
  } catch {
    return null;
  }
}

function gravarSessao(id: string | null): void {
  try {
    if (id) sessionStorage.setItem(CHAVE_SESSAO, id);
    else sessionStorage.removeItem(CHAVE_SESSAO);
  } catch {
    // Private mode or blocked storage: the run still works, it just won't survive a reload.
  }
}

function mensagem(e: unknown, padrao: string): string {
  return e instanceof ErroPorta ? e.message : padrao;
}

function aberto(s: Saneamento | null): boolean {
  return s?.status === "na_fila" || s?.status === "executando";
}

function SituacaoServico({ servico }: { servico: Servico }) {
  if (servico.fase === "carregando") {
    return <span className="text-caption text-muted">Conectando ao serviço de saneamento…</span>;
  }
  if (servico.fase === "erro") {
    return (
      <span className="inline-flex max-w-full items-start gap-1.5 rounded-1 border border-danger/40 bg-danger-wash px-2 py-1 text-caption font-semibold text-danger">
        <PlugsIcon size={14} weight="bold" aria-hidden className="mt-px shrink-0" />
        <span>{servico.mensagem}</span>
      </span>
    );
  }
  const { saude } = servico;
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-1 border border-ok/40 bg-ok-wash px-2 text-caption font-semibold text-ok">
      <PlugsConnectedIcon size={14} weight="bold" aria-hidden />
      <span>
        Conectado ao saneamento-service <span className="type-code">{saude.versao}</span>
      </span>
    </span>
  );
}

export function SaneamentoBase() {
  const portas = usePortas();
  const porta = portas?.saneamento ?? null;
  const [servico, setServico] = useState<Servico>({ fase: "carregando" });
  const [base, setBase] = useState<EstadoEnvio>({ fase: "vazio" });
  const [pdm, setPdm] = useState<EstadoEnvio>({ fase: "vazio" });
  const [fontes, setFontes] = useState<FontesSaneamento | null>(null);
  const [modo, setModo] = useState<ModoSaneamento>("agente");
  const [execucao, setExecucao] = useState<Saneamento | null>(null);
  const [passos, setPassos] = useState<PassoAgente[]>([]);
  const [iniciando, setIniciando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const controle = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!porta) return;
    const c = new AbortController();
    porta
      .saude(c.signal)
      .then((saude) => setServico({ fase: "ok", saude }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setServico({ fase: "erro", mensagem: mensagem(e, "O serviço de saneamento não respondeu.") });
      });
    porta.fontes(c.signal).then((value) => {
      setFontes(value);
      const escolher = (uri: string): EstadoEnvio => ({ fase: "enviado", arquivo: { caminho: uri, nome: uri.split("/").pop() ?? uri, bytes: 0 } });
      if (value.base) setBase(escolher(value.base));
      if (value.pdm) setPdm(escolher(value.pdm));
    }).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) setErro(mensagem(error, "Não foi possível carregar as fontes."));
    });
    const anterior = lerSessao();
    if (anterior) {
      porta
        .consultar(anterior, c.signal)
        .then(setExecucao)
        .catch(() => gravarSessao(null)); // gone after a service restart without audit: start fresh
    }
    return () => c.abort();
  }, [porta]);

  // Follows an open run: status and, in agent mode, the audited steps.
  const id = execucao?.id ?? null;
  const emCurso = aberto(execucao);
  const modoExecucao = execucao?.modo ?? null;
  useEffect(() => {
    if (!porta || !id || !emCurso) return;
    const c = new AbortController();
    controle.current = c;
    let t: ReturnType<typeof setTimeout> | undefined;
    const consultar = async () => {
      try {
        const [s, p] = await Promise.all([
          porta.consultar(id, c.signal),
          modoExecucao === "agente" ? porta.passos(id, c.signal) : Promise.resolve<PassoAgente[]>([]),
        ]);
        setPassos(p);
        setExecucao(s);
        if (aberto(s)) t = setTimeout(consultar, INTERVALO_MS);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        // A blip in the network should not end the follow-up: show it and keep trying.
        setErro(mensagem(e, "Falha ao consultar o saneamento."));
        t = setTimeout(consultar, INTERVALO_MS * 2);
      }
    };
    void consultar();
    return () => {
      c.abort();
      clearTimeout(t);
    };
  }, [porta, id, emCurso, modoExecucao]);

  const enviar = useCallback(
    async (arquivo: File, definir: (e: EstadoEnvio) => void) => {
      if (!porta) return;
      definir({ fase: "enviando", nome: arquivo.name });
      try {
        definir({ fase: "enviado", arquivo: await porta.enviarArquivo(arquivo) });
      } catch (e) {
        definir({ fase: "erro", nome: arquivo.name, mensagem: mensagem(e, "Não foi possível enviar o arquivo.") });
      }
    },
    [porta],
  );

  async function sanitizar() {
    if (!porta || base.fase !== "enviado" || pdm.fase !== "enviado") return;
    setIniciando(true);
    setErro(null);
    setPassos([]);
    try {
      const s = await porta.iniciar({ entrada: base.arquivo.caminho, pdm: pdm.arquivo.caminho, modo });
      gravarSessao(s.id);
      setExecucao(s);
    } catch (e) {
      setErro(mensagem(e, "Não foi possível iniciar o saneamento."));
    } finally {
      setIniciando(false);
    }
  }

  function novo() {
    controle.current?.abort();
    gravarSessao(null);
    setExecucao(null);
    setPassos([]);
    setErro(null);

  }

  function tentarDeNovo() {
    gravarSessao(null);
    setExecucao(null);
    setPassos([]);
    setErro(null);
  }

  const semChave = modo === "agente" && servico.fase === "ok" && !servico.saude.chaveConfigurada;
  const pronto = base.fase === "enviado" && pdm.fase === "enviado" && servico.fase === "ok" && !semChave;
  const etapa = execucao === null ? 0 : aberto(execucao) ? 1 : 2;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="type-h1 text-text">Saneamento da base</h1>
          <p className="mt-1 max-w-[72ch] text-body text-muted">
            Compare a base de materiais com a PDM, revise propostas de consolidação e baixe a base sanitizada com o mapa de códigos e a fila de
            revisão humana.
          </p>
        </div>
        <SituacaoServico servico={servico} />
      </div>

      <EtapasSaneamento atual={etapa} />

      {execucao === null ? (
        <section aria-labelledby="saneamento-arquivos-entrada" className="flex flex-col gap-5 rounded-3 border border-line bg-surface p-4 md:p-6">
          <div>
            <h2 id="saneamento-arquivos-entrada" className="type-h2 text-text">
              Arquivos de entrada
            </h2>
            <p className="mt-1 max-w-[72ch] text-body text-muted">
              Os arquivos vão para o saneamento-service e não alteram nenhuma base. Cada cadastro é comparado pela regra 10 da PDM: só é unido a outro
              quando a classe e os atributos obrigatórios são iguais.
            </p>
          </div>
          {fontes && !fontes.envio_permitido ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {([{ titulo: "Base de materiais", lista: fontes.bases, estado: base, definir: setBase }, { titulo: "PDM", lista: fontes.pdms, estado: pdm, definir: setPdm }]).map((item) => <label key={item.titulo} className="flex min-w-0 flex-col gap-2 text-body">
              <span>{item.titulo}</span>
              <select className="rounded-1 border border-line bg-surface p-2" value={item.estado.fase === "enviado" ? item.estado.arquivo.caminho : ""} onChange={(event) => item.definir({ fase: "enviado", arquivo: { caminho: event.target.value, nome: event.target.value.split("/").pop() ?? "", bytes: 0 } })}>
                {!item.lista.length && <option value="">Nenhuma fonte disponível</option>}
                {item.lista.map((uri) => <option key={uri} value={uri}>{uri.split("/").slice(-2).join("/")}</option>)}
              </select>
              <span className="type-code break-all text-caption text-muted">{item.estado.fase === "enviado" ? item.estado.arquivo.caminho : ""}</span>
            </label>)}
          </div> : fontes?.envio_permitido ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <EnvioArquivo
              id="arquivo-base"
              titulo="Base de materiais"
              descricao={
                <>
                  Planilha <span className="type-code">.xlsx</span> ou <span className="type-code">.csv</span> com{" "}
                  <span className="type-code">CODIGO_MATERIAL</span> e <span className="type-code">DESCRICAO_LONGA</span>
                </>
              }
              icone={<FileXlsIcon size={24} aria-hidden />}
              aceita=".xlsx,.csv"
              estado={base}
              desabilitado={!porta || servico.fase === "erro"}
              aoEscolher={(f) => void enviar(f, setBase)}
            />
            <EnvioArquivo
              id="arquivo-pdm"
              titulo="PDM (padrão descritivo de materiais)"
              descricao={
                <>
                  Planilha <span className="type-code">.xlsx</span> com as abas <span className="type-code">CLASSES</span>,{" "}
                  <span className="type-code">ATRIBUTOS</span> e as listas de substantivos
                </>
              }
              icone={<BookOpenTextIcon size={24} aria-hidden />}
              aceita=".xlsx"
              estado={pdm}
              desabilitado={!porta || servico.fase === "erro"}
              aoEscolher={(f) => void enviar(f, setPdm)}
            />
          </div> : <p role="status">Carregando fontes disponíveis…</p>}

          <Button variante="secondary" onClick={async () => {
            try { const result = await porta?.consolidar(); if (result) { setErro(null); setServico({ fase: "carregando" }); const value = await porta!.saude(); setServico({ fase: "ok", saude: value }); const source = await porta!.fontes(); setFontes(source); if (source.base) setBase({ fase: "enviado", arquivo: { caminho: source.base, nome: "Base vigente", bytes: 0 } }); } }
            catch (error) { setErro(mensagem(error, "Não foi possível consolidar os cadastros.")); }
          }}>Consolidar novos cadastros aprovados</Button>
          <Segmented
            nome="modo-saneamento"
            rotulo="Como sanear"
            opcoes={Object.keys(MODOS)}
            valor={ROTULO_MODO[modo]}
            onChange={(v) => setModo(MODOS[v] ?? "agente")}
            descricao={
              modo === "agente"
                ? `O agente${servico.fase === "ok" && servico.saude.provedorPadrao ? ` (${servico.saude.provedorPadrao})` : ""} escolhe as ferramentas, confere o resultado e escreve o resumo. A decisão de cada par continua sendo da regra 10.`
                : "Roda o mesmo saneamento sem modelo de linguagem: útil sem chave de API."
            }
          />

          {semChave ? (
            <p role="alert" className="flex items-start gap-1.5 text-body text-warn">
              <WarningCircleIcon size={16} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
              <span>
                O saneamento-service está sem chave de API para o provedor <span className="type-code">{servico.saude.provedorPadrao}</span>. Use o modo
                direto ou configure a chave no serviço.
              </span>
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <Button variante="primary" icone={<BroomIcon size={18} aria-hidden />} carregando={iniciando} disabled={!pronto} onClick={() => void sanitizar()}>
              Sanitizar
            </Button>
            <span className="text-caption text-muted">
              {base.fase !== "enviado" || pdm.fase !== "enviado"
                ? "Selecione a base e a PDM para sanitizar."
                : "O tempo varia conforme o tamanho da base e a capacidade disponível. Acompanhe a execução nesta tela."}
            </span>
          </div>
        </section>
      ) : aberto(execucao) ? (
        <Andamento execucao={execucao} passos={passos} />
      ) : (
        <Resultado execucao={execucao} aoNovo={novo} aoTentarDeNovo={tentarDeNovo} />
      )}

      {erro ? (
        <p role="alert" className="flex items-center gap-1.5 text-body text-danger">
          <WarningCircleIcon size={16} weight="bold" aria-hidden />
          {erro}
        </p>
      ) : null}
    </div>
  );
}
