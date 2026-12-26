import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { deferred, env, fixture, mirrorFixture, mirrorInputs } from "./testing/device.ts";
import { disposeAppearance, renderDevice } from "./ui/view.ts";

interface NodeLike {
  type?: string;
  props?: Record<string, unknown>;
  children?: NodeLike[];
}

function walk(tree: unknown): NodeLike[] {
  if (!tree || typeof tree !== "object") return [];
  const node = tree as NodeLike;
  return [node, ...(Array.isArray(node.children) ? node.children.flatMap(walk) : [])];
}

function serialize(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, val) => (typeof val === "function" ? "[fn]" : val)),
  );
}

function createMediaMock(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return dark;
    },
    addEventListener(_type: "change", listener: () => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: "change", listener: () => void) {
      listeners.delete(listener);
    },
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    listeners,
    setDark(next: boolean) {
      dark = next;
      for (const fn of listeners) fn();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
  disposeAppearance();
});

describe("Notch surfaces and platform isolation", () => {
  it("renders minimal, compact icon trailing and expanded across ready, error and disconnected states, and omits notch on Linux", async () => {
    const f = fixture();
    await f.device.scheduled(env("initial"));

    const ready = renderDevice(f.device, { platform: "darwin", language: "en" });
    expect(ready.notch).toBeDefined();
    expect(ready.notch?.minimal.type).toBe("Icon");
    expect(ready.notch?.compact.leading.type).toBe("Icon");
    expect(ready.notch?.compact.trailing.type).toBe("Icon");
    expect(Number(ready.notch?.compact.trailing.props.width)).toBeLessThanOrEqual(36);
    expect(ready.notch?.expanded.type).toBe("Themed");

    const linuxReady = renderDevice(f.device, { platform: "linux" });
    expect("notch" in linuxReady).toBe(false);
    expect(linuxReady.notch).toBeUndefined();

    f.setDisplay({ status: 0, image_url: "failed.bmp", filename: "failed" });
    f.failImages(1);
    await f.device.scheduled(env("manual"));
    const errored = renderDevice(f.device, { platform: "darwin" });
    expect(errored.notch?.compact.trailing.type).toBe("Icon");
    expect(errored.notch?.compact.trailing.props.textColor).toBe("#ff965b");
    expect(JSON.stringify(errored.notch?.compact)).not.toContain("Unable to load screen");

    f.device.disconnect();
    await f.device.scheduled(env("interval"));
    const disconnected = renderDevice(f.device, { platform: "darwin" });
    const refreshBtn = walk(disconnected.notch?.expanded).find(
      (n) => n.type === "ButtonBase" && n.props?.label === "Refresh",
    );
    expect(refreshBtn?.props?.disabled).toBe(true);
    expect(refreshBtn?.props?.opacity).toBe(0.4);
    expect(refreshBtn?.props?.onClick).toBeUndefined();
    expect(typeof refreshBtn?.props?.tw === "string" ? refreshBtn.props.tw : "").not.toMatch(
      /hover:|active:/,
    );
  });
});

describe("Theme round-trip, frameless waiting panel and fullscreen Escape", () => {
  it("round-trips waitingPanel light -> dark -> light, exposes dragWindow and settings action, and cleans matchMedia on stop", async () => {
    const invalidate = vi.fn<() => void>();
    const openSettings = vi.fn<() => Promise<void>>(async () => {});
    const f = fixture();
    vi.stubGlobal("$metrix", {
      ...f.runtime.host,
      invalidate,
      settings: { open: openSettings },
      caniuse: async () => true,
      system: async () => "zh_CN",
    });
    vi.stubGlobal("localStorage", f.runtime.storage);
    vi.stubGlobal("fetch", f.runtime.request);
    const media = createMediaMock(false);

    const { default: dashboard } = await import("./index.ts");
    await dashboard.event("lifecycle", { type: "start" });

    const light1 = serialize(dashboard.render(env()));
    expect(media.listeners.size).toBe(1);

    media.setDark(true);
    expect(invalidate).toHaveBeenCalled();
    const dark = serialize(dashboard.render(env()));
    expect(dark).not.toEqual(light1);

    media.setDark(false);
    const light2 = serialize(dashboard.render(env()));
    expect(light2).toEqual(light1);

    const waiting = dashboard.render(env());
    const waitingNodes = walk(waiting.panel);
    expect(waitingNodes.some((n) => n.props?.dragWindow === true)).toBe(true);
    const settingsBtn = waitingNodes.find(
      (n) => n.type === "ButtonBase" && n.props?.label === "打开设置",
    );
    expect(settingsBtn).toBeDefined();
    expect(settingsBtn?.props?.focusRingColor).toBeDefined();
    (settingsBtn!.props!.onClick as () => void)();
    expect(openSettings).toHaveBeenCalledWith({ section: "inputs" });

    // Tray refresh item is localized in Simplified Chinese.
    expect(waiting.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "刷新画面",
        onClick: expect.any(Function),
      }),
    );

    await dashboard.event("lifecycle", { type: "stop" });
    expect(media.listeners.size).toBe(0);
  });

  it("exits fullscreen on Escape", async () => {
    const f = fixture();
    await f.device.scheduled(env("initial"));
    const toggle = vi.fn<() => void>();
    const full = renderDevice(f.device, {
      isFullScreen: true,
      onToggleFullScreen: toggle,
    });
    const shortcuts = full.panel.props.shortcuts as Record<string, () => void> | undefined;
    expect(shortcuts?.Escape).toBe(toggle);
    shortcuts?.Escape();
    expect(toggle).toHaveBeenCalledTimes(1);
  });
});

describe("Destructive action confirmation and lifecycle cancellation", () => {
  it("requires confirmation before Disconnect or Pair again and protects Mirror API keys", async () => {
    const f = mirrorFixture();
    await f.device.scheduled(env("initial", mirrorInputs));
    const openPanel = vi.fn<() => void>();

    const first = renderDevice(f.device, { onOpenPanel: openPanel });
    const disconnectItem = first.tray.menu.find(
      (item) => "label" in item && item.label === "Disconnect…",
    );
    expect(disconnectItem && "onClick" in disconnectItem).toBe(true);
    if (!disconnectItem || !("onClick" in disconnectItem)) throw new Error("Missing Disconnect");

    await disconnectItem.onClick();
    expect(f.device.disconnected).toBe(false);
    expect(f.secrets.has("access_token")).toBe(true);
    expect(openPanel).toHaveBeenCalledTimes(1);

    const confirming = renderDevice(f.device, { onOpenPanel: openPanel });
    expect(JSON.stringify(confirming.panel)).toContain("Device API Key");
    const confirmNodes = walk(confirming.panel);
    const cancelBtn = confirmNodes.find((n) => n.props?.key === "confirm-cancel");
    const submitBtn = confirmNodes.find((n) => n.props?.key === "confirm-submit");
    expect(cancelBtn?.props?.autoFocus).toBe(true);
    expect(submitBtn?.props?.background).toBe("#b42318");

    // Pressing Escape cancels without disconnecting.
    const esc = (confirming.panel.props.shortcuts as Record<string, () => void> | undefined)
      ?.Escape;
    expect(esc).toBeDefined();
    esc?.();
    expect(f.device.pendingAction).toBeUndefined();
    expect(f.device.disconnected).toBe(false);

    // Re-open confirmation and confirm disconnect.
    await disconnectItem.onClick();
    const confirming2 = renderDevice(f.device);
    const confirmSubmit = walk(confirming2.panel).find((n) => n.props?.key === "confirm-submit");
    (confirmSubmit!.props!.onClick as () => void)();
    await f.device.scheduled(env("interval", mirrorInputs));
    expect(f.device.phase).toBe("disconnected");
    expect(f.secrets.size).toBe(0);

    // Pair again in device mode also requires confirmation before clearing credentials.
    const dev = fixture();
    await dev.device.scheduled(env("initial"));
    const devView = renderDevice(dev.device, { onOpenPanel: openPanel });
    const pairItem = devView.tray.menu.find(
      (item) => "label" in item && item.label === "Pair again…",
    );
    expect(pairItem && "onClick" in pairItem).toBe(true);
    if (!pairItem || !("onClick" in pairItem)) throw new Error("Missing Pair again");
    await pairItem.onClick();
    expect(dev.device.pendingAction).toBe("pair");
    expect(dev.secrets.has("access_token")).toBe(true);
    const pairConfirm = renderDevice(dev.device);
    const submitPair = walk(pairConfirm.panel).find((n) => n.props?.key === "confirm-submit");
    (submitPair!.props!.onClick as () => void)();
    expect(dev.device.pendingAction).toBeUndefined();
    await dev.device.scheduled(env("interval"));
    expect(dev.count("/api/setup")).toBe(2);
  });

  it("cancels in-flight enrollment, active poll and diagnostic operations and clears timers on lifecycle stop", async () => {
    vi.useFakeTimers();
    const f = fixture();
    const started = deferred();
    let activeSignal: AbortSignal | null | undefined;
    f.runtime.request = async (_input, init) => {
      activeSignal = init?.signal;
      started.resolve();
      await new Promise<void>((resolve) => {
        activeSignal?.addEventListener("abort", () => resolve(), { once: true });
      });
      throw new DOMException("aborted", "AbortError");
    };
    vi.stubGlobal("$metrix", {
      ...f.runtime.host,
      caniuse: async () => true,
      system: async () => "en",
    });
    vi.stubGlobal("localStorage", f.runtime.storage);
    vi.stubGlobal("fetch", f.runtime.request);

    const { default: dashboard } = await import("./index.ts");
    const pending = dashboard.scheduled(env("initial"));
    await started.promise;
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    await dashboard.event("lifecycle", { type: "stop" });
    await pending;
    expect(activeSignal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("Storage and locale fault tolerance + UI/manifest contracts", () => {
  it("survives localStorage read, write and remove exceptions during poll, retry and disconnect", async () => {
    const f = fixture();
    f.runtime.storage = {
      getItem() {
        throw new Error("read blocked");
      },
      setItem() {
        throw new Error("quota exceeded");
      },
      removeItem() {
        throw new Error("remove blocked");
      },
    };
    await f.device.scheduled(env("initial"));
    expect(f.device.phase).toBe("ready");
    expect(f.device.image).toBeDefined();

    f.device.disconnect();
    await f.device.scheduled(env("interval"));
    expect(f.device.phase).toBe("disconnected");
    expect(f.secrets.size).toBe(0);
  });

  it("falls back safely when app.locale or caniuse rejects and supports underscore locales", async () => {
    const f = fixture();
    vi.stubGlobal("$metrix", {
      ...f.runtime.host,
      caniuse: async () => {
        throw new Error("host error");
      },
      system: async () => {
        throw new Error("host error");
      },
    });
    vi.stubGlobal("localStorage", f.runtime.storage);
    vi.stubGlobal("fetch", f.runtime.request);

    const { default: dashboard } = await import("./index.ts");
    await dashboard.event("lifecycle", { type: "start" });
    expect(dashboard.render(env()).tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Refresh",
        onClick: expect.any(Function),
      }),
    );

    const zhUnderscore = renderDevice(f.device, { language: "zh_Hans_CN" });
    expect(zhUnderscore.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "刷新画面",
        onClick: expect.any(Function),
      }),
    );
    const zhTrad = renderDevice(f.device, { language: "zh_TW" });
    expect(zhTrad.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Refresh",
        onClick: expect.any(Function),
      }),
    );
  });

  it("satisfies UI contracts and manifest metadata requirements", async () => {
    const f = fixture();
    await f.device.scheduled(env("initial"));
    const rendered = renderDevice(f.device, { platform: "darwin", onOpenPanel: () => {} });

    const menu = rendered.tray.menu;
    expect("separator" in menu[0]).toBe(false);
    expect("separator" in menu[menu.length - 1]).toBe(false);
    for (let i = 1; i < menu.length; i++) {
      expect("separator" in menu[i] && "separator" in menu[i - 1]).toBe(false);
    }

    const notchButtons = walk(rendered.notch?.expanded).filter((n) => n.type === "ButtonBase");
    expect(notchButtons.length).toBeGreaterThan(0);
    for (const btn of notchButtons) {
      expect(btn.props?.label).toBeTruthy();
      expect(btn.props?.focusRingColor).toBeTruthy();
    }

    const xml = readFileSync(
      fileURLToPath(new URL("../build/TRMNL.bar.xml", import.meta.url)),
      "utf8",
    );
    expect(xml).toContain('version="0.4.3"');
    expect(xml).toContain('min-app-version="0.6.0"');
    expect(xml).toContain("<docs>");
    expect(xml).toContain('<locale lang="zh-Hans"><![CDATA[');
  });
});
