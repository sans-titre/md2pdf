ARG BUN_VERSION
ARG BUN_DIGEST
FROM oven/bun:${BUN_VERSION}-debian@${BUN_DIGEST}

RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends unzip curl ca-certificates git \
  && rm -rf /var/lib/apt/lists/*

# The repository is bind-mounted with the host user's ownership.
RUN git config --global --add safe.directory /src
