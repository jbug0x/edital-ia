import { request as pedirHttp } from "node:http";
import { expect, test } from "@playwright/test";
import { APP_SEM_BANCO } from "../ambiente.ts";

// Só pedidos HTTP: o tamanho da tela não muda o resultado.
test.skip(({ isMobile }) => isMobile, "já conferido no projeto desktop");

for (const caminho of ["/", "/endereco-que-nao-existe", "/api/saude"]) {
  test(`cabeçalhos de segurança em ${caminho}`, async ({ request }) => {
    const cabecalhos = (await request.get(caminho)).headers();
    const csp = cabecalhos["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toMatch(/base-uri '(self|none)'/);
    expect(csp).toContain("form-action 'self'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/(script|default)-src[^;]* (\*|https?:|data:)/);
    expect(cabecalhos["x-content-type-options"]).toBe("nosniff");
    expect(cabecalhos["referrer-policy"]).toMatch(/^(no-referrer|same-origin|strict-origin|strict-origin-when-cross-origin)$/);
    expect(cabecalhos["permissions-policy"]).toContain("camera=()");
    expect(cabecalhos["x-powered-by"]).toBeUndefined();
  });
}

test("/api/saude responde 200 com o banco no ar, sem cache", async ({ request }) => {
  const resposta = await request.get("/api/saude");
  expect(resposta.status()).toBe(200);
  expect(await resposta.json()).toEqual({ situacao: "ok" });
  expect(resposta.headers()["cache-control"]).toContain("no-store");
});

test("/api/saude responde 503 sem banco, sem detalhe do erro e sem cache", async ({ request }) => {
  const resposta = await request.get(`${APP_SEM_BANCO}/api/saude`);
  expect(resposta.status()).toBe(503);
  // Igualdade exata: qualquer detalhe a mais quebra o teste.
  expect(await resposta.text()).toBe('{"situacao":"indisponivel"}');
  expect(resposta.headers()["cache-control"]).toContain("no-store");
});

test("a página inicial abre mesmo sem banco", async ({ request }) => {
  expect((await request.get(APP_SEM_BANCO)).status()).toBe(200);
});

test("/api/saude só aceita leitura", async ({ request }) => {
  expect((await request.post("/api/saude")).status()).toBe(405);
});

for (const caminho of ["/", "/entrar", "/api/saude"]) {
  test(`TRACE em ${caminho} é recusado sem erro do servidor`, async ({ baseURL }) => {
    // O navegador e o fetch não enviam TRACE.
    const status = await new Promise<number | undefined>((resolver, rejeitar) => {
      pedirHttp(new URL(caminho, baseURL), { method: "TRACE" }, (r) => resolver(r.resume().statusCode))
        .on("error", rejeitar)
        .end();
    });
    expect([400, 405]).toContain(status);
  });
}
