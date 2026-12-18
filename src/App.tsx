import { useCallback, useEffect, useMemo, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { Toaster, toast } from "sonner";
import {
  Cpu,
  FileArchive,
  Radio as RadioIcon,
  Smartphone as SmartphoneIcon,
} from "lucide-react";
import { AdbUpdaterDialog } from "./components/AdbUpdaterDialog";
import { AppUpdaterDialog } from "./components/AppUpdaterDialog";
import { ApkInstallerDialog } from "./components/ApkInstallerDialog";
import {
  DeviceListCard,
  type DisplayDevice,
} from "./components/DeviceListCard";
import { DeviceToolsDialog } from "./components/DeviceToolsDialog";
import { GuideDialog } from "./components/GuideDialog";
import { LeftRail } from "./components/LeftRail";
import { LogcatDialog } from "./components/LogcatDialog";
import { MdnsDiscoveryCard } from "./components/MdnsDiscoveryCard";
import {
  type PairTab,
  WirelessPairCard,
} from "./components/WirelessPairCard";
import { useTheme } from "./lib/theme";
import { cn, getFileName } from "./lib/utils";
import type {
  AdbDevice,
  AdbStatus,
  AdbUpdateProgress,
  BatchInstallTask,
  CommandResult,
  DiscoveredMdnsDevice,
  QrPairEvent,
  QrSession,
} from "./types";
import "./App.css";

export function App() {
  const { themeMode, resolvedTheme, setThemeMode } = useTheme();
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [showWirelessPair, setShowWirelessPair] = useState(false);

  const [adbStatus, setAdbStatus] = useState<AdbStatus | null>(null);
  const [showUpdater, setShowUpdater] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showInstaller, setShowInstaller] = useState(false);
  const [showLogcat, setShowLogcat] = useState(false);
  const [logcatSerial, setLogcatSerial] = useState<string | null>(null);
  const [showTools, setShowTools] = useState(false);
  const [toolsSerial, setToolsSerial] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [updatingAdb, setUpdatingAdb] = useState(false);
  const [updateProgress, setUpdateProgress] =
    useState<AdbUpdateProgress | null>(null);

  const [appVersion, setAppVersion] = useState("0.2.0");
  const [showAppUpdater, setShowAppUpdater] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [devices, setDevices] = useState<AdbDevice[]>([]);
  const [selectedSerials, setSelectedSerials] = useState<string[]>([]);
  const [mdnsDevices, setMdnsDevices] = useState<DiscoveredMdnsDevice[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const [pairTab, setPairTab] = useState<PairTab>("qr");
  const [qrSession, setQrSession] = useState<QrSession | null>(null);
  const [pairAddr, setPairAddr] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [connectAddr, setConnectAddr] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [apkPaths, setApkPaths] = useState<string[]>([]);
  const [replaceInstall, setReplaceInstall] = useState(true);
  const [allowDowngrade, setAllowDowngrade] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installTasks, setInstallTasks] = useState<BatchInstallTask[]>([]);

  const refreshAdbStatus = useCallback(async () => {
    try {
      const status = await invoke<AdbStatus>("get_adb_status");
      setAdbStatus(status);
      setSourceUrl((prev) => prev || status.defaultDownloadUrl);
    } catch (err) {
      toast.error(String(err));
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const list = await invoke<AdbDevice[]>("list_devices");
      setDevices(list);
      const onlineSerials = new Set(
        list.filter((d) => d.state === "device").map((d) => d.serial)
      );
      setSelectedSerials((prev) => {
        const kept = prev.filter((s) => onlineSerials.has(s));
        if (kept.length > 0) return kept;
        const firstOnline = list.find((d) => d.state === "device");
        return firstOnline ? [firstOnline.serial] : [];
      });
    } catch {
      setDevices([]);
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  const regenerateQr = useCallback(async () => {
    try {
      const session = await invoke<QrSession>("create_qr_session");
      setQrSession(session);
    } catch (err) {
      toast.error(`生成二维码失败: ${err}`);
    }
  }, []);

  const appendApks = useCallback((paths: string[]) => {
    const valid = paths.filter((p) => p.toLowerCase().endsWith(".apk"));
    if (valid.length === 0) return false;
    setApkPaths((prev) => {
      const set = new Set(prev);
      valid.forEach((p) => set.add(p));
      return Array.from(set);
    });
    setInstallTasks([]);
    return true;
  }, []);

  const checkAppUpdate = useCallback(async (silent: boolean) => {
    setCheckingUpdate(true);
    if (!silent) setUpdateError(null);
    try {
      const result = await check();
      setAvailableUpdate(result ?? null);
      if (result && silent) {
        toast.info(`发现新版本 v${result.version}，点击左侧「检查更新」即可升级`);
      }
    } catch (err) {
      if (!silent) {
        setUpdateError(String(err));
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    refreshAdbStatus();
    refreshDevices();
    regenerateQr();
    getVersion().then(setAppVersion).catch(() => {});
    void checkAppUpdate(true);
    invoke<DiscoveredMdnsDevice[]>("get_mdns_devices")
      .then(setMdnsDevices)
      .catch(() => {});

    const timer = window.setInterval(() => {
      refreshDevices();
    }, 3500);

    const unlisteners: Array<() => void> = [];

    listen<AdbUpdateProgress>("adb-update-progress", (e) => {
      setUpdateProgress(e.payload);
    }).then((u) => unlisteners.push(u));

    listen<DiscoveredMdnsDevice[]>("mdns-devices-updated", (e) => {
      setMdnsDevices(e.payload);
    }).then((u) => unlisteners.push(u));

    listen<QrPairEvent>("qr-pair-result", (e) => {
      if (e.payload.success) {
        toast.success(e.payload.message);
        regenerateQr();
        refreshDevices();
      } else {
        toast.error(e.payload.message);
      }
    }).then((u) => unlisteners.push(u));

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "enter" || event.payload.type === "over") {
          setIsDragging(true);
        } else if (event.payload.type === "leave") {
          setIsDragging(false);
        } else if (event.payload.type === "drop") {
          setIsDragging(false);
          const added = appendApks(event.payload.paths);
          if (added) {
            setShowInstaller(true);
          } else if (event.payload.paths.length > 0) {
            toast.error("请拖入 .apk 格式的安装包文件");
          }
        }
      })
      .then((u) => unlisteners.push(u));

    return () => {
      window.clearInterval(timer);
      unlisteners.forEach((u) => u());
    };
  }, [refreshAdbStatus, refreshDevices, regenerateQr, appendApks, checkAppUpdate]);

  const handleUpdateAdb = async () => {
    setUpdatingAdb(true);
    setUpdateProgress({
      stage: "downloading",
      downloaded: 0,
      total: null,
      message: "正在准备下载...",
    });
    try {
      const status = await invoke<AdbStatus>("update_platform_tools", {
        sourceUrl: sourceUrl.trim() || null,
      });
      setAdbStatus(status);
      toast.success(`ADB 已更新并就绪（${status.version ?? "最新版本"}）`);
      refreshDevices();
    } catch (err) {
      setUpdateProgress({
        stage: "error",
        downloaded: 0,
        total: null,
        message: String(err),
      });
      toast.error(String(err));
    } finally {
      setUpdatingAdb(false);
    }
  };

  const handlePair = async () => {
    setBusyAction("pair");
    try {
      const res = await invoke<CommandResult>("pair_device", {
        address: pairAddr,
        code: pairCode,
      });
      if (res.success) {
        toast.success(res.message);
        setPairCode("");
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnect = async (addr: string) => {
    setBusyAction(`connect:${addr}`);
    try {
      const res = await invoke<CommandResult>("connect_device", {
        address: addr,
      });
      if (res.success) {
        toast.success(res.message);
        await refreshDevices();
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async (serials: string[]) => {
    const primary = serials[0];
    if (!primary) return;
    setBusyAction(`disconnect:${primary}`);
    try {
      const results = await Promise.all(
        serials.map((serial) =>
          invoke<CommandResult>("disconnect_device", { address: serial })
        )
      );
      toast.info(results[0]?.message ?? "已断开连接");
      await refreshDevices();
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnableTcpip = async (serial: string) => {
    setBusyAction(`tcpip:${serial}`);
    try {
      const res = await invoke<CommandResult>("enable_tcpip", {
        serial,
        port: 5555,
      });
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      toast.error(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickApk = async () => {
    const picked = await open({
      multiple: true,
      filters: [{ name: "Android Package", extensions: ["apk"] }],
    });
    if (Array.isArray(picked)) {
      appendApks(picked);
    } else if (typeof picked === "string") {
      appendApks([picked]);
    }
  };

  const toggleDevice = (serial: string) => {
    setSelectedSerials((prev) =>
      prev.includes(serial)
        ? prev.filter((s) => s !== serial)
        : [...prev, serial]
    );
  };

  const displayDevices = useMemo<DisplayDevice[]>(() => {
    const normalizeInstance = (name: string) =>
      name.replace(/\s*\(\d+\)$/, "").trim();

    const addrToInstance = new Map<string, string>();
    const ipToInstance = new Map<string, string>();
    for (const m of mdnsDevices) {
      if (m.serviceKind === "connect") {
        const norm = normalizeInstance(m.instanceName);
        addrToInstance.set(m.address, norm);
        ipToInstance.set(m.ip, norm);
      }
    }

    const getMdnsInstance = (serial: string): string | null => {
      const tlsIdx = serial.indexOf("._adb-tls-connect._tcp");
      if (tlsIdx > 0) return normalizeInstance(serial.slice(0, tlsIdx));
      const byAddr = addrToInstance.get(serial);
      if (byAddr) return byAddr;
      const colonIdx = serial.lastIndexOf(":");
      if (colonIdx > 0) {
        const ip = serial.slice(0, colonIdx);
        return ipToInstance.get(ip) ?? null;
      }
      return null;
    };

    const result: DisplayDevice[] = [];
    const instanceIndex = new Map<string, number>();

    for (const d of devices) {
      const inst = d.isWireless ? getMdnsInstance(d.serial) : null;
      if (!inst) {
        result.push({ device: d, linkedSerials: [d.serial] });
        continue;
      }

      const existingIdx = instanceIndex.get(inst);
      if (existingIdx === undefined) {
        instanceIndex.set(inst, result.length);
        result.push({ device: d, linkedSerials: [d.serial] });
      } else {
        const existing = result[existingIdx];
        existing.linkedSerials.push(d.serial);
        // Prefer online IP:port over ._adb-tls-connect._tcp or offline entries
        const existingIsTls = existing.device.serial.includes("._adb-tls-connect._tcp");
        const nextIsTls = d.serial.includes("._adb-tls-connect._tcp");
        const shouldReplace =
          (existing.device.state !== "device" && d.state === "device") ||
          (existing.device.state === d.state && existingIsTls && !nextIsTls);
        if (shouldReplace) {
          existing.device = d;
        }
      }
    }

    return result;
  }, [devices, mdnsDevices]);

  const onlineDevices = useMemo(
    () =>
      displayDevices
        .map((item) => item.device)
        .filter((d) => d.state === "device"),
    [displayDevices]
  );

  const selectedDevices = useMemo(
    () =>
      onlineDevices.filter((d) => selectedSerials.includes(d.serial)),
    [onlineDevices, selectedSerials]
  );

  useEffect(() => {
    setSelectedSerials((prev) => {
      if (prev.length === 0) return prev;
      const serialToPrimary = new Map<string, string>();
      for (const item of displayDevices) {
        for (const s of item.linkedSerials) {
          serialToPrimary.set(s, item.device.serial);
        }
      }
      const next = Array.from(
        new Set(prev.map((s) => serialToPrimary.get(s) ?? s))
      );
      return next.length === prev.length && next.every((s, i) => s === prev[i])
        ? prev
        : next;
    });
  }, [displayDevices]);

  const toggleSelectAllDevices = () => {
    if (selectedDevices.length === onlineDevices.length) {
      setSelectedSerials([]);
    } else {
      setSelectedSerials(onlineDevices.map((d) => d.serial));
    }
  };

  const handleBatchInstall = async () => {
    if (selectedDevices.length === 0 || apkPaths.length === 0) return;

    const initialTasks: BatchInstallTask[] = [];
    for (const dev of selectedDevices) {
      const label = dev.model || dev.device || dev.serial;
      for (const path of apkPaths) {
        initialTasks.push({
          id: `${dev.serial}::${path}`,
          serial: dev.serial,
          deviceLabel: label,
          apkPath: path,
          fileName: getFileName(path),
          status: "pending",
        });
      }
    }

    setInstallTasks(initialTasks);
    setInstalling(true);

    let successCount = 0;
    let errorCount = 0;

    const updateTask = (id: string, patch: Partial<BatchInstallTask>) => {
      setInstallTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
      );
    };

    try {
      await Promise.all(
        selectedDevices.map(async (dev) => {
          for (const path of apkPaths) {
            const taskId = `${dev.serial}::${path}`;
            updateTask(taskId, { status: "running" });
            try {
              const res = await invoke<CommandResult>("install_apk", {
                serial: dev.serial,
                apkPath: path,
                replace: replaceInstall,
                allowDowngrade,
              });
              if (res.success) {
                successCount += 1;
              } else {
                errorCount += 1;
              }
              updateTask(taskId, {
                status: res.success ? "success" : "error",
                message: res.message,
                rawOutput: res.rawOutput,
              });
            } catch (err) {
              errorCount += 1;
              updateTask(taskId, {
                status: "error",
                message: String(err),
                rawOutput: String(err),
              });
            }
          }
        })
      );

      if (errorCount === 0) {
        toast.success(`批量安装完成：${successCount} 项全部成功`);
      } else {
        toast.warning(
          `批量安装完成：成功 ${successCount} 项，失败 ${errorCount} 项`
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const onlineUsbCount = onlineDevices.filter((d) => !d.isWireless).length;
  const onlineWifiCount = onlineDevices.filter((d) => d.isWireless).length;
  const deviceTransportSummary =
    onlineDevices.length === 0
      ? "暂无在线设备"
      : onlineUsbCount > 0 && onlineWifiCount > 0
        ? `${onlineDevices.length} 台 · USB + Wi-Fi`
        : onlineUsbCount > 0
          ? `${onlineDevices.length} 台 · USB`
          : `${onlineDevices.length} 台 · Wi-Fi`;
  const mdnsConnectCount = mdnsDevices.filter(
    (d) => d.serviceKind === "connect"
  ).length;

  return (
    <Tooltip.Provider delayDuration={300}>
      <div
        id="app-shell"
        className={cn(
          "min-h-screen lg:h-screen lg:overflow-hidden bg-surface text-on-surface grid grid-cols-1 transition-[grid-template-columns] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
          railCollapsed
            ? "lg:grid-cols-[68px_minmax(0,1fr)]"
            : "lg:grid-cols-[220px_minmax(0,1fr)]"
        )}
      >
        {/* Zone 1: Left Command Rail */}
        <LeftRail
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
          adbStatus={adbStatus}
          onlineCount={onlineDevices.length}
          apkCount={apkPaths.length}
          installing={installing}
          themeMode={themeMode}
          onThemeModeChange={setThemeMode}
          onOpenInstaller={() => setShowInstaller(true)}
          onOpenWirelessPair={() => setShowWirelessPair(true)}
          onOpenTools={() => {
            setToolsSerial(
              selectedDevices[0]?.serial ?? onlineDevices[0]?.serial ?? null
            );
            setShowTools(true);
          }}
          onOpenLogcat={() => {
            setLogcatSerial(
              selectedDevices[0]?.serial ?? onlineDevices[0]?.serial ?? null
            );
            setShowLogcat(true);
          }}
          onOpenGuide={() => setShowGuide(true)}
          onOpenUpdater={() => setShowUpdater(true)}
          hasAppUpdate={Boolean(availableUpdate)}
          onOpenAppUpdater={() => {
            setShowAppUpdater(true);
            if (!availableUpdate && !checkingUpdate) {
              void checkAppUpdate(false);
            }
          }}
        />

        {/* Zone 2: Center Device & Discovery Workspace */}
        <main className="min-w-0 min-h-0 lg:overflow-y-auto p-5 flex flex-col gap-5">
          {/* Live Telemetry Summary Strip */}
          <section
            aria-label="运行状态概览"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0"
          >
            <div className="rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant px-4 py-3 flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md border border-outline-variant bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                <SmartphoneIcon size={16} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-xs font-medium text-on-surface-variant">
                  在线设备
                </span>
                <span
                  title={deviceTransportSummary}
                  className="text-sm font-semibold text-on-surface tabular-nums truncate"
                >
                  {deviceTransportSummary}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant px-4 py-3 flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md border border-outline-variant bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                <RadioIcon size={16} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-xs font-medium text-on-surface-variant">
                  mDNS 局域网
                </span>
                <span
                  title={`${mdnsConnectCount} 个可连接节点`}
                  className="text-sm font-semibold text-on-surface tabular-nums truncate"
                >
                  {mdnsConnectCount} 个可连接
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant px-4 py-3 flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md border border-outline-variant bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
                <Cpu size={16} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-xs font-medium text-on-surface-variant">
                  ADB 引擎
                </span>
                <span
                  title={
                    adbStatus?.version
                      ? `v${adbStatus.version} · ${adbStatus.available ? "正常" : "异常"}`
                      : adbStatus?.available
                        ? "已就绪"
                        : "未安装"
                  }
                  className="text-sm font-semibold text-on-surface tabular-nums truncate"
                >
                  {adbStatus?.version
                    ? `v${adbStatus.version} · ${adbStatus.available ? "正常" : "异常"}`
                    : adbStatus?.available
                      ? "已就绪"
                      : "未安装"}
                </span>
              </div>
            </div>
          </section>

          <DeviceListCard
            devices={displayDevices}
            selectedSerials={selectedSerials}
            loading={loadingDevices}
            busyAction={busyAction}
            onRefresh={refreshDevices}
            onToggleDevice={toggleDevice}
            onToggleSelectAll={toggleSelectAllDevices}
            onEnableTcpip={handleEnableTcpip}
            onDisconnect={handleDisconnect}
            onOpenLogcat={(serial) => {
              setLogcatSerial(serial);
              setShowLogcat(true);
            }}
            onOpenTools={(serial) => {
              setToolsSerial(serial);
              setShowTools(true);
            }}
            onOpenWirelessPair={() => setShowWirelessPair(true)}
          />

          <MdnsDiscoveryCard
            devices={devices}
            mdnsDevices={mdnsDevices}
            busyAction={busyAction}
            onConnect={handleConnect}
            onFillPairing={(address) => {
              setPairAddr(address);
              setPairTab("manual");
              setShowWirelessPair(true);
            }}
          />
        </main>

        <WirelessPairCard
          open={showWirelessPair}
          onOpenChange={setShowWirelessPair}
          tab={pairTab}
          onTabChange={setPairTab}
          qrSession={qrSession}
          onRegenerateQr={regenerateQr}
          pairAddr={pairAddr}
          onPairAddrChange={setPairAddr}
          pairCode={pairCode}
          onPairCodeChange={setPairCode}
          connectAddr={connectAddr}
          onConnectAddrChange={setConnectAddr}
          busyAction={busyAction}
          onPair={handlePair}
          onConnect={handleConnect}
        />

        <ApkInstallerDialog
          open={showInstaller}
          onOpenChange={setShowInstaller}
          selectedDevices={selectedDevices}
          apkPaths={apkPaths}
          isDragging={isDragging}
          replaceInstall={replaceInstall}
          allowDowngrade={allowDowngrade}
          installing={installing}
          installTasks={installTasks}
          onPickApk={handlePickApk}
          onRemoveApk={(path) =>
            setApkPaths((prev) => prev.filter((item) => item !== path))
          }
          onClearApks={() => {
            setApkPaths([]);
            setInstallTasks([]);
          }}
          onReplaceInstallChange={setReplaceInstall}
          onAllowDowngradeChange={setAllowDowngrade}
          onBatchInstall={handleBatchInstall}
        />

        <AdbUpdaterDialog
          open={showUpdater}
          onOpenChange={setShowUpdater}
          adbStatus={adbStatus}
          sourceUrl={sourceUrl}
          onSourceUrlChange={setSourceUrl}
          updating={updatingAdb}
          progress={updateProgress}
          onUpdate={handleUpdateAdb}
        />

        <AppUpdaterDialog
          open={showAppUpdater}
          onOpenChange={setShowAppUpdater}
          currentVersion={appVersion}
          update={availableUpdate}
          checking={checkingUpdate}
          error={updateError}
          onCheckUpdate={() => checkAppUpdate(false)}
        />

        <GuideDialog open={showGuide} onOpenChange={setShowGuide} />

        <LogcatDialog
          open={showLogcat}
          onOpenChange={setShowLogcat}
          devices={onlineDevices}
          initialSerial={logcatSerial}
        />

        <DeviceToolsDialog
          open={showTools}
          onOpenChange={setShowTools}
          devices={onlineDevices}
          initialSerial={toolsSerial}
          onRefreshDevices={refreshDevices}
        />

        <Toaster
          theme={resolvedTheme}
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{
            className:
              "border border-outline-variant bg-surface-container-lowest dark:bg-surface-container text-on-surface shadow-xl",
          }}
        />

        {isDragging && !showInstaller && (
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-surface/80 backdrop-blur-[2px] p-6 animate-ui-list-in">
            <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-primary bg-surface-container-lowest dark:bg-surface-container px-10 py-8 text-center shadow-xl">
              <div className="grid h-12 w-12 place-items-center rounded-lg border border-outline-variant bg-surface-container text-on-surface">
                <FileArchive size={22} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-on-surface">
                  松开鼠标导入 APK 安装包
                </p>
                <p className="text-xs text-on-surface-variant">
                  支持同时拖入多个 .apk 文件进行批量安装
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </Tooltip.Provider>
  );
}

export default App;
