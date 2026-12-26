import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unidade",
          include: ["{apps,packages}/*/{src,testes}/**/*.test.{ts,tsx}", "infra/**/*.test.ts"],
          exclude: ["**/node_modules/**", "**/*.banco.test.ts", "**/*.binario.test.ts"],
        },
      },
      {
        // Exige um Postgres real. Ver docs/desenvolvimento.md.
        test: {
          name: "banco",
          include: ["{apps,packages}/*/{src,testes}/**/*.banco.test.ts"],
          fileParallelism: false,
        },
      },
      {
        // Exige poppler e tesseract instalados. Ver docs/desenvolvimento.md.
        test: {
          name: "binario",
          include: ["apps/leitor/{src,testes}/**/*.binario.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
