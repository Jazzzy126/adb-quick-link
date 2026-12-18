import { useEffect, useState } from "react";
import { relaunch } from "@tauri-apps/plugin-process";
import type { Update } from "@tauri-apps/plugin-updater";
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes } from "../lib/utils";
import { Badge, Button, DialogShell } from "./ui";

interface AppUpdaterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentVersion: string;
  update: Update | null;
  checking: boolean;
  error: string | null;
  onCheckUpdate: () => Promise<void>;
}

/**
 * In-app updater modal for checking GitHub Releases, downloading signed
 * update artifacts with live progress, and relaunching the application.
 */
export function AppUpdaterDialog({
  open,
  onOpenChange,
  currentVersion,
  update,
  checking,
  error,
  onCheckUpdate,
}: AppUpdaterDialogProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDownloading(false);
    setDownloaded(0);
    setTotal(null);
    setInstalled(false);
  }, [open, update?.version]);

  const percent =
    total && total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null;

  const handleInstall = async () => {
    if (!update || downloading) return;
    setDownloading(true);
    setDownloaded(0);
    setTotal(null);
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          setTotal(event.data.contentLength ?? null);
        } else if (event.event === "Progress") {
          setDownloaded((prev) => prev + event.data.chunkLength);
        } else if (event.event === "Finished") {
          setInstalled(true);
        }
      });
      setInstalled(true);
      toast.success(`更新 v${update.version} 已准备就绪，重启后生效`);
    } catch (err) {
      toast.error(`下载或安装更新失败: ${err}`);
    } finally {
      setDownloading(false);
    }
  };

  const handleRelaunch = async () => {
    try {
      await relaunch();
    } catch (err) {
      toast.error(`重启失败，请手动重新打开应用: ${err}`);
    }
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<ArrowUpCircle size={16} />}
      iconTone="primary"
      title="应用版本更新"
      description="自动检查 GitHub Releases 最新版本并校验签名安装包"
      contentClassName="w-[min(92vw,480px)]"
    >
      <div className="space-y-4">
        {/* Version summary */}
        <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-4 py-3">
          <div className="space-y-0.5">
            <div className="text-xs text-on-surface-variant">当前版本</div>
            <div className="font-mono text-sm font-semibold text-on-surface">
              v{currentVersion || "0.0.0"}
            </div>
          </div>

          {update ? (
            <Badge tone="success">发现新版本 v{update.version}</Badge>
          ) : checking ? (
            <Badge tone="neutral">正在检查...</Badge>
          ) : error ? (
            <Badge tone="warning">检查失败</Badge>
          ) : (
            <Badge tone="neutral">
              <CheckCircle2 size={12} className="text-status-online" />
              已是最新版本
            </Badge>
          )}
        </div>

        {/* Update details / Release notes */}
        {update && (
          <div className="space-y-2 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-on-surface">
                v{update.version} 更新内容
              </span>
              {update.date && (
                <span className="font-mono text-on-surface-variant">
                  {update.date.slice(0, 10)}
                </span>
              )}
            </div>
            <div className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-on-surface-variant">
              {update.body?.trim() || "包含功能优化与稳定性改进。"}
            </div>
          </div>
        )}

        {/* Download progress */}
        {(downloading || installed) && (
          <div className="animate-ui-list-in space-y-2 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-on-surface">
                {installed ? "安装包已就绪，请重启应用完成更新" : "正在下载更新包..."}
              </span>
              <span className="font-mono text-on-surface-variant tabular-nums">
                {total
                  ? `${formatBytes(downloaded)} / ${formatBytes(total)}${percent !== null ? ` (${percent}%)` : ""}`
                  : formatBytes(downloaded)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
              <div
                className="h-full rounded-full bg-primary transition-all duration-200"
                style={{ width: `${installed ? 100 : (percent ?? 15)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error notice */}
        {error && !checking && (
          <div className="rounded-lg border border-error/30 bg-error-container px-3.5 py-2.5 text-xs text-on-error-container break-all">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="secondary"
            size="md"
            loading={checking}
            disabled={downloading}
            onClick={() => void onCheckUpdate()}
          >
            {!checking && <RefreshCw size={13} />}
            重新检查
          </Button>

          {installed ? (
            <Button variant="primary" size="md" onClick={() => void handleRelaunch()}>
              <RotateCcw size={13} />
              立即重启更新
            </Button>
          ) : (
            update && (
              <Button
                variant="primary"
                size="md"
                loading={downloading}
                onClick={() => void handleInstall()}
              >
                {!downloading && <Download size={13} />}
                {downloading ? "下载安装中..." : "下载并更新"}
              </Button>
            )
          )}
        </div>
      </div>
    </DialogShell>
  );
}
