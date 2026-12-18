import { useCallback, useEffect, useMemo, useState } from "react";
import * as Switch from "@radix-ui/react-switch";
import * as Tabs from "@radix-ui/react-tabs";
import { invoke } from "@tauri-apps/api/core";
import { open as openFileDialog, save } from "@tauri-apps/plugin-dialog";
import {
  ArrowLeft,
  Battery,
  BatteryCharging,
  Check,
  Clock,
  Copy,
  Cpu,
  Download,
  File as FileIcon,
  Folder,
  FolderUp,
  HardDrive,
  Home,
  Info,
  Layers,
  MemoryStick,
  MonitorSmartphone,
  Moon,
  Network,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Terminal,
  Upload,
  Wifi,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatBytes } from "../lib/utils";
import type {
  AdbDevice,
  CommandResult,
  DebugToggleState,
  DeviceDetails,
  RemoteFileEntry,
} from "../types";
import { Select, type SelectOption } from "./Select";
import { Badge, Button, DialogShell, Input } from "./ui";

export type DeviceToolsTab = "info" | "debug" | "files";

interface DeviceToolsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  devices: AdbDevice[];
  initialSerial: string | null;
  initialTab?: DeviceToolsTab;
  onRefreshDevices: () => void;
}

const ANIMATION_OPTIONS: Array<SelectOption<string>> = [
  { value: "0", label: "关闭动画 (0x)" },
  { value: "0.5", label: "快速 (0.5x)" },
  { value: "1", label: "标准 (1.0x)" },
  { value: "2", label: "慢速 (2.0x)" },
  { value: "5", label: "极慢 (5.0x)" },
];

const QUICK_DIRS = [
  { label: "Download", path: "/sdcard/Download" },
  { label: "Pictures", path: "/sdcard/Pictures" },
  { label: "Movies", path: "/sdcard/Movies" },
  { label: "SD 卡根目录", path: "/sdcard" },
];

function formatKb(kb: number | null): string {
  if (kb === null) return "-";
  return formatBytes(kb * 1024);
}

function formatUptime(seconds: number | null): string {
  if (seconds === null) return "-";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}天`);
  if (hours > 0) parts.push(`${hours}小时`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}分钟`);
  return parts.join(" ");
}

/**
 * Unified device toolbox dialog providing device hardware/OS overview,
 * developer debug toggles & quick actions, and bidirectional file transfer.
 */
export function DeviceToolsDialog({
  open,
  onOpenChange,
  devices,
  initialSerial,
  initialTab = "info",
  onRefreshDevices,
}: DeviceToolsDialogProps) {
  const [activeTab, setActiveTab] = useState<DeviceToolsTab>(initialTab);
  const [activeSerial, setActiveSerial] = useState<string>("");

  const [details, setDetails] = useState<DeviceDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [toggles, setToggles] = useState<DebugToggleState | null>(null);
  const [loadingToggles, setLoadingToggles] = useState(false);
  const [busyDebugKey, setBusyDebugKey] = useState<string | null>(null);
  const [actionOutput, setActionOutput] = useState<string | null>(null);

  const [remoteDir, setRemoteDir] = useState<string>("/sdcard/Download");
  const [pathInput, setPathInput] = useState<string>("/sdcard/Download");
  const [files, setFiles] = useState<RemoteFileEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [transferring, setTransferring] = useState<string | null>(null);

  const deviceOptions = useMemo<Array<SelectOption<string>>>(
    () =>
      devices.map((d) => ({
        value: d.serial,
        label: `${d.model || d.device || "Android"} (${d.serial})`,
      })),
    [devices]
  );

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
  }, [open, initialTab]);

  // Sync initial serial only when opening the dialog
  useEffect(() => {
    if (!open) return;
    if (initialSerial && devices.some((d) => d.serial === initialSerial)) {
      setActiveSerial(initialSerial);
    } else {
      setActiveSerial((prev) =>
        prev && devices.some((d) => d.serial === prev)
          ? prev
          : devices[0]?.serial ?? ""
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSerial]);

  // Fallback only if the active device disappears during polling
  useEffect(() => {
    if (!open) return;
    setActiveSerial((prev) => {
      if (prev && devices.some((d) => d.serial === prev)) return prev;
      return devices[0]?.serial ?? "";
    });
  }, [open, devices]);

  const fetchDetails = useCallback(async (serial: string) => {
    if (!serial) return;
    setLoadingDetails(true);
    try {
      const res = await invoke<DeviceDetails>("get_device_details", { serial });
      setDetails(res);
    } catch (err) {
      toast.error(`获取设备详情失败: ${err}`);
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  const fetchToggles = useCallback(async (serial: string) => {
    if (!serial) return;
    setLoadingToggles(true);
    try {
      const res = await invoke<DebugToggleState>("get_debug_toggles", { serial });
      setToggles(res);
    } catch (err) {
      toast.error(`读取调试状态失败: ${err}`);
    } finally {
      setLoadingToggles(false);
    }
  }, []);

  const fetchFiles = useCallback(async (serial: string, dir: string) => {
    if (!serial) return;
    setLoadingFiles(true);
    try {
      const list = await invoke<RemoteFileEntry[]>("list_remote_files", {
        serial,
        path: dir,
      });
      setFiles(list);
      setRemoteDir(dir);
      setPathInput(dir);
    } catch (err) {
      toast.error(`读取目录失败: ${err}`);
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !activeSerial) return;
    setActionOutput(null);
    if (activeTab === "info") {
      fetchDetails(activeSerial);
    } else if (activeTab === "debug") {
      fetchToggles(activeSerial);
    } else if (activeTab === "files") {
      fetchFiles(activeSerial, remoteDir);
    }
  }, [open, activeSerial, activeTab, fetchDetails, fetchToggles, fetchFiles]);

  const handleToggle = async (key: string, value: string) => {
    if (!activeSerial) return;
    setBusyDebugKey(key);
    try {
      const res = await invoke<CommandResult>("set_debug_toggle", {
        serial: activeSerial,
        key,
        value,
      });
      toast.success(res.message);
      await fetchToggles(activeSerial);
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyDebugKey(null);
    }
  };

  const handleAction = async (action: string) => {
    if (!activeSerial) return;
    setBusyDebugKey(action);
    try {
      const res = await invoke<CommandResult>("run_device_action", {
        serial: activeSerial,
        action,
      });
      toast.success(res.message);
      if (res.rawOutput) {
        setActionOutput(res.rawOutput);
      }
      if (action === "reboot" || action === "restart_adb") {
        onRefreshDevices();
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyDebugKey(null);
    }
  };

  const handlePushFiles = async () => {
    if (!activeSerial) return;
    const picked = await openFileDialog({ multiple: true });
    if (!picked) return;
    const paths = Array.isArray(picked) ? picked : [picked];
    if (paths.length === 0) return;

    setTransferring("push");
    let ok = 0;
    try {
      for (const localPath of paths) {
        const res = await invoke<CommandResult>("push_file", {
          serial: activeSerial,
          localPath,
          remoteDir,
        });
        if (res.success) {
          ok += 1;
        } else {
          toast.error(res.message);
        }
      }
      if (ok > 0) {
        toast.success(`已推送 ${ok} 个文件到 ${remoteDir}`);
        await fetchFiles(activeSerial, remoteDir);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setTransferring(null);
    }
  };

  const handlePullFile = async (entry: RemoteFileEntry) => {
    if (!activeSerial) return;
    const localPath = await save({ defaultPath: entry.name });
    if (!localPath) return;

    setTransferring(`pull:${entry.path}`);
    try {
      const res = await invoke<CommandResult>("pull_file", {
        serial: activeSerial,
        remotePath: entry.path,
        localPath,
      });
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setTransferring(null);
    }
  };

  const handleCopySummary = async () => {
    if (!details) return;
    const ramUsedKb =
      details.ramTotalKb !== null && details.ramAvailableKb !== null
        ? Math.max(0, details.ramTotalKb - details.ramAvailableKb)
        : null;
    const batteryParts = [
      details.batteryLevel !== null ? `${details.batteryLevel}%` : "-",
      details.batteryChargeType,
      details.batteryTempC !== null ? `${details.batteryTempC}°C` : null,
      details.batteryVoltageMv !== null
        ? `${(details.batteryVoltageMv / 1000).toFixed(2)}V`
        : null,
    ].filter(Boolean);

    const text = [
      `品牌/型号: ${details.brand} ${details.model} (${details.deviceCodename})`,
      `SoC 平台: ${details.soc}`,
      `Android: ${details.androidVersion} (SDK ${details.sdkVersion})`,
      `安全补丁: ${details.securityPatch}`,
      `构建版本: ${details.buildId}`,
      `内核版本: ${details.kernelVersion}`,
      `CPU 架构: ${details.abiList}`,
      `屏幕参数: ${details.resolution} · ${details.density} dpi${details.refreshRate ? ` · ${Math.round(details.refreshRate)} Hz` : ""}`,
      `运行内存: ${ramUsedKb !== null && details.ramTotalKb !== null ? `${formatKb(ramUsedKb)} / ${formatKb(details.ramTotalKb)}` : "-"}`,
      `内部存储: ${details.storageUsedKb !== null && details.storageTotalKb !== null ? `${formatKb(details.storageUsedKb)} / ${formatKb(details.storageTotalKb)}` : "-"}`,
      `电池状态: ${batteryParts.join(" · ")}`,
      `Wi-Fi: ${details.wifiSsid ?? "未连接"}${details.wifiIp ? ` (${details.wifiIp})` : ""}`,
      `序列号: ${details.hardwareSerial}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制设备概览信息");
    } catch {
      toast.error("复制失败");
    }
  };

  const goParentDir = () => {
    if (remoteDir === "/" || remoteDir === "/sdcard") {
      fetchFiles(activeSerial, "/sdcard");
      return;
    }
    const idx = remoteDir.lastIndexOf("/");
    const parent = idx > 0 ? remoteDir.slice(0, idx) : "/";
    fetchFiles(activeSerial, parent);
  };

  const animScaleValue = useMemo(() => {
    if (!toggles) return "1";
    const num = Number(toggles.animationScale);
    if (Number.isNaN(num)) return "1";
    if (num === 0) return "0";
    if (num === 0.5) return "0.5";
    if (num === 2) return "2";
    if (num === 5) return "5";
    return "1";
  }, [toggles]);

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<Wrench size={16} />}
      iconTone="sky"
      title="设备工具箱"
      description="查看硬件与系统概览、切换常用调试开关及双向文件快传"
      contentClassName="h-[84vh] w-[min(94vw,820px)]"
      headerActions={
        <Select
          value={activeSerial}
          onValueChange={setActiveSerial}
          options={deviceOptions}
          placeholder="暂无在线设备"
          disabled={devices.length === 0}
          ariaLabel="选择目标设备"
          className="max-w-[230px]"
        />
      }
    >
      {!activeSerial ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-outline-variant bg-surface-container-low/60 dark:bg-surface-container-high/50 p-6 text-[13px] text-on-surface-variant">
          请先连接至少一台在线设备。
        </div>
      ) : (
        <Tabs.Root
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as DeviceToolsTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <Tabs.List className="relative mb-3 grid shrink-0 grid-cols-3 gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container p-gutter-xs">
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-16px)/3)] rounded-md bg-surface-container-lowest dark:bg-surface-container-high border border-outline-variant shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
                activeTab === "debug" && "translate-x-[calc(100%+4px)]",
                activeTab === "files" && "translate-x-[calc(200%+8px)]"
              )}
            />
            <Tabs.Trigger
              value="info"
              className="relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-on-surface-variant transition-colors hover:text-on-surface data-[state=active]:text-on-surface data-[state=active]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Info size={14} />
              设备概览
            </Tabs.Trigger>
            <Tabs.Trigger
              value="debug"
              className="relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-on-surface-variant transition-colors hover:text-on-surface data-[state=active]:text-on-surface data-[state=active]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <SlidersHorizontal size={14} />
              调试开关 & 命令
            </Tabs.Trigger>
            <Tabs.Trigger
              value="files"
              className="relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-on-surface-variant transition-colors hover:text-on-surface data-[state=active]:text-on-surface data-[state=active]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <FolderUp size={14} />
              文件快传
            </Tabs.Trigger>
          </Tabs.List>

          {/* Tab 1: Device Overview */}
          <Tabs.Content
            value="info"
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5 focus:outline-none"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-on-surface">
                系统与硬件参数
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!details}
                  onClick={handleCopySummary}
                >
                  <Copy size={12} />
                  复制摘要
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={loadingDetails}
                  onClick={() => fetchDetails(activeSerial)}
                >
                  {!loadingDetails && <RefreshCw size={12} />}
                  刷新
                </Button>
              </div>
            </div>

            {details ? (
              <div className="space-y-4 pb-1">
                {/* 1. 实时资源状态 */}
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    实时资源状态
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {(() => {
                      const pct = details.batteryLevel ?? 0;
                      const barColor =
                        details.batteryCharging || pct > 30
                          ? "bg-status-online"
                          : pct >= 15
                            ? "bg-accent-amber"
                            : "bg-error";
                      const subParts = [
                        details.batteryChargeType,
                        details.batteryTempC !== null ? `${details.batteryTempC}°C` : null,
                        details.batteryVoltageMv !== null
                          ? `${(details.batteryVoltageMv / 1000).toFixed(2)}V`
                          : null,
                        details.batteryHealth !== "-" ? `健康: ${details.batteryHealth}` : null,
                      ].filter(Boolean);

                      return (
                        <ResourceCard
                          icon={
                            details.batteryCharging ? (
                              <BatteryCharging size={14} className="text-status-online" />
                            ) : (
                              <Battery size={14} className="text-on-surface-variant" />
                            )
                          }
                          label="电池状态"
                          primary={
                            details.batteryLevel !== null ? `${details.batteryLevel}%` : "-"
                          }
                          percent={details.batteryLevel !== null ? pct : null}
                          barColor={barColor}
                          subtitle={subParts.join(" · ") || "-"}
                        />
                      );
                    })()}

                    {(() => {
                      const total = details.ramTotalKb;
                      const avail = details.ramAvailableKb;
                      const used =
                        total !== null && avail !== null ? Math.max(0, total - avail) : null;
                      const pct =
                        total && used !== null ? Math.min(100, Math.round((used / total) * 100)) : null;
                      const barColor =
                        pct !== null && pct >= 85
                          ? "bg-accent-amber"
                          : "bg-primary";

                      return (
                        <ResourceCard
                          icon={<MemoryStick size={14} className="text-on-surface-variant" />}
                          label="运行内存 (RAM)"
                          primary={
                            used !== null && total !== null
                              ? `${formatKb(used)} / ${formatKb(total)}`
                              : "-"
                          }
                          percent={pct}
                          barColor={barColor}
                          subtitle={
                            avail !== null && pct !== null
                              ? `已用 ${pct}% · 可用 ${formatKb(avail)}`
                              : "-"
                          }
                        />
                      );
                    })()}

                    {(() => {
                      const total = details.storageTotalKb;
                      const used = details.storageUsedKb;
                      const avail = details.storageAvailKb;
                      const pct =
                        total && used !== null ? Math.min(100, Math.round((used / total) * 100)) : null;
                      const barColor =
                        pct !== null && pct >= 90
                          ? "bg-error"
                          : pct !== null && pct >= 75
                            ? "bg-accent-amber"
                            : "bg-primary";

                      return (
                        <ResourceCard
                          icon={<HardDrive size={14} className="text-on-surface-variant" />}
                          label="内部存储 (/data)"
                          primary={
                            used !== null && total !== null
                              ? `${formatKb(used)} / ${formatKb(total)}`
                              : "-"
                          }
                          percent={pct}
                          barColor={barColor}
                          subtitle={
                            avail !== null && pct !== null
                              ? `已用 ${pct}% · 可用 ${formatKb(avail)}`
                              : "-"
                          }
                        />
                      );
                    })()}
                  </div>
                </section>

                {/* 2. 硬件与显示 */}
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    硬件与显示
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <InfoTile
                      icon={<Smartphone size={14} className="text-on-surface-variant" />}
                      label="品牌 / 型号"
                      value={`${details.brand} ${details.model} (${details.deviceCodename})`}
                    />
                    <InfoTile
                      icon={<Cpu size={14} className="text-on-surface-variant" />}
                      label="SoC / 硬件平台"
                      value={details.soc}
                      mono
                    />
                    <InfoTile
                      icon={<Layers size={14} className="text-on-surface-variant" />}
                      label="支持 ABI 列表"
                      value={details.abiList}
                      mono
                    />
                    <InfoTile
                      icon={<MonitorSmartphone size={14} className="text-on-surface-variant" />}
                      label="屏幕参数"
                      value={`${details.resolution} · ${details.density} dpi${
                        details.refreshRate ? ` · ${Math.round(details.refreshRate)} Hz` : ""
                      }`}
                      mono
                    />
                  </div>
                </section>

                {/* 3. 系统与构建 */}
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    系统与构建
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <InfoTile
                      icon={<Info size={14} className="text-on-surface-variant" />}
                      label="系统版本"
                      value={`Android ${details.androidVersion} (SDK ${details.sdkVersion})`}
                    />
                    <InfoTile
                      icon={<ShieldCheck size={14} className="text-on-surface-variant" />}
                      label="安全补丁"
                      value={details.securityPatch}
                      mono
                    />
                    <InfoTile
                      icon={<Terminal size={14} className="text-on-surface-variant" />}
                      label="构建版本号"
                      value={details.buildId}
                      mono
                    />
                    <InfoTile
                      icon={<Cpu size={14} className="text-on-surface-variant" />}
                      label="内核版本"
                      value={details.kernelVersion}
                      mono
                    />
                    <InfoTile
                      icon={<Clock size={14} className="text-on-surface-variant" />}
                      label="开机运行时长"
                      value={formatUptime(details.uptimeSeconds)}
                    />
                    <InfoTile
                      icon={<ShieldCheck size={14} className="text-on-surface-variant" />}
                      label="SELinux 状态"
                      value={details.selinux}
                      mono
                    />
                  </div>
                </section>

                {/* 4. 网络与标识 */}
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    网络与标识
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <InfoTile
                      icon={<Wifi size={14} className="text-on-surface-variant" />}
                      label="Wi-Fi 网络"
                      value={
                        details.wifiSsid
                          ? `${details.wifiSsid}${
                              details.wifiRssi !== null ? ` (${details.wifiRssi} dBm)` : ""
                            }`
                          : "未连接"
                      }
                    />
                    <InfoTile
                      icon={<Network size={14} className="text-on-surface-variant" />}
                      label="局域网 IP"
                      value={details.wifiIp ?? "未连接 Wi-Fi"}
                      mono
                      copyable={Boolean(details.wifiIp)}
                    />
                    <InfoTile
                      icon={<Terminal size={14} className="text-on-surface-variant" />}
                      label="硬件序列号"
                      value={details.hardwareSerial}
                      mono
                      copyable
                      className="sm:col-span-2"
                    />
                  </div>
                </section>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low/60 dark:bg-surface-container-high/50 p-6 text-[13px] text-on-surface-variant">
                {loadingDetails ? "正在读取设备详情..." : "暂无设备详情"}
              </div>
            )}
          </Tabs.Content>

          {/* Tab 2: Debug Toggles & Quick Actions */}
          <Tabs.Content
            value="debug"
            className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pr-0.5 focus:outline-none"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-on-surface">
                开发者调试开关
              </span>
              <Button
                variant="secondary"
                size="sm"
                loading={loadingToggles}
                onClick={() => fetchToggles(activeSerial)}
              >
                {!loadingToggles && <RefreshCw size={12} />}
                同步状态
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ToggleRow
                label="显示布局边界"
                desc="debug.layout"
                checked={toggles?.layoutBounds ?? false}
                disabled={loadingToggles || busyDebugKey !== null}
                onCheckedChange={(v) => handleToggle("layout_bounds", String(v))}
              />
              <ToggleRow
                label="指针位置"
                desc="pointer_location"
                checked={toggles?.pointerLocation ?? false}
                disabled={loadingToggles || busyDebugKey !== null}
                onCheckedChange={(v) => handleToggle("pointer_location", String(v))}
              />
              <ToggleRow
                label="显示触摸点"
                desc="show_touches"
                checked={toggles?.showTouches ?? false}
                disabled={loadingToggles || busyDebugKey !== null}
                onCheckedChange={(v) => handleToggle("show_touches", String(v))}
              />
              <ToggleRow
                label="系统深色模式"
                desc="uimode night"
                checked={toggles?.darkMode ?? false}
                disabled={loadingToggles || busyDebugKey !== null}
                onCheckedChange={(v) => handleToggle("dark_mode", String(v))}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-3.5 py-2.5">
              <div>
                <div className="text-[13px] font-semibold text-on-surface">
                  全局动画缩放
                </div>
                <div className="text-xs text-on-surface-variant">
                  同步修改窗口、过渡与 Animator 动画时长
                </div>
              </div>
              <Select
                value={animScaleValue}
                onValueChange={(v) => handleToggle("animation_scale", v)}
                options={ANIMATION_OPTIONS}
                disabled={loadingToggles || busyDebugKey !== null}
                ariaLabel="动画缩放比例"
                className="w-36"
              />
            </div>

            <div className="space-y-2 border-t border-outline-variant pt-3">
              <span className="block text-[13px] font-semibold text-on-surface">
                常用快捷命令
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "foreground_activity"}
                  onClick={() => handleAction("foreground_activity")}
                >
                  <MonitorSmartphone size={13} className="text-on-surface-variant" />
                  当前前台页面
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "wakeup"}
                  onClick={() => handleAction("wakeup")}
                >
                  <Sun size={13} className="text-on-surface-variant" />
                  唤醒屏幕
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "sleep"}
                  onClick={() => handleAction("sleep")}
                >
                  <Moon size={13} className="text-on-surface-variant" />
                  息屏
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "key_home"}
                  onClick={() => handleAction("key_home")}
                >
                  <Home size={13} />
                  Home 键
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "key_back"}
                  onClick={() => handleAction("key_back")}
                >
                  <ArrowLeft size={13} />
                  返回键
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  loading={busyDebugKey === "restart_adb"}
                  onClick={() => handleAction("restart_adb")}
                >
                  <RotateCcw size={13} className="text-on-surface-variant" />
                  重启 ADB 服务
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  loading={busyDebugKey === "reboot"}
                  onClick={() => handleAction("reboot")}
                >
                  <Power size={13} />
                  重启设备
                </Button>
              </div>

              {actionOutput && (
                <div className="rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface px-3 py-2 font-mono text-xs text-primary break-all">
                  {actionOutput}
                </div>
              )}
            </div>
          </Tabs.Content>

          {/* Tab 3: File Transfer */}
          <Tabs.Content
            value="files"
            className="flex min-h-0 flex-1 flex-col gap-2.5 focus:outline-none"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_DIRS.map((q) => (
                <Button
                  key={q.path}
                  variant={remoteDir === q.path ? "info" : "secondary"}
                  size="sm"
                  onClick={() => fetchFiles(activeSerial, q.path)}
                >
                  {q.label}
                </Button>
              ))}
              <div className="ml-auto">
                <Button
                  variant="primary"
                  size="sm"
                  loading={transferring === "push"}
                  onClick={handlePushFiles}
                >
                  {transferring !== "push" && <Upload size={12} />}
                  推送文件到此目录
                </Button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchFiles(activeSerial, pathInput);
              }}
              className="flex items-center gap-1.5"
            >
              <Button
                variant="secondary"
                size="icon"
                aria-label="返回上级目录"
                onClick={goParentDir}
              >
                <ArrowLeft size={14} />
              </Button>
              <Input
                type="text"
                mono
                accent="sky"
                aria-label="设备目录路径"
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" variant="secondary" size="md" loading={loadingFiles}>
                跳转
              </Button>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-1.5">
              {files.length === 0 ? (
                <div className="flex h-full items-center justify-center p-6 text-[13px] text-on-surface-variant">
                  {loadingFiles ? "正在读取目录..." : "当前目录为空或无访问权限"}
                </div>
              ) : (
                <div className="space-y-1">
                  {files.map((entry) => (
                    <div
                      key={entry.path}
                      className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors hover:bg-surface-container-high dark:hover:bg-surface-container-highest"
                    >
                      {entry.isDir ? (
                        <button
                          type="button"
                          onClick={() => fetchFiles(activeSerial, entry.path)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-on-surface hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                        >
                          <Folder size={14} className="shrink-0 text-on-surface-variant" />
                          <span className="truncate font-mono text-[13px]">
                            {entry.name}/
                          </span>
                        </button>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-2 text-on-surface">
                          <FileIcon size={14} className="shrink-0 text-on-surface-variant" />
                          <span className="truncate font-mono text-[13px]">
                            {entry.name}
                          </span>
                        </div>
                      )}

                      <div className="flex shrink-0 items-center gap-2">
                        {entry.size !== null && (
                          <Badge tone="neutral" className="font-mono">
                            {formatBytes(entry.size)}
                          </Badge>
                        )}
                        {!entry.isDir && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={transferring === `pull:${entry.path}`}
                            onClick={() => handlePullFile(entry)}
                          >
                            {transferring !== `pull:${entry.path}` && (
                              <Download size={12} />
                            )}
                            下载
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Tabs.Content>
        </Tabs.Root>
      )}
    </DialogShell>
  );
}

function ResourceCard({
  icon,
  label,
  primary,
  percent,
  barColor,
  subtitle,
}: {
  icon: React.ReactNode;
  label: string;
  primary: string;
  percent: number | null;
  barColor: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-3.5 py-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="truncate">{label}</span>
        </div>
        {percent !== null && (
          <span className="font-mono text-[11px] font-semibold text-on-surface tabular-nums shrink-0">
            {percent}%
          </span>
        )}
      </div>
      <div
        className="truncate font-mono text-[13px] font-semibold text-on-surface tabular-nums"
        title={primary}
      >
        {primary}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
        <div
          className={cn("h-full rounded-full transition-all duration-300", barColor)}
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
      <div
        className="truncate text-[11px] text-on-surface-variant"
        title={subtitle}
      >
        {subtitle}
      </div>
    </div>
  );
}

function InfoTile({
  icon,
  label,
  value,
  mono = false,
  copyable = false,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
  copyable?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`已复制${label}`);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <div
      className={cn(
        "rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-3.5 py-2.5",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="truncate">{label}</span>
        </div>
        {copyable && (
          <button
            type="button"
            data-icon-btn=""
            onClick={handleCopy}
            aria-label={`复制${label}`}
            className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-on-surface-variant hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {copied ? (
              <Check size={12} className="animate-ui-check-pop text-status-online" />
            ) : (
              <Copy size={12} />
            )}
          </button>
        )}
      </div>
      <div
        className={cn(
          "mt-1 truncate text-[13px] font-semibold text-on-surface",
          mono && "font-mono tabular-nums"
        )}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high px-3.5 py-2.5 transition-colors hover:border-outline hover:bg-surface-container dark:hover:bg-surface-container-highest/60">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-on-surface">{label}</div>
        <div className="truncate font-mono text-xs text-on-surface-variant">
          {desc}
        </div>
      </div>
      <Switch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className="relative h-5 w-9 shrink-0 cursor-pointer rounded-full bg-surface-container-highest transition-colors data-[state=checked]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[state=checked]:translate-x-[18px]" />
      </Switch.Root>
    </label>
  );
}
