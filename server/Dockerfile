# Contexte de build : la racine du dépôt, car le serveur exécute les sources de packages/sim (espaces de travail npm).
# docker build -f server/Dockerfile -t burgle-burg-server .
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=3100 \
    DB_PATH=/app/db/burgle-burg.db

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/sim/package.json packages/sim/
COPY client/package.json client/
COPY server/package.json server/
# Le serveur et la simulation seulement, sans les outils de développement.
RUN npm ci --omit=dev --workspace=@burgle-burg/server

COPY tsconfig.base.json ./
COPY packages/sim/ packages/sim/
COPY server/tsconfig.json server/
COPY server/src/ server/src/

# La base SQLite vit hors de l'image, dans un volume monté sur /app/db.
RUN mkdir -p /app/db && chown node:node /app/db
VOLUME /app/db

USER node
WORKDIR /app/server
EXPOSE 3100
# `node` est lancé directement (et non `npm start`) pour recevoir le signal d'arrêt du conteneur.
CMD ["node", "--disable-warning=ExperimentalWarning", "--import", "tsx", "src/index.ts"]
