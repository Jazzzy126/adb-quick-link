export interface AdbStatus {
  available: boolean;
  source: "managed" | "system" | "none";
  path: string | null;
  version: string | null;
  managedDir: string;
  defaultDownloadUrl: string;
}

export interface AdbUpdateProgress {
  stage: "downloading" | "extracting" | "done" | "error";
  downloaded: number;
  total: number | null;
  message: string;
}

export interface AdbDevice {
  serial: string;
  state: string;
  model: string | null;
  product: string | null;
  device: string | null;
  transportId: string | null;
  isWireless: boolean;
}

export interface DiscoveredMdnsDevice {
  fullname: string;
  instanceName: string;
  serviceKind: "pairing" | "connect";
  ip: string;
  port: number;
  address: string;
}

export interface QrSession {
  serviceName: string;
  password: string;
  qrPayload: string;
}

export interface QrPairEvent {
  success: boolean;
  address: string;
  message: string;
}

export interface CommandResult {
  success: boolean;
  message: string;
  rawOutput: string;
}

export interface BatchInstallTask {
  id: string;
  serial: string;
  deviceLabel: string;
  apkPath: string;
  fileName: string;
  status: "pending" | "running" | "success" | "error";
  message?: string;
  rawOutput?: string;
}

export type LogLevel = "V" | "D" | "I" | "W" | "E" | "F";

export interface LogcatEntry {
  id: number;
  timestamp: string;
  pid: string;
  tid: string;
  level: LogLevel;
  tag: string;
  message: string;
  raw: string;
}

export interface LogcatStatusEvent {
  running: boolean;
  serial: string;
  message: string;
}

export interface DeviceDetails {
  brand: string;
  model: string;
  androidVersion: string;
  sdkVersion: string;
  abi: string;
  resolution: string;
  density: string;
  batteryLevel: number | null;
  batteryCharging: boolean;
  wifiIp: string | null;
  hardwareSerial: string;
}

export interface DebugToggleState {
  layoutBounds: boolean;
  pointerLocation: boolean;
  showTouches: boolean;
  darkMode: boolean;
  animationScale: string;
}

export interface RemoteFileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number | null;
}
