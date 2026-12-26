import type { ManagedImage } from "../storage/state.ts";
export type { ManagedImage } from "../storage/state.ts";

export interface Env {
  reason: string;
  inputs: Record<string, unknown>;
  viewport?: { width: number; height: number; titleBar?: { height: number } };
  openMode?: "flyout" | "dialog" | "window" | "fullscreen";
}

export interface Host {
  readonly platform?: string;
  caniuse(name: string): Promise<boolean>;
  image: { load(source: string | ArrayBuffer | ArrayBufferView): Promise<ManagedImage> };
  secret(name: string): string;
  setSecret(name: string, value: string): Promise<void>;
  deleteSecret(name: string): Promise<void>;
  schedule(delayMs: number | null): void;
  openURL(url: string): void;
  invalidate(): void;
  settings?: {
    open(options: { section: "inputs" }): Promise<void>;
  };
  showSaveDialog?: (options?: {
    title?: string;
    defaultPath?: string;
    filters?: { name: string; extensions: string[] }[];
  }) => Promise<string | null>;
  writeFile?: (
    path: string,
    data: Uint8Array | ArrayBuffer | string,
  ) => Promise<{ version?: string } | void>;
  panel?: {
    open?: () => Promise<unknown>;
    screenshot?: (options: { width: number; height: number }) => Promise<Blob>;
    setFullScreen?: (value: boolean) => Promise<unknown>;
    isFullScreen?: () => Promise<boolean>;
  };
}

export interface Runtime {
  host: Host;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  request: typeof fetch;
  now: () => number;
  makeId: () => string;
}

declare global {
  const $metrix: Host & {
    toast(message: string): void;
    system(command: "app.locale"): Promise<string>;
    system(
      command: "power.keepAwake",
      args?: { reason?: string; display?: boolean },
    ): Promise<string | { token?: string }>;
    system(command: "power.release", args: { token: string }): Promise<void>;
    system(command: string, args?: Record<string, unknown>): Promise<unknown>;
  };
}
