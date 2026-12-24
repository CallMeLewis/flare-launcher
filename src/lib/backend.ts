import { t } from "@lingui/core/macro";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { ensureSteam } from "./play";
import { backendText } from "./backend-messages";
import { readableServerName } from "./format";
import type {
  AppMenu,
  BackendText,
  ServerModCheck,
  Install,
  LaunchRequest,
  Mod,
  ModCheck,
  ModProgress,
  Ping,
  Problem,
  Report,
  ServerList,
  ServerRow,
  SubscribedMod,
} from "./types";

/**
 * True when the UI is opened in a plain browser during development. The server
 * list then comes straight from the public API so the interface can be worked
 * on without the desktop shell. Ping, mod checks and launching need the app.
 */
export const isPreview = import.meta.env.DEV && !isTauri();

/** Whether the window has the system title bar, as it does on Linux. Set by the backend before the page loads. */
export const hasSystemTitleBar = (window as { __systemTitleBar?: boolean }).__systemTitleBar === true;

const preview = () => import("./preview-backend");

function withReadableName(row: ServerRow): ServerRow {
  const name = readableServerName(row);
  return name === row.name ? row : { ...row, name };
}

async function prepareSteam(cancelled: () => boolean) {
  const result = await ensureSteam(
    {
      running: () => invoke<boolean>("steam_running"),
      offer: () =>
        confirm(t`Open Steam and sign in to continue. Flare will retry automatically.`, {
          title: "Flare Launcher",
          okLabel: t`Open Steam`,
          cancelLabel: t`Cancel`,
        }),
      open: () => invoke<void>("open_steam"),
    },
    cancelled,
  );
  if (result === "timeout")
    throw new Error(t`Steam couldn't be reached. Make sure Steam is running and you're signed in, then try again.`);
  return result === "ready" && !cancelled();
}

export const backend = {
  population: (id: string) => invoke<[number, number][]>("population", { id }),
  importDzsa: () => invoke<string[] | null>("import_dzsa"),
  serverNotification: (title: string, name: string) => invoke<void>("server_notification", { title, name }),
  fetchServers: async (): Promise<ServerList> => {
    const list = await (isPreview ? preview().then((p) => p.fetchServers()) : invoke<ServerList>("fetch_servers"));
    return { ...list, servers: list.servers.map(withReadableName) };
  },

  serverMods: (id: string): Promise<Mod[]> =>
    isPreview ? preview().then((p) => p.serverMods(id)) : invoke("server_mods", { id }),

  pingServers: (ids: string[]): Promise<Ping[]> =>
    isPreview ? preview().then((p) => p.pingServers(ids)) : invoke("ping_servers", { ids }),

  /** Searches the local network for servers. Their rows have no mod positions. */
  searchLan: async (): Promise<ServerRow[]> =>
    isPreview ? [] : (await invoke<ServerRow[]>("search_lan")).map(withReadableName),

  /** Asks saved servers missing from the server list for their details. Resolves to those that answered. */
  queryServers: async (ids: string[]): Promise<ServerRow[]> =>
    isPreview ? [] : (await invoke<ServerRow[]>("query_servers", { ids })).map(withReadableName),

  /** Finds a server from an address the player typed, such as `192.168.1.20:2302`. */
  findServer: (address: string): Promise<ServerRow> =>
    isPreview
      ? Promise.reject("Joining by address only works in the desktop app.")
      : invoke<ServerRow>("find_server", { address }).then(withReadableName),

  detectInstall: (dayzDir: string): Promise<Install | null> =>
    isPreview ? preview().then((p) => p.PREVIEW_INSTALL) : invoke("detect_install", { dayzDir: dayzDir || null }),

  /** On Linux, the system's memory map limit when it's too low for DayZ, or `null` when it's fine. */
  lowMapCount: (): Promise<number | null> => (isPreview ? Promise.resolve(null) : invoke("low_map_count")),

  installedMods: (dayzDir: string, ids: number[], fresh = true): Promise<ModCheck> =>
    isPreview
      ? preview().then((p) => p.installedMods(ids))
      : invoke("installed_mods", { dayzDir: dayzDir || null, ids, fresh }),

  /**
   * Asks the server which mods it runs now, and which of those installed here it runs a different version of. Finds
   * nothing when it doesn't answer.
   */
  checkServerMods: (dayzDir: string, serverId: string): Promise<ServerModCheck> =>
    isPreview
      ? Promise.resolve({ mods: null, differing: [], unreadable: [] })
      : invoke("check_server_mods", { dayzDir: dayzDir || null, serverId }),

  /** Changes on sign-in or sign-out without passing the account number to the webview. */
  subscriptionSession: (): Promise<number | null> => (isPreview ? Promise.resolve(1) : invoke("subscription_session")),
  subscribedMods: (
    dayzDir: string,
    session: number,
    online: boolean,
    fresh: boolean,
  ): Promise<SubscribedMod[] | null> =>
    isPreview
      ? preview().then((p) => p.subscribedMods())
      : invoke("subscribed_mods", { session, online, fresh, dayzDir: dayzDir || null }),

  /** Unsubscribes from the mods in Steam, which then removes them from this computer. */
  unsubscribeMods: async (
    ids: number[],
    onProgress: (completed: number, removed: number[]) => void,
  ): Promise<boolean> => {
    if (isPreview) {
      await preview().then((p) => p.unsubscribeMods(ids));
      onProgress(ids.length, ids);
      return true;
    }
    if (!(await prepareSteam(() => false))) return false;
    const channel = new Channel<{ completed: number; removed: number[] }>();
    channel.onmessage = ({ completed, removed }) => onProgress(completed, removed);
    await invoke("unsubscribe_mods", { ids, onProgress: channel });
    return true;
  },

  launch: (request: LaunchRequest): Promise<void> =>
    isPreview ? Promise.reject("Launching only works in the desktop app.") : invoke("launch", { request }),

  /** Whether server passwords can be remembered: it needs a password store on this computer. */
  passwordStoreAvailable: (): Promise<boolean> =>
    isPreview ? Promise.resolve(true) : invoke("password_store_available"),

  /** The password remembered for a server, or `null` if there isn't one. */
  savedPassword: (serverId: string): Promise<string | null> =>
    isPreview ? preview().then((p) => p.savedPassword(serverId)) : invoke("saved_password", { serverId }),

  /** Remembers a server's password in the computer's password store, replacing any saved before. */
  savePassword: (serverId: string, password: string): Promise<void> =>
    isPreview
      ? preview().then((p) => p.savePassword(serverId, password))
      : invoke("save_password", { serverId, password }),

  forgetPasswords: (): Promise<void> =>
    isPreview ? preview().then((p) => p.forgetPasswords()) : invoke("forget_passwords"),

  forgetPassword: (serverId: string): Promise<void> =>
    isPreview ? preview().then((p) => p.forgetPassword(serverId)) : invoke("forget_password", { serverId }),

  /** Waits for DayZ to start, up to the given number of seconds. Resolves to whether it did. */
  waitForGame: (timeoutSecs: number): Promise<boolean> =>
    isPreview ? Promise.resolve(true) : invoke("wait_for_game", { timeoutSecs }),

  /**
   * Subscribes to the mods in Steam and waits for them to install. Cancellation
   * returns `null` before the download starts and `false` once Steam has taken over.
   */
  downloadMods: async (
    ids: number[],
    onProgress: (progress: ModProgress[]) => void,
    cancelled: () => boolean,
  ): Promise<boolean | null> => {
    if (isPreview) return Promise.reject("Downloading mods only works in the desktop app.");
    if (!(await prepareSteam(cancelled))) return null;
    const channel = new Channel<ModProgress[]>();
    channel.onmessage = onProgress;
    return invoke("download_mods", { ids, onProgress: channel });
  },

  // async so a failure, even a synchronous one, can only ever reject.
  /** Makes the window light or dark, or follows the system when given null. */
  setWindowTheme: async (theme: "light" | "dark" | null): Promise<void> => {
    if (!isPreview) await invoke("set_window_theme", { theme });
  },

  /** Turns the Discord status on or off. It shows the launcher and whether the player is in game, never the server. */
  setDiscordStatus: async (enabled: boolean): Promise<void> => {
    if (!isPreview) await invoke("set_discord_presence", { enabled });
  },

  setInterfaceScale: async (scale: number): Promise<void> => {
    if (!isPreview) await getCurrentWebview().setZoom(scale);
  },

  onWindowMoved: (onMove: () => void): Promise<() => void> =>
    isPreview ? Promise.resolve(() => {}) : getCurrentWindow().onMoved(onMove),

  downloadedModCount: (dayzDir: string): Promise<number | null> =>
    isPreview ? Promise.resolve(null) : invoke("downloaded_mod_count", { dayzDir: dayzDir || null }),

  openFolder: (dayzDir: string, folder: "game" | "workshop"): Promise<void> =>
    isPreview
      ? Promise.reject("Opening folders only works in the desktop app.")
      : invoke("open_folder", { dayzDir: dayzDir || null, folder }),

  /** Asks the player to choose a folder. Resolves to `null` if they cancel. */
  pickFolder: async (title: string, defaultPath?: string): Promise<string | null> => {
    if (isPreview) return null;
    const chosen = await open({ directory: true, title, defaultPath: defaultPath || undefined });
    return typeof chosen === "string" ? chosen : null;
  },

  minimiseWindow: async (): Promise<void> => {
    if (!isPreview) await getCurrentWindow().minimize();
  },

  closeWindow: async (): Promise<void> => {
    if (!isPreview) await getCurrentWindow().close();
  },

  appMenuStatus: (): Promise<AppMenu> =>
    isPreview ? Promise.resolve({ supported: false, added: false, ours: false }) : invoke("app_menu_status"),

  /**
   * Adds the launcher to the Linux app menu. Resolves to true when it had to move the file: the launcher then reopens
   * from there and this window closes.
   */
  addToAppMenu: (): Promise<boolean> => invoke("add_to_app_menu"),

  removeFromAppMenu: (): Promise<void> => invoke("remove_from_app_menu"),

  cancelModDownload: (): Promise<void> => (isPreview ? Promise.resolve() : invoke("cancel_mod_download")),

  openWorkshopPage: (id: number): Promise<void> => {
    if (!isPreview) return invoke("open_workshop_page", { id });
    window.open(`https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`, "_blank", "noopener");
    return Promise.resolve();
  },

  /** Builds a report of a failure for the player to look over. `error` is what the failed command rejected with. */
  prepareReport: (problem: Problem, error: unknown, dayzDir: string, includeLogs: boolean): Promise<Report> => {
    const sent = error instanceof Error ? error.message : (error ?? null);
    return isPreview
      ? preview().then((p) => p.prepareReport(problem, sent, includeLogs))
      : invoke("prepare_report", { problem, error: sent, includeLogs, dayzDir: dayzDir || null });
  },

  /** Sends a report the player has looked over, with their note. */
  sendReport: (report: Report, note: string): Promise<void> =>
    isPreview ? preview().then((p) => p.sendReport()) : invoke("send_report", { report, note }),

  /** The server address from the last join link the launcher was opened with, once. */
  takeJoinLink: (): Promise<string | null> => (isPreview ? Promise.resolve(null) : invoke("take_join_link")),

  /** Calls `onLink` whenever a join link arrives, to collect with `takeJoinLink`. Resolves to a stop function. */
  onJoinLink: (onLink: () => void): Promise<() => void> =>
    isPreview ? Promise.resolve(() => {}) : listen("join-link", onLink),

  /** Logs an error the interface couldn't recover from, so the next problem report shows it. */
  logInterfaceError: (message: string): Promise<void> => {
    if (!isPreview) return invoke<void>("log_interface_error", { message }).catch(() => {});
    console.error(message);
    return Promise.resolve();
  },

  /** Opens the launcher's GitHub page in the browser. */
  openProjectPage: (): Promise<void> => {
    if (!isPreview) return invoke("open_project_page");
    window.open("https://github.com/CallMeLewis/flare-launcher", "_blank", "noopener");
    return Promise.resolve();
  },
};

const isBackendText = (value: unknown): value is BackendText =>
  typeof value === "object" && value !== null && typeof (value as BackendText).message === "string";

/** Turns whatever a failed command rejected with into a message to show. */
export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (isBackendText(error)) return backendText(error);
  if (error instanceof Error) return error.message;
  return t`Something went wrong.`;
}
