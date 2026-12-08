# SPDX-License-Identifier: GPL-3.0-or-later

# ── Configuration
BUN_VERSION := $(shell cat docker/bun-version)
BUN_DIGEST  := $(shell cat docker/bun-digest)
HOST_UID    := $(shell id -u)
HOST_GID    := $(shell id -g)
export BUN_VERSION BUN_DIGEST HOST_UID HOST_GID

# Every image this repository builds carries its folder as a label: found by
# it, not by name, so a moved or deleted clone leaves orphans that can be told
# apart. The base images (bun, debian, ubuntu) carry none and are never touched.
LABEL       := md2pdf.repo
MD2PDF_REPO := $(CURDIR)
export MD2PDF_REPO
comma       := ,

COMPOSE    := docker compose -f docker/docker-compose.yml
BUN_IMAGE  := oven/bun:$(BUN_VERSION)-debian@$(BUN_DIGEST)
BUN_DOCKER := docker run --rm -u "$$(id -u):$$(id -g)" -e HOME=/tmp -v "$$PWD":/src -w /src
BUN_RUN    := $(BUN_DOCKER) $(BUN_IMAGE) sh -c

MD       ?= templates/report/report.md
PRINTER  ?=

.DEFAULT_GOAL := help
.PHONY: help build lint format test unit integration pdf pdf-once pdf-watch watch same-text package test-deb try-deb bench-deb release-notes clean docker docker-list docker-remove list remove subtree subtree-pull pull lock
# A "$$" in a prerequisite list is expanded only when make checks that target:
# Docker is asked only by the targets that need it.
.SECONDEXPANSION:

# ── Development
build:
	$(COMPOSE) build

# After a change of package.json: bun.lock written again, by the bun of the
# image, as make lint reads it (--frozen-lockfile).
lock:
	$(BUN_RUN) "bun install --silent"

# ── Quality
lint:
	@bash scripts/dev/check-headers.sh
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun run lint"

format:
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun run format"

# ── Tests
test: unit integration

# TESTS: the test files to run alone (test/fonts.test.ts), while working on one
# module.
unit:
	$(BUN_RUN) "bun install --silent --frozen-lockfile && bun test $(TESTS)"

# make integration: md2pdf run on files and its PDFs read, by
# scripts/dev/test-md2pdf.sh, in the app image. The image is kept idle for the
# time of the tests, which `docker exec` into it: there is no server, no port.
# The container has a name of its own, so a leftover of an interrupted run is
# found and removed.
#   start_test_container   the app image up, doing nothing but waiting
#   stop_test_container    the container removed, running or not
TEST_CONTAINER := md2pdf-test
export TEST_CONTAINER

start_test_container = $(COMPOSE) run -d --name $(TEST_CONTAINER) app sleep infinity > /dev/null
stop_test_container  = docker rm -f $(TEST_CONTAINER) > /dev/null

integration:
	@mkdir -p output
	@$(stop_test_container) 2>&1 || true
	@$(start_test_container)
	@bash scripts/dev/test-md2pdf.sh; status=$$?; $(stop_test_container); exit $$status

# ── Debian package
package:
	bash scripts/deb/build-deb.sh

test-deb:
	bash scripts/deb/test-deb.sh

try-deb:
	bash scripts/deb/try-deb.sh

bench-deb:
	@bash scripts/deb/bench-deb.sh

# TAG: the tag to come (v0.5.0); the note its release page will show, read
# before tagging.
release-notes:
	@bash scripts/deb/release-notes.sh $(TAG)

# ── Manual composition
# A path made absolute by the shell, in quotes: make's own path functions
# (abspath, dir, notdir) cut a name at its spaces, and a client's folder may
# hold some.
#   abs_dir,path    the folder of path, absolute
#   abs_file,path   path, absolute
#   base_name,path  path without its folder
# cd is silenced: with CDPATH set, it prints the folder it goes to.
abs_dir   = "$$(cd "$$(dirname "$(1)")" > /dev/null && pwd)"
abs_file  = "$$(cd "$$(dirname "$(1)")" > /dev/null && pwd)/$$(basename "$(1)")"
base_name = "$$(basename "$(1)")"

# make pdf MD=<file.md>: md2pdf run in the app image, which has WeasyPrint. The
# file's folder is mounted there and md2pdf writes the PDF beside the file, for
# the printer PRINTER names, when it does.
# It is named from inside that folder, as a person runs md2pdf in it, so a
# refusal names it short. make pdf watch: md2pdf --watch, the PDF made again
# at each save of the text, its images or a template of templates/, until
# Ctrl+C; a PDF reader shows it, reloading it by itself.
#   md2pdf    the command, run in MD's folder, for PRINTER if there is one
#   has_md    stops make when MD is no file
md2pdf  = $(COMPOSE) run --rm -T -v $(call abs_dir,$(MD)):/work -w /work app bun run /app/src/cli.ts \
	$(if $(PRINTER),--printer "$(PRINTER)")
has_md  = [ -f "$(MD)" ] || { echo "✗ $(MD) is not a file: MD=<file.md>" >&2; exit 1; }

pdf: pdf-$$(or $$(filter watch,$$(MAKECMDGOALS)),once)

# The action word is a goal too: it must exist, and do nothing.
watch:
	@:

pdf-once:
	@$(has_md)
	@$(md2pdf) $(call base_name,$(MD)) > /dev/null && echo "PDF: $(MD:.md=.pdf)"

pdf-watch:
	@$(has_md)
	@$(md2pdf) $(call base_name,$(MD)) --watch

# ── Rewriting a text
# make same-text OLD=<a.md> NEW=<b.md>: whether two texts hold the same words
# once their markup is removed, and else where they part. Make ends with 0 for
# the same text and 2 for anything else, as it does for any recipe that fails.
# Each file is mounted where it is on this host, read only.
#   mount,path    path handed to the container at the same place, read only
#   locale_vars   the variables the language is read from, handed on
#   same_text     the command, run through Bun
mount       = -v $(call abs_file,$(1)):$(call abs_file,$(1)):ro
locale_vars = -e LC_ALL -e LC_MESSAGES -e LANG
same_text   = $(BUN_DOCKER) $(call mount,$(OLD)) $(call mount,$(NEW)) $(locale_vars) \
	$(BUN_IMAGE) bun run src/same-text.ts $(call abs_file,$(OLD)) $(call abs_file,$(NEW))

same-text:
	@[ -f "$(OLD)" ] && [ -f "$(NEW)" ] || { echo "✗ OLD and NEW are files: make same-text OLD=<a.md> NEW=<b.md>" >&2; exit 2; }
	@$(same_text)

# ── Shared with md2web
# make subtree pull: reader/, the code md2web reads Markdown with, brought up
# to date from md2web's folder, FROM=<folder> when it is not next to md2pdf.
# md2web is where reader/ is written; md2pdf holds it as a git subtree, added
# the first time and pulled after, never edited here. Its history is squashed
# to one commit, so md2pdf's stays its own.
#   reader_here       the folder, once it is in this repository
#   branch_missing    is md2web's branch of reader/ absent from FROM?
#   subtree_add       the command of the first time
#   subtree_pull      the command after, with git's own message, no editor
#   git_or_say,cmd    cmd's output kept, shown only when it fails; V=1 shows it
FROM          ?= ../02-md2web
READER_DIR    := reader
READER_BRANCH := reader-split

reader_here    = $(wildcard $(READER_DIR))
branch_missing = [ -z "$$(git -C "$(FROM)" branch --list $(READER_BRANCH))" ]
subtree_add    = git subtree add --prefix=$(READER_DIR) "$(FROM)" $(READER_BRANCH) --squash
subtree_pull   = GIT_MERGE_AUTOEDIT=no git subtree pull --prefix=$(READER_DIR) "$(FROM)" $(READER_BRANCH) --squash
git_or_say     = $(if $(V),$(1),out=$$($(1) 2>&1) || { echo "$$out" >&2; exit 1; })

subtree: subtree-pull

# The action word is a goal too: it must exist, and do nothing.
pull:
	@:

subtree-pull:
	@[ -e "$(FROM)/.git" ] || { echo "✗ $(FROM) is not md2web's folder: FROM=<its folder>" >&2; exit 1; }
	@if $(branch_missing); then echo "✗ $(FROM) has no $(READER_BRANCH) branch: run make subtree split there" >&2; exit 1; fi
	@$(call git_or_say,$(if $(reader_here),$(subtree_pull),$(subtree_add)))
	@echo "✓ $(READER_DIR): $(if $(reader_here),brought up to date,added)"

# ── Cleanup
clean:
	rm -rf dist/build dist/*.deb output node_modules

# ── Docker
# make docker [list]: every image built by md2pdf on this host, and whose.
# make docker remove: this repository's images and the orphans; IMAGE=<id> for one.
#   md2pdf_images   every image built by md2pdf, by id
#   folder_of,id    the folder it was built for
#   users_of,id     the containers created from it
#   owner_of,id     "this repository", another clone's folder, or "orphan (was …)"
md2pdf_images = $(sort $(shell docker image ls -q --filter label=$(LABEL)))
folder_of     = $(shell docker image inspect -f '{{index .Config.Labels "$(LABEL)"}}' $(1) 2>/dev/null)
line_of       = docker image ls --filter label=$(LABEL) --format '{{printf "%-14s" .Repository}} {{.ID}} {{printf "%8s" .Size}}' | grep -F $(1)
users_of      = $(shell docker ps -a --filter ancestor=$(1) --format '{{.Names}}')
owner         = $(if $(filter $(MD2PDF_REPO),$(1)),this repository,$(if $(wildcard $(1)),$(1),orphan (was $(1))))
owner_of      = $(call owner,$(call folder_of,$(1)))
removable     = $(foreach id,$(md2pdf_images),$(if $(filter this orphan,$(firstword $(call owner_of,$(id)))),$(id)))

docker: docker-$$(or $$(filter list remove,$$(MAKECMDGOALS)),list)

# The action words are goals too: they must exist, and do nothing.
list remove:
	@:

# One target per image: make does the looping, each recipe handles one.
docker-list: $$(addprefix list-image-,$$(md2pdf_images))
	@$(if $^,,echo "No image built by md2pdf.")

list-image-%:
	@echo "$$($(call line_of,$*))  $(call owner_of,$*)"

# A container made from the image blocks its removal. $(call free,id,containers)
free = $(if $(2),$(error $(1): used by container $(2)$(comma) stop it first))

docker-remove: $$(addprefix remove-image-,$$(or $$(IMAGE),$$(removable)))
	@$(if $^,,echo "Nothing to remove.")

remove-image-%:
	$(if $(call folder_of,$*),,$(error $*: not built by md2pdf$(comma) left alone))
	$(call free,$*,$(call users_of,$*))
	docker rmi $*

# ── Help
help:
	@echo "Development"
	@echo "  build        Build the development image"
	@echo "  lock         Write bun.lock again after a change of package.json"
	@echo ""
	@echo "Quality"
	@echo "  lint         Check license headers, code style (Biome) and types"
	@echo "  format       Format code (Biome)"
	@echo ""
	@echo "Tests"
	@echo "  test         Run unit and integration tests"
	@echo "  unit         Run unit tests; TESTS=<files> for some"
	@echo "  integration  Run md2pdf on files in the development image and read its PDFs"
	@echo ""
	@echo "Debian package"
	@echo "  package      Build dist/md2pdf_<version>_amd64.deb"
	@echo "  test-deb     Install and test the .deb on clean Debian and Ubuntu"
	@echo "  try-deb      Try the .deb in a shell of a clean container"
	@echo "  bench-deb    Time md2pdf of the .deb, cold and warm"
	@echo "  release-notes  The note of a release page; TAG=<v0.5.0>"
	@echo ""
	@echo "Manual composition"
	@echo "  pdf          Compose MD with md2pdf, the PDF beside it; PRINTER=<name> for a printer"
	@echo "  pdf watch    The same, again at each save of MD, its images or a template; Ctrl+C stops"
	@echo ""
	@echo "Rewriting a text"
	@echo "  same-text    Say whether two texts hold the same words, markup aside; OLD=<a.md> NEW=<b.md>"
	@echo ""
	@echo "Shared with md2web"
	@echo "  subtree pull Bring reader/ up to date from md2web; FROM=<its folder>"
	@echo ""
	@echo "Cleanup"
	@echo "  clean        Remove packages, generated PDFs and dependencies (keeps the download cache)"
	@echo ""
	@echo "Docker"
	@echo "  docker [list]  Every image built by md2pdf on this host, and whose"
	@echo "  docker remove  This repository's images and the orphans; IMAGE=<id> for one"
