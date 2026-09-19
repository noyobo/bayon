# Tip Frame trusts `__ANGKOR_BOOT__` as tip identity

Rust `boot_stamp` owns which repository the first frame shows. The frontend hydrates that stamp's `path` / tip without re-running `startupRepositoryPath` against zustand tabs. Post-boot open prefers the provisional tip path when present; `startupRepositoryPath` remains the fallback when there is no stamp. The stamp carries the `tabs` list Rust used so hydrate can seed zustand — stamp and JS fallback then share one tab list for that launch.

## Not this ADR

- Merging zustand `repoTabs` persistence and `boot-tabs.json` into one file on disk
- Guessing dirty on the stamp
- Boot-path lazy import rules (Quality Checklist lesson 8)
