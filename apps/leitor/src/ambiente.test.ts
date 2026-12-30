import { expect, test } from "vitest";
import { lerAmbiente } from "./ambiente.ts";

test("usa os valores padrão quando nada é informado", () => {
  expect(lerAmbiente({})).toEqual({ PORTA: 4000, LIMITE_MB: 50, LIMITE_PAGINAS: 300, LIMITE_PAGINAS_OCR: 40, TEMPO_LIMITE_S: 420, TEMPO_OCR_S: 360, TEMPO_PAGINA_OCR_S: 20, LEITOR_ISOLADO: "0" });
});

test("converte a porta informada", () => {
  expect(lerAmbiente({ PORTA: "4100" })).toMatchObject({ PORTA: 4100 });
});

test.each(["", "abc987", "70000", "40.5"])("recusa a porta %j sem mostrar o valor", (valor) => {
  expect(() => lerAmbiente({ PORTA: valor })).toThrow(/^Variáveis de ambiente inválidas:\n- PORTA: deve/);
  if (valor === "abc987") expect(() => lerAmbiente({ PORTA: valor })).not.toThrow(/abc987/);
});

test.each(["LIMITE_MB", "LIMITE_PAGINAS", "TEMPO_LIMITE_S", "TEMPO_OCR_S", "TEMPO_PAGINA_OCR_S"])("lê %s e recusa zero e valor sem fim", (nome) => {
  expect(lerAmbiente({ [nome]: "7" })).toMatchObject({ [nome]: 7 });
  for (const valor of ["0", "-1", "1.5", "Infinity", "999999"]) {
    expect(() => lerAmbiente({ [nome]: valor })).toThrow(`- ${nome}: deve`);
  }
});
