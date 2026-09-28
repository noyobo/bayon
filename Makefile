.DEFAULT_GOAL := help

# Local only: do not write ~/.cargo/config.toml. CI cargo jobs skip this Makefile.
SCCACHE := $(shell command -v sccache 2>/dev/null)
ifneq ($(SCCACHE),)
export RUSTC_WRAPPER := sccache
endif

.PHONY: help
help: ## Show this help message with grouped commands
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z0-9_-]+:.*##/ { printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)

##@ Development

.PHONY: dev
dev: ## Start frontend development server (Rspack HMR)
	bun run --cwd apps/desktop dev

# Alongside `make dev` / `bun run dev` on :1420.
TAURI_DEV_PORT ?= 1421

.PHONY: start
start: prune-target ## Full Tauri dev on :1421 (prunes target junk first)
	PORT=$(TAURI_DEV_PORT) bun run --cwd apps/desktop tauri dev --config '{"build":{"devUrl":"http://localhost:$(TAURI_DEV_PORT)","beforeDevCommand":"PORT=$(TAURI_DEV_PORT) bun dev:rspack"}}'

.PHONY: docs
docs: ## Start Rspress documentation site (website/)
	bun run --cwd website dev

##@ Quality

.PHONY: format
format: ## Format code and organize imports with Biome (write changes)
	bun run format

.PHONY: format-check
format-check: ## Check code formatting (CI-friendly)
	bun run format:check

.PHONY: typecheck
typecheck: ## Run TypeScript type checking across workspace
	bun run typecheck

.PHONY: lint
lint: ## Run linters across workspace
	bun run lint

.PHONY: check
check: ## Run all quality checks (format → typecheck → test)
	bun run format:check
	bun run typecheck
	bun test ./tests/unit

##@ Testing

.PHONY: test
test: ## Run unit tests
	bun test ./tests/unit

.PHONY: test-watch
test-watch: ## Run unit tests in watch mode
	bun test ./tests/unit --watch

.PHONY: test-e2e
test-e2e: ## Run E2E tests (Rstest + Playwright)
	bun run test:e2e

##@ Build

.PHONY: build
build: ## Build frontend packages
	bun run --filter '*' build

SIGN_KEY := $(HOME)/.tauri/angkorgit.key
CARGO_TARGET := apps/desktop/src-tauri/target
# rustc leaves old incremental hashes forever. Cap, do not wipe every start.
INCREMENTAL_MAX_MB := 1024

.PHONY: prune-target
prune-target: ## Drop coverage junk, leftover crate names, oversized incremental
	@rm -rf $(CARGO_TARGET)/llvm-cov $(CARGO_TARGET)/llvm-cov-target
	@rm -f $(CARGO_TARGET)/debug/angkorgit $(CARGO_TARGET)/release/angkorgit
	@rm -f $(CARGO_TARGET)/debug/libangkorgit_lib.* $(CARGO_TARGET)/release/libangkorgit_lib.*
	@rm -rf $(CARGO_TARGET)/debug/build/angkorgit-* $(CARGO_TARGET)/release/build/angkorgit-*
	@rm -f $(CARGO_TARGET)/debug/deps/*angkorgit* $(CARGO_TARGET)/release/deps/*angkorgit*
	@for d in $(CARGO_TARGET)/debug/incremental $(CARGO_TARGET)/release/incremental; do \
		if [ -d "$$d" ]; then \
			mb=$$(du -sm "$$d" | cut -f1); \
			if [ "$$mb" -gt $(INCREMENTAL_MAX_MB) ]; then \
				echo "prune-target: dropping $$d ($${mb}MB)"; \
				rm -rf "$$d"; \
			fi; \
		fi; \
	done

.PHONY: clean-target
clean-target: ## Delete the Cargo target dir (full rebuild next time)
	rm -rf $(CARGO_TARGET)

.PHONY: _tauri-build
_tauri-build:
ifeq ($(TAURI_SIGNING_PRIVATE_KEY)$(wildcard $(SIGN_KEY)),)
	bun run --cwd apps/desktop tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}' $(TAURI_ARGS)
else
	TAURI_SIGNING_PRIVATE_KEY="$${TAURI_SIGNING_PRIVATE_KEY:-$$(cat $(SIGN_KEY))}" \
	TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$${TAURI_SIGNING_PRIVATE_KEY_PASSWORD-}" \
	bun run --cwd apps/desktop tauri build $(TAURI_ARGS)
endif

.PHONY: build-app
build-app: prune-target ## Local .app from the debug cache (no LTO, no DMG)
	$(MAKE) _tauri-build TAURI_ARGS='--debug --bundles app'

##@ Release (macOS)

.PHONY: release-mac
release-mac: prune-target ## Fat LTO + .app + DMG, then open the folder
	$(MAKE) _tauri-build TAURI_ARGS='--bundles app,dmg'
	open $(CARGO_TARGET)/release/bundle/dmg

RELEASE_APP := $(CARGO_TARGET)/release/bundle/macos/Bayon.app

.PHONY: install-mac
install-mac: ## Install the release .app from release-mac to /Applications
	@test -d $(RELEASE_APP) || { echo "missing $(RELEASE_APP); run make release-mac"; exit 1; }
	rm -rf /Applications/Bayon.app
	ditto $(RELEASE_APP) /Applications/Bayon.app
	open -a /Applications/Bayon.app

##@ Miscellaneous

.PHONY: logo
logo: ## Generate app icons and refresh icns/ico
	bun scripts/generate-icons.mjs
	cp apps/desktop/src-tauri/icons/icon.png assets/bayon-icon.png
	bun run --cwd apps/desktop tauri icon src-tauri/icons/icon.png

.PHONY: icons
icons: logo ## Same as logo
