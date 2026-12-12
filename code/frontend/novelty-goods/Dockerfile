FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY vite.config.ts tsconfig.json ./
COPY src/ ./src/
COPY static/ ./static/
RUN npm ci && npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5175
COPY --from=build /app/package.json ./
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
USER node
EXPOSE 5175
CMD ["node", "build"]
