import { dashboardIcon, screen } from "../config.ts";
import type { Device } from "../device/controller.ts";
import { messagesFor, statusMessage, type Messages } from "./messages.ts";

type MenuItem =
  | { label: string; onClick: () => void | Promise<void> }
  | { label: string; disabled: true }
  | { separator: true };

const iconifyName = /^(?:iconify:)?[a-z0-9-]+:[a-z0-9-]+$/;

export interface RenderDeviceOptions {
  trayIcon?: unknown;
  platform?: string;
  language?: string;
  openMode?: "flyout" | "dialog" | "window" | "fullscreen";
  isFullScreen?: boolean;
  onOpenPanel?: () => void;
  onToggleFullScreen?: () => void | Promise<void>;
  onSaveFrame?: () => void | Promise<void>;
  onCopyFrame?: () => void | Promise<void>;
  onShareFrame?: () => void | Promise<void>;
}

function actions(
  device: Device,
  labels: Messages["actions"],
  options: RenderDeviceOptions,
): MenuItem[] {
  const server = { label: labels.server, onClick: () => device.openServer() };
  if (device.phase === "disconnecting") return [server];
  if (device.disconnected) {
    return [
      device.canConnect
        ? { label: labels.connect, onClick: () => device.connect() }
        : { label: labels.retryDisconnect, onClick: () => device.disconnect() },
      server,
    ];
  }
  const hasFrame = Boolean(device.image);
  const frameActions: MenuItem[] = [];
  if (options.onToggleFullScreen) {
    frameActions.push({
      label: options.isFullScreen ? labels.exitFullScreen : labels.enterFullScreen,
      onClick: options.onToggleFullScreen,
    });
  }
  if (hasFrame && options.onSaveFrame) {
    frameActions.push({ label: labels.saveFrame, onClick: options.onSaveFrame });
  }
  if (hasFrame && options.onCopyFrame) {
    frameActions.push({ label: labels.copyFrame, onClick: options.onCopyFrame });
  }
  if (hasFrame && options.onShareFrame) {
    frameActions.push({ label: labels.shareFrame, onClick: options.onShareFrame });
  }
  return [
    // The host uses this label to replace and localize its built-in refresh action.
    { label: "Refresh", onClick: () => device.refresh() },
    ...(frameActions.length ? [{ separator: true as const }, ...frameActions] : []),
    ...(device.mode === "device"
      ? [{ label: labels.pair, onClick: () => device.pairAgain() }]
      : []),
    server,
    { label: labels.disconnect, onClick: () => device.disconnect() },
    ...(device.canSendDiagnostic
      ? [{ label: labels.diagnose, onClick: () => device.sendLog() }]
      : []),
  ];
}

const appearance = (
  globalThis as {
    matchMedia?: (query: string) => {
      matches: boolean;
      addEventListener?: (event: "change", callback: () => void) => void;
    };
  }
).matchMedia?.("(prefers-color-scheme: dark)");
appearance?.addEventListener?.("change", () => $metrix.invalidate());

function waitingPanel(title: string, hint: string) {
  const dark = appearance?.matches;
  const ink = dark ? "#f7f5f0" : "#24231f";
  const accent = dark ? "#ff965b" : "#ac420e";
  return {
    type: "Column",
    props: { fill: true, center: true, background: dark ? "#191917" : "#f7f5f0", padding: 24 },
    children: [
      {
        type: "Column",
        props: { tw: "w-full max-w-[448px] gap-4" },
        children: [
          {
            type: "Row",
            props: { tw: "items-center gap-2" },
            children: [
              { type: "Box", props: { width: 9, height: 9, background: accent } },
              {
                type: "Text",
                props: {
                  text: "TRMNL",
                  letterSpacing: 2,
                  fontSize: 15,
                  fontWeight: 600,
                  textColor: ink,
                },
              },
            ],
          },
          { type: "Box", props: { height: 1, fillWidth: true, background: ink } },
          {
            type: "Text",
            props: { text: title, tw: "text-[26px] font-medium", textColor: ink, wrap: true },
          },
          {
            type: "Text",
            props: {
              text: hint,
              textColor: dark ? "#c2bfb6" : "#5a584e",
              fontSize: 14,
              wrap: true,
            },
          },
        ],
      },
    ],
  };
}

export function renderDevice(device: Device, options: RenderDeviceOptions = {}) {
  const { trayIcon, platform, language, openMode, isFullScreen } = options;
  const icon = typeof trayIcon === "string" ? trayIcon.trim() : "";
  const title = icon && !iconifyName.test(icon) ? icon : "";
  const image = device.image;
  const { width, height } = screen;
  const messages = messagesFor(language);
  const message = statusMessage(device.status, messages);
  const pairing = device.phase === "pairing" || device.lastFailure === "registration";
  const details = [
    message,
    ...(pairing ? [messages.deviceId(device.id)] : []),
    ...(pairing && device.friendlyId ? [messages.pairingCode(device.friendlyId)] : []),
  ].filter(Boolean);
  const menu = actions(device, messages.actions, options);
  if (details.length) {
    menu.push({ separator: true }, ...details.map((label) => ({ label, disabled: true as const })));
  }

  // Widget images in 0.4.7 accept explicit dimensions only. Windows swaps the two compact families.
  const widget = (w: number) => {
    if (!image) return { type: "Spacer" };
    const size = { width: w, height: Math.round((w * height) / width) };
    return {
      type: "Box",
      props: { background: "#ffffff", padding: 0, ...size },
      children: [{ type: "Image", props: { src: image.src, ...size } }],
    };
  };
  const windows = platform === "windows";

  const deskMode = isFullScreen ?? openMode === "fullscreen";
  const fitWindow = deskMode || openMode === "window";
  const panelChildren = image
    ? [
        fitWindow
          ? {
              type: "Image",
              props: {
                src: image.src,
                fit: "contain",
                fill: true,
              },
            }
          : {
              type: "Image",
              props: {
                src: image.src,
                width,
                height,
                fit: "contain",
                absolute: true,
                left: "50%",
                top: "50%",
                marginLeft: -width / 2,
                marginTop: -height / 2,
              },
            },
      ]
    : [
        waitingPanel(
          device.phase === "error" ? messages.errors.image : message || messages.status.empty,
          messages.frameHint,
        ),
      ];

  function notchButton(name: string, label: string, onClick: () => unknown, disabled = false) {
    return {
      type: "ButtonBase",
      props: {
        label,
        tooltip: label,
        ...(!disabled && { onClick }),
        disabled,
        width: 32,
        height: 32,
        radius: 8,
        center: true,
        tw: disabled
          ? "bg-[#ffffff1a]"
          : "cursor-pointer bg-[#ffffff1a] hover:bg-[#ffffff30] active:bg-[#ffffff40] focus-visible:bg-[#ffffff40]",
      },
      children: [{ type: "Icon", props: { name, width: 16, height: 16, textColor: "#ffffff" } }],
    };
  }
  const notchExpanded = {
    type: "Themed",
    props: {
      theme: "vantablack",
      background: "transparent",
      tw: "flex-row items-center gap-3 px-4 py-3",
    },
    children: [
      image
        ? {
            type: "Image",
            props: {
              src: image.src,
              width: 80,
              height: 48,
              radius: 6,
              fit: "contain",
            },
          }
        : {
            type: "Icon",
            props: { name: dashboardIcon, width: 20, height: 20, textColor: "#ffffff" },
          },
      {
        type: "Column",
        props: { tw: "flex-1 min-w-0 gap-0.5" },
        children: [
          {
            type: "Text",
            props: { text: "TRMNL", tw: "text-[13px] font-semibold text-[#ffffff] truncate" },
          },
          {
            type: "Text",
            props: {
              text:
                message ||
                (device.mode === "mirror" ? messages.status.mirror : messages.status.connected),
              tw: "text-[11px] text-[#ffffff99] truncate",
            },
          },
        ],
      },
      notchButton(
        "ri:refresh-line",
        messages.actions.refresh,
        () => device.refresh(),
        device.disconnected,
      ),
      ...(options.onOpenPanel
        ? [notchButton("ri:window-line", messages.actions.open, options.onOpenPanel)]
        : []),
    ],
  };

  return {
    tray: {
      ...(title
        ? { title, icon: platform === "darwin" ? null : dashboardIcon }
        : { icon: icon || dashboardIcon }),
      iconTemplate: true,
      ...(!image && message ? { tooltip: message } : {}),
      menu,
    },
    panel: {
      type: "Column",
      props: {
        preferredWidth: width,
        preferredHeight: height,
        fill: true,
        safeArea: !fitWindow,
        clip: true,
        ...(fitWindow && image ? { background: "#ffffff", padding: 0 } : {}),
      },
      children: panelChildren,
    },
    notch: {
      ...(message
        ? {
            compact: {
              leading: {
                type: "Icon",
                props: { name: dashboardIcon, width: 13, height: 13, textColor: "#ffffff" },
              },
              trailing: {
                type: "Text",
                props: { text: message, tw: "text-[11px] text-[#ffffffcc] truncate" },
              },
            },
          }
        : {}),
      expanded: notchExpanded,
    },
    widget: {
      small: widget(windows ? 250 : 150),
      medium: widget(windows ? 150 : 250),
      large: widget(300),
    },
  };
}
