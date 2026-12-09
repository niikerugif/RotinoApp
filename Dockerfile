# Site + servidor próprio em um container só. Serve o site e a API em /api.
FROM node:22-alpine
WORKDIR /app
COPY . .
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production SERVE_STATIC=1 PORT=3000 DATA_DIR=/data STORE=sqlite
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "--no-warnings", "server/server.mjs"]
