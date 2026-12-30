import { expect, it, vi } from "vitest";
import { endereco } from "./metodos";

vi.mock("server-only", () => ({}));

it("caminho que não decodifica passa a decodificar, e os outros não mudam", () => {
  for (const url of ["/", "/api/editais/abc", "/a%20b?x=%ff", "/planos/%C3%A9", "*"]) expect(endereco(url)).toBe(url);
  for (const [url, novo] of [["/api/editais/%ff", "/api/editais/%25ff"], ["/a%", "/a%25"], ["/%zz/b?x=%&y=?1", "/%25zz/b?x=%&y=?1"]] as const) {
    expect(endereco(url)).toBe(novo);
    expect(() => decodeURIComponent(novo.split("?")[0] ?? "")).not.toThrow();
  }
});
