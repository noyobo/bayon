# Upstream contribution

[中文](./Upstream-zh.md)

Three repos:

| Repo | Role |
| --- | --- |
| `cheat2001/angkorgit` | Upstream |
| `noyobo/angkorgit` | GitHub fork of upstream (still the fork relationship) |
| `noyobo/bayon` | This repo — renamed product, independently maintained on `main` |

Product work, tooling, and releases land here and are **not** auto-synced from upstream.

## Local checkout

The `noyobo/angkorgit` working tree is a sibling clone. Its path is `UPSTREAM_CHECKOUT` in `.env.local` (gitignored). Read that file; do not hardcode the path.

Read, compare, and open upstream PRs in that clone. Do **not** use this repo's `upstream-main` branch (`git show upstream-main:`, `git checkout -b … upstream-main`, the old Sync upstream-main workflow). That mirror is gone.

## Opening a PR to upstream

Work in the sibling clone. Branch from its `main`, keep the patch free of Bayon-only edits (Bun / Rspack / fork chrome), then:

```bash
git push -u origin HEAD
gh pr create --repo cheat2001/angkorgit --base main
```
