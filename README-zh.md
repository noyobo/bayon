# Bayon

Git, without the rest.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./website/pages/public/workspace-dark.jpg" />
  <img alt="Bayon" src="./website/pages/public/workspace-light.jpg" />
</picture>

向 [AngKorGit](https://github.com/cheat2001/angkorgit) 致敬。

本项目全程由 Cursor AI 编写。我没有对代码做 review。我亲手定制的是工程架构、UI 设计、性能优化，以及围绕个人使用习惯的产品取舍。Bayon 这个名字，以及 *Git, without the rest.* 这句 slogan，也是 Cursor AI 起的。

## 运行要求

**PATH 上需要 git 2.36 或更新版本。** 仓库 hook 通过 `git hook run` 执行（该子命令自 2.36 起提供）。Bayon 不自己去拉起 `.git/hooks/*`——那样会漏掉 `core.hooksPath`（husky / lefthook）、可执行位，以及 Windows 上只有 Git for Windows 能正确处理的 shebang。版本更低时会直接拒绝操作，而不是当作 hook 已通过继续提交。

## 诊断日志

Bayon 会在应用配置目录的 `logs/` 下写一份按日切割的审计日志（命令、错误、耗时），方便从文件排查问题、不必复现。密码、token、API key 和文件内容会脱敏；仓库只记文件夹名，不写完整 home 路径。

默认开启。不需要的话在 **设置 → General → Audit log** 关掉。**帮助 → Open Today's Log** / **Show Logs Folder** 仍可打开磁盘上已有的文件。

## 许可证

自本次许可变更起，noyobo 为 Bayon 新增的原创内容采用 [MITNC-1.0](LICENSE)。AngKorGit 原有代码和此前以 MIT 发布的 Bayon 版本继续适用[原 MIT 声明](LICENSE-UPSTREAM)。第三方内容保留各自的许可。
