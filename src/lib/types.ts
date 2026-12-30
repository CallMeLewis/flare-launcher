import type { UpdateChannel } from "@/ui";

export type ServerRow = {
  /** `ip:queryPort`, unique per server. */
  id: string;
  ip: string;
  queryPort: number;
  gamePort: number;
  name: string;
  /** Lowercased map identifier, e.g. `chernarusplus`. */
  map: string;
  players: number;
  maxPlayers: number;
  password: boolean;
  firstPersonOnly: boolean;
  official: boolean;
  /** Whether its owner has proved on the download site that they run it. Only the launcher's own list says so. */
  verified: boolean;
  battlEye: boolean;
  version: string;
  /** In-game time as `HH:MM`. */
  time: string;
  timeAcceleration: number | null;
  /** Two-letter code of the country the server is in, such as `DE`, or `null` when its address doesn't show one. */
  country: string | null;
  modCount: number;
  /** Positions in {@link ServerList.modNames}, for searching by mod. */
  mods: number[];
};

export type ServerList = {
  servers: ServerRow[];
  /** One name per distinct mod, shared between servers. */
  modNames: string[];
  /** Each mod's Workshop id, in the same order as `modNames`. */
  modIds: number[];
};

export type Mod = {
  name: string;
  steamWorkshopId: number;
};

export type Ping = {
  id: string;
  /** `null` when the server did not answer. */
  pingMs: number | null;
  /** True when `pingMs` is the fastest status reply rather than a real ping. */
  estimated: boolean;
  /** For an estimate, how many status replies `pingMs` is the fastest of. */
  samples: number;
  /** For an estimate, true when the server answered without a challenge, as a DDoS protection service's copy does. */
  cached: boolean;
  players: number | null;
  maxPlayers: number | null;
  /** Players waiting to join, or `null` when the server didn't answer or doesn't say. */
  queue: number | null;
};

/** A mod the player is subscribed to on the Workshop. */
export type SubscribedMod = {
  id: number;
  /** Its name on the Workshop, or the name in its files when the Workshop can't say. */
  name: string | null;
  /** Whether Steam has put its files on this computer. */
  installed: boolean;
  /** Bytes on disk. */
  size: number | null;
  /** When the copy on this computer was published on the Workshop, in seconds since 1970. */
  updatedAt: number | null;
  /** When the Workshop's copy was published. `null` when the Workshop couldn't be reached or no longer has it. */
  latestUpdatedAt: number | null;
  /** The Workshop no longer has the mod: it was removed or made private. */
  removed: boolean;
};

export type ModStatus = "queued" | "downloading" | "installed" | "failed";

export type ModProgress = {
  id: number;
  status: ModStatus;
  /** Bytes. Both are zero until Steam starts the download. */
  downloaded: number;
  total: number;
};

/** A join in progress: fetching missing mods first, then starting the game. */
export type PlayJob = {
  serverId: string;
  /** Checking which mods are missing, downloading them, then waiting for DayZ to start. */
  phase: "checking" | "downloading" | "starting";
  /** False when the player only wants the mods downloaded. */
  startsGame: boolean;
  progress: ModProgress[];
  /** Each mod's size in bytes, where known: Steam's once it reports one, before that the Workshop's. */
  sizes: Record<number, number>;
  /** Mods already on this computer being updated, which download only what changed. */
  outdated: number[];
};

/** Which of a server's mods are ready, and how big the rest are to download. */
export type ModCheck = {
  /** Usable local copies, including those with unknown versions. */
  installed: number[];
  unverified: number[];
  /** Installed, but older than the Workshop's copy. Updating one downloads only what changed. */
  outdated: number[];
  /** Each mod's size on the Workshop in bytes, by id, where it said. */
  sizes: Record<number, number>;
};

export type Install = {
  dayzDir: string;
  workshopDir: string;
  /** The DayZ version on this computer, such as `1.30.164200`, or `null` when it couldn't be read. */
  gameVersion: string | null;
};

export type LaunchRequest = {
  serverId: string;
  dayzDir: string | null;
  profileName: string | null;
  password: string | null;
  extraArgs: string | null;
};

/** Light or dark, or whichever the system is set to. */
export type Theme = "light" | "dark" | "system";

/** A language the launcher comes in. */
export type Locale = "en-GB" | "en-US" | "fr" | "de" | "es";
/** A language, or System to follow the computer's. */
export type Language = Locale | "system";

export type Settings = {
  profileName: string;
  dayzDir: string;
  extraArgs: string;
  /** Interface zoom, 1 being 100%. */
  uiScale: number;
  theme: Theme;
  language: Language;
  showCountryFlags: boolean;
  showFullCountryNames: boolean;
  skipIntro: boolean;
  noSplash: boolean;
  noPause: boolean;
  windowed: boolean;
  /** What the launcher does once DayZ has started. */
  afterLaunch: "keep" | "minimise" | "close";
  /** Whether Discord shows the player using the launcher and in game, never which server. */
  discordStatus: boolean;
  liveQueries: boolean;
  usageReviewed: boolean;
  basicStats: boolean;
  extendedStats: boolean;
  rememberRecent: boolean;
};

/** The update channel, from the Flare apps' shared updater. */
export type { UpdateChannel };

/**
 * Text from the backend: its English template and the values for its placeholders, translated with `backendText`.
 */
export type BackendText = { message: string; values: Record<string, string | number> };

/** What the player was doing when something failed, for a problem report. */
export type Problem = "join" | "slowStart" | "modDownload" | "modUpdate" | "modVerify" | "unsubscribe" | "update";

/** A problem report, built by the backend and shown to the player before it's sent. */
export type Report = {
  problem: Problem;
  error: BackendText | string | null;
  version: string;
  platform: string;
  installFormat: string;
  channel: UpdateChannel;
  system: string;
  steam: string | null;
  dayzFound: boolean;
  gameVersion: string | null;
  lowMapCount: number | null;
  diagnostics?: {
    customFolder: boolean;
    steamApiRunning: boolean;
    gameExecutable: boolean;
    battleyeLauncher: boolean;
    steamManifest: boolean;
    workshopFolder: boolean;
    protonPrefix?: boolean;
  };
  log: string[];
};

/** Whether the launcher is in the Linux app menu. Only an AppImage can add itself; elsewhere `supported` is false. */
export interface AppMenu {
  supported: boolean;
  /** Some menu entry opens this copy, the launcher's own or one made by another tool. */
  added: boolean;
  /** The entry is the launcher's own, so it can remove it. */
  ours: boolean;
}

/** A mod the server runs a different version of than this computer. */
export type DifferingMod = {
  id: number;
  /** When the Workshop's copy was published, in seconds since 1970, or `null` when the Workshop couldn't be reached. */
  updatedAt: number | null;
};

/** What asking a server about its mods found. */
export type ServerModCheck = {
  /** The mods it runs now, in its load order, or `null` when it didn't answer. */
  mods: Mod[] | null;
  differing: DifferingMod[];
  unreadable: number[];
};
