import { describe, expect, it } from "vitest";

import type { FalhaDaLeitura } from "@edital/banco";
import { lerAmbiente } from "../../../leitor/src/ambiente";
import { CODIGOS } from "../servidor/conta/erros";
import { CODIGOS as DOS_EDITAIS } from "../servidor/editais/erros";
import { LIMITES as DO_SERVIDOR } from "../servidor/editais/limites";

import { conferirArquivo, dizerMegabytes, explicarEnvio, explicarLeitura, explicarNaoLidas, recusarArquivo } from "./erros-de-pdf";

const limites = { megabytes: 50, paginas: 300, escaneadas: 40, porDia: 5 };
/** O tipo obriga a lista a ficar completa. */
const FALHAS: Record<FalhaDaLeitura, true> = {
  nao_e_pdf: true, grande_demais: true, paginas_demais: true, ocr_demais: true, protegido_por_senha: true, corrompido: true, tempo_esgotado: true, falha_interna: true,
};
const mb = 1024 * 1024;

it("os limites da tela são os de fábrica do leitor", () => {
  const { megabytes, paginas, escaneadas } = DO_SERVIDOR.pdf;
  const { LIMITE_MB, LIMITE_PAGINAS, LIMITE_PAGINAS_OCR } = lerAmbiente({});
  expect({ megabytes, paginas, escaneadas }).toEqual({ megabytes: LIMITE_MB, paginas: LIMITE_PAGINAS, escaneadas: LIMITE_PAGINAS_OCR });
});

describe("textos", () => {
  const conferir = (codigo: string, { titulo, texto }: { titulo: string; texto: string }) => {
    expect(titulo && texto, codigo).toBeTruthy();
    expect(`${titulo} ${texto}`, codigo).not.toMatch(/ops|desculp|inválid|_|—|–|undefined|NaN|OCR|servidor/i);
  };
  it("todo motivo de a leitura parar tem título e o que fazer", () => {
    for (const codigo of Object.keys(FALHAS) as FalhaDaLeitura[]) conferir(codigo, explicarLeitura(codigo, limites));
    expect(explicarLeitura("paginas_demais", { ...limites, paginas: 120 }).titulo).toContain("120");
    // O arquivo já foi aceito pelo tamanho: aqui o que passou foi o texto.
    expect(explicarLeitura("grande_demais", limites).titulo).not.toContain("MB");
  });
  it("todo erro que o envio pode dar também, com o tempo de espera", () => {
    for (const codigo of [...Object.keys(CODIGOS), ...Object.keys(DOS_EDITAIS), "sem_internet"]) conferir(codigo, explicarEnvio({ codigo: codigo as "ocupado", esperarS: 60 }, limites));
    const espera = (esperarS: number) => explicarEnvio({ codigo: "envios_demais", esperarS }, limites).texto;
    expect([espera(30), espera(1500), espera(3600), espera(86_000)].map((t) => /em (\d+ \w+)/.exec(t)?.[1])).toEqual(["1 minuto", "25 minutos", "1 hora", "24 horas"]);
    expect(explicarEnvio({ codigo: "sem_sessao", esperarS: 0 }, limites).texto).toContain("O PDF não foi enviado");
  });
});

it("recusa antes de enviar o que não é PDF ou passa do limite", async () => {
  expect(recusarArquivo({ name: "foto.png", size: 10 }, limites)).toBe("nao_e_pdf");
  expect(recusarArquivo({ name: "EDITAL.PDF", size: 50 * mb }, limites)).toBeNull();
  expect(recusarArquivo({ name: "edital.pdf", size: 50 * mb + 1 }, limites)).toBe("grande_demais");
  const conferido = (texto: string) => conferirArquivo(new File([texto], "edital.pdf"), limites);
  expect(await conferido("\n lixo antes %PDF-1.4")).toBeNull();
  expect(await conferido("PK\u0003\u0004 um Word")).toBe("nao_e_pdf");
  expect(await conferido("")).toBe("nao_e_pdf");
  const ilegivel = Object.assign(new File(["x"], "edital.pdf"), { slice: () => ({ text: () => Promise.reject(new Error("sumiu")) }) });
  expect(await conferirArquivo(ilegivel, limites)).toBeNull();
});

it("diz o andamento em MB, sem prometer o que ainda não foi", () => {
  expect(dizerMegabytes(12.9 * mb, 38 * mb)).toBe("12 de 38 MB");
  expect(dizerMegabytes(37.9 * mb, 37.5 * mb)).toBe("37 de 38 MB");
  expect(dizerMegabytes(0.49 * mb, 1.2 * mb)).toBe("0,4 de 1,2 MB");
  expect(dizerMegabytes(0, 900)).toBe("0,0 de 0,1 MB");
});

it("diz quais páginas ficaram sem ler", () => {
  expect(explicarNaoLidas([7])).toBe("Não conseguimos ler a página 7 por inteiro. Confira no PDF o que está nela.");
  expect(explicarNaoLidas([2, 7, 9])).toContain("as páginas 2, 7 e 9 por inteiro");
});
