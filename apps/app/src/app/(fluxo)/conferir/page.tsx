import type { Metadata } from "next";

import { TelaConferir } from "@/telas/conferir";

export const metadata: Metadata = { title: "Conferir o edital" };

export default function Pagina() {
  return <TelaConferir />;
}
