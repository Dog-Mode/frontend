import { expect, type Page } from "@playwright/test";

/** Real cases from the challenge base (mock mode): each one reaches one outcome of the check. */
export const CASOS = {
  jaExiste: {
    busca: "valvula esfera",
    classe: "PDM040",
    valores: {
      "DIAMETRO NOMINAL": "2POL",
      "CLASSE PRESSAO": "150#",
      "MATERIAL CORPO": "ACO INOX FUNDIDO A351 CF8M",
      CONEXAO: "SOLDA TOPO BW",
      PASSAGEM: "PLENA",
      "VEDACAO SEDE": "RPTFE",
      ACIONAMENTO: "ATUADOR PNEUMATICO",
    },
    codigo: "10029560",
  },
  possivel: {
    busca: "rolamento de esferas",
    classe: "PDM020",
    valores: { REFERENCIA: "6205-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" },
    codigos: ["20866024", "27026717", "28490077"],
  },
  novo: {
    busca: "parafuso sextavado",
    classe: "PDM001",
    valores: {
      ROSCA: "METRICA FINA",
      BITOLA: "M16X1,5",
      COMPRIMENTO: "60MM",
      "CLASSE RESISTENCIA": "10.9",
      MATERIAL: "ACO CARBONO",
      ACABAMENTO: "ZINCADO BRANCO",
      NORMA: "DIN 933",
    },
  },
} as const;

export async function preencherSolicitacao(page: Page): Promise<void> {
  await page.getByLabel("Centro solicitante").selectOption("1200 - USINA DE BENEFICIAMENTO");
  await page.getByLabel("Área solicitante").selectOption("MANUTENCAO MECANICA");
  await page.getByRole("group", { name: /Urgência/ }).getByText("NORMAL", { exact: true }).click();
  await page.getByLabel(/Justificativa e aplicação/).fill("Reposição na parada programada da peneira vibratória");
}

export async function escolherClasse(page: Page, busca: string, classe: string): Promise<void> {
  const entrada = page.getByRole("combobox", { name: /O que é o material/ });
  await entrada.fill(busca);
  await expect(page.getByRole("listbox", { name: "Classes PDM sugeridas" }).getByRole("option").first()).toBeVisible();
  await expect(page.getByRole("option", { name: new RegExp(classe) })).toBeVisible();
  await page.getByRole("option", { name: new RegExp(classe) }).click();
}

/** Fills each attribute through the control the screen renders for it (segments, list or text). */
export async function preencherAtributos(page: Page, valores: Record<string, string>): Promise<void> {
  for (const [nome, valor] of Object.entries(valores)) {
    // Exact attribute name, so "MATERIAL" never matches "MATERIAL CORPO".
    const exato = new RegExp(String.raw`^${nome}(\s*\(obrigatório\))?$`);
    const grupo = page.getByRole("group", { name: exato });
    if (await grupo.count()) {
      await grupo.getByText(valor, { exact: true }).click();
      continue;
    }
    const campo = page.getByRole("textbox", { name: exato }).or(page.getByRole("combobox", { name: exato }));
    const tag = await campo.evaluate((el) => el.tagName);
    if (tag === "SELECT") await campo.selectOption(valor);
    else await campo.fill(valor);
  }
}
