import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unidade",
          include: ["{apps,packages}/*/{src,testes}/**/*.test.{ts,tsx}", "infra/**/*.test.ts"],
          exclude: ["**/node_modules/**", "**/*.banco.test.ts"],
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
    ],
  },
});
