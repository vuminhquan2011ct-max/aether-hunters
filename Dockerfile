FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY scripts/build-prod.mjs ./scripts/build-prod.mjs
COPY models/ ./models/
COPY src/ ./src/
COPY play.mjs index.html anime_open_world_rpg.html ./

RUN npm run build && rm -rf node_modules && chown -R node:node /app/web-build

ENV NODE_ENV=production PORT=8080

EXPOSE 8080

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "play.mjs", "--prod"]
