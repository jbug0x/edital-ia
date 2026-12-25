import { defineConfig } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

const doNext = next.map((c) => ({ ...c, files: c.files ?? ["apps/app/**/*.{ts,tsx,mjs}"] }));

export default defineConfig(
  { ignores: ["**/node_modules/**", "**/.next/**", "**/dist/**", "**/next-env.d.ts", "**/playwright-report/**", "**/test-results/**"] },
  ...doNext,
  ...tseslint.configs.strict,
  { settings: { next: { rootDir: "apps/app" }, react: { version: "19.3" } } },
);
