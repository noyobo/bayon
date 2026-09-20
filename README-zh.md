# Bayon

Git, without the rest.

![Bayon](./assets/snapshot.png)

向 [AngKorGit](https://github.com/cheat2001/angkorgit) 致敬。

本项目全程由 Cursor AI 编写。我没有对代码做 review。我亲手定制的是工程架构、UI 设计、性能优化，以及围绕个人使用习惯的产品取舍。Bayon 这个名字，以及 *Git, without the rest.* 这句 slogan，也是 Cursor AI 起的。

## 运行要求

**PATH 上需要 git 2.36 或更新版本。** 仓库 hook 通过 `git hook run` 执行（该子命令自 2.36 起提供）。Bayon 不自己去拉起 `.git/hooks/*`——那样会漏掉 `core.hooksPath`（husky / lefthook）、可执行位，以及 Windows 上只有 Git for Windows 能正确处理的 shebang。版本更低时会直接拒绝操作，而不是当作 hook 已通过继续提交。
