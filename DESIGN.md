# TRMNL.Bar Design

Default to a frameless solid window. Fit the entire frame in resized windows, full screen and notch previews. Keep the native 800 × 480 aspect ratio in all three widget families using explicit image dimensions. Windows places the wide card in the small family.

Metrix.Bar displays a TRMNL server's rendered screen in a native panel and desktop widget. Before the first image, use [Swiss Editorial](https://artifact.cafe/a/swiss-editorial-tasteboard-ad41yi) typography, a single hairline and a burnt-orange TRMNL marker on a warm, theme-aware surface. Display a short status and point to the tray menu. Keep device IDs, pairing codes, detailed errors and recovery actions in that menu. Never place chrome over the server image or recolor its pixels. Until a frame arrives, each widget shows a translucent screen placeholder and a short localized status. Keep server addresses, credentials, pairing details and diagnostics out of widget placeholders. The first frame replaces the entire placeholder. Use the host dashboard settings for the server URL, credentials, and mode. English is the fallback, and Simplified Chinese follows the host language.

Device mode enrolls a virtual TRMNL device and follows its server playlist. Mirror mode fetches the current screen of an existing device without advancing the playlist. The TRMNL server renders the screen. The Worker handles protocol, credentials, refresh, and native image loading.

Keep the last successful frame during a failed refresh. Retry an unfinished frame download before asking the server for the next screen. Persist disconnect intent and clear credentials and frame state so restart cannot silently reconnect. Keep credentials in host secrets and bind checkpoints to the device and server.
