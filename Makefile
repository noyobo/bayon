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
build-app: prune-target ## Local .app from the debug cache (no LTO)
	$(MAKE) _tauri-build TAURI_ARGS='--debug --bundles app'

##@ Release (macOS)

.PHONY: release-mac
release-mac: prune-target ## Build the release .app for installation or packaging
	$(MAKE) _tauri-build TAURI_ARGS='--bundles app'

RELEASE_APP := $(CARGO_TARGET)/release/bundle/macos/Bayon.app

.PHONY: install-mac
install-mac: ## Install the release .app from release-mac to /Applications
	@test -d $(RELEASE_APP) || { echo "missing $(RELEASE_APP); run make release-mac"; exit 1; }
	rm -rf /Applications/Bayon.app
	ditto $(RELEASE_APP) /Applications/Bayon.app
	open -a /Applications/Bayon.app

##@ Release signing (macOS)

# Codesign with a certificate already in your keychain (your Xcode / Apple ID
# login). No password, no notarization. The identity is auto-detected; set it
# yourself when the keychain holds more than one:
#   MAC_SIGN_IDENTITY="Apple Development: Name (XXXX)"   # or a Developer ID
# With no identity found it signs ad-hoc ("-"), which still runs locally.
MAC_EXPORT_DIR := $(CARGO_TARGET)/release/bundle/export
MAC_PKG := $(MAC_EXPORT_DIR)/Bayon.pkg
MAC_INSTALLER_IDENTITY ?= $(shell security find-identity -v -p basic 2>/dev/null | awk -F'"' '/Developer ID Installer:/ {print $$2; exit}')
MAC_VERSION = $(shell /usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$(RELEASE_APP)/Contents/Info.plist")
MAC_SIGN_IDENTITY ?= $(shell security find-identity -v -p codesigning 2>/dev/null | awk '$$2 ~ /^[0-9A-Fa-f]{40}$$/ {print $$2; exit}')
SIGN_ID = $(if $(strip $(MAC_SIGN_IDENTITY)),$(MAC_SIGN_IDENTITY),-)
# Extra codesign flags; dist-mac adds hardened runtime for notarization.
CODESIGN_OPTS ?=

.PHONY: sign-mac
sign-mac: ## Codesign the release .app with a local keychain cert (no password)
	@test -d "$(RELEASE_APP)" || { echo "missing $(RELEASE_APP); run make release-mac"; exit 1; }
	bash scripts/macos/prepare.sh "$(RELEASE_APP)" "$(MAC_EXPORT_DIR)/packages" "$(MAC_VERSION)"
	@echo "signing identity: $(SIGN_ID)"
	codesign --force --deep $(CODESIGN_OPTS) $(if $(MAC_ENTITLEMENTS),--entitlements "$(MAC_ENTITLEMENTS)") --sign "$(SIGN_ID)" "$(RELEASE_APP)"
	codesign --verify --verbose=2 "$(RELEASE_APP)"

.PHONY: export-mac
export-mac: ## Package the signed .app and optional CLI as a PKG
	@test -f "$(MAC_EXPORT_DIR)/packages/cli.pkg" || { echo "run make sign-mac first"; exit 1; }
	@stage=$$(mktemp -d) || exit 1; trap 'rm -rf "$$stage/Bayon.app"; rmdir "$$stage"' EXIT; \
		ditto "$(RELEASE_APP)" "$$stage/Bayon.app" && \
		pkgbuild --root "$$stage" --install-location /Applications --identifier dev.bayon.app --component-plist scripts/macos/components.plist --version "$(MAC_VERSION)" "$(MAC_EXPORT_DIR)/packages/app.pkg"
	productbuild --distribution "$(MAC_EXPORT_DIR)/packages/Distribution.xml" --package-path "$(MAC_EXPORT_DIR)/packages" $(if $(MAC_INSTALLER_IDENTITY),--sign "$(MAC_INSTALLER_IDENTITY)" --timestamp) "$(MAC_PKG)"
	cd "$(MAC_EXPORT_DIR)" && shasum -a 256 Bayon.pkg > SHA256SUMS

.PHONY: pack-mac
pack-mac: release-mac sign-mac export-mac ## Build, sign and package a local installer

##@ Release notarizing (macOS, Developer ID — optional)

# Only for public distribution with a "Developer ID Application" cert and a paid
# Apple Developer account. Credentials come from the environment:
#   APPLE_ID + APPLE_PASSWORD (app-specific) + APPLE_TEAM_ID
#   or a stored profile: APPLE_KEYCHAIN_PROFILE
#     (xcrun notarytool store-credentials <profile>)
# Point MAC_SIGN_IDENTITY at the Developer ID cert for these targets.
NOTARIZE_CREDS = $(if $(APPLE_KEYCHAIN_PROFILE),--keychain-profile "$(APPLE_KEYCHAIN_PROFILE)",--apple-id "$(APPLE_ID)" --password "$(APPLE_PASSWORD)" --team-id "$(APPLE_TEAM_ID)")

.PHONY: notarize-mac
notarize-mac: ## Notarize and staple the signed installer
	@test -n "$(MAC_INSTALLER_IDENTITY)" || { echo "Developer ID Installer required"; exit 1; }
	@test -n "$(APPLE_KEYCHAIN_PROFILE)$(APPLE_ID)" || { echo "set APPLE_KEYCHAIN_PROFILE, or APPLE_ID + APPLE_PASSWORD + APPLE_TEAM_ID"; exit 1; }
	@xcrun notarytool submit "$(MAC_PKG)" --wait $(NOTARIZE_CREDS)
	xcrun stapler staple "$(MAC_PKG)"
	xcrun stapler validate "$(MAC_PKG)"
	cd "$(MAC_EXPORT_DIR)" && shasum -a 256 Bayon.pkg > SHA256SUMS

.PHONY: dist-mac
dist-mac: CODESIGN_OPTS = --options runtime --timestamp
dist-mac: pack-mac notarize-mac ## Sign, package and notarize a PKG

##@ Miscellaneous

.PHONY: logo
logo: ## Generate app icons and refresh icns/ico
	bun scripts/generate-icons.mjs
	bun run --cwd apps/desktop tauri icon ../../assets/bayon-icon.svg -p 1024 -o ../../assets
	mv assets/1024x1024.png assets/bayon-icon-1024.png
	cp assets/bayon-icon-1024.png assets/bayon-icon.png
	cp assets/bayon-icon.png website/pages/public/bayon-icon.png
	bun run --cwd apps/desktop tauri icon ../../assets/bayon-icon.png --ios-color "#171615"

.PHONY: icons
icons: logo ## Same as logo
