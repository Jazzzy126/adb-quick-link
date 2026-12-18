# Changelog

All notable changes to this project will be documented in this file.

## [0.2.1] - 2026-12-18

### Added
- 接入 Tauri v2 官方应用内自动更新（`tauri-plugin-updater` + `tauri-plugin-process`），支持启动静默检查、左侧栏手动检查与绿点提示
- 新增应用更新弹窗（`AppUpdaterDialog`），支持展示 Release Notes、实时下载进度条与一键重启更新
- 配置 GitHub Releases `latest.json` 更新源及 CI 自动签名发布流程

## [0.2.0] - 2026-12-18

### Added
- 设备工具箱「设备概览」扩充硬件与系统实时监测数据：RAM/内部存储/电池温压与健康度进度条、SoC 平台、ABI 列表、屏幕刷新率、安全补丁日期、构建号、内核版本、开机运行时长、SELinux 状态、Wi-Fi SSID/RSSI 及一键复制
- 主界面新增全局拖拽 APK 提示蒙层，拖入文件时提供直观的导入引导

### Changed
- 全站视觉重构为 shadcn/ui（Zinc）中性极简风格，移除装饰性渐变与彩色图标
- 将「无线配对与连接」移入左侧栏弹窗，主界面升级为宽敞的两栏固定视口布局
- 统一全局按钮尺寸、圆角（`rounded-md`）、图标框大小与卡片密度

### Fixed
- 修复 ADB 版本号提取异常导致状态栏与概览卡片截断的问题
- 优化默认窗口尺寸为 `1160 × 760`（最小 `900 × 620`），并清理无用组件 `TopBar.tsx`

## [0.1.0] - 2026-12-17

### Added
- 无线调试配对（配对码、二维码扫码）与 mDNS 局域网设备自动发现
- USB 设备一键开启 `adb tcpip` 并连接
- APK 拖拽 / 选择安装
- Logcat 实时日志查看、包名过滤、应用重启/清除数据及日志导出
- 设备信息查看、常用调试开关切换与设备文件浏览/传输（Push / Pull）
- 内置 Android Platform-Tools（ADB）检测与一键下载更新
- GitHub Actions 跨平台自动构建与 Release 发布工作流
