import { expect, test } from "vitest";
import { lerDatas, lerNumeros } from "./numeros.ts";

const valores = (linha: string) => lerNumeros(linha).map((n) => n.valor);

test.each<[string, number[]]>([
  ["Língua Portuguesa 20 2,5", [20, 2.5]],
  ["1.500 vagas", [1500]],
  ["05 10,00", [5, 10]],
  ["60 + CR", [60]],
  ["1 1 - 02 + CR", [1, 1, 2]],
  ["6 1 3 * * 10", [6, 1, 3, 10]],
  ["no mínimo, 15 (quinze) do módulo III.", [15]],
  ["Total: 70.", [70]],
  ["01. Língua Portuguesa 10", [10]],
])("lê os números soltos de %s", (linha, esperado) => {
  expect(valores(linha)).toEqual(esperado);
});

test.each(["10²", "x²", "21/02/2027", "8h às 12h", "7h30min", "40h", "Lei nº 8.112/1990", "R$ 5.614,38", "R$5.130,63", "45%", "45 %", "1ª a 4ª", "5º", "COVID-19", "10-20", "9.6.1", "½", "1.2.3,4"])(
  "não lê número solto em %s",
  (linha) => {
    expect(valores(linha)).toEqual([]);
  },
);

test("número com ponto decimal fica marcado como duvidoso", () => {
  expect(lerNumeros("2.5")).toMatchObject([{ valor: 2.5, duvidoso: true }]);
});

test.each<[string, string[]]>([
  ["Aplicação das provas 18/4/2027", ["2027-04-18"]],
  ["dia 21/02/2027 e 07.03.2027", ["2027-02-21", "2027-03-07"]],
  ["no dia 27 de setembro\n   de 2026", ["2026-09-27"]],
  ["dia 24 (vinte e quatro) de janeiro de 2010", ["2010-01-24"]],
  ["1º de MARÇO de 2027", ["2027-03-01"]],
  ["121/02/2027 e 21/02/20271", []],
  ["21 de fevereiro", ["-02-21"]],
  ["12 e 13/10/2027", ["2027-10-12", "2027-10-13"]],
  ["12 e 13/10", ["-10-12", "-10-13"]],
  ["30/10 a 02/11/27", ["-10-30", "2027-11-02"]],
  ["dias 9, 10 e 11 de outubro de 2027", ["2027-10-09", "2027-10-10", "2027-10-11"]],
  ["31/02/2027, 29/02/2027, 12/13/2027 e 00/01/2027", []],
  ["29/02/2028", ["2028-02-29"]],
  ["item 9.6 e nota 2-5", []],
])("lê as datas de %s", (texto, esperado) => {
  expect(lerDatas(texto)).toEqual(esperado);
});

test("texto adverso não trava a leitura", () => {
  const inicio = performance.now();
  for (const parte of ["1", "1.", "1 ", "1/", "1 (a", "1 de ", "1 de janeiro ", "²", "1,", "1 e ", "1/1 ", "1 (a) "]) {
    const texto = parte.repeat(12_000);
    lerNumeros(texto);
    lerDatas(texto);
  }
  expect(performance.now() - inicio).toBeLessThan(1_000);
});
