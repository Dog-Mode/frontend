"use client";

import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { OriginTag } from "@/components/ui/OriginTag";
import { AtributosSection } from "@/features/cadastro/AtributosSection";
import { ClassSearch } from "@/features/cadastro/ClassSearch";
import { Desfecho } from "@/features/cadastro/Desfecho";
import { Duplicidade } from "@/features/cadastro/Duplicidade";
import { Etapa } from "@/features/cadastro/Etapa";
import { ESTADO_INICIAL, derivar, reducer } from "@/features/cadastro/estado";
import { QualityGate } from "@/features/cadastro/QualityGate";
import { SolicitacaoSection } from "@/features/cadastro/SolicitacaoSection";
import { SpecStrip } from "@/features/cadastro/SpecStrip";
import { PedidoAssistido } from "@/features/cadastro/PedidoAssistido";
import { usePortas } from "@/lib/api/portas";
import { ErroPorta, type Candidato, type DiferenteDe, type Solicitacao } from "@/lib/api/tipos";
import { rotuloClasse, subtipos } from "@/lib/pdm/classe";
import { segmentos } from "@/lib/pdm/descricao";

// Long enough to let a value be typed in full, short enough to feel live.
const ESPERA_CHECAGEM_MS = 700;

function mensagem(e: unknown, padrao: string): { codigo: string; mensagem: string } {
  if (e instanceof ErroPorta) return { codigo: e.codigo, mensagem: e.message };
  console.error(padrao, e);
  return { codigo: "ERRO", mensagem: padrao };
}

export function CadastroIndividual() {
  const portas = usePortas();
  if (portas?.modo === "api" && portas.pedidos && !portas.testePdmLocal) return <PedidoAssistido porta={portas.pedidos} />;
  return <FormularioCadastro />;
}

function FormularioCadastro() {
  const portas = usePortas();
  const [estado, despachar] = useReducer(reducer, ESTADO_INICIAL);
  const derivado = useMemo(() => derivar(estado), [estado]);
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [trocandoClasse, setTrocandoClasse] = useState(false);
  const controle = useRef<AbortController | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  const solicitacao: Solicitacao = {
    centro: estado.solicitacao.centro,
    area: estado.solicitacao.area,
    urgencia: estado.solicitacao.urgencia || "NORMAL",
    justificativa: estado.solicitacao.justificativa,
    anexo: estado.solicitacao.anexo,
  };

  const checar = useCallback(() => {
    if (!portas || portas.testePdmLocal || !derivado.especificacao || !derivado.prontoParaChecar) return;
    controle.current?.abort();
    const atual = new AbortController();
    controle.current = atual;
    const chave = derivado.chave;
    setErroAcao(null);
    despachar({ tipo: "checagem_inicio", chave });
    portas.cadastro
      .checarDuplicidade(derivado.especificacao, solicitacao, (progresso) => despachar({ tipo: "checagem_progresso", chave, progresso }), atual.signal)
      .then((resultado) => despachar({ tipo: "checagem_fim", chave, resultado }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        const m = mensagem(e, "A checagem de duplicidade não foi concluída. Tente de novo.");
        despachar({ tipo: "checagem_erro", chave, ...m });
      });
    // solicitacao is rebuilt every render from estado; derivado.chave captures what matters for the check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portas, derivado.chave, derivado.prontoParaChecar]);

  useEffect(() => {
    if (estado.desfecho || !derivado.prontoParaChecar || estado.checagem.fase !== "ocioso") return;
    const t = setTimeout(checar, ESPERA_CHECAGEM_MS);
    return () => clearTimeout(t);
  }, [estado.desfecho, estado.checagem.fase, derivado.prontoParaChecar, derivado.chave, checar]);

  useEffect(() => () => controle.current?.abort(), []);

  const bloqueioCadastro = !derivado.solicitacaoCompleta
    ? "Complete os dados da solicitação (etapa 1) para cadastrar."
    : derivado.ncm && derivado.ncm.estado !== "derivado"
      ? "NCM aguardando definição: o cadastro fica bloqueado até o fiscal decidir."
      : null;

  const checagemId = estado.checagem.fase === "resultado" ? estado.checagem.resultado.checagem : null;

  async function usar(c: Candidato, justificativa: string | null) {
    if (!portas || !checagemId) return;
    setOcupado(true);
    setErroAcao(null);
    try {
      const dados = await portas.cadastro.usarCodigo(checagemId, c.material.CODIGO_MATERIAL, justificativa);
      despachar({ tipo: "desfecho", desfecho: { tipo: "codigo_usado", dados, material: c.material } });
      topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setErroAcao(mensagem(e, "Não foi possível registrar o uso do código.").mensagem);
    } finally {
      setOcupado(false);
    }
  }

  async function cadastrar(diferenteDe: DiferenteDe | null) {
    if (!portas || !checagemId || !derivado.especificacao) return;
    setOcupado(true);
    setErroAcao(null);
    try {
      const dados = await portas.cadastro.cadastrar(checagemId, derivado.especificacao, solicitacao, diferenteDe);
      despachar({ tipo: "desfecho", desfecho: { tipo: "cadastrado", dados } });
      topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setErroAcao(mensagem(e, "O cadastro não foi gravado.").mensagem);
    } finally {
      setOcupado(false);
    }
  }

  const classe = estado.classe;
  const sub = classe ? subtipos(classe) : null;
  const segs = classe ? segmentos(classe, derivado.valores, estado.subtipo) : [];
  const solicitacaoOk = derivado.solicitacaoCompleta;

  return (
    <div ref={topo} className="scroll-mt-24 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4">
        {portas?.testePdmLocal && <p role="status" className="rounded border border-line p-3 text-body">Teste local: busca real do Rag-Tools sobre o snapshot PDM do desafio. Somente leitura; cadastro e gravação indisponíveis.</p>}
        {estado.desfecho ? (
          <Desfecho
            desfecho={estado.desfecho}
            aoNovo={() => {
              despachar({ tipo: "recomecar" });
              setTrocandoClasse(false);
              topo.current?.scrollIntoView({ block: "start" });
            }}
          />
        ) : (
          <>
            <SpecStrip segmentos={segs} longa={derivado.longa} curta={derivado.curta} />

            <Etapa numero={1} titulo="Dados da solicitação" descricao="Quem pede, onde será usado e por quê." concluida={solicitacaoOk}>
              <SolicitacaoSection dados={estado.solicitacao} despachar={despachar} />
            </Etapa>

            <Etapa
              numero={2}
              titulo="Classe PDM"
              descricao="A classe define os atributos, a unidade, o grupo e o NCM."
              concluida={Boolean(classe) && !derivado.precisaSubtipo}
            >
              {classe && !trocandoClasse ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2 border border-accent/50 bg-accent-wash px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="type-code text-[12px] text-muted">{classe.id}</span>
                        <OriginTag origem="pdm" detalhe={`aba ${classe.fonte.aba}, linha ${classe.fonte.linha}`} />
                      </div>
                      <p className="type-h3 mt-1 text-text">{rotuloClasse(classe)}</p>
                      <p className="text-caption text-muted">
                        Identidade por {classe.porReferencia ? "fabricante e referência" : "especificação técnica"}
                      </p>
                    </div>
                    <Button variante="ghost" tamanho="sm" icone={<ArrowsClockwiseIcon size={14} aria-hidden />} onClick={() => setTrocandoClasse(true)}>
                      Trocar classe
                    </Button>
                  </div>
                  {sub ? (
                    <Field
                      id="subtipo"
                      rotulo={sub.tipo === "SUBSTANTIVO" ? "Substantivo" : "Tipo"}
                      obrigatorio
                      dica={sub.tipo === "SUBSTANTIVO" ? `${sub.opcoes.length} substantivos da classe no PDM` : "O tipo define o NCM da classe"}
                    >
                      <Select
                        id="subtipo"
                        value={estado.subtipo ?? ""}
                        onChange={(e) => despachar({ tipo: "subtipo", subtipo: e.target.value || null })}
                        className="font-mono text-[14px]"
                        aria-describedby="subtipo-dica"
                      >
                        <option value="">Selecione</option>
                        {sub.opcoes.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <ClassSearch
                    focar={trocandoClasse}
                    onEscolher={(c) => {
                      despachar({ tipo: "classe", classe: c });
                      setTrocandoClasse(false);
                    }}
                  />
                  {trocandoClasse ? (
                    <div>
                      <Button variante="ghost" tamanho="sm" onClick={() => setTrocandoClasse(false)}>
                        Manter {classe?.id}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </Etapa>

            <Etapa
              numero={3}
              titulo="Atributos da classe"
              descricao="Valores de lista ficam presos ao PDM; valores livres seguem o formato indicado."
              concluida={Boolean(classe) && derivado.pendentes.length === 0 && derivado.errosFormato.length === 0 && !derivado.precisaSubtipo}
            >
              {classe && derivado.ncm ? (
                <AtributosSection classe={classe} estado={estado} atributos={derivado.atributos} ncm={derivado.ncm} despachar={despachar} />
              ) : (
                <p className="text-body text-muted">Os atributos aparecem quando a classe for escolhida.</p>
              )}
            </Etapa>

            <Etapa
              id="checagem"
              numero={4}
              titulo="Checagem de duplicidade"
              descricao="Compara os atributos decisivos com a base. Texto parecido não prova que é o mesmo material."
              concluida={estado.checagem.fase === "resultado"}
              extra={
                estado.checagem.fase === "resultado" || estado.checagem.fase === "erro" ? (
                  <Button variante="ghost" tamanho="sm" icone={<ArrowsClockwiseIcon size={14} aria-hidden />} onClick={checar}>
                    Checar de novo
                  </Button>
                ) : null
              }
            >
              <Duplicidade
                checagem={estado.checagem}
                pronto={derivado.prontoParaChecar && !portas?.testePdmLocal}
                pendentes={[...(derivado.precisaSubtipo ? ["SUBTIPO"] : []), ...derivado.pendentes, ...derivado.errosFormato]}
                ocupado={ocupado}
                erroAcao={erroAcao}
                bloqueioCadastro={bloqueioCadastro}
                aoRefazer={checar}
                aoUsar={(c, j) => void usar(c, j)}
                aoCadastrar={(d) => void cadastrar(d)}
              />
            </Etapa>
          </>
        )}
      </div>
      <QualityGate estado={estado} derivado={derivado} />
    </div>
  );
}
