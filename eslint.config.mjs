import { defineConfig } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

const doNext = next.map((c) => ({ ...c, files: c.files ?? ["apps/app/**/*.{ts,tsx,mjs}"] }));

export default defineConfig(
  { ignores: ["**/node_modules/**", "**/.next/**", "**/dist/**", "**/next-env.d.ts", "**/playwright-report/**", "**/test-results/**"] },
  ...doNext,
  ...tseslint.configs.strict,
  {
    // Consulta sem await escapa da transação do usuário. Só estas regras usam os tipos, para o lint seguir leve.
    files: ["{apps,packages}/**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // checkThenables: a consulta do Drizzle imita uma Promise, mas não é uma.
      "@typescript-eslint/no-floating-promises": ["error", { checkThenables: true }],
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
    },
  },
  // Protótipo é página solta, sem o roteador do Next.
  { files: ["prototipo/**/*.js"], rules: { "@next/next/no-location-assign-relative-destination": "off" } },
  { settings: { next: { rootDir: "apps/app" }, react: { version: "19.3" } } },
);
