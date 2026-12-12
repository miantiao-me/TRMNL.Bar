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

  // Full-bleed e-ink System Widget: solid paper background with padding: 0 promotes edge-to-edge.
  const widget = image
    ? {
        type: "Box",
        props: { background: "#ffffff", padding: 0, fill: true },
        children: [{ type: "Image", props: { src: image.src, fit: "contain", fill: true } }],
      }
    : { type: "Spacer" };

  const deskMode = isFullScreen ?? openMode === "fullscreen";
  const panelChildren = image
    ? [
        deskMode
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
    : [];

  const notchExpanded = {
    type: "Row",
    props: { tw: "items-center gap-3 px-4 py-3" },
    children: [
      image
        ? {
            type: "Image",
            props: {
              src: image.src,
              width: 80,
              height: 48,
              radius: 6,
              fit: "cover",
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
              text: message || (device.mode === "mirror" ? "Mirror" : "Connected"),
              tw: "text-[11px] text-[#ffffff99] truncate",
            },
          },
        ],
      },
      {
        type: "Button",
        props: {
          text: messages.actions.refresh,
          disabled: device.disconnected,
          onClick: () => device.refresh(),
        },
      },
      ...(options.onOpenPanel
        ? [{ type: "Button", props: { text: messages.actions.open, onClick: options.onOpenPanel } }]
        : []),
    ],
  };

  return {
    tray: {
      ...(title
        ? { title, icon: platform === "darwin" ? null : dashboardIcon }
        : { icon: icon || dashboardIcon }),
      iconTemplate: true,
      menu,
    },
    panel: {
      type: "Column",
      props: {
        preferredWidth: width,
        preferredHeight: height,
        fill: true,
        safeArea: !deskMode,
        clip: true,
        ...(deskMode ? { background: "#ffffff", padding: 0 } : {}),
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
    widget: { small: widget, medium: widget, large: widget },
  };
}
