English | [简体中文](README.zh-CN.md)

# TRMNL for Metrix.Bar

View [TRMNL](https://trmnl.com/) screens right on your desktop in [Metrix.Bar](https://metrix.bar/). Connect as a virtual device to an official or self-hosted TRMNL server, or mirror the current screen of a device you already own.

|                                                                                                                     Panel                                                                                                                     |                                                                                                                     Widget (Large)                                                                                                                     |                      Notch                      |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-light.webp" /><img alt="TRMNL panel" src="docs/overview-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-light.webp" /><img alt="TRMNL large desktop widget" src="docs/widget-light.webp" /></picture> | <img alt="TRMNL notch" src="docs/notch.webp" /> |

## What You Can Do

- **Run a virtual TRMNL screen on your desktop**: Connect to `trmnl.com` or any self-hosted TRMNL server and follow your server’s playlists automatically — manage Recipes and schedules directly on your server.
- **Mirror an existing hardware device**: Display the current screen of a TRMNL device you already use without interrupting its own playlist.
- **Keep screens visible in the panel, desktop widgets, or notch**: Open the panel from the menu bar anytime or pin a desktop widget; on macOS and Windows, Metrix.Bar Plus also shows a live status indicator, frame thumbnail, and quick refresh/open controls in the notch (hidden on Linux). The last successful screen stays visible if a refresh temporarily fails.
- **Customize your menu bar entry**: Pick an Iconify icon name (such as `mdi:monitor`), an emoji, or short text, and right-click the menu bar icon to check status, refresh, open settings, or disconnect.

## Install & Connect

1. Requires **Metrix.Bar 0.6.0+**. Download [TRMNL.bar](dist/TRMNL.bar?raw=1), choose **Import .bar…** in [Metrix.Bar](https://metrix.bar/), and select the file.
2. Open the dashboard settings and configure **Server URL** (defaults to `https://trmnl.com`; for self-hosted servers, use the base URL including any path prefix such as `https://example.com/trmnl/`).
3. Choose a mode:
   - **Device**: Follows your server’s playlist. Leave **Device ID** blank to generate a stable virtual ID (or enter an already-registered ID), and leave **Device token** blank for automatic pairing. If your server requires registration, right-click the TRMNL menu bar item to view the device ID and pairing code. On `trmnl.com`, follow your account’s BYOD registration steps.
   - **Mirror**: Shows an existing device’s current screen without advancing its playlist. Paste that device’s **Device API Key** into **Device token**, and optionally adjust **Mirror refresh interval (seconds)** (default `300`, range `10`–`86,400`).
4. If your server hosts screen images on a separate CDN, enter its address in **Image server URL** and approve that origin in Metrix.Bar.

Dashboard settings and menu bar actions use English by default and support Simplified Chinese (restart Metrix.Bar after changing its display language to refresh the menu).

## Daily Controls

The frameless window scales the full screen as you resize it. Until your first screen arrives, the window shows a status message. Open the TRMNL menu to see your device ID and pairing code.

Right-click the TRMNL menu bar icon to inspect connection status, open settings, or manage your session:

- **Refresh**: Retries any incomplete download first and keeps the last screen visible if an error occurs.
- **Fullscreen** lets you use the display as a desk screen (press **Esc** to exit). Turn on **Keep display awake in fullscreen** to prevent sleep while it is visible.
- **Save, copy or share** the current screen as an 800 × 480 PNG, including a cached screen restored after a restart. Available actions depend on your system.
- **Token renewal**: If a token expires, enter a new **Device API Key** in settings to resume automatic refreshes.
- **Pair again / Disconnect**: Both actions open a confirmation dialog before clearing the screen or removing the saved token or Device API Key. Disconnecting keeps the dashboard paused until you explicitly choose **Connect** again.

## Privacy & Permissions

- **Credentials stay local**: Your device token is stored securely in your OS Keychain and removed immediately when you disconnect.
- **Network access**: Connects only to the **Server URL** and optional **Image server URL** you configure.

## License

[Apache-2.0](LICENSE)
