import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { env, fixture } from "./testing/device.ts";

async function worker(locale?: string) {
  vi.resetModules();
  const { runtime } = fixture();
  const system = vi.fn<() => Promise<string>>(async () => locale ?? "");
  vi.stubGlobal("$metrix", {
    ...runtime.host,
    caniuse: async () => locale !== undefined,
    system,
  });
  vi.stubGlobal("localStorage", runtime.storage);
  vi.stubGlobal("fetch", runtime.request);
  const { default: dashboard } = await import("./index.ts");
  return { dashboard, system };
}

describe("Dashboard language", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([undefined, "en-US", "ja-JP", "zh-Hant-TW"])("Uses English for %s", async (locale) => {
    const { dashboard, system } = await worker(locale);
    await dashboard.event("lifecycle", { type: "start" });
    const view = dashboard.render(env());
    expect(view.tray.menu).toContainEqual(
      expect.objectContaining({ label: "Connecting…", disabled: true }),
    );
    expect(view.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Open TRMNL server",
        onClick: expect.any(Function),
      }),
    );
    expect(system).toHaveBeenCalledTimes(locale === undefined ? 0 : 1);
  });

  it("Uses the host Simplified Chinese locale at startup and keeps it on manual refresh", async () => {
    const { dashboard, system } = await worker("zh-CN");
    expect(dashboard.render(env()).tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Connecting…",
        disabled: true,
      }),
    );
    await dashboard.event("lifecycle", { type: "start" });
    const { tray } = dashboard.render(env());
    expect(tray.menu).toContainEqual(
      expect.objectContaining({ label: "正在连接…", disabled: true }),
    );
    expect(tray.menu).toContainEqual(
      expect.objectContaining({ label: "重新配对…", onClick: expect.any(Function) }),
    );
    await dashboard.scheduled(env("manual"));
    expect(dashboard.render(env()).tray.menu).toContainEqual(
      expect.objectContaining({
        label: "打开服务端",
        onClick: expect.any(Function),
      }),
    );
    expect(system).toHaveBeenCalledExactlyOnceWith("app.locale");
  });
});

describe("Frame exports and display power", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("exports the restored screen as PNG without advancing the playlist", async () => {
    const f = fixture();
    await f.device.scheduled(env("initial"));
    vi.resetModules();
    const screenshot = vi.fn<() => Promise<Blob>>(
      async () => new Blob(["fixture"], { type: "image/png" }),
    );
    const writeFile = vi.fn<(path: string, data: ArrayBuffer) => Promise<void>>();
    vi.stubGlobal("$metrix", {
      ...f.runtime.host,
      system: async () => "en",
      panel: { screenshot },
      showSaveDialog: async () => "frame.png",
      writeFile,
    });
    vi.stubGlobal("localStorage", f.runtime.storage);
    vi.stubGlobal("fetch", f.runtime.request);
    const { default: dashboard } = await import("./index.ts");
    await dashboard.event("lifecycle", { type: "start" });
    const view = dashboard.render(env());
    const save = view.tray.menu.find(
      (item) => "label" in item && item.label === "Save current frame…",
    );
    if (!save || !("onClick" in save)) throw Error("Missing Save action");
    await save.onClick();
    expect(screenshot).toHaveBeenCalledWith({ width: 800, height: 480 });
    expect(writeFile).toHaveBeenCalledWith("frame.png", expect.any(ArrayBuffer));
    expect(f.count("/api/display")).toBe(1);
  });
  it("releases the display lock after native fullscreen exit without a panel event", async () => {
    vi.useFakeTimers();
    const { dashboard, system } = await worker("en");
    Object.assign($metrix, { panel: { isFullScreen: async () => false } });
    await dashboard.event("lifecycle", { type: "start" });
    await dashboard.scheduled(env("initial", { ...env().inputs, keep_awake_fullscreen: true }));
    await dashboard.event("panel", { open: true, fullScreen: true });
    expect(system).toHaveBeenCalledWith("power.keepAwake", expect.anything());
    await vi.advanceTimersByTimeAsync(2100);
    expect(system).toHaveBeenCalledWith("power.release", { token: "en" });
    await dashboard.event("lifecycle", { type: "stop" });
  });
});
