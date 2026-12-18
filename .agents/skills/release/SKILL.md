---
name: release
description: >-
  ADB Quick Link 项目的标准发版与打 Tag 流程。当用户要求发版、升级版本号、打 tag 或触发 Release 构建时使用。
---

# ADB Quick Link 发版流程

执行版本发布时，按以下 5 步依次完成，确保前后端版本号、更新日志与 Git 标签完全一致。

## 1. 检查分支与工作区
- 确认当前处于 `main` 分支且工作区无未提交的业务代码（若有，先按 `git-commit-message` 规范提交）。
- 确定目标 SemVer 版本号（格式 `X.Y.Z`，标签格式 `vX.Y.Z`）。

## 2. 同步更新版本号与更新日志
同时更新以下 4 个文件：
1. `package.json`：`"version": "X.Y.Z"`
2. `src-tauri/tauri.conf.json`：`"version": "X.Y.Z"`
3. `src-tauri/Cargo.toml`：`version = "X.Y.Z"`
4. `CHANGELOG.md`：在顶部新增 `## [X.Y.Z] - YYYY-MM-DD` 节，按 `Added` / `Changed` / `Fixed` 简明记录本次变更。

## 3. 构建与编译验证
- 前端构建：`pnpm build`（在仓库根目录执行，确保 `tsc` 与 `vite build` 无报错）。
- 后端检查：`cargo check`（在 `src-tauri` 目录执行，确认编译通过并同步 `src-tauri/Cargo.lock`）。

## 4. 提交版本变更与创建附注标签
- 暂存 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`CHANGELOG.md`。
- 提交规范：`📦 build(release): 发布 vX.Y.Z 版本`（附带 `### 版本发布 > vX.Y.Z` 结构化 Body）。
- 创建附注标签：`git tag -a vX.Y.Z -m "Release vX.Y.Z"`。

## 5. 推送至远程仓库
- 推送主分支与标签：`git push origin main` 与 `git push origin vX.Y.Z`。
- 推送 `v*` 标签后将自动触发 GitHub Actions 跨平台构建与 Release 发布。
