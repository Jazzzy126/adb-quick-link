import { CheckCircle2, Link2, Radio } from "lucide-react";
import type { AdbDevice, DiscoveredMdnsDevice } from "../types";
import { Badge, Button } from "./ui";

interface MdnsDiscoveryCardProps {
  devices: AdbDevice[];
  mdnsDevices: DiscoveredMdnsDevice[];
  busyAction: string | null;
  onConnect: (address: string) => void;
  onFillPairing: (address: string) => void;
}

export function MdnsDiscoveryCard({
  devices,
  mdnsDevices,
  busyAction,
  onConnect,
  onFillPairing,
}: MdnsDiscoveryCardProps) {
  const connectCandidates = mdnsDevices.filter(
    (d) => d.serviceKind === "connect"
  );
  const pairingCandidates = mdnsDevices.filter(
    (d) => d.serviceKind === "pairing"
  );

  return (
    <section
      aria-labelledby="heading-mdns"
      className="flex shrink-0 flex-col gap-gutter-md"
    >
      <header className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <Radio size={18} className="text-primary" aria-hidden="true" />
          <h2
            id="heading-mdns"
            className="font-headline text-base font-bold text-on-surface"
          >
            局域网发现 (mDNS)
          </h2>
        </div>
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-xs font-semibold"
        >
          <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-status-online opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-status-online" />
          </span>
          监听中
        </span>
      </header>

      {connectCandidates.length === 0 && pairingCandidates.length === 0 ? (
        <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest/60 dark:bg-surface-container/40 px-gutter-lg py-gutter-md text-[13px] leading-relaxed text-on-surface-variant">
          手机开启「无线调试」后会自动出现在此处，点击即可一键连接。
        </div>
      ) : (
        <div className="max-h-52 overflow-y-auto rounded-lg bg-surface-container-lowest dark:bg-surface-container border border-outline-variant divide-y divide-outline-variant">
          {connectCandidates.map((m) => {
            const alreadyConnected = devices.some(
              (d) =>
                d.state === "device" &&
                (d.serial === m.address ||
                  d.serial.startsWith(`${m.instanceName}.`))
            );
            const isConnecting = busyAction === `connect:${m.address}`;
            return (
              <article
                key={m.fullname}
                className="animate-ui-list-in px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md transition-colors hover:bg-surface-container-low/70 dark:hover:bg-surface-container-high/50"
              >
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <Badge tone="neutral">可连接</Badge>
                    <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                      {m.address}
                    </span>
                  </div>
                  <span className="truncate font-mono text-xs text-on-surface-variant">
                    {m.instanceName}
                  </span>
                </div>
                {alreadyConnected ? (
                  <Badge tone="success">
                    <CheckCircle2 size={12} />
                    已连接
                  </Badge>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    loading={isConnecting}
                    onClick={() => onConnect(m.address)}
                  >
                    {!isConnecting && <Link2 size={13} />}
                    一键连接
                  </Button>
                )}
              </article>
            );
          })}

          {pairingCandidates.map((m) => (
            <article
              key={m.fullname}
              className="animate-ui-list-in px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md transition-colors hover:bg-surface-container-low/70 dark:hover:bg-surface-container-high/50"
            >
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Badge tone="warning">等待配对</Badge>
                  <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                    {m.address}
                  </span>
                </div>
                <span className="truncate font-mono text-xs text-on-surface-variant">
                  {m.instanceName}
                </span>
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={() => onFillPairing(m.address)}
              >
                填入配对
              </Button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
