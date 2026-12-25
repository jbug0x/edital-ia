import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOME_DO_APP } from "../../packages/config/src/index.ts";
import { lerTexto, RAIZ, segredosEm } from "./regras.ts";

describe(".env.example", () => {
  it("não tem cara de segredo real", () => {
    expect(segredosEm(lerTexto(".env.example"))).toEqual([]);
  });

  it("cita todas as variáveis que os serviços exigem", () => {
    const texto = lerTexto(".env.example");
    for (const nome of ["URL_BANCO_ADMIN", "URL_BANCO_DONO", "URL_BANCO_APP", "URL_BANCO_WORKER", "URL_LEITOR"]) {
      expect(texto).toMatch(new RegExp(`^#? ?${nome}=`, "m"));
    }
  });

  // Montados em pedaços para a varredura de segredos do CI não confundir o teste com um vazamento.
  it.each([
    ["chave da Anthropic", `CHAVE=${"sk-" + "ant-api03-abcdefgh"}`],
    ["chave do Asaas", `CHAVE=${"$aact" + "_prod000"}`],
    ["token do túnel", `TUNNEL_TOKEN=${"eyJ" + "hIjoiMTIzNDU2Nzg5MCJ9"}`],
    ["senha gerada", `URL_BANCO_APP=postgresql://edital_app:${"q7Zp2Lx9" + "Vb4Tn8Rw3Ks6"}@localhost:5432/edital`],
  ])("a conferência acusa: %s", (_caso, linha) => {
    expect(segredosEm(linha)).not.toEqual([]);
  });

  it("a conferência aceita valor de exemplo", () => {
    expect(segredosEm("URL_BANCO_APP=postgresql://edital_app:troque-esta-senha@localhost:5432/edital")).toEqual([]);
  });
});

describe("nome do app", () => {
  it("só é definido em packages/config, nunca escrito em apps/", () => {
    // Inclui o que ainda não foi commitado, para acusar antes do commit.
    const arquivos = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate", "apps"], {
      cwd: RAIZ,
      encoding: "utf8",
    })
      .split("\0")
      .filter((caminho) => /\.(tsx?|jsx?|mjs|cjs|css|svg|html|json|webmanifest|mdx?)$/.test(caminho));
    expect(arquivos.length).toBeGreaterThan(0);

    const comNome = arquivos.filter((caminho) => {
      try {
        return readFileSync(`${RAIZ}/${caminho}`, "utf8").includes(NOME_DO_APP);
      } catch {
        return false; // Apagado na pasta e ainda no índice do Git.
      }
    });
    expect(comNome).toEqual([]);
  });
});
