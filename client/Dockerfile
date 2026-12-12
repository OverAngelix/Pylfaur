# Contexte de build : la racine du dépôt, car le client importe packages/sim (espaces de travail npm).
# docker build -f client/Dockerfile -t burgle-burg-client .
FROM node:24-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/sim/package.json packages/sim/
COPY client/package.json client/
COPY server/package.json server/
# Tout, outils compris : Vite et le greffon Vue sont des dépendances de développement.
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/sim/ packages/sim/
COPY client/ client/
# Le type-check est fait par le workflow avant le build de l'image.
RUN cd client && npx vite build

FROM nginx:alpine

COPY --from=builder /app/client/dist /usr/share/nginx/html
COPY client/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
