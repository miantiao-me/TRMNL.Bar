import { describe, expect, it } from "vite-plus/test";
import { env, fixture, mirrorFixture, mirrorInputs } from "../testing/device.ts";
import { renderDevice } from "./view.ts";

describe("Native panel and menu bar", () => {
  it("Keeps the 5:3 panel size from pairing to the first screen", async () => {
    const f = fixture();
    const dimensions = { preferredWidth: 900, preferredHeight: 540, safeArea: true };
    expect(renderDevice(f.device).panel.props).toMatchObject(dimensions);

    f.setSetup({ status: 202, friendly_id: "REGISTER", refresh_rate: 15 });
    await f.device.scheduled(env("initial"));
    const waiting = renderDevice(f.device);
    expect(waiting.panel.props).toMatchObject(dimensions);
    const beforeFrame = JSON.stringify(waiting.panel);
    expect(beforeFrame).toContain("Register the device");
    expect(beforeFrame).not.toContain("REGISTER");
    expect(beforeFrame).not.toContain("02:11:22:33:44:55");
    const chinese = JSON.stringify(renderDevice(f.device, { language: "zh-CN" }).panel);
    expect(chinese).toContain("请登记设备");
    expect(chinese).toContain("TRMNL 菜单");
    expect(waiting.panel.props).not.toHaveProperty("popoverMenuButton");
    for (const [language, status] of [
      ["en", "Setup required"],
      ["zh-Hans", "请完成设置"],
    ]) {
      const { widget } = renderDevice(f.device, { language });
      for (const card of Object.values(widget)) {
        const content = JSON.stringify(card);
        expect(content).toContain(status);
        expect(content).not.toMatch(/REGISTER|02:11:22:33:44:55|https?:|pairing|配对/i);
      }
    }
    expect(waiting.tray.menu).toContainEqual(
      expect.objectContaining({ label: "Register the device", disabled: true }),
    );
    expect(waiting.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Device ID 02:11:22:33:44:55",
        disabled: true,
      }),
    );
    expect(waiting.tray.menu).toContainEqual(
      expect.objectContaining({ label: "Pairing code REGISTER", disabled: true }),
    );

    const ids = (language: string) =>
      renderDevice(f.device, { language }).tray.menu.flatMap((item) => {
        if ("separator" in item) return [];
        expect(item.icon).toMatch(/^ri:.+/);
        return [item.id];
      });
    expect(ids("en")).toEqual([
      "refresh",
      "pair",
      "server",
      "disconnect",
      "status",
      "deviceId",
      "pairingCode",
    ]);
    expect(ids("zh-Hans")).toEqual(ids("en"));

    f.advance(15_000);
    f.setSetup({ status: 200, api_key: "paired-key" });
    await f.device.scheduled(env("interval"));
    const ready = renderDevice(f.device);
    expect(ready.panel.props).toMatchObject(dimensions);
    for (const openMode of ["window", "fullscreen", "flyout", "dialog"] as const) {
      const panel = renderDevice(f.device, { openMode }).panel;
      expect(panel.props).toMatchObject(dimensions);
      expect(panel.children).toEqual([
        { type: "Image", props: { src: f.device.image?.src, fit: "contain", fill: true } },
      ]);
    }
    expect(ready.tray).toMatchObject({ icon: "lucide:monitor", iconTemplate: true });
    const screen = (width: number, height: number) => ({
      type: "Box",
      props: { background: "#ffffff", padding: 0, width, height },
      children: [{ type: "Image", props: { src: f.device.image?.src, width, height } }],
    });
    expect(ready.widget).toEqual({
      small: screen(150, 90),
      medium: screen(250, 150),
      large: screen(300, 180),
    });
    expect(renderDevice(f.device, { platform: "windows" }).widget).toEqual({
      small: screen(250, 150),
      medium: screen(150, 90),
      large: screen(300, 180),
    });
  });

  it("shows only public localized status in all widget families before the first frame", async () => {
    const f = fixture();
    for (const [language, text] of [
      ["en", "Connecting…"],
      ["zh-Hans", "正在连接…"],
    ]) {
      for (const card of Object.values(renderDevice(f.device, { language }).widget)) {
        expect(JSON.stringify(card)).toContain(text);
      }
    }
    f.setDisplay({
      status: 0,
      filename: "cdn",
      image_url: "https://cdn.example/page.png?token=private",
      refresh_rate: 60,
    });
    await f.device.scheduled(env("initial"));
    expect(f.device.lastFailure).toBe("image-origin");
    for (const card of Object.values(renderDevice(f.device).widget)) {
      expect(JSON.stringify(card)).toContain("Unable to load screen");
      expect(JSON.stringify(card)).not.toMatch(/cdn.example|private|https?:/);
    }
    f.device.disconnect();
    await f.device.scheduled(env("interval"));
    for (const card of Object.values(renderDevice(f.device).widget)) {
      expect(JSON.stringify(card)).toContain("Disconnected");
    }
  });

  it("keeps setup and confirmation scrollable below the immersive title bar", () => {
    const { device } = fixture();
    const viewport = { width: 560, height: 300, titleBar: { height: 36 } };
    const render = () => renderDevice(device, { openMode: "window", viewport }).panel;
    expect(render().children[0]).toMatchObject({
      type: "Scroll",
      props: { grow: 1, minHeight: 0 },
      children: [{ props: { minHeight: 264 } }],
    });
    device.requestConfirm("disconnect");
    expect(render().children.at(-1)).toMatchObject({
      type: "Scroll",
      children: [{ props: { key: "confirm-disconnect", minHeight: 264 } }],
    });
  });

  it("Shows an Iconify icon or a native title in the menu bar", () => {
    const { device } = fixture();
    expect(renderDevice(device, { trayIcon: "  " }).tray).toMatchObject({
      icon: "lucide:monitor",
      iconTemplate: true,
    });
    for (const name of ["mdi:monitor", "iconify:lucide:monitor"]) {
      expect(renderDevice(device, { trayIcon: ` ${name} ` }).tray).toMatchObject({
        icon: name,
        iconTemplate: true,
      });
    }
    for (const title of ["👩‍💻", "◈", "TRMNL Deck"]) {
      expect(renderDevice(device, { trayIcon: title, platform: "darwin" }).tray).toMatchObject({
        title,
        icon: null,
      });
      for (const platform of ["windows", "linux"]) {
        expect(renderDevice(device, { trayIcon: title, platform }).tray).toMatchObject({
          title,
          icon: "lucide:monitor",
        });
      }
    }
  });

  it("Offers a server link and omits device pairing and diagnostics in mirror mode", async () => {
    const f = mirrorFixture();
    await f.device.scheduled(env("initial", { ...mirrorInputs, server: "https://trmnl.com" }));
    f.device.openServer();
    expect(f.opened).toEqual(["https://trmnl.com/devices"]);
    const { panel, tray } = renderDevice(f.device);
    expect(panel.children.map(({ type }) => type)).toEqual(["Image"]);
    expect(tray.menu.flatMap((item) => ("label" in item ? [item.label] : []))).toEqual([
      "Refresh",
      "Open TRMNL server",
      "Disconnect…",
    ]);
    expect(JSON.stringify({ panel, tray })).not.toContain("mirror-device-key");
  });

  it("Reports download failures in the menu bar and keeps the last screen in the panel and widgets", async () => {
    const f = fixture();
    await f.device.scheduled(env("initial"));
    const ready = renderDevice(f.device);
    f.setDisplay({ status: 0, image_url: "failed.bmp", filename: "failed" });
    f.failImages(1);
    await f.device.scheduled(env("manual"));
    const failed = renderDevice(f.device);
    expect(failed.panel).toEqual(ready.panel);
    expect(failed.widget).toEqual(ready.widget);
    expect(failed.tray).not.toHaveProperty("tooltip");
    expect(failed.tray.menu).toContainEqual(
      expect.objectContaining({ label: "Unable to load screen", disabled: true }),
    );
    expect(failed.tray.menu).toContainEqual(
      expect.objectContaining({
        label: "Send diagnostics",
        onClick: expect.any(Function),
      }),
    );
  });
});
