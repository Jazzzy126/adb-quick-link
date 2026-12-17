# ADB Quick Link

基于 Tauri 2 + React + TypeScript 构建的 Android 无线调试与快速安装桌面工具。

## 主要功能

- **无线调试配对与连接**：支持配对码配对、二维码扫码配对、mDNS 局域网设备自动发现，以及 USB 设备一键开启 `adb tcpip`。
- **APK 快速安装**：支持拖拽或选择本地 `.apk` 文件安装到目标设备。
- **Logcat 实时日志**：支持按设备/应用包名过滤、清空缓冲、应用重启/清除数据及日志导出。
- **设备工具箱**：查看设备硬件/网络/电池信息，快捷切换调试开关（布局边界、指针位置、显示触摸点、深色模式、动画缩放），浏览与传输设备文件（Push / Pull）。
- **内置 ADB 管理**：自动检测系统 ADB，支持一键下载/更新官方 Android Platform-Tools。

## 环境要求

- **Node.js**：建议 v22（或 >= 20）
- **pnpm**：v11+（`corepack enable`）
- **Rust**：stable 工具链（含 `rustfmt`、`clippy`）
- **平台构建依赖**：参考 [Tauri v2 官方前置条件](https://v2.tauri.app/start/prerequisites/)（Linux 需安装 `libwebkit2gtk-4.1-dev` 等系统库）

## 本地开发与构建

```bash
# 安装前端依赖
pnpm install

# 启动桌面端开发模式
pnpm dev

# 仅启动前端 Vite 开发服务器
pnpm dev:web

# 构建前端产物
pnpm build

# 打包当前平台桌面安装包
pnpm tauri build
```

## 代码检查

```bash
# TypeScript 类型检查
pnpm exec tsc --noEmit

# Rust 格式与静态检查（在 src-tauri 目录下）
cargo fmt --check
cargo clippy --all-targets -- -D warnings
```

## 发布流程

仓库已配置 GitHub Actions 工作流（[release.yml](.github/workflows/release.yml)），推送 `v*` 格式标签（如 `v0.1.0`）或手动触发 `workflow_dispatch` 即可自动构建 Windows、macOS（Apple Silicon & Intel）与 Linux 安装包并发布到 GitHub Releases。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
