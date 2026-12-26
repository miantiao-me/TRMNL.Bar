import { dashboardIcon, screen } from "../config.ts";
import type { ConfirmAction, Device } from "../device/controller.ts";
import type { Env } from "../runtime/host.ts";
import { messagesFor, statusMessage, type Messages } from "./messages.ts";

type MenuEntry = { id: string; icon: string; label: string };
type MenuItem =
  | (MenuEntry & { danger?: boolean; onClick: () => void | Promise<void> })
  | (MenuEntry & { disabled: true })
  | { separator: true };

interface MediaQueryLike {
  matches: boolean;
  addEventListener?: (event: "change", callback: () => void) => void;
  removeEventListener?: (event: "change", callback: () => void) => void;
}

const iconifyName = /^(?:iconify:)?[a-z0-9-]+:[a-z0-9-]+$/;

let appearance: MediaQueryLike | undefined;
const onAppearanceChange = () => {
  if (typeof $metrix !== "undefined") $metrix.invalidate();
};

function prefersDark(): boolean {
  const media = (globalThis as { matchMedia?: (query: string) => MediaQueryLike }).matchMedia;
  if (!media) {
    disposeAppearance();
    return false;
  }
  const query = media("(prefers-color-scheme: dark)");
  if (query !== appearance) {
    appearance?.removeEventListener?.("change", onAppearanceChange);
    appearance = query;
    appearance.addEventListener?.("change", onAppearanceChange);
  }
  return Boolean(appearance.matches);
}

export function disposeAppearance(): void {
  appearance?.removeEventListener?.("change", onAppearanceChange);
  appearance = undefined;
}

export interface RenderDeviceOptions {
  trayIcon?: unknown;
  platform?: string;
  language?: string;
  openMode?: Env["openMode"];
  viewport?: Env["viewport"];
  isFullScreen?: boolean;
  onOpenPanel?: () => void;
  onOpenSettings?: () => void;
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
  const server = {
    id: "server",
    icon: "ri:external-link-line",
    label: labels.server,
    onClick: () => device.openServer(),
  };
  if (device.phase === "disconnecting") return [server];
  if (device.disconnected) {
    return [
      device.canConnect
        ? { id: "connect", icon: "ri:link", label: labels.connect, onClick: () => device.connect() }
        : {
            id: "retryDisconnect",
            icon: "ri:link-unlink-m",
            label: labels.retryDisconnect,
            onClick: () => device.disconnect(),
          },
      server,
    ];
  }
  const requestConfirm = (action: ConfirmAction) => {
    device.requestConfirm(action);
    options.onOpenPanel?.();
  };
  const hasFrame = Boolean(device.image);
  const frameActions: MenuItem[] = [];
  if (options.onToggleFullScreen) {
    frameActions.push({
      id: "fullscreen",
      icon: options.isFullScreen ? "ri:fullscreen-exit-line" : "ri:fullscreen-line",
      label: options.isFullScreen ? labels.exitFullScreen : labels.enterFullScreen,
      onClick: options.onToggleFullScreen,
    });
  }
  if (hasFrame && options.onSaveFrame) {
    frameActions.push({
      id: "saveFrame",
      icon: "ri:save-line",
      label: labels.saveFrame,
      onClick: options.onSaveFrame,
    });
  }
  if (hasFrame && options.onCopyFrame) {
    frameActions.push({
      id: "copyFrame",
      icon: "ri:file-copy-line",
      label: labels.copyFrame,
      onClick: options.onCopyFrame,
    });
  }
  if (hasFrame && options.onShareFrame) {
    frameActions.push({
      id: "shareFrame",
      icon: "ri:share-line",
      label: labels.shareFrame,
      onClick: options.onShareFrame,
    });
  }
  return [
    {
      id: "refresh",
      icon: "ri:refresh-line",
      label: labels.refresh,
      onClick: () => device.refresh(),
    },
    ...(frameActions.length ? [{ separator: true as const }, ...frameActions] : []),
    ...(device.mode === "device"
      ? [
          {
            id: "pair",
            icon: "ri:device-line",
            danger: true,
            label: labels.pair + "…",
            onClick: () => requestConfirm("pair"),
          },
        ]
      : []),
    server,
    {
      id: "disconnect",
      icon: "ri:link-unlink-m",
      danger: true,
      label: labels.disconnect + "…",
      onClick: () => requestConfirm("disconnect"),
    },
    ...(device.canSendDiagnostic
      ? [
          {
            id: "diagnose",
            icon: "ri:bug-line",
            label: labels.diagnose,
            onClick: () => device.sendLog(),
          },
        ]
      : []),
  ];
}

function waitingPanel(
  title: string,
  hint: string,
  settingsLabel: string,
  onOpenSettings?: () => void,
) {
  const dark = prefersDark();
  const ink = dark ? "#f7f5f0" : "#24231f";
  const accent = dark ? "#ff965b" : "#ac420e";
  const border = dark ? "#ffffff2e" : "#24231f33";
  return {
    type: "Column",
    props: {
      fill: true,
      center: true,
      dragWindow: true,
      background: dark ? "#191917" : "#f7f5f0",
      padding: 24,
    },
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
          ...(onOpenSettings
            ? [
                {
                  type: "Row",
                  props: { tw: "pt-2" },
                  children: [
                    {
                      type: "ButtonBase",
                      props: {
                        label: settingsLabel,
                        height: 36,
                        paddingX: 14,
                        radius: 6,
                        gap: 8,
                        background: dark ? "#272622" : "#ece8df",
                        borderWidth: 1,
                        borderColor: border,
                        focusRingColor: accent,
                        hover: { background: dark ? "#33312c" : "#e1dcd0" },
                        pressed: { background: dark ? "#3d3b35" : "#d6d0c1" },
                        tw: "flex-row items-center cursor-pointer",
                        onClick: onOpenSettings,
                      },
                      children: [
                        {
                          type: "Icon",
                          props: {
                            name: "ri:settings-3-line",
                            width: 16,
                            height: 16,
                            textColor: accent,
                          },
                        },
                        {
                          type: "Text",
                          props: {
                            text: settingsLabel,
                            fontSize: 13,
                            fontWeight: 600,
                            textColor: ink,
                          },
                        },
                      ],
                    },
                  ],
                },
              ]
            : []),
        ],
      },
    ],
  };
}

function confirmOverlay(
  action: ConfirmAction,
  mode: Device["mode"],
  messages: Messages,
  onCancel: () => void,
  onConfirm: () => void,
) {
  const dark = prefersDark();
  const surface = dark ? "#191917" : "#f7f5f0";
  const ink = dark ? "#f7f5f0" : "#24231f";
  const muted = dark ? "#c2bfb6" : "#5a584e";
  const border = dark ? "#ffffff2e" : "#24231f33";
  const danger = dark ? "#d92d20" : "#b42318";
  const dangerHover = dark ? "#e04034" : "#991b1b";
  const dangerPressed = dark ? "#b42318" : "#7f1d1d";
  const title =
    action === "disconnect" ? messages.confirm.disconnectTitle : messages.confirm.pairTitle;
  const body =
    action === "disconnect"
      ? mode === "mirror"
        ? messages.confirm.disconnectMirror
        : messages.confirm.disconnectDevice
      : messages.confirm.pairBody;
  const confirmLabel =
    action === "disconnect" ? messages.confirm.disconnectAction : messages.confirm.pairAction;

  return {
    type: "Column",
    props: {
      key: `confirm-${action}`,
      absolute: true,
      fill: true,
      center: true,
      padding: 24,
      background: dark ? "#000000b3" : "#24231f66",
      onClick: onCancel,
    },
    children: [
      {
        type: "Column",
        props: {
          tw: "w-full max-w-[420px] gap-4",
          padding: 24,
          radius: 10,
          background: surface,
          borderWidth: 1,
          borderColor: border,
        },
        children: [
          {
            type: "Row",
            props: { tw: "items-center gap-2" },
            children: [
              { type: "Box", props: { width: 9, height: 9, background: danger } },
              {
                type: "Text",
                props: {
                  text: "TRMNL",
                  letterSpacing: 2,
                  fontSize: 13,
                  fontWeight: 600,
                  textColor: ink,
                },
              },
            ],
          },
          { type: "Box", props: { height: 1, fillWidth: true, background: border } },
          {
            type: "Text",
            props: { text: title, fontSize: 19, fontWeight: 600, textColor: ink, wrap: true },
          },
          {
            type: "Text",
            props: { text: body, fontSize: 13, textColor: muted, wrap: true },
          },
          {
            type: "Row",
            props: { tw: "justify-end gap-2.5 pt-2" },
            children: [
              {
                type: "ButtonBase",
                props: {
                  key: "confirm-cancel",
                  label: messages.actions.cancel,
                  autoFocus: true,
                  height: 36,
                  paddingX: 16,
                  radius: 6,
                  background: dark ? "#272622" : "#ece8df",
                  borderWidth: 1,
                  borderColor: border,
                  focusRingColor: ink,
                  hover: { background: dark ? "#33312c" : "#e1dcd0" },
                  pressed: { background: dark ? "#3d3b35" : "#d6d0c1" },
                  tw: "items-center justify-center cursor-pointer",
                  onClick: onCancel,
                },
                children: [
                  {
                    type: "Text",
                    props: {
                      text: messages.actions.cancel,
                      fontSize: 13,
                      fontWeight: 600,
                      textColor: ink,
                    },
                  },
                ],
              },
              {
                type: "ButtonBase",
                props: {
                  key: "confirm-submit",
                  label: confirmLabel,
                  height: 36,
                  paddingX: 16,
                  radius: 6,
                  background: danger,
                  focusRingColor: danger,
                  focusRingOffset: 2,
                  hover: { background: dangerHover },
                  pressed: { background: dangerPressed },
                  tw: "items-center justify-center cursor-pointer",
                  onClick: onConfirm,
                },
                children: [
                  {
                    type: "Text",
                    props: {
                      text: confirmLabel,
                      fontSize: 13,
                      fontWeight: 600,
                      textColor: "#ffffff",
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

export function renderDevice(device: Device, options: RenderDeviceOptions = {}) {
  const { trayIcon, language, openMode, isFullScreen } = options;
  const platform =
    options.platform ?? (typeof $metrix !== "undefined" ? $metrix.platform : undefined);
  const icon = typeof trayIcon === "string" ? trayIcon.trim() : "";
  const title = icon && !iconifyName.test(icon) ? icon : "";
  const image = device.image;
  const { width, height } = screen;
  const messages = messagesFor(language);
  const message = statusMessage(device.status, messages);
  const pairing = device.phase === "pairing" || device.lastFailure === "registration";
  const menu = actions(device, messages.actions, options);
  const details: MenuEntry[] = [];
  if (message) details.push({ id: "status", icon: "ri:information-line", label: message });
  if (pairing) {
    details.push({ id: "deviceId", icon: "ri:cpu-line", label: messages.deviceId(device.id) });
    if (device.friendlyId) {
      details.push({
        id: "pairingCode",
        icon: "ri:key-line",
        label: messages.pairingCode(device.friendlyId),
      });
    }
  }
  if (details.length) {
    menu.push(
      { separator: true },
      ...details.map((item) => ({ ...item, disabled: true as const })),
    );
  }

  // Widget images in 0.4.7 accept explicit dimensions only. Windows swaps the two compact families.
  const widget = (w: number) => {
    if (!image) {
      // Tray status can include a server origin or diagnostic details.
      const phase = device.phase;
      const text =
        phase === "pairing" || phase === "unconfigured"
          ? messages.widgetSetup
          : phase === "error"
            ? messages.errors.image
            : phase === "ready"
              ? messages.status.empty
              : messages.status[phase];
      return {
        type: "Column",
        props: { gap: 8, alignItems: "center" },
        children: [
          { type: "Spacer" },
          { type: "Text", props: { text: "TRMNL", fontSize: 13, fontWeight: 600 } },
          { type: "Text", props: { text, fontSize: 13, maxLines: 2 } },
          { type: "Spacer" },
        ],
      };
    }
    const size = { width: w, height: Math.round((w * height) / width) };
    return {
      type: "Box",
      props: { background: "#ffffff", padding: 0, ...size },
      children: [{ type: "Image", props: { src: image.src, ...size } }],
    };
  };
  const windows = platform === "windows";

  const onOpenSettings =
    options.onOpenSettings ??
    (typeof $metrix !== "undefined" && typeof $metrix.settings?.open === "function"
      ? () => {
          void $metrix.settings?.open({ section: "inputs" }).catch(() => {});
        }
      : undefined);

  const deskMode = isFullScreen ?? openMode === "fullscreen";
  const { viewport } = options;
  const usableHeight = viewport && viewport.height - (viewport.titleBar?.height ?? 0);
  function fitContent(node: ReturnType<typeof waitingPanel> | ReturnType<typeof confirmOverlay>) {
    if (!usableHeight || usableHeight >= 400) return node;
    return {
      type: "Scroll",
      props:
        "absolute" in node.props
          ? { absolute: true, fill: true }
          : { grow: 1, minHeight: 0, fillWidth: true },
      children: [
        {
          ...node,
          props: {
            ...node.props,
            absolute: false,
            fill: false,
            fillWidth: true,
            minHeight: usableHeight,
          },
        },
      ],
    };
  }
  const basePanelChildren = image
    ? [{ type: "Image", props: { src: image.src, fit: "contain", fill: true } }]
    : [
        fitContent(
          waitingPanel(
            device.phase === "error" ? messages.errors.image : message || messages.status.empty,
            messages.frameHint,
            messages.actions.settings,
            onOpenSettings,
          ),
        ),
      ];

  const pendingAction = device.pendingAction;
  const panelChildren = pendingAction
    ? [
        ...basePanelChildren,
        fitContent(
          confirmOverlay(
            pendingAction,
            device.mode,
            messages,
            () => device.cancelConfirm(),
            () => device.confirmPending(),
          ),
        ),
      ]
    : basePanelChildren;

  const panelShortcuts: Record<string, () => unknown> = {};
  if (pendingAction) {
    panelShortcuts.Escape = () => device.cancelConfirm();
  } else if (deskMode && options.onToggleFullScreen) {
    panelShortcuts.Escape = options.onToggleFullScreen;
  }
  const hasShortcuts = Object.keys(panelShortcuts).length > 0;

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
        focusRingColor: "#ffffff",
        ...(disabled ? { opacity: 0.4 } : {}),
        tw: disabled
          ? "bg-[#ffffff1a]"
          : "cursor-pointer bg-[#ffffff1a] hover:bg-[#ffffff30] active:bg-[#ffffff40] focus-visible:bg-[#ffffff40]",
      },
      children: [{ type: "Icon", props: { name, width: 16, height: 16, textColor: "#ffffff" } }],
    };
  }
  const statusAccent =
    device.phase === "error" || device.phase === "unconfigured"
      ? "#ff965b"
      : device.disconnected
        ? "#a3a3a3"
        : device.phase === "ready"
          ? "#34d399"
          : "#f7f5f0";
  const trailingIcon =
    device.phase === "error" || device.phase === "unconfigured"
      ? "ri:error-warning-line"
      : device.disconnected
        ? "ri:cloud-off-line"
        : device.phase === "pairing"
          ? "ri:key-2-line"
          : device.phase === "ready"
            ? device.mode === "mirror"
              ? "ri:eye-line"
              : "ri:checkbox-circle-line"
            : "ri:time-line";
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

  const notch = {
    minimal: {
      type: "Icon",
      props: {
        name: dashboardIcon,
        width: 15,
        height: 15,
        textColor:
          device.phase === "error" || device.phase === "unconfigured" ? "#ff965b" : "#ffffff",
      },
    },
    compact: {
      leading: {
        type: "Icon",
        props: { name: dashboardIcon, width: 14, height: 14, textColor: "#ffffff" },
      },
      trailing: {
        type: "Icon",
        props: { name: trailingIcon, width: 14, height: 14, textColor: statusAccent },
      },
    },
    expanded: notchExpanded,
  };

  return {
    tray: {
      hideDefaultRefresh: true,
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
        preferredWidth: 900,
        preferredHeight: 540,
        fill: true,
        safeArea: true,
        clip: true,
        ...(!deskMode ? { dragWindow: true } : {}),
        ...(hasShortcuts ? { focusable: true, shortcuts: panelShortcuts } : {}),
        background: image ? "#ffffff" : prefersDark() ? "#191917" : "#f7f5f0",
        padding: 0,
      },
      children: panelChildren,
    },
    ...(platform === "linux" ? {} : { notch }),
    widget: {
      small: widget(windows ? 250 : 150),
      medium: widget(windows ? 150 : 250),
      large: widget(300),
    },
  };
}
