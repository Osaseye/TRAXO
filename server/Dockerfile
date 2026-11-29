FROM node:22-slim

WORKDIR /app

# Install production + build dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Copy source and compile TypeScript
COPY tsconfig.json ./
COPY src ./src
COPY algorithms ./algorithms
COPY scripts ./scripts
RUN npm run build

# Writable SQLite data directory (Hugging Face Spaces runs as UID 1000)
RUN mkdir -p /app/data && chmod 777 /app/data

ENV NODE_ENV=production
ENV PORT=7860
ENV TRAXO_SQLITE_PATH=/app/data/traxo_market.db

EXPOSE 7860

CMD ["node", "--max-old-space-size=512", "dist/src/index.js"]
