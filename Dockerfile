FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY models/ ./models/
COPY src/ ./src/
COPY play.mjs index.html anime_open_world_rpg.html ./

ENV NODE_ENV=production PORT=8080

EXPOSE 8080

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "play.mjs", "--prod"]
