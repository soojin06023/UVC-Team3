# Debian (glibc) so better-sqlite3 and Prisma use their prebuilt binaries: no compiler needed.
FROM node:24-bookworm-slim AS build

WORKDIR /app

# Prisma config + schema must be present before install: postinstall runs `prisma7 generate`
COPY package*.json prisma7.config.ts ./
COPY prisma/ ./prisma/
RUN DATABASE_URL=file:/tmp/build.sqlite npm ci

COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production

# Keeps devDependencies: entrypoint.sh needs the prisma7 CLI and tsx for migrate + seed
COPY --from=build /app/package.json /app/prisma7.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/dist ./dist
# prisma/seed.ts imports the generated client source
COPY --from=build /app/src/generated ./src/generated
COPY entrypoint.sh ./
RUN sed -i "s/\r$//" entrypoint.sh && chmod +x entrypoint.sh && mkdir -p /data

EXPOSE 4006
ENTRYPOINT ["./entrypoint.sh"]
