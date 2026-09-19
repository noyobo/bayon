# Startup open finishes the tip without waiting on discovery

After Tip Frame hydrates, `resolveStartupOpen` starts `open` on the provisional tip path immediately. Recents and CLI discovery run in parallel. A CLI open to another path switches; same path reuses the in-flight open. No stamp → `startupRepositoryPath`.

## Not this ADR

- Stamp identity (ADR-0020)
- Merging `boot-tabs.json` and zustand persistence on disk
