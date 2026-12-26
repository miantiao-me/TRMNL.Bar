import { screen, virtualDeviceId } from "./config.ts";
import { Device } from "./device/controller.ts";
import type { Env } from "./runtime/host.ts";
import { messagesFor } from "./ui/messages.ts";
import { disposeAppearance, renderDevice } from "./ui/view.ts";

const device = new Device({
  host: $metrix,
  storage: localStorage,
  request: fetch,
  now: Date.now,
  makeId: virtualDeviceId,
});

let language: string | undefined;
let keepAwakeFullscreen = false;
let isFullScreen = false;
let wakeToken = "";
const support = {
  fullScreen: false,
  keepAwake: false,
  saveDialog: false,
  copyImage: false,
  share: false,
};

let monitor: ReturnType<typeof setInterval> | undefined;
let wakeJob = Promise.resolve();

function watchWindow(open: boolean): void {
  if (monitor) clearInterval(monitor);
  monitor = undefined;
  if (!open || !$metrix.panel?.isFullScreen) return;
  // Native fullscreen transitions may redraw the window without sending a panel event.
  const timer = setInterval(async () => {
    const current = await $metrix.panel?.isFullScreen?.().catch(() => undefined);
    if (timer !== monitor || current === undefined || current === isFullScreen) return;
    isFullScreen = current;
    $metrix.invalidate();
    await syncWakeLock();
  }, 2000);
  monitor = timer;
}

function syncWakeLock(): Promise<void> {
  wakeJob = wakeJob.then(updateWakeLock);
  return wakeJob;
}

async function releaseWakeLock(): Promise<void> {
  if (!wakeToken) return;
  const token = wakeToken;
  wakeToken = "";
  try {
    await $metrix.system("power.release", { token });
  } catch {
    // Release is best-effort.
  }
}

async function updateWakeLock(): Promise<void> {
  if (isFullScreen && keepAwakeFullscreen && support.keepAwake) {
    if (wakeToken) return;
    try {
      const res = await $metrix.system("power.keepAwake", {
        reason: "TRMNL fullscreen display",
        display: true,
      });
      wakeToken = typeof res === "string" ? res : (res?.token ?? "");
    } catch {
      wakeToken = "";
    }
    return;
  }
  await releaseWakeLock();
}

async function toggleFullScreen(): Promise<void> {
  if (typeof $metrix.panel?.setFullScreen !== "function") return;
  try {
    const next = !isFullScreen;
    await $metrix.panel.setFullScreen(next);
    isFullScreen = next;
    watchWindow(true);
    await syncWakeLock();
    $metrix.invalidate();
  } catch {
    // Fullscreen toggle is best-effort.
  }
}

async function exportFrame(action: "save" | "copy" | "share"): Promise<void> {
  if (!device.image || !$metrix.panel?.screenshot) return;
  const labels = messagesFor(language).actions;
  const basename =
    device.filename
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.[^.]+$/, "") || "trmnl-screen";
  const name = basename + ".png";
  try {
    // The panel contains only the managed frame, including after a restart.
    const png = await $metrix.panel.screenshot({ width: screen.width, height: screen.height });
    if (action === "copy") {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    } else if (action === "share") {
      await navigator.share({
        title: "TRMNL",
        files: [new File([png], name, { type: "image/png" })],
      });
    } else {
      const path = await $metrix.showSaveDialog?.({
        title: labels.saveFrame,
        defaultPath: name,
        filters: [{ name: "PNG", extensions: ["png"] }],
      });
      if (path) await $metrix.writeFile?.(path, await png.arrayBuffer());
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return;
    $metrix.toast(labels.exportError);
  }
}

export default {
  async event(
    name: string,
    payload?: {
      type?: string;
      fullScreen?: boolean;
      open?: boolean;
      online?: boolean;
      mode?: string;
    },
  ) {
    if (name === "lifecycle") {
      if (payload?.type === "start") {
        if (await $metrix.caniuse("app.locale").catch(() => false)) {
          language = await $metrix.system("app.locale").catch(() => undefined);
        }
        const [fs, wake, save, share, screenshot, copy] = await Promise.all([
          $metrix.caniuse("panel.setFullScreen").catch(() => false),
          $metrix.caniuse("power.keepAwake").catch(() => false),
          $metrix.caniuse("showSaveDialog").catch(() => false),
          $metrix.caniuse("navigator.share").catch(() => false),
          $metrix.caniuse("panel.screenshot").catch(() => false),
          $metrix.caniuse("navigator.clipboard.write").catch(() => false),
        ]);
        support.fullScreen = fs && typeof $metrix.panel?.setFullScreen === "function";
        support.keepAwake = wake;
        support.saveDialog =
          screenshot &&
          save &&
          typeof $metrix.showSaveDialog === "function" &&
          typeof $metrix.writeFile === "function";
        support.copyImage = screenshot && copy && typeof ClipboardItem === "function";
        support.share =
          screenshot &&
          share &&
          typeof navigator !== "undefined" &&
          typeof navigator.share === "function";
        return;
      }
      if (payload?.type === "stop" || payload?.type === "collapse") {
        if (payload.type === "stop") {
          device.stop();
          disposeAppearance();
        } else {
          device.cancelConfirm();
        }
        watchWindow(false);
        isFullScreen = false;
        await syncWakeLock();
      }
      return;
    }
    if (name === "panel" && typeof payload?.fullScreen === "boolean") {
      isFullScreen = payload.open !== false && payload.fullScreen;
      watchWindow(
        payload.open !== false &&
          (isFullScreen || payload.mode === "window" || payload.mode === "fullscreen"),
      );
      await syncWakeLock();
      $metrix.invalidate();
      return;
    }
    if (
      name === "system" &&
      (payload?.type === "power.resume" ||
        (payload?.type === "network.change" && payload.online !== false))
    ) {
      device.resume();
    }
  },
  scheduled: async (env: Env) => {
    keepAwakeFullscreen = env.inputs.keep_awake_fullscreen === true;
    await syncWakeLock();
    return device.scheduled(env);
  },
  render: (env: Env) => {
    return renderDevice(device, {
      trayIcon: env.inputs.tray_icon,
      platform: $metrix.platform,
      language,
      openMode: env.openMode,
      viewport: env.viewport,
      isFullScreen,
      onOpenPanel: $metrix.panel?.open
        ? () => {
            void $metrix.panel?.open?.().catch(() => {});
          }
        : undefined,
      onOpenSettings: $metrix.settings?.open
        ? () => {
            void $metrix.settings?.open({ section: "inputs" }).catch(() => {});
          }
        : undefined,
      onToggleFullScreen: support.fullScreen ? () => toggleFullScreen() : undefined,
      onSaveFrame: support.saveDialog ? () => exportFrame("save") : undefined,
      onCopyFrame: support.copyImage ? () => exportFrame("copy") : undefined,
      onShareFrame: support.share ? () => exportFrame("share") : undefined,
    });
  },
};
