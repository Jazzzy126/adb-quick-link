import * as Dialog from "@radix-ui/react-dialog";
import { Download, Terminal } from "lucide-react";
import type { AdbStatus, AdbUpdateProgress } from "../types";
import { formatBytes } from "../lib/utils";
import { Button, DialogShell, Input } from "./ui";

interface AdbUpdaterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adbStatus: AdbStatus | null;
  sourceUrl: string;
  onSourceUrlChange: (url: string) => void;
  updating: boolean;
  progress: AdbUpdateProgress | null;
  onUpdate: () => void;
}

export function AdbUpdaterDialog({
  open,
  onOpenChange,
  adbStatus,
  sourceUrl,
  onSourceUrlChange,
  updating,
  progress,
  onUpdate,
}: AdbUpdaterDialogProps) {
  const percent =
    progress?.total && progress.total > 0
      ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
      : null;

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<Terminal size={17} />}
      iconTone="primary"
      title="Platform-Tools 管理与更新"
      description="自动拉取并解压官方或镜像 ZIP 包到托管目录"
      contentClassName="w-[min(92vw,540px)]"
    >
      <div className="space-y-gutter-lg">
        <div className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-gutter-md text-xs">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span>托管目录</span>
            <span className="font-mono font-medium text-on-surface">
              {adbStatus?.source === "managed"
                ? "当前使用托管版本"
                : adbStatus?.source === "system"
                  ? "当前使用系统 PATH"
                  : "尚未安装"}
            </span>
          </div>
          <p className="mt-1.5 break-all font-mono text-xs text-primary">
            {adbStatus?.managedDir ?? "-"}
          </p>
        </div>

        <div className="space-y-gutter-xs">
          <label
            htmlFor="adb-source-url"
            className="block text-[13px] font-semibold text-on-surface"
          >
            下载源地址（ZIP）
          </label>
          <Input
            id="adb-source-url"
            type="text"
            mono
            value={sourceUrl}
            onChange={(e) => onSourceUrlChange(e.target.value)}
            placeholder="https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
          />
        </div>

        {progress && (
          <div className="animate-ui-list-in space-y-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-gutter-md text-xs">
            <div className="flex items-center justify-between text-on-surface">
              <span>{progress.message}</span>
              <span className="font-mono text-on-surface-variant tabular-nums">
                {formatBytes(progress.downloaded)}
                {progress.total ? ` / ${formatBytes(progress.total)}` : ""}
              </span>
            </div>
            {percent !== null && (
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-200"
                  style={{ width: `${percent}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-gutter-sm pt-1">
          <Dialog.Close asChild>
            <Button variant="secondary" size="lg">
              关闭
            </Button>
          </Dialog.Close>
          <Button
            variant="primary"
            size="lg"
            loading={updating}
            onClick={onUpdate}
          >
            {!updating && <Download size={14} />}
            {updating ? "拉取并更新中..." : "立即拉取并更新"}
          </Button>
        </div>
      </div>
    </DialogShell>
  );
}
