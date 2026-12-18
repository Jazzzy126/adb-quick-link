import * as Switch from "@radix-ui/react-switch";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  CheckCircle2,
  FileArchive,
  FolderOpen,
  Loader2,
  Trash2,
  Usb,
  Wifi,
  X,
  XCircle,
} from "lucide-react";
import type { AdbDevice, BatchInstallTask } from "../types";
import { cn, getFileName } from "../lib/utils";
import { Badge, Button, DialogShell } from "./ui";

interface ApkInstallerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDevices: AdbDevice[];
  apkPaths: string[];
  isDragging: boolean;
  replaceInstall: boolean;
  allowDowngrade: boolean;
  installing: boolean;
  installTasks: BatchInstallTask[];
  onPickApk: () => void;
  onRemoveApk: (path: string) => void;
  onClearApks: () => void;
  onReplaceInstallChange: (checked: boolean) => void;
  onAllowDowngradeChange: (checked: boolean) => void;
  onBatchInstall: () => void;
}

export function ApkInstallerDialog({
  open,
  onOpenChange,
  selectedDevices,
  apkPaths,
  isDragging,
  replaceInstall,
  allowDowngrade,
  installing,
  installTasks,
  onPickApk,
  onRemoveApk,
  onClearApks,
  onReplaceInstallChange,
  onAllowDowngradeChange,
  onBatchInstall,
}: ApkInstallerDialogProps) {
  const doneCount = installTasks.filter((t) => t.status === "success").length;
  const failedCount = installTasks.filter((t) => t.status === "error").length;
  const totalCount = installTasks.length;
  const finishedCount = doneCount + failedCount;
  const progressPercent =
    totalCount > 0 ? Math.round((finishedCount / totalCount) * 100) : 0;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<FileArchive size={17} />}
      iconTone="primary"
      title="批量安装应用 (APK)"
      description="支持拖入多个 .apk 文件，并发安装到所有已勾选的在线设备"
      contentClassName="max-h-[85vh] w-[min(92vw,580px)]"
      headerActions={
        apkPaths.length > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={onClearApks}
            disabled={installing}
          >
            <Trash2 size={12} />
            清空
          </Button>
        )
      }
    >
      {/* Target devices */}
      <div className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-gutter-md py-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-xs text-xs">
          <span className="font-medium text-on-surface-variant">目标设备：</span>
          {selectedDevices.length > 0 ? (
            selectedDevices.map((d) => (
              <Badge key={d.serial} tone="neutral">
                {d.isWireless ? (
                  <Wifi size={11} className="text-on-surface-variant" />
                ) : (
                  <Usb size={11} className="text-on-surface-variant" />
                )}
                {d.model || d.device || d.serial}
              </Badge>
            ))
          ) : (
            <span className="font-medium text-accent-amber">
              请先在主界面勾选至少一台在线设备
            </span>
          )}
        </div>
      </div>

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={0}
        onClick={onPickApk}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPickApk();
          }
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-gutter-xs rounded-lg border-2 border-dashed px-4 py-5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          isDragging
            ? "scale-[1.01] border-primary bg-secondary-container/40"
            : apkPaths.length > 0
              ? "border-primary/50 bg-surface-container-low dark:bg-surface-container-high hover:border-primary"
              : "border-outline-variant bg-surface-container-low/60 dark:bg-surface-container-high/50 hover:border-outline hover:bg-surface-container-low"
        )}
      >
        <div
          className={cn(
            "grid h-9 w-9 place-items-center rounded-full transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
            isDragging
              ? "scale-110 -translate-y-0.5 bg-primary text-on-primary shadow-sm"
              : "bg-secondary-container text-on-secondary-container"
          )}
        >
          <FolderOpen size={18} />
        </div>
        <p className="text-[13px] font-semibold text-on-surface">
          {isDragging ? "松开以添加 .apk 文件" : "拖拽一个或多个 .apk 文件到这里"}
        </p>
        <p className="text-xs text-on-surface-variant">
          或点击选择本地 APK（支持多次拖入追加到队列）
        </p>
      </div>

      {/* APK Queue */}
      {apkPaths.length > 0 && (
        <div className="max-h-28 space-y-1.5 overflow-y-auto pr-0.5">
          {apkPaths.map((p) => (
            <Tooltip.Root key={p}>
              <Tooltip.Trigger asChild>
                <div className="animate-ui-list-in flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-2.5 py-1.5 text-xs">
                  <span className="truncate font-mono text-[13px] text-primary">
                    {getFileName(p)}
                  </span>
                  <button
                    type="button"
                    data-icon-btn=""
                    aria-label={`移除 ${getFileName(p)}`}
                    onClick={() => onRemoveApk(p)}
                    disabled={installing}
                    className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X size={13} />
                  </button>
                </div>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  sideOffset={4}
                  className="z-50 max-w-sm break-all rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 font-mono text-xs text-on-surface shadow-lg"
                >
                  {p}
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          ))}
        </div>
      )}

      {/* Install Options */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-on-surface">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <Switch.Root
            checked={replaceInstall}
            onCheckedChange={onReplaceInstallChange}
            className="relative h-5 w-9 cursor-pointer rounded-full bg-surface-container-highest transition-colors data-[state=checked]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[state=checked]:translate-x-[18px]" />
          </Switch.Root>
          <span>
            覆盖安装 <code className="font-mono text-xs text-on-surface-variant">-r</code>
          </span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2">
          <Switch.Root
            checked={allowDowngrade}
            onCheckedChange={onAllowDowngradeChange}
            className="relative h-5 w-9 cursor-pointer rounded-full bg-surface-container-highest transition-colors data-[state=checked]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[state=checked]:translate-x-[18px]" />
          </Switch.Root>
          <span>
            允许降级 <code className="font-mono text-xs text-on-surface-variant">-d</code>
          </span>
        </label>
      </div>

      {/* Primary Action */}
      <Button
        variant="primary"
        size="lg"
        loading={installing}
        disabled={selectedDevices.length === 0 || apkPaths.length === 0}
        onClick={onBatchInstall}
        className="w-full py-2.5"
      >
        {installing
          ? `正在批量安装 (${finishedCount}/${totalCount})...`
          : apkPaths.length > 0 && selectedDevices.length > 0
            ? `安装 ${apkPaths.length} 个应用到 ${selectedDevices.length} 台设备（共 ${
                apkPaths.length * selectedDevices.length
              } 项）`
            : "立即安装到选中设备"}
      </Button>

      {/* Live Task Progress */}
      {installTasks.length > 0 && (
        <div className="animate-ui-list-in flex min-h-0 flex-1 flex-col gap-2 border-t border-outline-variant pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-on-surface">安装任务进度</span>
            <span className="font-mono text-xs text-on-surface-variant tabular-nums">
              成功 <span className="text-status-online font-semibold">{doneCount}</span> / 失败{" "}
              <span
                className={failedCount > 0 ? "text-error font-semibold" : "text-on-surface-variant"}
              >
                {failedCount}
              </span>{" "}
              / 总计 {totalCount}
            </span>
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-200",
                failedCount > 0 && finishedCount === totalCount
                  ? "bg-accent-amber"
                  : "bg-status-online"
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
            {installTasks.map((t) => (
              <div
                key={t.id}
                className={cn(
                  "animate-ui-list-in rounded-md border px-2.5 py-2 text-xs",
                  t.status === "success"
                    ? "border-status-online/30 bg-status-online/10 text-on-surface"
                    : t.status === "error"
                      ? "border-error/30 bg-error-container text-on-error-container"
                      : "border-outline-variant bg-surface-container-low dark:bg-surface-container-high text-on-surface"
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="shrink-0">
                    {t.status === "running" && (
                      <Loader2 size={13} className="animate-spin text-primary" />
                    )}
                    {t.status === "success" && (
                      <CheckCircle2 size={13} className="text-status-online" />
                    )}
                    {t.status === "error" && (
                      <XCircle size={13} className="text-error" />
                    )}
                    {t.status === "pending" && (
                      <span className="inline-block h-2 w-2 rounded-full bg-outline" />
                    )}
                  </span>
                  <span className="truncate font-mono text-xs font-medium">
                    {t.fileName}
                  </span>
                  <span className="ml-auto shrink-0 text-xs text-on-surface-variant">
                    → {t.deviceLabel}
                  </span>
                </div>

                {t.message && (
                  <p className="mt-1 break-all text-xs opacity-90">
                    {t.message}
                  </p>
                )}

                {t.status === "error" && t.rawOutput && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-xs font-medium">
                      查看原始日志
                    </summary>
                    <pre className="mt-1 max-h-24 overflow-auto rounded bg-surface-container-lowest/80 dark:bg-black/40 p-2 font-mono text-xs whitespace-pre-wrap break-all">
                      {t.rawOutput}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </DialogShell>
  );
}
