import * as Tooltip from "@radix-ui/react-tooltip";
import { Download, FileArchive, HelpCircle, Terminal, Wifi, Wrench } from "lucide-react";
import type { AdbStatus } from "../types";
import { cn } from "../lib/utils";
import { Badge, Button } from "./ui";

interface TopBarProps {
  adbStatus: AdbStatus | null;
  onlineCount: number;
  apkCount: number;
  installing: boolean;
  onOpenInstaller: () => void;
  onOpenLogcat: () => void;
  onOpenTools: () => void;
  onOpenUpdater: () => void;
  onOpenGuide: () => void;
}

export function TopBar({
  adbStatus,
  onlineCount,
  apkCount,
  installing,
  onOpenInstaller,
  onOpenLogcat,
  onOpenTools,
  onOpenUpdater,
  onOpenGuide,
}: TopBarProps) {
  const versionText = adbStatus?.version
    ?.replace("Android Debug Bridge version ", "v")
    .trim();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-card/95 px-4 py-3 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-sm shadow-emerald-500/20">
          <Wifi size={18} strokeWidth={2.4} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[15px] font-semibold tracking-tight text-text-primary">
              ADB Quick Link
            </h1>
            {onlineCount > 0 && (
              <Badge tone="success">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {onlineCount} 台在线
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-text-muted">
            Android 无线调试引导、局域网发现与批量 APK 安装
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              onClick={onOpenUpdater}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-card",
                adbStatus?.available
                  ? "border-border-strong bg-slate-800/70 text-text-secondary hover:border-slate-500 hover:bg-slate-800"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  adbStatus?.available ? "bg-emerald-400" : "bg-rose-400"
                )}
              />
              <span className="font-mono">
                {adbStatus?.available
                  ? `${adbStatus.source === "managed" ? "托管 ADB" : "系统 ADB"}${
                      versionText ? ` · ${versionText}` : ""
                    }`
                  : "未检测到 ADB"}
              </span>
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              sideOffset={6}
              className="z-50 max-w-xs rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs text-text-secondary shadow-xl"
            >
              {adbStatus?.path
                ? `当前路径: ${adbStatus.path}（点击配置或更新）`
                : "未检测到 ADB，点击下载 Platform-Tools"}
              <Tooltip.Arrow className="fill-border-strong" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>

        <Button
          variant="secondary"
          size="md"
          loading={installing}
          onClick={onOpenInstaller}
          className="hover:border-emerald-500/50"
        >
          {!installing && <FileArchive size={14} className="text-emerald-400" />}
          安装 APK
          {apkCount > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 font-mono text-[11px] font-semibold text-emerald-300">
              {apkCount}
            </span>
          )}
        </Button>

        <Button
          variant="secondary"
          size="md"
          onClick={onOpenLogcat}
          className="hover:border-sky-500/50 focus-visible:ring-sky-400"
        >
          <Terminal size={14} className="text-sky-400" />
          日志诊断
        </Button>

        <Button
          variant="secondary"
          size="md"
          onClick={onOpenTools}
          className="hover:border-sky-500/50 focus-visible:ring-sky-400"
        >
          <Wrench size={14} className="text-sky-400" />
          设备工具
        </Button>

        <Button variant="secondary" size="md" onClick={onOpenGuide}>
          <HelpCircle size={14} className="text-sky-400" />
          开启引导
        </Button>

        <Button variant="secondary" size="md" onClick={onOpenUpdater}>
          <Download size={14} className="text-emerald-400" />
          {adbStatus?.available ? "更新 ADB" : "下载 ADB"}
        </Button>
      </div>
    </header>
  );
}
