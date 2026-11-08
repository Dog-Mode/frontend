/**
 * Reads a batch spreadsheet into request rows. Accepts the layout of 02_pedidos_cadastro (ID_PEDIDO,
 * TEXTO_SOLICITACAO and, when present, CENTRO, AREA_SOLICITANTE, CANAL, URGENCIA, TIPO_ANEXO,
 * CONTEUDO_ANEXO), as .xlsx or .csv. Column names are matched without accents or case.
 */

import { semAcento } from "@/lib/pdm/normaliza";
import type { LinhaPlanilha } from "@/lib/api/tipos";

export const LIMITE_LINHAS = 2000;

const COLUNAS: Record<keyof Omit<LinhaPlanilha, "linha">, string[]> = {
  id: ["ID_PEDIDO", "ID"],
  texto: ["TEXTO_SOLICITACAO", "TEXTO", "SOLICITACAO", "DESCRICAO"],
  centro: ["CENTRO"],
  area: ["AREA_SOLICITANTE", "AREA"],
  canal: ["CANAL"],
  urgencia: ["URGENCIA"],
  tipoAnexo: ["TIPO_ANEXO"],
  conteudoAnexo: ["CONTEUDO_ANEXO", "ANEXO"],
};

export class ErroPlanilha extends Error {}

const chave = (c: unknown) => semAcento(String(c ?? "")).trim().toUpperCase().replace(/\s+/g, "_");

/** Maps a 2D sheet (header in the first row) to request rows; rows without text are skipped. */
export function linhasDaTabela(tabela: unknown[][]): LinhaPlanilha[] {
  const [cabecalho, ...dados] = tabela;
  if (!cabecalho) throw new ErroPlanilha("A planilha está vazia.");
  const nomes = cabecalho.map(chave);
  const indice = Object.fromEntries(
    Object.entries(COLUNAS).map(([campo, aliases]) => [campo, nomes.findIndex((n) => aliases.includes(n))]),
  ) as Record<keyof typeof COLUNAS, number>;
  if (indice.texto < 0) throw new ErroPlanilha("Falta a coluna TEXTO_SOLICITACAO.");
  if (dados.length > LIMITE_LINHAS) throw new ErroPlanilha(`A planilha passa de ${LIMITE_LINHAS} linhas. Divida o lote.`);
  const celula = (linha: unknown[], campo: keyof typeof COLUNAS) => {
    const i = indice[campo];
    return i >= 0 && linha[i] !== null && linha[i] !== undefined ? String(linha[i]).trim() : "";
  };
  return dados
    .map((linha, i) => ({
      linha: i + 2,
      id: celula(linha, "id") || `LINHA-${i + 2}`,
      texto: celula(linha, "texto"),
      centro: celula(linha, "centro"),
      area: celula(linha, "area"),
      canal: celula(linha, "canal") || "PLANILHA",
      urgencia: celula(linha, "urgencia") || "NORMAL",
      tipoAnexo: celula(linha, "tipoAnexo"),
      conteudoAnexo: celula(linha, "conteudoAnexo"),
    }))
    .filter((l) => l.texto || l.conteudoAnexo);
}

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks (attachments do). */
export function lerCsv(texto: string): string[][] {
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let aspas = false;
  const t = texto.replace(/^﻿/, "");
  const separador = (t.split(/\r?\n/, 1)[0] ?? "").split(";").length > (t.split(/\r?\n/, 1)[0] ?? "").split(",").length ? ";" : ",";
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i]!;
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === separador) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i += 1;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas.filter((l) => l.some((c) => c.trim()));
}

export async function lerArquivo(arquivo: File): Promise<LinhaPlanilha[]> {
  if (/\.csv$/i.test(arquivo.name)) return linhasDaTabela(lerCsv(await arquivo.text()));
  if (!/\.xlsx$/i.test(arquivo.name)) throw new ErroPlanilha("Envie um arquivo .xlsx ou .csv.");
  const { readSheet } = await import("read-excel-file/browser");
  try {
    return linhasDaTabela(await readSheet(arquivo));
  } catch (e) {
    if (e instanceof ErroPlanilha) throw e;
    console.error("Spreadsheet could not be read", e);
    throw new ErroPlanilha("Não foi possível ler a planilha. Confira se é um .xlsx válido.");
  }
}
