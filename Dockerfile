# Site + servidor próprio em um container só. Serve o site e a API em /api.
# Na Upbase: STORE aponta para o Postgres e DATABASE_URL vem do banco do projeto.
FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package.json
RUN cd server && npm install --omit=dev
COPY . .
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production SERVE_STATIC=1 PORT=3000 DATA_DIR=/data STORE=./server/store-postgres.mjs
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "--no-warnings", "server/server.mjs"]
