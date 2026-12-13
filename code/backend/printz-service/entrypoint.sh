#!/bin/sh
set -e

echo "Running database migrations..."
npx prisma7 migrate deploy

# Opt-in: SEED_DATABASE=true loads the demo orders on start
if [ "$SEED_DATABASE" = "true" ]; then
  echo "Seeding database..."
  npx tsx prisma/seed.ts
fi

exec node dist/server.js
