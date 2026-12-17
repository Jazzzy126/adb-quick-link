import * as Dialog from "@radix-ui/react-dialog";
import { HelpCircle } from "lucide-react";
import { Button, DialogShell } from "./ui";

interface GuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STEPS = [
  {
    title: "开启开发者选项",
    desc: "打开手机「设置」→「关于手机」，连续点击「版本号 / MIUI 版本 / 系统版本」7 次，直到提示已处于开发者模式。",
  },
  {
    title: "打开无线调试",
    desc: "进入「设置」→「更多设置 / 系统」→「开发者选项」，开启「USB 调试」与「无线调试」（小米等机型建议同时开启「USB 安装」）。",
  },
  {
    title: "配对并一键连接",
    desc: "点进「无线调试」使用二维码扫码配对；已配对设备以后只需打开无线调试开关，就会自动出现在「局域网发现」里一键连接。",
  },
];

export function GuideDialog({ open, onOpenChange }: GuideDialogProps) {
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      icon={<HelpCircle size={17} />}
      iconTone="sky"
      title="Android 无线调试开启引导"
      description="仅需首次配置，后续在同一 Wi-Fi 下可免扫码一键连接"
      contentClassName="w-[min(92vw,520px)]"
    >
      <div className="space-y-gutter-md">
        {STEPS.map((step, idx) => (
          <div
            key={step.title}
            className="flex items-start gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container-high p-gutter-lg"
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary-container font-mono text-xs font-semibold text-on-secondary-container">
              {idx + 1}
            </span>
            <div>
              <h3 className="text-sm font-semibold text-on-surface">
                {step.title}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-on-surface-variant">
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-1">
        <Dialog.Close asChild>
          <Button variant="primary" size="lg">
            知道了
          </Button>
        </Dialog.Close>
      </div>
    </DialogShell>
  );
}
