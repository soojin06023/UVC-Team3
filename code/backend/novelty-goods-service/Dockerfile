FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json prisma.config.ts ./
COPY prisma/ ./prisma/
RUN DATABASE_URL=file:/tmp/build.sqlite npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build
RUN mkdir -p /data && chown node:node /data

FROM build AS migration
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && if [ \"$SEED_DATABASE\" = true ]; then npm run prisma:seed; fi"]

FROM build AS production-dependencies
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4005
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4005
CMD ["node", "dist/server.js"]
