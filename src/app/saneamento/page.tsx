import type { Metadata } from "next";

import { SaneamentoBase } from "@/features/saneamento/SaneamentoBase";

export const metadata: Metadata = { title: "Saneamento" };

export default function PaginaSaneamento() {
  return <SaneamentoBase />;
}
