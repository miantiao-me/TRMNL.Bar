import type { DeviceStatus } from "../device/controller.ts";
import type { FailureCode } from "../errors.ts";

const english = {
  actions: {
    refresh: "Refresh",
    open: "Open panel",
    settings: "Open settings",
    cancel: "Cancel",
    exportError: "Could not export the screen",
    server: "Open TRMNL server",
    connect: "Connect",
    retryDisconnect: "Retry disconnect",
    pair: "Pair again",
    disconnect: "Disconnect",
    diagnose: "Send diagnostics",
    enterFullScreen: "Fullscreen desk mode",
    exitFullScreen: "Exit fullscreen",
    saveFrame: "Save current frame…",
    copyFrame: "Copy current frame",
    shareFrame: "Share current frame…",
  },
  widgetSetup: "Setup required",
  status: {
    connected: "Connected",
    mirror: "Mirroring",
    loading: "Connecting…",
    unconfigured: "Enter a device token",
    empty: "No screen yet",
    disconnecting: "Disconnecting…",
    disconnected: "Disconnected",
    pairing: "Register the device",
  },
  errors: {
    configuration: "Check dashboard settings",
    unsupported: "Device features are unavailable",
    authentication: "Update the device token",
    registration: "Pair the device again",
    credentials: "Unable to save device credentials",
    timeout: "Refresh timed out",
    image: "Unable to load screen",
    response: "Invalid server response",
    "rate-limit": "Too many requests",
    network: "Unable to connect to the server",
  } satisfies Partial<Record<FailureCode, string>>,
  diagnostics: {
    sent: "Diagnostics sent",
    failed: "Unable to send diagnostics",
    unavailable: "Pair the device to send diagnostics",
  },
  confirm: {
    disconnectTitle: "Disconnect from TRMNL?",
    disconnectDevice:
      "This clears the current screen and removes the saved device token until you choose Connect again.",
    disconnectMirror:
      "This clears the current screen and removes the saved Device API Key. You will need to enter it again in settings to reconnect.",
    disconnectAction: "Disconnect",
    pairTitle: "Pair this device again?",
    pairBody:
      "This clears the current device token and starts a new pairing session with your TRMNL server.",
    pairAction: "Pair again",
  },
  frameHint: "Open the TRMNL menu for connection and pairing details.",
  firmware: "No firmware update needed",
  allowImageOrigin: (origin: string) => `Allow image access from ${origin}`,
  deviceId: (id: string) => `Device ID ${id}`,
  pairingCode: (code: string) => `Pairing code ${code}`,
};

export type Messages = typeof english;

const simplifiedChinese: Messages = {
  actions: {
    refresh: "刷新画面",
    open: "打开面板",
    settings: "打开设置",
    cancel: "取消",
    exportError: "无法导出当前画面",
    server: "打开服务端",
    connect: "连接",
    retryDisconnect: "重试断开",
    pair: "重新配对",
    disconnect: "断开连接",
    diagnose: "发送诊断",
    enterFullScreen: "全屏墨水屏模式",
    exitFullScreen: "退出全屏",
    saveFrame: "保存当前画面…",
    copyFrame: "复制当前画面",
    shareFrame: "系统分享当前画面…",
  },
  widgetSetup: "请完成设置",
  status: {
    connected: "已连接",
    mirror: "镜像中",
    loading: "正在连接…",
    unconfigured: "请填写设备令牌",
    empty: "暂无画面",
    disconnecting: "正在断开…",
    disconnected: "已断开连接",
    pairing: "请登记设备",
  },
  errors: {
    configuration: "请检查看板设置",
    unsupported: "当前环境无法使用设备能力",
    authentication: "请更新设备令牌",
    registration: "需要重新配对",
    credentials: "无法保存设备凭据",
    timeout: "刷新超时",
    image: "无法获取画面",
    response: "服务端响应无效",
    "rate-limit": "请求过于频繁",
    network: "无法连接服务端",
  },
  diagnostics: {
    sent: "诊断已发送",
    failed: "诊断发送失败",
    unavailable: "配对后才能发送诊断",
  },
  confirm: {
    disconnectTitle: "确认断开 TRMNL 连接？",
    disconnectDevice: "断开后会清除当前画面并删除本地保存的设备令牌，直到你再次点击「连接」。",
    disconnectMirror:
      "断开后会清除当前画面并删除已保存的 Device API Key，重新连接时需要在设置中重新填写。",
    disconnectAction: "确认断开",
    pairTitle: "确认重新配对？",
    pairBody: "重新配对会清除当前设备令牌，并与服务端重新发起配对流程。",
    pairAction: "确认重新配对",
  },
  frameHint: "在 TRMNL 菜单中查看连接和配对信息。",
  firmware: "无需更新固件",
  allowImageOrigin: (origin) => `请授权图片来源 ${origin}`,
  deviceId: (id) => `设备 ID ${id}`,
  pairingCode: (code) => `配对码 ${code}`,
};

export function messagesFor(language?: string): Messages {
  return language && /^zh(?:$|[-_](?:hans|cn|sg)(?:[-_]|$))/i.test(language.trim())
    ? simplifiedChinese
    : english;
}

export function statusMessage(status: DeviceStatus, messages = english): string {
  if (status.phase === "error") {
    const errors: Partial<Record<FailureCode, string>> = messages.errors;
    const text =
      status.error.code === "image-origin"
        ? messages.allowImageOrigin(status.error.origin)
        : (errors[status.error.code] ?? messages.errors.network);
    return status.diagnostic ? `${text} · ${messages.diagnostics[status.diagnostic]}` : text;
  }
  if (status.phase === "ready") return status.updateFirmware ? messages.firmware : "";
  return messages.status[status.phase];
}
