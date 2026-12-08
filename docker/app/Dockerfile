ARG BUN_VERSION
ARG BUN_DIGEST
FROM oven/bun:${BUN_VERSION}-debian@${BUN_DIGEST}

RUN apt-get update && apt-get install -y \
  python3 \
  python3-venv \
  libpango-1.0-0 \
  libpangoft2-1.0-0 \
  fonts-liberation \
  fonts-noto \
  poppler-utils \
  --no-install-recommends \
  && rm -rf /var/lib/apt/lists/*

# WeasyPrint and every package it pulls, pinned with their hashes.
COPY docker/weasyprint/requirements.txt /opt/weasyprint-requirements.txt
RUN python3 -m venv /opt/weasyprint \
  && /opt/weasyprint/bin/pip install --quiet --require-hashes --only-binary=:all: \
    -r /opt/weasyprint-requirements.txt

# md2pdf prints through printing/print_pdf.py, WeasyPrint with the protocols
# it may fetch read as URL schemes (its own option refuses every data:).
RUN printf '#!/bin/sh\nexec /opt/weasyprint/bin/python3 -I -B /app/printing/print_pdf.py "$@"\n' \
    > /usr/local/bin/md2pdf-print \
  && chmod 755 /usr/local/bin/md2pdf-print
ENV MD2PDF_WEASYPRINT=/usr/local/bin/md2pdf-print
# The Python that carries WeasyPrint and fontTools, which merges the files of a
# font md2pdf font add fetches.
ENV MD2PDF_PYTHON=/opt/weasyprint/bin/python3
ENV MD2PDF_ROOT=/app
ENV MD2PDF_OUTPUT_DIR=/app/output
ENV MD2PDF_LOG_DIR=/tmp/md2pdf

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY . .

RUN mkdir -p output

CMD ["bun", "run", "src/cli.ts", "--help"]
