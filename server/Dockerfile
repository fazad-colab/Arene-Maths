# Construire depuis la racine du dépôt :  docker build -f server/Dockerfile -t cherif .
FROM node:22-alpine
WORKDIR /app
COPY src ./src
COPY server ./server
ENV PORT=8787 DATA_DIR=/data TRUST_PROXY=1
VOLUME /data
EXPOSE 8787
CMD ["node", "server/server.mjs"]
