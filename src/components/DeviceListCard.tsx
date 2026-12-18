import { useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Check,
  Copy,
  QrCode,
  RefreshCw,
  Smartphone,
  Terminal,
  Unlink,
  Usb,
  Wifi,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { AdbDevice } from "../types";
import { cn } from "../lib/utils";
import { Badge, Button } from "./ui";

export interface DisplayDevice {
  device: AdbDevice;
  linkedSerials: string[];
}

interface DeviceListCardProps {
  devices: DisplayDevice[];
  selectedSerials: string[];
  loading: boolean;
  busyAction: string | null;
  onRefresh: () => void;
  onToggleDevice: (serial: string) => void;
  onToggleSelectAll: () => void;
  onEnableTcpip: (serial: string) => void;
  onDisconnect: (serials: string[]) => void;
  onOpenLogcat: (serial: string) => void;
  onOpenTools: (serial: string) => void;
  onOpenWirelessPair: () => void;
}

export function DeviceListCard({
  devices,
  selectedSerials,
  loading,
  busyAction,
  onRefresh,
  onToggleDevice,
  onToggleSelectAll,
  onEnableTcpip,
  onDisconnect,
  onOpenLogcat,
  onOpenTools,
  onOpenWirelessPair,
}: DeviceListCardProps) {
  const [copiedSerial, setCopiedSerial] = useState<string | null>(null);

  const onlineDevices = devices
    .map((item) => item.device)
    .filter((d) => d.state === "device");
  const selectedOnlineCount = onlineDevices.filter((d) =>
    selectedSerials.includes(d.serial)
  ).length;

  const handleCopySerial = async (e: React.MouseEvent, serial: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(serial);
      setCopiedSerial(serial);
      toast.success(`已复制序列号: ${serial}`);
      window.setTimeout(() => {
        setCopiedSerial((prev) => (prev === serial ? null : prev));
      }, 1600);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <section
      aria-labelledby="heading-connected"
      className="flex flex-col gap-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-2">
          <Smartphone size={16} className="text-on-surface-variant" aria-hidden="true" />
          <h2
            id="heading-connected"
            className="font-headline text-sm font-semibold text-on-surface"
          >
            已连接设备
          </h2>
          <span
            role="status"
            className="inline-flex items-center justify-center min-w-6 h-6 px-gutter-sm rounded-full bg-surface-container-high dark:bg-surface-container-highest text-on-surface text-xs font-semibold tabular-nums"
          >
            {devices.length}
          </span>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {onlineDevices.length > 1 && (
            <Button variant="secondary" size="md" onClick={onToggleSelectAll}>
              {selectedOnlineCount === onlineDevices.length ? "取消全选" : "全选在线"}
            </Button>
          )}
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <Button
                variant="secondary"
                size="icon"
                aria-label="刷新已连接设备"
                onClick={onRefresh}
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin text-primary" : ""}
                />
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content
                sideOffset={6}
                className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
              >
                刷新设备列表
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </div>
      </header>

      {loading && devices.length === 0 ? (
        <div className="flex flex-col gap-gutter-sm" aria-label="正在加载设备">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md animate-pulse"
            >
              <div className="flex items-center gap-gutter-md flex-1">
                <div className="w-5 h-5 rounded bg-surface-container-high" />
                <div className="w-9 h-9 rounded-md bg-surface-container-high" />
                <div className="space-y-2 flex-1 max-w-xs">
                  <div className="h-3.5 w-36 rounded bg-surface-container-high" />
                  <div className="h-3 w-24 rounded bg-surface-container-high" />
                </div>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <div className="h-8 w-16 rounded-md bg-surface-container-high" />
                <div className="h-8 w-16 rounded-md bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      ) : devices.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-gutter-sm rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest/60 dark:bg-surface-container/40 px-gutter-xl py-8 text-center">
          <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-on-surface-variant">
            <Smartphone size={20} />
          </div>
          <p className="text-sm font-semibold text-on-surface">暂无已连接设备</p>
          <p className="max-w-md text-[13px] leading-relaxed text-on-surface-variant">
            点击下方按钮扫码或输入 IP 进行无线配对，也可通过 USB 数据线直接连接手机。
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={onOpenWirelessPair}
            className="mt-1"
          >
            <QrCode size={14} />
            扫码 / IP 无线配对
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {devices.map(({ device: d, linkedSerials }) => {
            const isSelected = selectedSerials.includes(d.serial);
            const online = d.state === "device";
            const isMerged = linkedSerials.length > 1;
            const deviceName = d.model || d.device || "Android 设备";

            return (
              <article
                key={d.serial}
                className={cn(
                  "animate-ui-list-in rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-[colors,box-shadow] duration-150 hover:shadow-xs",
                  !online && "opacity-65",
                  isSelected && online
                    ? "bg-surface-container-low dark:bg-surface-container-high/50 border-primary"
                    : "bg-surface-container-lowest dark:bg-surface-container border-outline-variant hover:border-outline"
                )}
              >
                <div
                  onClick={() => online && onToggleDevice(d.serial)}
                  className={cn("flex items-center gap-3 min-w-0 flex-1", online && "cursor-pointer")}
                >
                  {online && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={`选择设备 ${deviceName}`}
                      data-icon-btn=""
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleDevice(d.serial);
                      }}
                      className={cn(
                        "w-[18px] h-[18px] rounded inline-flex items-center justify-center shrink-0 cursor-pointer border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        isSelected
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-surface-container-low dark:bg-surface-container-high border-outline-variant text-transparent hover:border-primary"
                      )}
                    >
                      <Check
                        size={12}
                        strokeWidth={3}
                        className={cn(
                          "transition-all duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                          isSelected ? "scale-100 opacity-100" : "scale-50 opacity-0"
                        )}
                      />
                    </button>
                  )}

                  <div className="w-9 h-9 rounded-md flex items-center justify-center shrink-0 border border-outline-variant bg-surface-container text-on-surface-variant">
                    {d.isWireless ? <Wifi size={16} /> : <Usb size={16} />}
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h3
                        title={deviceName}
                        className="text-sm font-semibold text-on-surface truncate"
                      >
                        {deviceName}
                      </h3>
                      <Badge
                        tone={
                          d.state === "device"
                            ? "success"
                            : d.state === "unauthorized"
                              ? "warning"
                              : "neutral"
                        }
                        className="bg-surface-container-lowest dark:bg-surface-container-high border-outline-variant text-on-surface"
                      >
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full",
                            d.state === "device"
                              ? "bg-status-online"
                              : d.state === "unauthorized"
                                ? "bg-accent-amber"
                                : "bg-outline"
                          )}
                          aria-hidden="true"
                        />
                        {d.state === "device"
                          ? "在线"
                          : d.state === "unauthorized"
                            ? "未授权"
                            : d.state}
                      </Badge>
                      {isMerged && (
                        <Tooltip.Root>
                          <Tooltip.Trigger asChild>
                            <Badge tone="info">双通道已合并</Badge>
                          </Tooltip.Trigger>
                          <Tooltip.Portal>
                            <Tooltip.Content
                              sideOffset={6}
                              className="z-50 max-w-[240px] rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1.5 text-xs text-on-surface shadow-lg"
                            >
                              已自动合并同一设备的 IP 与 mDNS 无线通道，防止重复安装；点击「断开」会同时断开两条通道。
                            </Tooltip.Content>
                          </Tooltip.Portal>
                        </Tooltip.Root>
                      )}
                    </div>

                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        title={d.serial}
                        className="truncate font-mono text-xs text-on-surface-variant tabular-nums"
                      >
                        {d.serial}
                      </span>
                      <button
                        type="button"
                        data-icon-btn=""
                        onClick={(e) => handleCopySerial(e, d.serial)}
                        aria-label={`复制序列号 ${d.serial}`}
                        className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-on-surface-variant hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {copiedSerial === d.serial ? (
                          <Check size={12} className="animate-ui-check-pop text-status-online" />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <footer className="flex shrink-0 items-center gap-1.5">
                  {online && (
                    <>
                      <Tooltip.Root>
                        <Tooltip.Trigger asChild>
                          <Button
                            variant="secondary"
                            size="md"
                            aria-label={`打开 ${d.serial} 设备工具`}
                            onClick={() => onOpenTools(d.serial)}
                          >
                            <Wrench size={13} className="text-on-surface-variant" />
                            工具
                          </Button>
                        </Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Content
                            sideOffset={6}
                            className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
                          >
                            设备概览、调试开关与文件快传
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      </Tooltip.Root>

                      <Tooltip.Root>
                        <Tooltip.Trigger asChild>
                          <Button
                            variant="secondary"
                            size="md"
                            aria-label={`查看 ${d.serial} 日志`}
                            onClick={() => onOpenLogcat(d.serial)}
                          >
                            <Terminal size={13} className="text-on-surface-variant" />
                            日志
                          </Button>
                        </Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Content
                            sideOffset={6}
                            className="z-50 rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1 text-xs text-on-surface shadow-lg"
                          >
                            打开该设备的 Logcat 实时日志诊断
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    </>
                  )}

                  {!d.isWireless && online && (
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <Button
                          variant="secondary"
                          size="md"
                          loading={busyAction === `tcpip:${d.serial}`}
                          onClick={() => onEnableTcpip(d.serial)}
                        >
                          {busyAction !== `tcpip:${d.serial}` && (
                            <Wifi size={13} className="text-on-surface-variant" />
                          )}
                          转无线
                        </Button>
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content
                          sideOffset={6}
                          className="z-50 max-w-[220px] rounded-md border border-outline-variant bg-surface-container-lowest dark:bg-surface-container px-2.5 py-1.5 text-xs text-on-surface shadow-lg"
                        >
                          开启 5555 端口以便拔线无线连接（适合 Android 10 及以下）
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  )}

                  {d.isWireless && (
                    <Button
                      variant="danger"
                      size="md"
                      loading={busyAction === `disconnect:${d.serial}`}
                      onClick={() => onDisconnect(linkedSerials)}
                    >
                      <Unlink size={13} />
                      断开
                    </Button>
                  )}
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
