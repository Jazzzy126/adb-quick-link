import * as Tooltip from "@radix-ui/react-tooltip";
import {
  ArrowUpCircle,
  Download,
  FileArchive,
  HelpCircle,
  Loader2,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Sun,
  Terminal,
  Wifi,
  Wrench,
} from "lucide-react";
import type { ThemeMode } from "../lib/theme";
import { cn } from "../lib/utils";
import type { AdbStatus } from "../types";

interface LeftRailProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  adbStatus: AdbStatus | null;
  onlineCount: number;
  apkCount: number;
  installing: boolean;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  onOpenInstaller: () => void;
  onOpenWirelessPair: () => void;
  onOpenTools: () => void;
  onOpenLogcat: () => void;
  onOpenGuide: () => void;
  onOpenUpdater: () => void;
  hasAppUpdate: boolean;
  onOpenAppUpdater: () => void;
}

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  Icon: typeof Monitor;
}> = [
  { mode: "system", label: "系统", Icon: Monitor },
  { mode: "light", label: "明亮", Icon: Sun },
  { mode: "dark", label: "暗黑", Icon: Moon },
];

export function LeftRail({
  collapsed,
  onToggleCollapse,
  adbStatus,
  onlineCount,
  apkCount,
  installing,
  themeMode,
  onThemeModeChange,
  onOpenInstaller,
  onOpenWirelessPair,
  onOpenTools,
  onOpenLogcat,
  onOpenGuide,
  onOpenUpdater,
  hasAppUpdate,
  onOpenAppUpdater,
}: LeftRailProps) {
  const adbSourceLabel =
    adbStatus?.source === "managed"
      ? "托管 ADB"
      : adbStatus?.source === "system"
        ? "系统 ADB"
        : "ADB 未就绪";
  const adbVersionText = adbStatus?.version
    ? `${adbSourceLabel} · v${adbStatus.version}`
    : adbSourceLabel;

  const navItems = [
    {
      label: "无线配对",
      icon: QrCode,
      onClick: onOpenWirelessPair,
    },
    {
      label: "设备工具",
      icon: Wrench,
      onClick: onOpenTools,
    },
    {
      label: "日志诊断",
      icon: Terminal,
      onClick: onOpenLogcat,
    },
    {
      label: "开启引导",
      icon: HelpCircle,
      onClick: onOpenGuide,
    },
    {
      label: "更新 ADB",
      icon: Download,
      onClick: onOpenUpdater,
    },
    {
      label: "检查更新",
      icon: ArrowUpCircle,
      showDot: hasAppUpdate,
      onClick: onOpenAppUpdater,
    },
  ];

  return (
    <aside
      id="left-rail"
      className={cn(
        "min-h-0 lg:h-screen lg:overflow-y-auto bg-surface-container-low border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between gap-4 transition-[padding] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
        collapsed ? "p-3 lg:items-center" : "p-4"
      )}
    >
      <div className={cn("flex flex-col gap-4", collapsed && "lg:items-center w-full")}>
        {/* Brand Identity + Collapse Toggle */}
        <div className="flex flex-col gap-gutter-md w-full">
          <div
            className={cn(
              "flex items-center gap-gutter-sm",
              collapsed ? "justify-between lg:flex-col lg:gap-gutter-md" : "justify-between"
            )}
          >
            <div className={cn("flex items-center min-w-0", collapsed ? "gap-0" : "gap-gutter-md")}>
              <div className="w-9 h-9 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0 shadow-xs">
                <Wifi size={18} aria-hidden="true" />
              </div>
              <div
                aria-hidden={collapsed}
                className={cn(
                  "flex flex-col gap-0.5 min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
                  collapsed ? "max-w-0 opacity-0" : "max-w-[160px] opacity-100"
                )}
              >
                <h1 className="font-headline text-lg font-bold leading-6 tracking-tight text-on-surface truncate">
                  ADB Link
                </h1>
                <span
                  role="status"
                  className="inline-flex items-center gap-gutter-xs self-start px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-xs font-semibold tabular-nums"
                >
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      onlineCount > 0 ? "bg-status-online" : "bg-outline"
                    )}
                    aria-hidden="true"
                  />
                  <span>{onlineCount} 台在线</span>
                </span>
              </div>
            </div>

            <Tooltip.Root>
              <Tooltip.Trigger asChild>
                <button
                  type="button"
                  data-icon-btn=""
                  aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
                  aria-expanded={!collapsed}
                  onClick={onToggleCollapse}
                  className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md bg-surface-container-lowest dark:bg-surface-container text-on-surface-variant border border-outline-variant hover:bg-surface-container-high hover:text-on-surface shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {collapsed ? (
                    <PanelLeftOpen size={16} />
                  ) : (
                    <PanelLeftClose size={16} />
                  )}
                </button>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  side="right"
                  sideOffset={8}
                  className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
                >
                  {collapsed ? "展开侧边栏" : "折叠侧边栏"}
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          </div>

          <p
            aria-hidden={collapsed}
            className={cn(
              "text-xs leading-[18px] text-on-surface-variant overflow-hidden transition-[max-height,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
              collapsed ? "max-h-0 opacity-0" : "max-h-12 opacity-100"
            )}
          >
            Android 无线调试引导、局域网发现与批量 APK 安装
          </p>
        </div>

        {/* Primary & Utility Commands */}
        <nav aria-label="快捷操作" className="flex flex-col gap-gutter-sm w-full">
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button
                type="button"
                onClick={onOpenInstaller}
                className={cn(
                  "h-9 w-full inline-flex items-center justify-center rounded-md bg-primary text-on-primary text-[13px] font-semibold shadow-xs hover:bg-primary/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  collapsed ? "gap-0 px-0" : "gap-gutter-sm px-gutter-md"
                )}
              >
                {installing ? (
                  <Loader2 size={16} className="animate-spin shrink-0" />
                ) : (
                  <FileArchive size={16} className="shrink-0" />
                )}
                <span
                  className={cn(
                    "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
                    collapsed ? "max-w-0 opacity-0" : "max-w-[160px] opacity-100"
                  )}
                >
                  {installing
                    ? "正在安装..."
                    : apkCount > 0
                      ? `安装 APK (${apkCount})`
                      : "安装 APK"}
                </span>
              </button>
            </Tooltip.Trigger>
            {collapsed && (
              <Tooltip.Portal>
                <Tooltip.Content
                  side="right"
                  sideOffset={8}
                  className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
                >
                  {apkCount > 0 ? `安装 APK (${apkCount})` : "安装 APK"}
                </Tooltip.Content>
              </Tooltip.Portal>
            )}
          </Tooltip.Root>

          <div className="h-px bg-outline-variant my-gutter-xs" aria-hidden="true" />

          {navItems.map(({ label, icon: Icon, showDot, onClick }) => (
            <Tooltip.Root key={label}>
              <Tooltip.Trigger asChild>
                <button
                  type="button"
                  onClick={onClick}
                  className={cn(
                    "group relative h-9 w-full inline-flex items-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface text-[13px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    collapsed
                      ? "justify-center gap-0 px-0"
                      : "justify-start gap-gutter-md px-gutter-md"
                  )}
                >
                  <Icon
                    size={16}
                    className="shrink-0 text-on-surface-variant group-hover:text-on-surface transition-colors"
                    aria-hidden="true"
                  />
                  <span
                    className={cn(
                      "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
                      collapsed ? "max-w-0 opacity-0" : "max-w-[160px] opacity-100"
                    )}
                  >
                    {label}
                  </span>
                  {showDot && (
                    <span
                      aria-label="有可用更新"
                      className={cn(
                        "w-2 h-2 rounded-full bg-status-online shrink-0",
                        collapsed ? "absolute top-1.5 right-1.5" : "ml-auto"
                      )}
                    />
                  )}
                </button>
              </Tooltip.Trigger>
              {collapsed && (
                <Tooltip.Portal>
                  <Tooltip.Content
                    side="right"
                    sideOffset={8}
                    className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
                  >
                    {label}
                  </Tooltip.Content>
                </Tooltip.Portal>
              )}
            </Tooltip.Root>
          ))}
        </nav>
      </div>

      {/* Rail Footer: ADB Version + 3-Mode Theme Switcher */}
      <div className="flex flex-col gap-gutter-md pt-gutter-lg border-t border-outline-variant w-full">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <div
              className={cn(
                "h-9 rounded-md bg-surface-container-lowest dark:bg-surface-container border border-outline-variant px-gutter-md flex items-center gap-gutter-sm",
                collapsed && "justify-center px-0"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full shrink-0",
                  adbStatus?.available ? "bg-status-online" : "bg-accent-amber"
                )}
                aria-hidden="true"
              />
              {!collapsed && (
                <span className="font-mono text-xs text-on-surface-variant tabular-nums truncate">
                  {adbVersionText}
                </span>
              )}
            </div>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              side={collapsed ? "right" : "top"}
              sideOffset={8}
              className="z-50 max-w-[280px] rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1.5 text-xs text-on-surface shadow-lg"
            >
              <p className="font-semibold">{adbVersionText}</p>
              {adbStatus?.path && (
                <p className="mt-1 break-all font-mono text-xs text-on-surface-variant">
                  {adbStatus.path}
                </p>
              )}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>

        {/* 3-Mode Theme Switcher */}
        <div
          role="group"
          aria-label="主题模式切换"
          className={cn(
            "grid gap-gutter-xs p-gutter-xs rounded-lg bg-surface-container border border-outline-variant",
            collapsed ? "grid-cols-1" : "grid-cols-3"
          )}
        >
          {THEME_OPTIONS.map(({ mode, label, Icon }) => {
            const active = themeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                aria-label={`切换为${label}模式`}
                onClick={() => onThemeModeChange(mode)}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-gutter-xs px-gutter-xs rounded-md text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  active
                    ? "bg-surface-container-lowest dark:bg-surface-container-high text-on-surface border border-outline-variant shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface"
                )}
              >
                <Icon
                  size={14}
                  className={cn("shrink-0", active && "text-primary")}
                  aria-hidden="true"
                />
                {!collapsed && <span>{label}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
