import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { criarServidorDeSaude, ENDERECO_DE_SAUDE } from "./saude.ts";

test("a saúde responde só dentro do container", async () => {
  const servidor = criarServidorDeSaude(() => Promise.resolve()).listen(0, ENDERECO_DE_SAUDE);
  await once(servidor, "listening");
  const { address, port } = servidor.address() as AddressInfo;
  try {
    expect(address).toBe("127.0.0.1");
    expect((await fetch(`http://127.0.0.1:${port}/saude`)).status).toBe(200);
  } finally {
    servidor.close();
  }
});
