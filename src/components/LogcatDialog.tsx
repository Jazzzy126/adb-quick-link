import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { save } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowDown,
  Copy,
  Download,
  Eraser,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Select, type SelectOption } from "./Select";
import { Badge, Button, DialogShell, Input } from "./ui";
import { cn } from "../lib/utils";
import type {
  AdbDevice,
  CommandResult,
  LogcatEntry,
  LogcatStatusEvent,
  LogLevel,
} from "../types";

interface LogcatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  devices: AdbDevice[];
  initialSerial: string | null;
}

type LogBuffer = "default" | "all" | "main" | "system" | "crash" | "events";

const BUFFER_OPTIONS: Array<SelectOption<LogBuffer>> = [
  { value: "default", label: "默认缓冲区" },
  { value: "all", label: "全部 (all)" },
  { value: "main", label: "应用 (main)" },
  { value: "crash", label: "崩溃 (crash)" },
  { value: "system", label: "系统 (system)" },
  { value: "events", label: "事件 (events)" },
];

const MAX_LINES_OPTIONS: Array<SelectOption<string>> = [
  { value: "1000", label: "1,000 行" },
  { value: "3000", label: "3,000 行" },
  { value: "5000", label: "5,000 行" },
];

const EXPORT_SCOPE_OPTIONS: Array<SelectOption<"filtered" | "all">> = [
  { value: "filtered", label: "仅当前筛选" },
  { value: "all", label: "缓冲区全部" },
];

const LEVEL_ORDER: Record<LogLevel, number> = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5,
};

const LEVEL_OPTIONS: Array<{ value: LogLevel; label: string; color: string }> = [
  { value: "V", label: "V", color: "text-on-surface-variant" },
  { value: "D", label: "D", color: "text-accent-cyan" },
  { value: "I", label: "I", color: "text-status-online" },
  { value: "W", label: "W", color: "text-accent-amber" },
  { value: "E", label: "E", color: "text-error" },
  { value: "F", label: "F", color: "text-fuchsia-600 dark:text-fuchsia-400" },
];

function levelBadgeClass(level: LogLevel): string {
  switch (level) {
    case "V":
      return "bg-surface-container-high text-on-surface-variant";
    case "D":
      return "bg-accent-cyan/15 text-cyan-700 dark:text-sky-300";
    case "I":
      return "bg-status-online/15 text-emerald-700 dark:text-emerald-300";
    case "W":
      return "bg-accent-amber/15 text-amber-700 dark:text-amber-300";
    case "E":
      return "bg-error-container text-on-error-container";
    case "F":
      return "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300";
  }
}

function levelTextClass(level: LogLevel): string {
  switch (level) {
    case "V":
      return "text-on-surface-variant";
    case "D":
      return "text-on-surface";
    case "I":
      return "text-on-surface";
    case "W":
      return "text-amber-800 dark:text-amber-200";
    case "E":
    case "F":
      return "text-error";
  }
}

export function LogcatDialog({
  open,
  onOpenChange,
  devices,
  initialSerial,
}: LogcatDialogProps) {
  const [activeSerial, setActiveSerial] = useState<string>("");
  const [logBuffer, setLogBuffer] = useState<LogBuffer>("default");
  const [entries, setEntries] = useState<LogcatEntry[]>([]);
  const [maxLines, setMaxLines] = useState<number>(3000);
  const [minLevel, setMinLevel] = useState<LogLevel>("V");
  const [keyword, setKeyword] = useState("");
  const [packageName, setPackageName] = useState("");
  const [activePid, setActivePid] = useState<string | null>(null);
  const [packages, setPackages] = useState<string[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);

  const [streaming, setStreaming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("就绪");
  const [disconnectedNotice, setDisconnectedNotice] = useState<string | null>(
    null
  );
  const [autoScroll, setAutoScroll] = useState(true);
  const [exportScope, setExportScope] = useState<"filtered" | "all">("filtered");
  const [busyAppAction, setBusyAppAction] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const maxLinesRef = useRef(maxLines);
  maxLinesRef.current = maxLines;

  const deviceOptions = useMemo<Array<SelectOption<string>>>(
    () =>
      devices.map((d) => ({
        value: d.serial,
        label: `${d.model || d.device || "Android"} (${d.serial})`,
      })),
    [devices]
  );

  // Sync initial serial only when opening the dialog, or fallback if active device disappears
  useEffect(() => {
    if (!open) return;
    setDisconnectedNotice(null);
    if (initialSerial && devices.some((d) => d.serial === initialSerial)) {
      setActiveSerial(initialSerial);
    } else {
      setActiveSerial((prev) =>
        prev && devices.some((d) => d.serial === prev)
          ? prev
          : devices[0]?.serial ?? ""
      );
    }
  }, [open, initialSerial]);

  useEffect(() => {
    if (!open) return;
    setActiveSerial((prev) => {
      if (prev && devices.some((d) => d.serial === prev)) return prev;
      return devices[0]?.serial ?? "";
    });
  }, [open, devices]);

  const fetchPackages = useCallback(async (serial: string) => {
    if (!serial) return;
    setLoadingPackages(true);
    try {
      const list = await invoke<string[]>("list_installed_packages", { serial });
      setPackages(list);
    } catch {
      setPackages([]);
    } finally {
      setLoadingPackages(false);
    }
  }, []);

  const startStream = useCallback(
    async (serial: string, pid: string | null, buffer: LogBuffer) => {
      if (!serial) return;
      setDisconnectedNotice(null);
      try {
        await invoke("start_logcat", {
          serial,
          pid,
          buffer: buffer === "default" ? null : buffer,
        });
        setStreaming(true);
      } catch (err) {
        setStreaming(false);
        toast.error(String(err));
      }
    },
    []
  );

  const stopStream = useCallback(async () => {
    try {
      await invoke("stop_logcat");
    } catch {
      // ignore
    } finally {
      setStreaming(false);
      setStatusMessage("已停止");
    }
  }, []);

  // Listen for logcat batches and status events while dialog is open
  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    const unlisteners: Array<() => void> = [];

    listen<LogcatEntry[]>("logcat-batch", (e) => {
      const incoming = e.payload;
      if (!incoming || incoming.length === 0) return;
      setEntries((prev) => {
        const cap = maxLinesRef.current;
        const combined = prev.length + incoming.length;
        if (combined <= cap) {
          return [...prev, ...incoming];
        }
        const overflow = combined - cap;
        if (overflow >= prev.length) {
          return incoming.slice(incoming.length - cap);
        }
        return [...prev.slice(overflow), ...incoming];
      });
    }).then((u) => unlisteners.push(u));

    listen<LogcatStatusEvent>("logcat-status", (e) => {
      setStreaming(e.payload.running);
      setStatusMessage(e.payload.message);
      if (!e.payload.running) {
        setDisconnectedNotice(e.payload.message);
      } else {
        setDisconnectedNotice(null);
      }
    }).then((u) => unlisteners.push(u));

    return () => {
      unlisteners.forEach((u) => u());
      stopStream();
    };
  }, [open, stopStream]);

  // Auto-start when activeSerial or logBuffer changes while open
  useEffect(() => {
    if (!open || !activeSerial) return;
    setEntries([]);
    fetchPackages(activeSerial);
    startStream(activeSerial, activePid, logBuffer);
  }, [open, activeSerial, logBuffer, fetchPackages, startStream]);

  const filteredEntries = useMemo(() => {
    const minOrd = LEVEL_ORDER[minLevel];
    const kw = keyword.trim().toLowerCase();

    return entries.filter((entry) => {
      if (LEVEL_ORDER[entry.level] < minOrd) return false;
      if (kw) {
        const hay = `${entry.tag} ${entry.message} ${entry.raw}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [entries, minLevel, keyword]);

  // Auto-scroll effect
  useEffect(() => {
    if (!autoScroll || !viewportRef.current) return;
    const el = viewportRef.current;
    el.scrollTop = el.scrollHeight;
  }, [filteredEntries, autoScroll]);

  const handleViewportScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom > 48 && autoScroll) {
      setAutoScroll(false);
    } else if (distanceToBottom <= 16 && !autoScroll) {
      setAutoScroll(true);
    }
  };

  const handleApplyPackagePid = async (pkgOverride?: string) => {
    const pkg = (pkgOverride ?? packageName).trim();
    if (!activeSerial) return;
    if (!pkg) {
      setActivePid(null);
      await startStream(activeSerial, null, logBuffer);
      return;
    }

    try {
      const pid = await invoke<string | null>("resolve_app_pid", {
        serial: activeSerial,
        packageName: pkg,
      });
      if (!pid) {
        toast.warning(`未检测到 ${pkg} 正在运行的进程，请先在手机启动应用后再刷新 PID`);
        return;
      }
      setActivePid(pid);
      setEntries([]);
      await startStream(activeSerial, pid, logBuffer);
      toast.success(`已按包名过滤：${pkg} (PID ${pid})`);
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleClearLogs = async (clearDevice: boolean) => {
    setEntries([]);
    if (clearDevice && activeSerial) {
      try {
        const res = await invoke<CommandResult>("clear_logcat_buffer", {
          serial: activeSerial,
        });
        if (res.success) {
          toast.success(res.message);
        } else {
          toast.error(res.message);
        }
      } catch (err) {
        toast.error(String(err));
      }
    }
  };

  const handleCopyFiltered = async () => {
    const list = exportScope === "filtered" ? filteredEntries : entries;
    if (list.length === 0) {
      toast.warning("当前没有可复制的日志");
      return;
    }
    try {
      await navigator.clipboard.writeText(list.map((e) => e.raw).join("\n"));
      toast.success(`已复制 ${list.length} 行日志到剪贴板`);
    } catch {
      toast.error("复制失败");
    }
  };

  const handleCopyLatestCrash = async () => {
    // Find the latest FATAL EXCEPTION or AndroidRuntime E-level block
    let endIdx = -1;
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const e = entries[i];
      if (
        e.level === "E" ||
        e.level === "F" ||
        e.tag.includes("AndroidRuntime") ||
        e.message.includes("FATAL EXCEPTION")
      ) {
        endIdx = i;
        break;
      }
    }
    if (endIdx === -1) {
      toast.info("当前缓冲区未检测到 Error / Crash 日志");
      return;
    }
    let startIdx = endIdx;
    while (
      startIdx > 0 &&
      endIdx - startIdx < 60 &&
      (entries[startIdx - 1].level === "E" ||
        entries[startIdx - 1].level === "F" ||
        entries[startIdx - 1].tag.includes("AndroidRuntime"))
    ) {
      startIdx -= 1;
    }
    const snippet = entries
      .slice(startIdx, endIdx + 1)
      .map((e) => e.raw)
      .join("\n");
    try {
      await navigator.clipboard.writeText(snippet);
      toast.success(`已复制最近异常片段（${endIdx - startIdx + 1} 行）`);
    } catch {
      toast.error("复制失败");
    }
  };

  const handleExportFile = async () => {
    const list = exportScope === "filtered" ? filteredEntries : entries;
    if (list.length === 0) {
      toast.warning("当前没有可导出的日志");
      return;
    }
    const dev = devices.find((d) => d.serial === activeSerial);
    const label = (dev?.model || dev?.device || activeSerial || "device").replace(
      /[^a-zA-Z0-9_-]+/g,
      "_"
    );
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}${String(now.getDate()).padStart(2, "0")}_${String(
      now.getHours()
    ).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(
      now.getSeconds()
    ).padStart(2, "0")}`;

    const filePath = await save({
      defaultPath: `logcat_${label}_${stamp}.log`,
      filters: [{ name: "Log File", extensions: ["log", "txt"] }],
    });
    if (!filePath) return;

    try {
      await invoke("save_text_file", {
        path: filePath,
        content: list.map((e) => e.raw).join("\n"),
      });
      toast.success(`已导出 ${list.length} 行日志`);
    } catch (err) {
      toast.error(String(err));
    }
  };

  const handleClearAppData = async () => {
    const pkg = packageName.trim();
    if (!activeSerial || !pkg) return;
    setBusyAppAction("clear");
    try {
      const res = await invoke<CommandResult>("clear_app_data", {
        serial: activeSerial,
        packageName: pkg,
      });
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAppAction(null);
    }
  };

  const handleRestartApp = async () => {
    const pkg = packageName.trim();
    if (!activeSerial || !pkg) return;
    setBusyAppAction("restart");
    try {
      const res = await invoke<CommandResult>("restart_app", {
        serial: activeSerial,
        packageName: pkg,
      });
      if (res.success) {
        toast.success(res.message);
        if (activePid) {
          window.setTimeout(() => {
            handleApplyPackagePid(pkg);
          }, 900);
        }
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAppAction(null);
    }
  };

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<Terminal size={16} />}
      iconTone="amber"
      contentClassName="h-[88vh] w-[min(96vw,1120px)] gap-3"
      title={
        <span className="flex items-center gap-2">
          <span>Logcat 实时日志诊断</span>
          <Badge tone={streaming ? "success" : "neutral"}>
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                streaming ? "animate-pulse bg-status-online" : "bg-outline"
              )}
            />
            {streaming ? "接收中" : statusMessage}
          </Badge>
        </span>
      }
      description={`环形缓冲区保留最近 ${maxLines} 行，支持按级别、应用包名与关键字实时过滤及导出`}
      headerActions={
        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            value={activeSerial}
            onValueChange={(val) => {
              setActivePid(null);
              setActiveSerial(val);
            }}
            options={deviceOptions}
            placeholder="暂无在线设备"
            disabled={devices.length === 0}
            ariaLabel="选择设备"
            className="max-w-[230px]"
          />

          <Select
            value={logBuffer}
            onValueChange={setLogBuffer}
            options={BUFFER_OPTIONS}
            ariaLabel="日志缓冲区"
            className="w-[126px]"
          />

          {streaming ? (
            <Button variant="danger" size="md" onClick={stopStream}>
              <Square size={12} />
              停止
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              disabled={!activeSerial}
              onClick={() => startStream(activeSerial, activePid, logBuffer)}
            >
              <Play size={12} />
              开始
            </Button>
          )}

          <Button
            variant="secondary"
            size="md"
            onClick={() => handleClearLogs(false)}
          >
            <Eraser size={12} />
            清屏
          </Button>

          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <Button
                variant="secondary"
                size="md"
                disabled={!activeSerial}
                onClick={() => handleClearLogs(true)}
                className="hover:border-accent-amber/50 hover:text-accent-amber focus-visible:ring-accent-amber"
              >
                <Trash2 size={12} />
                清设备缓存
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                sideOffset={6}
                className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
              >
                同时执行 adb logcat -c 清空手机端历史日志
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </div>
      }
    >
      {/* Filter & App Quick-Action Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-2.5">
        {/* Level filter */}
        <div
          role="group"
          aria-label="最低日志级别"
          className="flex items-center rounded-md border border-outline-variant bg-surface-container p-0.5"
        >
          {LEVEL_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMinLevel(opt.value)}
              className={cn(
                "cursor-pointer rounded px-2 py-1 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                minLevel === opt.value
                  ? "bg-surface-container-lowest dark:bg-surface-container-high text-on-surface shadow-xs"
                  : cn("hover:bg-surface-container-high", opt.color)
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Keyword search */}
        <div className="relative min-w-[180px] flex-1">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
          <Input
            type="text"
            accent="sky"
            aria-label="搜索 Tag 或日志内容"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索 Tag 或日志内容..."
            className="h-8 pl-8 pr-7"
          />
          {keyword && (
            <button
              type="button"
              data-icon-btn=""
              aria-label="清除搜索关键字"
              onClick={() => setKeyword("")}
              className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 cursor-pointer place-items-center rounded text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Package & PID filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            list="logcat-packages"
            mono
            accent="sky"
            aria-label="按应用包名过滤"
            value={packageName}
            onChange={(e) => setPackageName(e.target.value)}
            placeholder={
              loadingPackages ? "加载包名中..." : "包名过滤 (如 com.example.app)"
            }
            className="h-8 w-52 px-2.5 text-[13px]"
          />
          <datalist id="logcat-packages">
            {packages.map((pkg) => (
              <option key={pkg} value={pkg} />
            ))}
          </datalist>

          <Button
            variant="secondary"
            size="md"
            disabled={!activeSerial}
            onClick={() => handleApplyPackagePid()}
            className="hover:border-accent-cyan/50 hover:text-accent-cyan focus-visible:ring-accent-cyan"
          >
            <RefreshCw size={11} />
            {activePid ? `PID ${activePid}` : packageName.trim() ? "绑定 PID" : "全量"}
          </Button>

          {packageName.trim() && (
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={!activeSerial || busyAppAction !== null}
                onClick={handleClearAppData}
                className="text-accent-amber hover:border-accent-amber/50 focus-visible:ring-accent-amber"
              >
                清数据
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={!activeSerial || busyAppAction !== null}
                onClick={handleRestartApp}
                className="text-status-online hover:border-status-online/50 focus-visible:ring-status-online"
              >
                <RotateCcw size={11} />
                重启应用
              </Button>
            </>
          )}
        </div>
      </div>

      {disconnectedNotice && !streaming && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-accent-amber/35 bg-accent-amber/10 px-3 py-1.5 text-xs text-on-surface">
          <span className="flex items-center gap-1.5">
            <AlertTriangle size={14} className="text-accent-amber" />
            {disconnectedNotice}（已保留当前缓冲区内容可供导出）
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={!activeSerial}
            onClick={() => startStream(activeSerial, activePid, logBuffer)}
          >
            重新连接
          </Button>
        </div>
      )}

      {/* Log Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-surface">
        <div
          ref={viewportRef}
          onScroll={handleViewportScroll}
          className="h-full overflow-y-auto p-3 font-mono text-xs leading-5"
        >
          {filteredEntries.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[13px] text-on-surface-variant">
              {entries.length === 0
                ? activeSerial
                  ? "等待设备输出日志..."
                  : "请先连接至少一台在线设备"
                : "当前筛选条件下无匹配日志"}
            </div>
          ) : (
            filteredEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2 rounded-md px-1.5 py-0.5 transition-colors hover:bg-surface-container-low dark:hover:bg-surface-container"
              >
                {entry.timestamp && (
                  <span className="shrink-0 select-none text-on-surface-variant tabular-nums">
                    {entry.timestamp}
                  </span>
                )}
                <span
                  className={cn(
                    "mt-0.5 shrink-0 rounded px-1 text-[11px] font-bold leading-4",
                    levelBadgeClass(entry.level)
                  )}
                >
                  {entry.level}
                </span>
                {entry.tag && (
                  <span className="w-36 shrink-0 truncate text-accent-cyan">
                    {entry.tag}
                  </span>
                )}
                <span
                  className={cn(
                    "min-w-0 flex-1 whitespace-pre-wrap break-all",
                    levelTextClass(entry.level)
                  )}
                >
                  {entry.message}
                </span>
              </div>
            ))
          )}
        </div>

        {!autoScroll && (
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              setAutoScroll(true);
              if (viewportRef.current) {
                viewportRef.current.scrollTop =
                  viewportRef.current.scrollHeight;
              }
            }}
            className="absolute bottom-3 right-4 rounded-full border-accent-cyan/40 bg-surface-container-lowest/95 dark:bg-surface/95 text-accent-cyan shadow-lg backdrop-blur focus-visible:ring-accent-cyan"
          >
            <ArrowDown size={13} />
            回到底部（跟随）
          </Button>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
        <div className="flex items-center gap-3">
          <span>
            显示 <strong className="text-on-surface">{filteredEntries.length}</strong> /{" "}
            {entries.length} 行
          </span>
          <div className="flex items-center gap-1.5">
            <span>缓存上限</span>
            <Select
              value={String(maxLines)}
              onValueChange={(v) => setMaxLines(Number(v))}
              options={MAX_LINES_OPTIONS}
              ariaLabel="缓存上限"
              className="h-7 w-[104px] text-xs"
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAutoScroll((v) => !v)}
          >
            {autoScroll ? <Pause size={11} /> : <Play size={11} />}
            {autoScroll ? "暂停自动滚动" : "恢复自动滚动"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            value={exportScope}
            onValueChange={setExportScope}
            options={EXPORT_SCOPE_OPTIONS}
            ariaLabel="导出范围"
            className="w-[124px] text-xs"
          />

          <Button variant="danger" size="md" onClick={handleCopyLatestCrash}>
            <AlertTriangle size={12} />
            复制最近 Crash
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={handleCopyFiltered}
          >
            <Copy size={12} />
            复制
          </Button>

          <Button variant="info" size="md" onClick={handleExportFile}>
            <Download size={13} />
            导出 .log
          </Button>
        </div>
      </div>
    </DialogShell>
  );
}
