import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { AlertCircle, Link2, QrCode, RefreshCw, Wifi } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "../lib/utils";
import type { QrSession } from "../types";
import { Button, Input } from "./ui";

export type PairTab = "qr" | "manual";

interface WirelessPairCardProps {
  tab: PairTab;
  onTabChange: (tab: PairTab) => void;
  qrSession: QrSession | null;
  onRegenerateQr: () => void;
  pairAddr: string;
  onPairAddrChange: (val: string) => void;
  pairCode: string;
  onPairCodeChange: (val: string) => void;
  connectAddr: string;
  onConnectAddrChange: (val: string) => void;
  busyAction: string | null;
  onPair: () => void;
  onConnect: (address: string) => void;
}

const HOST_PORT_RE = /^[^:\s]+:\d{1,5}$/;

export function WirelessPairCard({
  tab,
  onTabChange,
  qrSession,
  onRegenerateQr,
  pairAddr,
  onPairAddrChange,
  pairCode,
  onPairCodeChange,
  connectAddr,
  onConnectAddrChange,
  busyAction,
  onPair,
  onConnect,
}: WirelessPairCardProps) {
  const [refreshSpin, setRefreshSpin] = useState(false);

  const handleRefreshQr = () => {
    setRefreshSpin(true);
    onRegenerateQr();
    window.setTimeout(() => setRefreshSpin(false), 450);
  };

  const pairAddrTrimmed = pairAddr.trim();
  const pairCodeTrimmed = pairCode.trim();
  const connectAddrTrimmed = connectAddr.trim();

  const pairAddrInvalid =
    pairAddrTrimmed.length > 0 && !HOST_PORT_RE.test(pairAddrTrimmed);
  const pairCodeInvalid =
    pairCodeTrimmed.length > 0 && !/^\d{6}$/.test(pairCodeTrimmed);
  const connectAddrInvalid =
    connectAddrTrimmed.length > 0 && !HOST_PORT_RE.test(connectAddrTrimmed);

  return (
    <aside className="min-h-0 lg:min-h-screen bg-surface-container-low border-t lg:border-t-0 lg:border-l border-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <div className="flex items-center gap-gutter-sm">
          <Wifi size={18} className="text-primary" aria-hidden="true" />
          <h2 className="font-headline text-base font-bold text-on-surface">
            无线配对与连接
          </h2>
        </div>
        <p className="text-[13px] text-on-surface-variant">
          支持 Android 11+ 扫码或手动 IP
        </p>
      </header>

      <Tabs.Root
        value={tab}
        onValueChange={(v) => onTabChange(v as PairTab)}
        className="flex min-h-0 flex-1 flex-col gap-gutter-lg"
      >
        <Tabs.List
          aria-label="无线配对方式"
          className="relative grid shrink-0 grid-cols-2 gap-gutter-xs p-gutter-xs rounded-lg bg-surface-container border border-outline-variant"
        >
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-12px)/2)] rounded-md bg-surface-container-lowest dark:bg-surface-container-high border border-outline-variant shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
              tab === "manual" && "translate-x-[calc(100%+4px)]"
            )}
          />
          <Tabs.Trigger
            value="qr"
            className="relative z-10 inline-flex cursor-pointer items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md text-[13px] font-medium text-on-surface-variant transition-colors hover:text-on-surface data-[state=active]:text-on-surface data-[state=active]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <QrCode size={14} className="text-primary" />
            扫码自动配对
          </Tabs.Trigger>
          <Tabs.Trigger
            value="manual"
            className="relative z-10 inline-flex cursor-pointer items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded-md text-[13px] font-medium text-on-surface-variant transition-colors hover:text-on-surface data-[state=active]:text-on-surface data-[state=active]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Link2 size={14} className="text-primary" />
            IP / 配对码连接
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content
          value="qr"
          className="flex flex-1 flex-col justify-start focus:outline-none"
        >
          <div className="rounded-lg bg-gradient-to-b from-secondary-container/40 to-surface-container-lowest dark:from-secondary-container/25 dark:to-surface-container border border-outline-variant p-gutter-xl flex flex-col items-center text-center gap-gutter-lg">
            <div className="relative p-gutter-lg rounded-lg bg-white border border-outline-variant shadow-sm">
              <span
                className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-primary rounded-tl-sm"
                aria-hidden="true"
              />
              <span
                className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-primary rounded-tr-sm"
                aria-hidden="true"
              />
              <span
                className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-primary rounded-bl-sm"
                aria-hidden="true"
              />
              <span
                className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-primary rounded-br-sm"
                aria-hidden="true"
              />
              {qrSession ? (
                <div key={qrSession.qrPayload} className="animate-ui-qr-refresh">
                  <QRCodeSVG value={qrSession.qrPayload} size={168} />
                </div>
              ) : (
                <div className="grid h-[168px] w-[168px] place-items-center text-xs text-slate-600">
                  加载中...
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-gutter-xs">
              <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container/70 text-on-secondary-container text-xs font-semibold">
                1. 同 Wi-Fi
              </span>
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest dark:bg-surface-container-high border border-accent-cyan/40 text-on-surface text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
                2. 无线调试
              </span>
              <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-low dark:bg-surface-container-high border border-outline-variant text-on-surface-variant text-xs font-semibold">
                3. 扫码配对
              </span>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <h3 className="text-sm font-semibold text-on-surface">
                Android 11+ 扫码自动配对
              </h3>
              <p className="text-xs leading-[18px] text-on-surface-variant">
                手机与电脑连接同一 Wi-Fi，进入「开发者选项」→「无线调试」→「使用二维码配对设备」扫描上方二维码即可自动配对。
              </p>
            </div>

            <Button
              variant="secondary"
              size="lg"
              className="w-full bg-surface-container-low dark:bg-surface-container-high"
              onClick={handleRefreshQr}
            >
              <RefreshCw
                size={14}
                className={cn(
                  "text-primary transition-transform duration-400 ease-[cubic-bezier(0.2,0,0,1)]",
                  refreshSpin && "rotate-180"
                )}
              />
              刷新二维码
            </Button>
          </div>
        </Tabs.Content>

        <Tabs.Content
          value="manual"
          className="min-h-0 flex-1 space-y-gutter-lg overflow-y-auto pr-0.5 focus:outline-none"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onPair();
            }}
            className="space-y-gutter-md rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant p-gutter-lg"
          >
            <div className="space-y-gutter-xs">
              <label
                htmlFor="pair-address-input"
                className="block text-[13px] font-semibold text-on-surface"
              >
                1. 首次配对（使用配对码）
              </label>
              <p className="text-xs text-on-surface-variant">
                在手机「无线调试」→「使用配对码配对设备」中获取 IP:端口 与 6 位配对码。
              </p>
            </div>

            <div className="space-y-gutter-sm">
              <div>
                <Input
                  id="pair-address-input"
                  type="text"
                  mono
                  invalid={pairAddrInvalid}
                  placeholder="192.168.1.25:37123"
                  value={pairAddr}
                  onChange={(e) => onPairAddrChange(e.target.value)}
                />
                {pairAddrInvalid && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-error">
                    <AlertCircle size={12} />
                    请输入有效 IP:端口（如 192.168.1.25:37123）
                  </p>
                )}
              </div>

              <div className="flex gap-gutter-sm">
                <div className="min-w-0 flex-1">
                  <Input
                    type="text"
                    mono
                    invalid={pairCodeInvalid}
                    aria-label="6 位配对码"
                    placeholder="6 位配对码"
                    value={pairCode}
                    onChange={(e) => onPairCodeChange(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={busyAction === "pair"}
                  disabled={!pairAddrTrimmed || !pairCodeTrimmed}
                >
                  {busyAction === "pair" ? "配对中..." : "配对"}
                </Button>
              </div>
              {pairCodeInvalid && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle size={12} />
                  配对码通常为 6 位数字
                </p>
              )}
            </div>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConnect(connectAddr);
            }}
            className="space-y-gutter-md rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant p-gutter-lg"
          >
            <div className="space-y-gutter-xs">
              <label
                htmlFor="connect-address-input"
                className="block text-[13px] font-semibold text-on-surface"
              >
                2. 直接连接（已配对设备或 tcpip 5555）
              </label>
              <p className="text-xs text-on-surface-variant">
                输入设备「无线调试」主界面显示的 IP 地址和端口，或 USB 转无线后的 5555 端口。
              </p>
            </div>

            <div className="space-y-gutter-xs">
              <div className="flex gap-gutter-sm">
                <Input
                  id="connect-address-input"
                  type="text"
                  mono
                  accent="sky"
                  invalid={connectAddrInvalid}
                  placeholder="192.168.1.25:41235"
                  value={connectAddr}
                  onChange={(e) => onConnectAddrChange(e.target.value)}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="lg"
                  loading={busyAction === `connect:${connectAddr}`}
                  disabled={!connectAddrTrimmed}
                >
                  连接
                </Button>
              </div>
              {connectAddrInvalid && (
                <p className="flex items-center gap-1 text-xs text-error">
                  <AlertCircle size={12} />
                  请输入有效 IP:端口（如 192.168.1.25:41235）
                </p>
              )}
            </div>
          </form>
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}
