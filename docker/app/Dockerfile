ARG BUN_VERSION
ARG BUN_DIGEST
FROM oven/bun:${BUN_VERSION}-debian@${BUN_DIGEST}

RUN apt-get update && apt-get install -y \
  chromium \
  fonts-liberation \
  fonts-noto \
  poppler-utils \
  --no-install-recommends \
  && rm -rf /var/lib/apt/lists/*

ENV CHROMIUM_PATH=/usr/bin/chromium
ENV TAMPON_ROOT=/app
ENV TAMPON_OUTPUT_DIR=/app/output
ENV TAMPON_LOG_DIR=/tmp/tampon
ENV TAMPON_NO_BROWSER=1
ENV TAMPON_HOST=0.0.0.0
ENV PORT=3000

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY . .

RUN mkdir -p output

EXPOSE 3000

CMD ["bun", "run", "src/server.ts"]
