// Development only: stands in for the Rust backend when the UI runs in a
// browser. Mirrors `src-tauri/src/servers.rs`.

import { needsDownload } from "./mods";
import type { Install, Mod, ModCheck, Ping, Problem, Report, ServerList, ServerRow, SubscribedMod } from "./types";

const OWN_LIST_URL = "https://servers.darkzone.dev/v1/servers";
const OWN_LIVE_URL = "https://servers.darkzone.dev/v1/live";
const LIST_URL = "https://dayzsalauncher.com/api/v1/launcher/servers/dayz";

type OwnList = {
  format: number;
  servers: (Omit<ServerRow, "id" | "country" | "modCount"> & { fullName?: string })[];
  modNames: string[];
  modIds: number[];
};

type ApiServer = {
  endpoint: { ip: string; port: number };
  gamePort: number;
  name: string;
  map?: string;
  players?: number;
  maxPlayers?: number;
  password?: boolean;
  version?: string;
  firstPersonOnly?: boolean;
  shard?: string;
  time?: string;
  timeAcceleration?: number;
  battlEye?: boolean;
  mods?: Mod[];
};

const mods = new Map<string, Mod[]>();

/** The most characters in a full name, as the download site allows. */
const MAX_FULL_NAME = 128;

/** Mirrors `shown_name`: an owner's full name while it carries on from the server's own. */
function shownName(name: string, fullName?: string): string {
  const own = name.trim();
  const carriesOn =
    fullName !== undefined &&
    own !== "" &&
    fullName.length > own.length &&
    fullName.startsWith(own) &&
    [...fullName].length <= MAX_FULL_NAME &&
    !/\p{Cc}/u.test(fullName);
  return carriesOn ? fullName : own;
}

export async function fetchServers(): Promise<ServerList> {
  try {
    return withPreviewDetails(await fetchOwnServers());
  } catch (e) {
    console.warn("Using the fallback list:", e);
    return withPreviewDetails(await fetchFallbackServers());
  }
}

async function fetchOwnServers(): Promise<ServerList> {
  const [list, live] = await Promise.all([
    fetch(OWN_LIST_URL).then((r) => (r.ok ? (r.json() as Promise<OwnList>) : Promise.reject(new Error(`${r.status}`)))),
    fetch(OWN_LIVE_URL)
      .then((r) => (r.ok ? (r.json() as Promise<{ players: Record<string, number> }>) : null))
      .catch(() => null),
  ]);
  if (list.format !== 1) throw new Error(`format ${list.format}`);
  mods.clear();
  const rows = list.servers.map((server): ServerRow => {
    const id = `${server.ip}:${server.queryPort}`;
    mods.set(
      id,
      server.mods.map((i) => ({ name: list.modNames[i], steamWorkshopId: list.modIds[i] })),
    );
    return {
      id,
      ip: server.ip,
      queryPort: server.queryPort,
      gamePort: server.gamePort,
      name: shownName(server.name, server.fullName),
      map: server.map.trim().toLowerCase(),
      players: live?.players[id] ?? server.players,
      maxPlayers: server.maxPlayers,
      password: server.password,
      firstPersonOnly: server.firstPersonOnly,
      official: server.official,
      verified: server.verified === true,
      battlEye: server.battlEye,
      version: server.version,
      time: server.time,
      timeAcceleration: server.timeAcceleration,
      // Only the backend has the table of countries.
      country: null,
      modCount: server.mods.length,
      mods: server.mods,
    };
  });
  return { servers: rows, modNames: list.modNames, modIds: list.modIds };
}

async function fetchFallbackServers(): Promise<ServerList> {
  const response = await fetch(LIST_URL);
  if (!response.ok) throw new Error(`Could not reach the server list (${response.status}).`);
  const body = (await response.json()) as { result: ApiServer[] };

  mods.clear();
  const rows: ServerRow[] = [];
  const modNames: string[] = [];
  const modIds: number[] = [];
  const positions = new Map<number, number>();
  const position = (mod: Mod) => {
    let found = positions.get(mod.steamWorkshopId);
    if (found === undefined) {
      found = modNames.push(mod.name) - 1;
      modIds.push(mod.steamWorkshopId);
      positions.set(mod.steamWorkshopId, found);
    }
    return found;
  };
  for (const api of body.result) {
    if (!api.endpoint?.ip || !api.endpoint.port || !api.gamePort || typeof api.name !== "string") continue;
    const id = `${api.endpoint.ip}:${api.endpoint.port}`;
    if (mods.has(id)) continue;
    mods.set(id, api.mods ?? []);
    rows.push({
      id,
      ip: api.endpoint.ip,
      queryPort: api.endpoint.port,
      gamePort: api.gamePort,
      name: api.name.trim(),
      map: (api.map ?? "").trim().toLowerCase(),
      players: api.players ?? 0,
      maxPlayers: api.maxPlayers ?? 0,
      password: api.password ?? false,
      firstPersonOnly: api.firstPersonOnly ?? false,
      official: api.shard === "public",
      verified: false,
      battlEye: api.battlEye ?? false,
      version: api.version ?? "",
      time: api.time ?? "",
      timeAcceleration: api.timeAcceleration ?? null,
      // Only the backend has the table of countries.
      country: null,
      modCount: api.mods?.length ?? 0,
      mods: (api.mods ?? []).map(position),
    });
  }
  return { servers: rows, modNames, modIds };
}

export async function serverMods(id: string): Promise<Mod[]> {
  return mods.get(id) ?? [];
}

// Only the desktop app can ping servers, look up their countries or find DayZ. The browser makes them up, the same
// for a server every time, so every screen can be worked on with something like what players see.

/** A number from 0 to 1 that is always the same for the same text. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

const COUNTRIES = ["DE", "GB", "US", "FR", "NL", "PL", "FI", "RU", "CA", "AU", "SE", "CZ"];
const players = new Map<string, { players: number; maxPlayers: number }>();

/** Gives each server a made-up country, and remembers its players for the pings below. */
export function withPreviewDetails(list: ServerList): ServerList {
  players.clear();
  for (const row of list.servers) players.set(row.id, { players: row.players, maxPlayers: row.maxPlayers });
  return {
    ...list,
    servers: list.servers.map((row) => ({ ...row, country: COUNTRIES[Math.floor(hash(row.ip) * COUNTRIES.length)] })),
  };
}

export async function pingServers(ids: string[]): Promise<Ping[]> {
  await new Promise((resolve) => setTimeout(resolve, 150 + hash(ids.join()) * 350));
  return ids.map((id) => {
    const h = hash(id);
    const known = players.get(id);
    const full = known !== undefined && known.maxPlayers > 0 && known.players >= known.maxPlayers;
    return {
      id,
      pingMs: Math.round(14 + h * h * 210),
      estimated: h > 0.88,
      samples: 1,
      cached: false,
      players: known?.players ?? 0,
      maxPlayers: known?.maxPlayers ?? 0,
      queue: full ? Math.floor(hash(`${id}q`) * 14) : 0,
    };
  });
}

export const PREVIEW_INSTALL: Install = {
  dayzDir: "C:\\Program Files (x86)\\Steam\\steamapps\\common\\DayZ",
  workshopDir: "C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\221100",
  gameVersion: null,
};

/** Preview the same Workshop inventory in the list, launch deck and mod library. */
export async function installedMods(ids: number[]): Promise<ModCheck> {
  const ready = new Set(subscribed.filter((mod) => mod.installed && !needsDownload(mod)).map((mod) => mod.id));
  const missing = ids.filter((id) => !ready.has(id));
  return {
    installed: ids.filter((id) => !missing.includes(id)),
    unverified: [],
    outdated: [],
    sizes: Object.fromEntries(missing.map((id) => [id, Math.round(2e6 + hash(`${id}s`) * 6e8)])),
  };
}

// Remembered passwords last until the page reloads, so the Remember option can be tried in the browser.
const passwords = new Map<string, string>();

export async function savedPassword(serverId: string): Promise<string | null> {
  return passwords.get(serverId) ?? null;
}

export async function savePassword(serverId: string, password: string): Promise<void> {
  passwords.set(serverId, password);
}

export function forgetPasswords() {
  passwords.clear();
}

export async function forgetPassword(serverId: string): Promise<void> {
  passwords.delete(serverId);
}

const DAY = 24 * 60 * 60;
const now = Math.floor(Date.now() / 1000);
// A few well-known mods in every state the mods page shows, so it can be worked on in the browser.
let subscribed: SubscribedMod[] = [
  { id: 1559212036, name: "Community Framework", size: 527_656, updatedAt: now - 40 * DAY },
  { id: 1564026768, name: "Community Online Tools", size: 9_813_244, updatedAt: now - 90 * DAY },
  { id: 2116151222, name: "DayZ-Expansion-Bundle", size: 1_402_337_112, updatedAt: now - 12 * DAY },
  { id: 2291785308, name: "DayZ-Expansion-Core", size: 52_011_874, updatedAt: now - 3 * DAY },
  { id: 1750506510, name: "Namalsk Island", size: 13_217_773_714, updatedAt: now - 200 * DAY },
  { id: 1646187754, name: "Code Lock", size: 10_301_213, updatedAt: now - 400 * DAY },
  { id: 1828439124, name: "VPPAdminTools", size: 66_402_910, updatedAt: now - 30 * DAY },
  { id: 2545327648, name: "Dabs Framework", size: null, updatedAt: null },
  { id: 1797720064, name: "BuilderItems", size: 893_953_809, updatedAt: now - 700 * DAY },
].map((mod, i) => ({
  ...mod,
  installed: mod.size !== null,
  // The third and fourth have updates waiting; the sixth is gone from the Workshop.
  latestUpdatedAt: i === 5 ? null : mod.updatedAt === null ? now - DAY : mod.updatedAt + (i === 2 || i === 3 ? DAY : 0),
  removed: i === 5,
}));

export async function subscribedMods(): Promise<SubscribedMod[]> {
  return subscribed;
}

export async function unsubscribeMods(ids: number[]): Promise<void> {
  subscribed = subscribed.filter((mod) => !ids.includes(mod.id));
}

/** A report like the backend builds, to work on the report dialog in a browser. */
export async function prepareReport(problem: Problem, error: unknown, includeLogs: boolean): Promise<Report> {
  return {
    problem,
    error: error ? "Other error" : null,
    version: __APP_VERSION__,
    platform: "linux",
    installFormat: "unknown",
    channel: "stable",
    system: "Linux (Ubuntu 24.04), kernel 6.8.0",
    steam: "native",
    dayzFound: true,
    gameVersion: "1.30.164200",
    lowMapCount: null,
    log: includeLogs ? ["Steam connection failed"] : [],
  };
}

export async function sendReport(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 600));
}
