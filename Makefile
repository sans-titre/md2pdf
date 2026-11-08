# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2026 Baptiste Laporte

# ── Configuration
HOST_PORT ?= 3000
APP_URL   := http://localhost:$(HOST_PORT)/sans-titre.art/tampon
export HOST_PORT

BUN_VERSION := $(shell cat docker/bun-version)
BUN_DIGEST  := $(shell cat docker/bun-digest)
HOST_UID    := $(shell id -u)
HOST_GID    := $(shell id -g)
export BUN_VERSION BUN_DIGEST HOST_UID HOST_GID

COMPOSE := docker compose -f docker/docker-compose.yml
BUN_RUN := docker run --rm -u "$$(id -u):$$(id -g)" -e HOME=/tmp -v "$$PWD":/src -w /src \
	oven/bun:$(BUN_VERSION)-debian@$(BUN_DIGEST) sh -c

MD       ?= examples/report.md
TEMPLATE ?= report
TITLE    ?= Test
DATE     ?= May 2026
AUTHOR   ?= Jane Doe

.DEFAULT_GOAL := help
.PHONY: help build up down dev lint format test unit integration debug pdf package test-deb try-deb bench-deb clean

# ── Development
build:
	$(COMPOSE) build

up:
	@bash scripts/dev/check-port.sh $(HOST_PORT)
	@mkdir -p output
	$(COMPOSE) up -d
	@echo "Tampon running at $(APP_URL)"

down:
	$(COMPOSE) down

dev:
	@bash scripts/dev/check-port.sh $(HOST_PORT)
	@mkdir -p output
	@echo "Tampon running at $(APP_URL)"
	$(COMPOSE) up

# ── Quality
lint:
	@bash scripts/dev/check-headers.sh
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun run lint"

format:
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun run format"

# ── Tests
test: unit integration

unit:
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun test"

integration: up
	@BASE_URL="$(APP_URL)" bash scripts/dev/test-server.sh; status=$$?; $(MAKE) down; exit $$status

# ── Debian package
package:
	bash scripts/deb/build-deb.sh

test-deb:
	bash scripts/deb/test-deb.sh

try-deb:
	bash scripts/deb/try-deb.sh

bench-deb:
	@bash scripts/deb/bench-deb.sh

# ── Manual composition
debug: up
	@bash -c 'source scripts/test-lib.sh; export BASE_URL="$(APP_URL)"; wait_for_server \
		&& compose "$(TITLE)" "$(TEMPLATE)" "$(MD)" "$(DATE)" "$(AUTHOR)"'; echo ""
	@$(COMPOSE) logs --no-log-prefix app
	$(MAKE) down

pdf: up
	@bash -c 'source scripts/test-lib.sh; export BASE_URL="$(APP_URL)"; wait_for_server \
		&& response=$$(compose "$(TITLE)" "$(TEMPLATE)" "$(MD)" "$(DATE)" "$(AUTHOR)") \
		&& echo "PDF: output/$$(echo "$$response" | jq -r .file)"'
	$(MAKE) down

# ── Cleanup
clean:
	rm -rf dist/build dist/*.deb output node_modules

# ── Help
help:
	@echo "Development"
	@echo "  build        Build the development image"
	@echo "  up           Start Tampon in the background"
	@echo "  down         Stop Tampon"
	@echo "  dev          Start Tampon in the foreground with live logs"
	@echo ""
	@echo "Quality"
	@echo "  lint         Check license headers, code style (Biome) and types"
	@echo "  format       Format code (Biome)"
	@echo ""
	@echo "Tests"
	@echo "  test         Run unit and integration tests"
	@echo "  unit         Run unit tests"
	@echo "  integration  Run HTTP tests against the development server"
	@echo ""
	@echo "Debian package"
	@echo "  package      Build dist/tampon_<version>_amd64.deb"
	@echo "  test-deb     Install and test the .deb on clean Debian and Ubuntu"
	@echo "  try-deb      Try the .deb interactively in a clean container"
	@echo "  bench-deb    Time the start, export and stop cycle of the .deb"
	@echo ""
	@echo "Manual composition"
	@echo "  debug        Compose MD with TEMPLATE and print server logs"
	@echo "  pdf          Compose MD with TEMPLATE into output/"
	@echo ""
	@echo "Cleanup"
	@echo "  clean        Remove packages, generated PDFs and dependencies (keeps the download cache)"
