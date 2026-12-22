# Bayon website · Bayon 官网

[English](./pages/en/index.mdx) · [简体中文](./pages/zh/index.mdx)

## Development · 本地开发

Run these commands from the repository root. 在仓库根目录运行以下命令。

```sh
bun install --frozen-lockfile
make docs
BAYON_SITE_BASE=/bayon/ bun run website:build
BAYON_SITE_BASE=/bayon/ bun run website:preview
```

## Content · 内容

- Keep routes in `pages/en` and `pages/zh` paired. The shared homepage uses `components/Home.tsx` and `components/home.json`. 中英文页面路径保持一致，首页共用组件和双语文案。
- Capture the demo repository in both themes with the same file selected in side-by-side mode. Save as `pages/public/workspace-{light,dark}.jpg`. 使用示例仓库，同一文件、同一双栏布局分别截取浅色和深色界面，两个 README 也引用这组图。
- Keep [guides](../docs/guides/en/guide/start/introduction.md) under `docs/guides` and planning material in [docs/product](../docs/product/index.md). It is excluded from the site, search and Markdown exports. 使用指南和内部产品文档仅在仓库中维护，不进入官网、搜索或 Markdown 导出。仓库本身公开可见。
- Run `bun docs/product/sync-feature-markmap.ts` after editing the internal feature tree. 修改内部功能树后运行此命令更新脑图。

## Deployment · 部署

[Website workflow](../.github/workflows/pages.yml) builds the site on main website changes, successful main macOS release runs and manual dispatches on main. It resolves the latest stable installer in CI. Local builds link to the latest release page. Only `website/doc_build` is published at [GitHub Pages](https://noyobo.github.io/bayon/).

主分支官网更新、主分支 macOS 发布工作流成功或手动触发时，自动获取最新正式版安装包地址并构建。仅发布静态产物。本地构建默认指向正式版页面。
