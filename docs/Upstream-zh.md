# 向上游投稿

[English](./Upstream.md)

三个仓库：

| 仓库 | 角色 |
| --- | --- |
| `cheat2001/angkorgit` | 上游 |
| `noyobo/angkorgit` | 上游的 GitHub fork（fork 关系还在） |
| `noyobo/bayon` | 本仓 — 改名后的产品，在 `main` 上独立维护 |

产品、工具链、发版都落在这里，**不会**自动跟上游同步。

## 本地 checkout

`noyobo/angkorgit` 的工作树在隔壁目录。路径写在 `.env.local` 的 `UPSTREAM_CHECKOUT`（不进 git）。先读那个文件，不要把路径写进仓库。

读代码、对照、开上游 PR 都去那个 clone。不要再用本仓的 `upstream-main` 分支（`git show upstream-main:`、`git checkout -b … upstream-main`、旧的 Sync upstream-main workflow）。那条镜像已经撤掉。

## 给上游开 PR

在隔壁 clone 里干活。从它的 `main` 切分支，补丁里不要带 Bayon 专用改动（Bun / Rspack / fork chrome），然后：

```bash
git push -u origin HEAD
gh pr create --repo cheat2001/angkorgit --base main
```
