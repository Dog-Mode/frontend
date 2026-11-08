import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ClassSearch } from "@/features/cadastro/ClassSearch";
import { CompareTable } from "@/features/cadastro/CompareTable";
import { SpecStrip } from "@/features/cadastro/SpecStrip";
import { PortasProvider } from "@/lib/api/portas";
import type { Portas } from "@/lib/api/tipos";
import { descricaoCurta, segmentos } from "@/lib/pdm/descricao";
import type { ClassePdm, Pdm } from "@/lib/pdm/types";
import pdmJson from "@/mocks/dados/pdm.json";
import { buscarClasses } from "@/mocks/busca-classes";

const pdm = pdmJson as unknown as Pdm;
const rolamento = pdm.classes.find((c) => c.id === "PDM020") as ClassePdm;

function portasFalsas(): Portas {
  return {
    modo: "mock",
    pdm: { carregar: async () => pdm },
    buscaClasses: { buscar: async (texto) => buscarClasses(pdm.classes, texto) },
    cadastro: { checarDuplicidade: vi.fn(), cadastrar: vi.fn(), usarCodigo: vi.fn() },
    lote: { processar: vi.fn(), exemplo: () => null },
    saneamento: { fontes: vi.fn(), aprovar: vi.fn(), consolidar: vi.fn(), baixar: vi.fn(), saude: vi.fn(), enviarArquivo: vi.fn(), iniciar: vi.fn(), consultar: vi.fn(), passos: vi.fn() },
  };
}

describe("SpecStrip", () => {
  it("mostra segmentos riscados e em aberto", () => {
    const valores = { REFERENCIA: "6205-2RS/C3" };
    render(<SpecStrip segmentos={segmentos(rolamento, valores, null)} longa="" curta={descricaoCurta(rolamento, valores, null)} />);
    expect(screen.getByText("ROLAMENTO RIGIDO ESFERAS")).toBeInTheDocument();
    expect(screen.getByText("6205-2RS/C3")).toBeInTheDocument();
    expect(screen.getByText("2 de 7 segmentos riscados")).toBeInTheDocument();
  });

  it("avisa quando a descrição curta é truncada", () => {
    const valores = { REFERENCIA: "6205-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" };
    render(<SpecStrip segmentos={segmentos(rolamento, valores, null)} longa="x" curta={descricaoCurta(rolamento, valores, null)} />);
    expect(screen.getByText(/Truncada em 40 caracteres/)).toBeInTheDocument();
  });

  it("sem classe, pede a escolha", () => {
    render(<SpecStrip segmentos={[]} longa="" curta={null} />);
    expect(screen.getByText("Escolha a classe PDM para montar a descrição.")).toBeInTheDocument();
  });
});

describe("ClassSearch", () => {
  it("navega pelas sugestões só com o teclado e escolhe com Enter", async () => {
    const escolher = vi.fn();
    const user = userEvent.setup();
    render(
      <PortasProvider portas={portasFalsas()}>
        <ClassSearch onEscolher={escolher} />
      </PortasProvider>,
    );
    const entrada = screen.getByRole("combobox", { name: /O que é o material/ });
    await user.type(entrada, "rolamento");
    const lista = await screen.findByRole("listbox", { name: "Classes PDM sugeridas" });
    const opcoes = await within(lista).findAllByRole("option");
    expect(opcoes.length).toBeGreaterThan(1);
    expect(opcoes[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}");
    expect(entrada).toHaveAttribute("aria-activedescendant", opcoes[1]!.id);
    await user.keyboard("{Enter}");
    expect(escolher).toHaveBeenCalledWith(expect.objectContaining({ id: expect.stringMatching(/^PDM02/) }));
  });

  it("mostra o estado sem resultados", async () => {
    const user = userEvent.setup();
    render(
      <PortasProvider portas={portasFalsas()}>
        <ClassSearch onEscolher={vi.fn()} />
      </PortasProvider>,
    );
    await user.type(screen.getByRole("combobox", { name: /O que é o material/ }), "cafe expresso");
    expect(await screen.findByText(/Nenhuma classe do PDM/)).toBeInTheDocument();
  });
});

describe("CompareTable", () => {
  it("marca cada relação com ícone e texto, nunca só cor", () => {
    render(
      <CompareTable
        rotuloCandidato="17730415"
        linhas={[
          { atributo: "BITOLA", pedido: "M12", candidato: "M12", relacao: "igual", decisivo: true },
          { atributo: "CLASSE RESISTENCIA", pedido: "8.8", candidato: null, relacao: "ausente_candidato", decisivo: true },
          { atributo: "ACABAMENTO", pedido: "ZINCADO BRANCO", candidato: "ZINCADO AMARELO", relacao: "diverge", decisivo: true },
        ]}
      />,
    );
    const tabela = screen.getByRole("table");
    expect(within(tabela).getByText("Igual")).toBeInTheDocument();
    expect(within(tabela).getByText("Ausente no candidato")).toBeInTheDocument();
    expect(within(tabela).getByText("Diverge")).toBeInTheDocument();
    expect(within(tabela).getAllByText("não informado")).toHaveLength(1);
  });
});
