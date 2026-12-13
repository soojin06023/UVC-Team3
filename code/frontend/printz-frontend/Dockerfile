# Runs the Vite dev server in a container (local development only)
FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
EXPOSE 5176
CMD ["sh", "-c", "npx svelte-kit sync && npm run dev -- --host 0.0.0.0"]
