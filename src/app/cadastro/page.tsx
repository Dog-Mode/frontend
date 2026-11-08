import type { Metadata } from "next";

import { CadastroTabs } from "@/features/cadastro/CadastroTabs";

export const metadata: Metadata = { title: "Cadastro" };

export default function PaginaCadastro() {
  return <CadastroTabs />;
}
