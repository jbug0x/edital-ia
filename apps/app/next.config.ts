import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const raizDoMonorepo = path.join(import.meta.dirname, "../..");
const emDesenvolvimento = process.env.NODE_ENV === "development";

// No desenvolvimento, usa o .env da raiz. Em produção, as variáveis vêm do container.
const arquivoEnv = path.join(raizDoMonorepo, ".env");
if (emDesenvolvimento && existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);

// 'unsafe-inline' em script-src: o Next injeta scripts inline na página. A alternativa (nonce)
// obriga a renderizar tudo por requisição; reavaliar quando houver login e texto de edital na tela.
// No desenvolvimento, o React usa eval e o Next injeta estilos inline.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${emDesenvolvimento ? " 'unsafe-eval'" : ""}`,
  `style-src 'self'${emDesenvolvimento ? " 'unsafe-inline'" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: raizDoMonorepo,
  turbopack: { root: raizDoMonorepo },
  transpilePackages: ["@edital/config", "@edital/banco", "@edital/cronograma"],
  poweredByHeader: false,
  // No desenvolvimento, o botão do Next cobre a navegação de baixo no celular. Os erros continuam aparecendo.
  devIndicators: false,
  // Sem estes dois, o `next dev` cria um AGENTS.md dentro do app.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [
    {
      source: "/:caminho*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      ],
    },
  ],
};

export default config;
