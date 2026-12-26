# Imagens do projeto. Cada serviço é um alvo: app, worker, leitor e migracao.
# O contexto de build é a raiz do repositório.

# Data das atualizações de segurança do sistema. Mudar a data refaz essas camadas e traz as correções
# publicadas até a hora do build. Sem mudar, o cache do Docker manteria os pacotes antigos.
ARG ATUALIZADO_EM=2026-12-26

FROM node:24.24.0-alpine AS base
WORKDIR /src

# Só os manifestos, para o cache de dependências sobreviver a mudanças de código.
FROM base AS manifestos
COPY package.json package-lock.json ./
COPY apps/app/package.json apps/app/
COPY apps/worker/package.json apps/worker/
COPY apps/leitor/package.json apps/leitor/
COPY packages/banco/package.json packages/banco/
COPY packages/config/package.json packages/config/
COPY packages/cronograma/package.json packages/cronograma/
COPY packages/extracao/package.json packages/extracao/
COPY e2e/package.json e2e/

# Todas as dependências, inclusive as de desenvolvimento. Não vai para a imagem final.
FROM manifestos AS ferramentas
RUN npm ci --ignore-scripts --no-audit --no-fund

# Base das imagens finais em Alpine, com as correções que saíram depois da imagem do Node.
FROM node:24.24.0-alpine AS execucao
ARG ATUALIZADO_EM
# Os serviços só usam o Node: npm, corepack e yarn saem.
RUN echo "atualizado em $ATUALIZADO_EM" && apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg

# --- app ---
FROM ferramentas AS app-build
ENV NEXT_TELEMETRY_DISABLED=1
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/app apps/app
RUN mkdir -p apps/app/public && npm run build

FROM execucao AS app
WORKDIR /srv
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=app-build /src/apps/app/.next/standalone ./
COPY --from=app-build /src/apps/app/.next/static apps/app/.next/static
COPY --from=app-build /src/apps/app/public apps/app/public
USER node
EXPOSE 3000
CMD ["node", "apps/app/server.js"]

# --- serviços que rodam TypeScript com tsx ---
# O tsx é dependência de desenvolvimento, por isso vem da etapa "ferramentas".
FROM execucao AS servico
WORKDIR /srv
ENV NODE_ENV=production
COPY --from=ferramentas /src/node_modules/tsx node_modules/tsx
COPY --from=ferramentas /src/node_modules/esbuild node_modules/esbuild
COPY --from=ferramentas /src/node_modules/@esbuild node_modules/@esbuild
COPY tsconfig.base.json package.json ./

# --- leitor: sem nenhum pacote interno, para não levar código do banco ---
FROM manifestos AS leitor-deps
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @edital/leitor

# Os programas ficam em uma etapa própria, para mudança no projeto não baixar tudo de novo.
# Debian, e não Alpine: a equipe de segurança do Debian corrige o poppler dentro da mesma versão.
# A fonte é obrigatória: sem ela, o texto de PDF que não embute as fontes some da imagem.
# Sem versão fixa: o Debian apaga as antigas. Quem define a série é a imagem base.
FROM node:24.24.0-trixie-slim AS leitor-programas
ARG ATUALIZADO_EM
# Sem leitura (0711), o Linux fecha a memória do Node e do tini a outros processos do mesmo usuário.
# É a barreira contra um PDF que tome conta do poppler (ver apps/leitor/src/isolamento.ts).
RUN echo "atualizado em $ATUALIZADO_EM" \
  && export DEBIAN_FRONTEND=noninteractive \
  && apt-get update --error-on=any \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-por fonts-liberation tini \
  && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /var/log/apt /var/log/dpkg.log \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
  && chmod 0711 /usr/local/bin/node /usr/bin/tini

FROM leitor-programas AS leitor
WORKDIR /srv
ENV NODE_ENV=production LEITOR_ISOLADO=1
# O próprio Node lê o TypeScript. Sem tsx, não há processo nem cache em /tmp que um PDF possa alterar.
COPY package.json ./
COPY --from=leitor-deps /src/node_modules node_modules
COPY apps/leitor apps/leitor
WORKDIR /srv/apps/leitor
USER node
EXPOSE 4000
# O tini da imagem no lugar do "init" do Docker, que seria um processo 1 com a memória aberta.
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--disable-sigusr1", "src/index.ts"]

# --- worker ---
FROM manifestos AS worker-deps
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @edital/worker

FROM servico AS worker
COPY --from=worker-deps /src/node_modules node_modules
COPY packages/config packages/config
COPY packages/banco packages/banco
COPY packages/extracao packages/extracao
COPY apps/worker apps/worker
WORKDIR /srv/apps/worker
USER node
CMD ["node", "--import", "tsx", "src/index.ts"]

# --- migração: cria os papéis, aplica as migrations e termina ---
FROM manifestos AS migracao-deps
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @edital/banco

FROM servico AS migracao
COPY --from=migracao-deps /src/node_modules node_modules
COPY packages/config packages/config
COPY packages/banco packages/banco
WORKDIR /srv/packages/banco
USER node
CMD ["sh", "-c", "node --import tsx src/preparar.ts && node --import tsx src/migrar.ts"]
