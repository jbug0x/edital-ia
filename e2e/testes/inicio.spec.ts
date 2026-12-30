import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { NOME_DO_APP } from "@edital/config";

const PAGINAS = [
  ["inicial", "/"],
  ["não encontrada", "/endereco-que-nao-existe"],
] as const;

test("a página inicial diz o nome do app e o que ele faz", async ({ page }) => {
  const resposta = await page.goto("/");
  expect(resposta?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NOME_DO_APP);
  await expect(page).toHaveTitle(new RegExp(NOME_DO_APP));
  await expect(page.getByRole("main").getByText(/edital/i).last()).toBeVisible();
});

test("endereço que não existe responde 404 em português, com volta ao início", async ({ page }) => {
  const resposta = await page.goto("/endereco-que-nao-existe");
  expect(resposta?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/não (foi )?encontrada/i);
  await expect(page.locator("body")).not.toContainText(/not found|could not/i);
  await expect(page).toHaveTitle(/não (foi )?encontrada/i);

  await page.getByRole("main").getByRole("link").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NOME_DO_APP);
});

for (const [nome, caminho] of PAGINAS) {
  test.describe(`página ${nome}`, () => {
    test("está em pt-BR e tem um só h1", async ({ page }) => {
      await page.goto(caminho);
      await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });

    for (const colorScheme of ["light", "dark"] as const) {
      test(`não tem violação de acessibilidade no tema ${colorScheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto(caminho);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => ({ regra: v.id, onde: v.nodes.map((n) => n.target.join(" ")) }))).toEqual([]);
      });
    }

    test("o tema é um só, escuro, qualquer que seja o do aparelho", async ({ page }) => {
      const fundo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(caminho);
      const claro = await fundo();
      expect(claro).toBe("rgb(14, 58, 45)");
      await page.emulateMedia({ colorScheme: "dark" });
      expect(await fundo()).toBe(claro);
    });

    test("não rola para o lado em 320px", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(caminho);
      const largura = await page.evaluate(() => ({
        conteudo: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        tela: window.innerWidth,
      }));
      expect(largura.tela).toBe(320);
      expect(largura.conteudo).toBeLessThanOrEqual(320);
    });

    test("todo controle recebe foco visível pelo teclado", async ({ page }) => {
      await page.goto(caminho);
      const controles = page.locator("a[href], button:enabled, input:enabled, select:enabled, textarea:enabled");
      const total = await controles.count();
      expect(total, "a página precisa ter ao menos o atalho para o conteúdo").toBeGreaterThan(0);

      for (let i = 0; i < total; i++) {
        await page.keyboard.press("Tab");
        const alvo = controles.nth(i);
        await expect(alvo).toBeFocused();
        await expect(alvo).toBeInViewport({ ratio: 1 });
        const { contorno, caixa } = await alvo.evaluate((elemento) => {
          const estilo = getComputedStyle(elemento);
          const { width, height } = elemento.getBoundingClientRect();
          return { contorno: estilo.outlineStyle === "none" ? 0 : parseFloat(estilo.outlineWidth), caixa: { width, height } };
        });
        expect(contorno, "contorno do foco").toBeGreaterThanOrEqual(2);
        // Um controle só para leitor de tela tem 1px; com foco, precisa aparecer.
        expect(Math.min(caixa.width, caixa.height)).toBeGreaterThanOrEqual(24);
      }
    });

    test("o atalho leva ao conteúdo", async ({ page }) => {
      await page.goto(caminho);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
    });

    test("não mostra erro no console", async ({ page }) => {
      const erros: string[] = [];
      page.on("pageerror", (erro) => erros.push(erro.message));
      page.on("console", (mensagem) => {
        if (mensagem.type() === "error" || mensagem.type() === "warning") erros.push(mensagem.text());
      });
      await page.goto(caminho, { waitUntil: "networkidle" });
      // O próprio Chromium registra o status 404 da página pedida.
      const esperado = caminho === "/" ? [] : [expect.stringContaining("status of 404")];
      expect(erros).toEqual(esperado);
    });
  });
}
