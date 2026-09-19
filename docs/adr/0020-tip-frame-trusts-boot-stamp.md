# Tip Frame trusts `__ANGKOR_BOOT__` as tip identity

Rust `boot_stamp` owns which repository the first frame shows. The frontend hydrates that stamp's `path` / tip without re-running `startupRepositoryPath` against zustand tabs. Post-boot open prefers the provisional tip path when present; `startupRepositoryPath` remains the fallback when there is no stamp.

## Not this ADR

- Merging zustand `repoTabs` and `boot-tabs.json`
- Guessing dirty on the stamp
- Boot-path lazy import rules (Quality Checklist lesson 8)
