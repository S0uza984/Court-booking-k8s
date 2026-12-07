# Imagem do site (Next.js) em 3 estagios. So o ultimo vira a imagem final;
# os dois primeiros existem apenas durante o build e sao descartados.

# ---------- 1) deps: instala as dependencias ----------
FROM node:22-alpine AS deps
WORKDIR /app
# Copia so os manifestos primeiro: enquanto eles nao mudarem, o Docker
# reaproveita esta camada do cache e nao roda o npm ci de novo.
COPY package.json package-lock.json ./
RUN npm ci

# ---------- 2) builder: compila o site ----------
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Gera .next/standalone (por causa do output: "standalone") e .next/static.
RUN npm run build

# ---------- 3) runner: a imagem que vai rodar nos pods ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# O standalone nao inclui public/ nem .next/static/, entao copiamos os dois.
# --chown entrega os arquivos ao usuario "node", que ja existe na imagem base.
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

# Roda sem root: quem invadir o site nao vira administrador do container.
USER node

EXPOSE 3000
CMD ["node", "server.js"]
