/**
 * Mock adapter: implements every port with the challenge data (src/mocks/dados, see
 * scripts/gerar_dados_mock.py). Writes live only in memory for the browser session, so a material
 * registered here is found again by the next duplicate check, and nothing reaches a real base.
 */

import type {
  Cadastrado,
  CodigoUsado,
  DiferenteDe,
  Especificacao,
  LinhaPlanilha,
  MaterialBase,
  Portas,
  RegistroCadastrado,
  ResultadoDuplicidade,
  ResultadoLinha,
  Solicitacao,
} from "@/lib/api/tipos";
import { criarPortaSaneamento } from "@/lib/api/saneamento-api";
import { ErroPorta } from "@/lib/api/tipos";
import type { Pdm } from "@/lib/pdm/types";
import { buscarClasses } from "@/mocks/busca-classes";
import { checar, type RegistroMock } from "@/mocks/duplicidade";
import { processarLinha } from "@/mocks/lote";

/** Identity the gateway would forward; here it is a fixed, clearly simulated user. */
export const USUARIO_MOCK = "cadastrista.simulada";

interface MaterialJson {
  codigo: string;
  descricaoCurta: string | null;
  descricaoLonga: string | null;
  unidade: string | null;
  ncm: string | null;
  grupo: string | null;
  fabricante: string | null;
  referencia: string | null;
  centro: string | null;
  status: string | null;
  dataCriacao: string | null;
  usuarioCriacao: string | null;
  estoque: string | null;
  textoBusca: string | null;
  idPdm: string | null;
  registroReal: boolean;
}

let pdmPromessa: Promise<Pdm> | null = null;
let basePromessa: Promise<RegistroMock[]> | null = null;
const checagens = new Map<string, ResultadoDuplicidade>();

function carregarPdm(): Promise<Pdm> {
  pdmPromessa ??= import("@/mocks/dados/pdm.json").then((m) => m.default as unknown as Pdm);
  return pdmPromessa;
}

function paraMaterial(m: MaterialJson): MaterialBase {
  return {
    CODIGO_MATERIAL: m.codigo,
    DESCRICAO_CURTA: m.descricaoCurta,
    DESCRICAO_LONGA: m.descricaoLonga,
    UNIDADE_MEDIDA: m.unidade,
    NCM: m.ncm,
    GRUPO_MERCADORIA: m.grupo,
    FABRICANTE: m.fabricante,
    REFERENCIA_FABRICANTE: m.referencia,
    CENTRO: m.centro,
    STATUS: m.status,
    DATA_CRIACAO: m.dataCriacao,
    USUARIO_CRIACAO: m.usuarioCriacao,
    ESTOQUE_ATUAL: m.estoque,
  };
}

function carregarBase(): Promise<RegistroMock[]> {
  basePromessa ??= import("@/mocks/dados/materiais.json").then((m) =>
    (m.default.materiais as MaterialJson[]).map((j) => ({
      material: paraMaterial(j),
      idPdm: j.idPdm,
      textoBusca: j.textoBusca ?? j.descricaoLonga ?? "",
      registroReal: j.registroReal,
    })),
  );
  return basePromessa;
}

function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) return reject(new DOMException("cancelado", "AbortError"));
    const t = setTimeout(resolve, ms);
    sinal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("cancelado", "AbortError"));
      },
      { once: true },
    );
  });
}

function novoId(prefixo: string): string {
  return `${prefixo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

/** 8 digits, checked against every code in the base sample and in this session. */
function gerarCodigo(base: RegistroMock[]): string {
  const usados = new Set(base.map((r) => r.material.CODIGO_MATERIAL));
  for (;;) {
    const codigo = String(10_000_000 + Math.floor(Math.random() * 90_000_000));
    if (!usados.has(codigo)) return codigo;
  }
}

function hojeIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function registroDe(codigo: string, e: Especificacao, s: Solicitacao): RegistroCadastrado {
  return {
    CODIGO_MATERIAL: { valor: codigo, origem: "sistema", regra: "8 dígitos, conferido para não repetir" },
    DESCRICAO_CURTA: { valor: e.descricaoCurta, origem: "sistema", regra: "montada dos atributos, até 40 caracteres" },
    DESCRICAO_LONGA: { valor: e.descricaoLonga, origem: "sistema", regra: "formato PDM: SUBSTANTIVO QUALIFICADOR; ATRIBUTO: VALOR" },
    UNIDADE_MEDIDA: { valor: e.unidade, origem: "pdm", regra: "UNIDADE_PADRAO da classe" },
    NCM: { valor: e.ncm, origem: "pdm", regra: "aba NCM_REFERENCIA; validação fiscal pendente" },
    GRUPO_MERCADORIA: { valor: e.grupo, origem: "pdm", regra: "GRUPO_MERCADORIA da classe" },
    FABRICANTE: { valor: e.fabricante, origem: "formulario", regra: e.classe.porReferencia ? "obrigatório na classe" : "complementar (regra 8)" },
    REFERENCIA_FABRICANTE: {
      valor: e.referenciaFabricante,
      origem: "formulario",
      regra: e.classe.porReferencia ? "obrigatório na classe" : "complementar (regra 8)",
    },
    CENTRO: { valor: s.centro, origem: "formulario", regra: "centro solicitante" },
    STATUS: { valor: "ATIVO", origem: "sistema", regra: "todo material novo entra ATIVO" },
    DATA_CRIACAO: { valor: hojeIso(), origem: "sistema", regra: "data da gravação" },
    USUARIO_CRIACAO: { valor: USUARIO_MOCK, origem: "identidade", regra: "usuário vindo do gateway (simulado)" },
    ESTOQUE_ATUAL: { valor: "0", origem: "sistema", regra: "material sem movimentação" },
  };
}

export function criarPortasMock(): Portas {
  return {
    modo: "mock",
    pdm: { carregar: carregarPdm },
    buscaClasses: {
      async buscar(texto, sinal) {
        const pdm = await carregarPdm();
        await esperar(260 + Math.random() * 160, sinal);
        return buscarClasses(pdm.classes, texto);
      },
    },
    cadastro: {
      async checarDuplicidade(e, _solicitacao, aoProgredir, sinal) {
        const base = await carregarBase();
        const checagem = novoId("CHK");
        const resultado = await checar(e, base, checagem, {
          aoProgredir: (consultados, total, candidatos) =>
            aoProgredir({ consultados, total, candidatos, unidade: "registros", rotulo: e.classe.id }),
          esperar: (ms) => esperar(ms, sinal),
          sinal,
        });
        checagens.set(checagem, resultado);
        return resultado;
      },
      async cadastrar(checagem, e, s, diferenteDe: DiferenteDe | null): Promise<Cadastrado> {
        const anterior = checagens.get(checagem);
        if (!anterior) throw new ErroPorta("CHECAGEM_DESCONHECIDA", "Refaça a checagem de duplicidade antes de cadastrar.");
        if (anterior.tipo === "JA_EXISTE") {
          throw new ErroPorta("JA_EXISTE", "Este material já existe na base. Use o código encontrado.");
        }
        if (anterior.tipo === "POSSIVEL_DUPLICATA" && !diferenteDe?.justificativa.trim()) {
          throw new ErroPorta("JUSTIFICATIVA_OBRIGATORIA", "Explique por que o material é diferente do candidato.");
        }
        if (!e.ncm) throw new ErroPorta("NCM_PENDENTE", "O NCM depende do fiscal. Cadastro bloqueado até a definição.");
        const base = await carregarBase();
        await esperar(500);
        const registro = gravar(base, e, s);
        checagens.delete(checagem);
        return {
          registro,
          decisao: {
            saida: "CADASTRADO",
            justificativa: diferenteDe?.justificativa ?? null,
            codigoComparado: diferenteDe?.codigo ?? null,
            responsavel: USUARIO_MOCK,
            registradoEm: new Date().toISOString(),
          },
        };
      },
      async usarCodigo(checagem, codigo, justificativa): Promise<CodigoUsado> {
        if (!checagens.has(checagem)) throw new ErroPorta("CHECAGEM_DESCONHECIDA", "Refaça a checagem de duplicidade.");
        await esperar(300);
        checagens.delete(checagem);
        return { codigo, responsavel: USUARIO_MOCK, registradoEm: new Date().toISOString(), justificativa };
      },
    },
    lote: {
      async processar(linha: LinhaPlanilha, complemento, sinal): Promise<ResultadoLinha> {
        const [pdm, base] = await Promise.all([carregarPdm(), carregarBase()]);
        await esperar(8 + Math.random() * 14, sinal);
        const checagem = novoId("LOT");
        const { gravar: deveGravar, ...r } = await processarLinha(linha, complemento, { pdm, base, checagem });
        if (r.checagem) checagens.set(checagem, r.checagem);
        if (deveGravar && r.especificacao) {
          // The spreadsheet is the cadastrista's own batch: a complete, unique row is written
          // like "Cadastrar material" in the individual screen, with the same evidence trail.
          const registro = gravar(base, r.especificacao, solicitacaoDaLinha(linha));
          const codigo = registro.CODIGO_MATERIAL.valor;
          return { ...r, codigo, mensagem: `Código ${codigo}` };
        }
        const codigo = r.checagem?.tipo === "JA_EXISTE" ? r.checagem.candidato.material.CODIGO_MATERIAL : null;
        return { ...r, codigo };
      },
      exemplo: () =>
        import("@/mocks/dados/pedidos.json").then((m) =>
          (m.default.pedidos as PedidoJson[]).map((p, i) => ({
            linha: i + 2,
            id: p.id,
            centro: p.centro ?? "",
            area: p.area ?? "",
            canal: p.canal ?? "PLANILHA",
            urgencia: p.urgencia ?? "NORMAL",
            texto: p.texto ?? "",
            tipoAnexo: p.tipoAnexo ?? "",
            conteudoAnexo: p.conteudoAnexo ?? "",
          })),
        ),
    },
    // No cleansing mock: inventing a result would break the "real challenge data only" rule, so the
    // screen always talks to the saneamento-service (or says it is not configured).
    saneamento: criarPortaSaneamento(),
  };
}

interface PedidoJson {
  id: string;
  centro: string | null;
  area: string | null;
  canal: string | null;
  urgencia: string | null;
  texto: string | null;
  tipoAnexo: string | null;
  conteudoAnexo: string | null;
}

export function solicitacaoDaLinha(l: LinhaPlanilha): Solicitacao {
  const urgencia = l.urgencia === "ALTA" || l.urgencia === "EMERGENCIAL" ? l.urgencia : "NORMAL";
  return { centro: l.centro, area: l.area, urgencia, justificativa: l.texto, anexo: null };
}

/** Writes a material into the in-memory base so later checks find it; returns the base row. */
function gravar(base: RegistroMock[], e: Especificacao, s: Solicitacao): RegistroCadastrado {
  const codigo = gerarCodigo(base);
  const registro = registroDe(codigo, e, s);
  base.push({
    material: Object.fromEntries(Object.entries(registro).map(([k, c]) => [k, c.valor])) as unknown as MaterialBase,
    idPdm: e.classe.id,
    textoBusca: e.descricaoLonga,
    registroReal: false,
    atributos: { ...e.valores, ...(e.fabricante ? { FABRICANTE: e.fabricante } : {}) },
  });
  return registro;
}
