/**
 * Mock of the CADASTRO pipeline for one free-text request (batch rows).
 *
 * Mirrors the order of the cadastro-service: CLASSIFICA (with SERVICO and FORA_DO_PDM, and "in doubt,
 * FORA_DO_PDM"), Extrai (text + "Chave: valor" lines of the attachment), Normaliza, Busca similares and
 * DECIDE. The real service classifies and extracts with an LLM; here a lexical classifier and the
 * heuristic extractor stand in, so many rows honestly end in FALTA_INFORMACAO.
 */

import type { Especificacao, LinhaPlanilha, ResultadoLinha } from "@/lib/api/tipos";
import { CHAVE_SUBTIPO, obrigatoriosPendentes, rotuloClasse, subtipos } from "@/lib/pdm/classe";
import { descricaoCurta, descricaoLonga } from "@/lib/pdm/descricao";
import { conferirFormato } from "@/lib/pdm/formato";
import { derivarNcm } from "@/lib/pdm/ncm";
import { normalizar, tokens } from "@/lib/pdm/normaliza";
import type { ClassePdm, Pdm, ValoresAtributos } from "@/lib/pdm/types";
import { buscarClasses } from "@/mocks/busca-classes";
import { checar, type RegistroMock } from "@/mocks/duplicidade";
import { extrairAtributos } from "@/mocks/extrator";

// Requests in 02_pedidos_cadastro that are services, not materials (calibration, licences, repairs).
const SERVICO = /\b(SERVICO|LICENCA|CALIBRACAO|CONTRATACAO|MANUTENCAO (CORRETIVA|PREVENTIVA)|LOCACAO|CONSULTORIA|TREINAMENTO|ASSINATURA)\b/;

// Families of the same file with no PDM class; the key groups repeats (notebook 4×, cadeira 4×).
const FORA_DO_PDM: Array<[RegExp, string]> = [
  [/\bCADEIRA\b/, "CADEIRA"],
  [/\bNOTEBOOK\b/, "NOTEBOOK"],
  [/\bTONER\b/, "TONER"],
  [/\bCAFE\b/, "CAFE"],
  [/\bCAMISA\b/, "CAMISA"],
  [/\bGALAO\b|AGUA MINERAL/, "AGUA"],
  [/\bMESA\b/, "MESA"],
  [/\bBEBEDOURO\b/, "BEBEDOURO"],
];

// Floor for a class whose name the request already says; below it the match is noise.
const SIMILARIDADE_MINIMA = 0.12;

// Attachment keys seen in the requests that name a PDM attribute differently.
const CHAVES_ANEXO: Record<string, string> = {
  "CODIGO FABRICANTE": "REFERENCIA FABRICANTE",
  "PART NUMBER": "REFERENCIA FABRICANTE",
  EQUIPAMENTO: "MODELO EQUIPAMENTO",
};

export type Classificacao =
  | { tipo: "SERVICO" }
  | { tipo: "FORA_DO_PDM"; familia: string }
  | { tipo: "CLASSE"; classe: ClassePdm; similaridade: number };

const raiz = (t: string) => (t.length > 4 && t.endsWith("S") ? t.slice(0, -1) : t);

/** Words of the class name (and umbrella nouns): the request must name the item, not just a value. */
function palavrasDoNome(classe: ClassePdm): Set<string> {
  const nome = [classe.substantivo, classe.qualificador ?? "", rotuloClasse(classe)].flatMap((t) => tokens(t)).map(raiz).filter((t) => t.length > 2);
  // Umbrella nouns count whole, short ones included: "TE" is a pipe fitting (PDM050).
  const substantivos = classe.substantivos.flatMap((s) => [s, ...tokens(s)]).map(raiz);
  return new Set([...nome, ...substantivos]);
}

// Supplier catalogue lines in 02_pedidos_cadastro name the product in English ("Generic | Ball valve | ...").
const CATALOGO: Array<[RegExp, string]> = [
  [/\bHEX HEAD BOLT\b/, "PARAFUSO SEXTAVADO"],
  [/\bSOCKET HEAD CAP SCREW\b/, "PARAFUSO SEXTAVADO INTERNO"],
  [/\bHYDRAULIC HOSE ASSEMBLY\b/, "MANGUEIRA HIDRAULICA MONTADA"],
  [/\bO-RING\b/, "ANEL O-RING"],
  [/\bPIPE FITTING\b/, "CONEXAO"],
  [/\bBALL VALVE\b/, "VALVULA ESFERA"],
  [/\bGATE VALVE\b/, "VALVULA GAVETA"],
  [/\bCHECK VALVE\b/, "VALVULA RETENCAO"],
  [/\bELECTRIC CABLE\b/, "CABO ELETRICO"],
  [/\bOIL SEAL\b/, "RETENTOR"],
  [/\bSAFETY BOOT\b/, "CALCADO SEGURANCA"],
  [/\bPRESSURE GAUGE\b/, "MANOMETRO"],
  [/\bTWIST DRILL\b/, "BROCA HELICOIDAL"],
  [/\bSAFETY GLOVE\b/, "LUVA SEGURANCA"],
  [/\bSPHERICAL ROLLER BEARING\b/, "ROLAMENTO AUTOCOMPENSADOR ROLOS"],
  [/\bFLAT GASKET\b/, "JUNTA PLANA"],
];

export function classificar(pdm: Pdm, texto: string): Classificacao {
  let t = normalizar(texto).valor;
  for (const [re, pt] of CATALOGO) t = t.replace(re, `PRODUTO: ${pt}\n`);
  if (SERVICO.test(t)) return { tipo: "SERVICO" };
  const fora = FORA_DO_PDM.find(([re]) => re.test(t));
  if (fora) return { tipo: "FORA_DO_PDM", familia: fora[1] };
  // The attachment's PRODUTO line names the item better than a free sentence ("segue ficha anexa").
  const produto = t.match(/PRODUTO:\s*([^\n]+)/)?.[1];
  const termos = new Set(tokens(produto ?? t).map(raiz));
  const nomeia = (c: ClassePdm) => [...palavrasDoNome(c)].some((p) => termos.has(p));
  const melhor = buscarClasses(pdm.classes, produto ? `${produto} ${t}` : t, 8).find((s) => nomeia(s.classe));
  // In doubt between a class and FORA_DO_PDM, FORA_DO_PDM: never force a class by proximity.
  if (!melhor || melhor.similaridade < SIMILARIDADE_MINIMA) {
    // Only a product line gives a meaningful family; free sentences group as "SEM CLASSE".
    return { tipo: "FORA_DO_PDM", familia: produto ? tokens(produto).slice(0, 2).join(" ") : "SEM CLASSE" };
  }
  return { tipo: "CLASSE", classe: melhor.classe, similaridade: melhor.similaridade };
}

function camposAnexo(conteudo: string): Array<[string, string]> {
  return conteudo
    .split(/\r?\n/)
    .filter((l) => l.includes(":"))
    .map((l) => {
      const [k, ...v] = l.split(":");
      return [normalizar(k ?? "").valor.replace(/\b(DE|DO|DA)\b/g, " ").replace(/\s+/g, " ").trim(), normalizar(v.join(":")).valor] as [string, string];
    })
    .filter(([k, v]) => k && v);
}

/** Unit spacing only ("60 MM" → "60MM"): digits, commas and suffixes are never touched. */
function juntarUnidade(valor: string): string {
  return valor.replace(/^(\d+(?:,\d+)?)\s+(MM2|MM|POL|BAR|A|W|M)$/, "$1$2");
}

function escolherSubtipo(classe: ClassePdm, texto: string): string | null {
  const s = subtipos(classe);
  if (!s) return null;
  const t = ` ${normalizar(texto).valor} `;
  const achado = [...s.opcoes].sort((a, b) => b.length - a.length).find((o) => t.includes(` ${o} `) || t.includes(` ${o.split(" ")[0]} `));
  return achado ?? null;
}

function valoresDoPedido(classe: ClassePdm, linha: LinhaPlanilha): ValoresAtributos {
  const texto = [linha.texto, linha.conteudoAnexo].join("\n");
  const valores = extrairAtributos(classe, texto);
  const nomes = new Set(classe.atributos.map((a) => a.nome));
  for (const [chave, bruto] of camposAnexo(linha.conteudoAnexo)) {
    let nome = CHAVES_ANEXO[chave] ?? chave;
    if (!nomes.has(nome) && nome === "CLASSE" && nomes.has("CLASSE RESISTENCIA")) nome = "CLASSE RESISTENCIA";
    const atributo = classe.atributos.find((a) => a.nome === nome);
    if (!atributo) continue;
    const valor = juntarUnidade(bruto);
    // A sheet value outside the PDM list or format is not accepted: it stays a question.
    if (conferirFormato(atributo, valor).ok) valores[nome] = valor;
  }
  return valores;
}

export interface ContextoLote {
  pdm: Pdm;
  base: RegistroMock[];
  checagem: string;
}

export async function processarLinha(
  linha: LinhaPlanilha,
  complemento: ValoresAtributos | null,
  ctx: ContextoLote,
): Promise<Omit<ResultadoLinha, "codigo"> & { gravar: boolean }> {
  const vazio = {
    linha,
    classe: null,
    subtipo: null,
    valores: {},
    pendentes: [],
    checagem: null,
    especificacao: null,
    familia: null,
    resolucao: null,
    gravar: false,
  };
  const texto = [linha.texto, linha.conteudoAnexo].join("\n");
  const c = classificar(ctx.pdm, texto);
  if (c.tipo === "SERVICO") {
    return { ...vazio, status: "SERVICO", mensagem: "Pedido de serviço, não de material: volta ao solicitante." };
  }
  if (c.tipo === "FORA_DO_PDM") {
    return { ...vazio, status: "FORA_DO_PDM", mensagem: "Sem classe no PDM: fila \"sem PDM\" da cadastrista", familia: c.familia };
  }
  const classe = c.classe;
  // The cadastrista's answer may name the subtype (key SUBTIPO) besides attribute values.
  const { [CHAVE_SUBTIPO]: subtipoRespondido, ...respostas } = complemento ?? {};
  const subtipo = subtipoRespondido || escolherSubtipo(classe, texto);
  const valores = { ...valoresDoPedido(classe, linha), ...respostas };
  const pendentes = [
    ...(subtipos(classe) && !subtipo ? [CHAVE_SUBTIPO] : []),
    ...obrigatoriosPendentes(classe, valores, subtipo).map((a) => a.nome),
  ];
  if (pendentes.length > 0) {
    return {
      ...vazio,
      classe,
      subtipo,
      valores,
      pendentes,
      status: "FALTA_INFORMACAO",
      mensagem: `Informe ${pendentes.join(", ")}`,
    };
  }
  const ncm = derivarNcm(classe, valores, subtipo);
  const especificacao: Especificacao = {
    classe,
    subtipo,
    valores,
    fabricante: valores.FABRICANTE ?? null,
    referenciaFabricante: valores["REFERENCIA FABRICANTE"] ?? null,
    descricaoCurta: descricaoCurta(classe, valores, subtipo).texto,
    descricaoLonga: descricaoLonga(classe, valores, subtipo),
    unidade: classe.unidade,
    grupo: classe.grupo,
    ncm: ncm.estado === "derivado" ? ncm.ncm : null,
  };
  const checagem = await checar(especificacao, ctx.base, ctx.checagem, { aoProgredir: () => {}, esperar: async () => {} });
  const base = { ...vazio, classe, subtipo, valores, especificacao, checagem };
  if (checagem.tipo === "JA_EXISTE") {
    return { ...base, status: "JA_EXISTE", mensagem: `Usar ${checagem.candidato.material.CODIGO_MATERIAL}` };
  }
  if (checagem.tipo === "POSSIVEL_DUPLICATA") {
    return {
      ...base,
      status: "POSSIVEL_DUPLICATA",
      mensagem: `Comparar com ${checagem.candidatos.map((x) => x.material.CODIGO_MATERIAL).join(", ")}`,
    };
  }
  if (!especificacao.ncm) {
    return { ...base, status: "FALTA_INFORMACAO", pendentes: ["NCM"], mensagem: "NCM depende do fiscal" };
  }
  return { ...base, status: "CADASTRADO", mensagem: "", gravar: true };
}
