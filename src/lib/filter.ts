import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { CONTINENT_NAMES, CONTINENTS } from "./continents";
import { mapName } from "./maps";
import type { ServerRow } from "./types";

// Reuse the comparison functions across the thousands of comparisons in a list sort.
const alphabetical = new Intl.Collator(undefined, { sensitivity: "base" }).compare;
const numeric = new Intl.Collator(undefined, { numeric: true }).compare;

export type ModsFilter = "any" | "vanilla" | "modded";
export type Perspective = "any" | "first" | "third";
export type TimeOfDay = "any" | "day" | "night";
export type ServerType = "any" | "official" | "community";

// Store Workshop IDs because positions in the shared mod list change on refresh.
export function similarityTarget(row: ServerRow, ids: readonly number[]) {
  return {
    id: row.id,
    name: row.name,
    map: row.map,
    firstPersonOnly: row.firstPersonOnly,
    modCount: row.modCount,
    workshop: new Set(row.mods.map((i) => ids[i]).filter(Boolean)),
  };
}

export type Filters = {
  readyOnly: boolean;
  similar: ReturnType<typeof similarityTarget> | null;
  search: string;
  /** Map name as shown to the player, or an empty string for any map. */
  map: string;
  /** Game version, MY_VERSION for the one on this computer, or an empty string for any version. */
  version: string;
  /** Two-letter codes of the countries a server has to be in, any one of them, or none for any country. */
  countries: string[];
  serverType: ServerType;
  hasPlayers: boolean;
  notFull: boolean;
  /** Highest ping in milliseconds, or null for any. */
  maxPing: number | null;
  hideOffline: boolean;
  perspective: Perspective;
  timeOfDay: TimeOfDay;
  mods: ModsFilter;
  /** Names of mods a server has to run, every one of them. Workshop mods sharing a name all count as that mod. */
  requiredMods: string[];
  noPassword: boolean;
  battlEye: boolean;
};

export const DEFAULT_FILTERS: Filters = {
  readyOnly: false,
  similar: null,
  search: "",
  map: "",
  version: "",
  countries: [],
  serverType: "any",
  hasPlayers: false,
  notFull: false,
  maxPing: null,
  hideOffline: false,
  perspective: "any",
  timeOfDay: "any",
  mods: "any",
  requiredMods: [],
  noPassword: false,
  battlEye: false,
};

/** Filters with nothing narrowed, the search aside: what Clear all goes back to. */
export const NO_FILTERS = DEFAULT_FILTERS;

/**
 * The filters remembered between launches: standing preferences such as ping or perspective. Search, map, version
 * and mods describe what the player is looking for right now, so they start fresh.
 */
export type SavedFilters = Pick<
  Filters,
  "hasPlayers" | "notFull" | "maxPing" | "hideOffline" | "perspective" | "serverType" | "noPassword" | "battlEye"
>;

const oneOf =
  <T extends string>(...values: T[]) =>
  (value: unknown): value is T =>
    values.includes(value as T);

/** Takes just the remembered filters, falling back to the defaults for anything missing or malformed. */
export function pickSaved(stored: Record<string, unknown>): SavedFilters {
  const flag = (key: keyof SavedFilters) =>
    typeof stored[key] === "boolean" ? (stored[key] as boolean) : (DEFAULT_FILTERS[key] as boolean);
  // Versions before the Filters menu saved first person as a yes/no toggle.
  const perspective = oneOf<Perspective>("any", "first", "third")(stored.perspective)
    ? stored.perspective
    : stored.firstPersonOnly === true
      ? "first"
      : "any";
  return {
    hasPlayers: flag("hasPlayers"),
    notFull: flag("notFull"),
    maxPing: typeof stored.maxPing === "number" && stored.maxPing > 0 ? stored.maxPing : null,
    hideOffline: flag("hideOffline"),
    perspective,
    serverType: oneOf<ServerType>("any", "official", "community")(stored.serverType) ? stored.serverType : "any",
    noPassword: flag("noPassword"),
    battlEye: flag("battlEye"),
  };
}

// The in-game hours night falls and day breaks.
export const DUSK = 20;
export const DAWN = 5;

export function isNight(time: string): boolean {
  const hour = Number.parseInt(time, 10);
  return Number.isFinite(hour) && (hour < DAWN || hour >= DUSK);
}

/**
 * How many real minutes until night falls, or day breaks if it's night, on a server whose clock read `time` (`HH:MM`)
 * `elapsedMs` ago and runs `acceleration` times faster than real time. `null` when the time can't be read. Servers
 * can also speed up the night on its own, which the server list doesn't say, so a wait for daylight may be shorter.
 */
export function untilDayChange(
  time: string,
  acceleration: number | null,
  elapsedMs = 0,
): { night: boolean; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const speed = acceleration && acceleration > 0 ? acceleration : 1;
  const day = 24 * 60;
  const now = (Number(match[1]) * 60 + Number(match[2]) + (elapsedMs / 60_000) * speed) % day;
  const night = now < DAWN * 60 || now >= DUSK * 60;
  const target = (night ? DAWN : DUSK) * 60;
  const gameMinutes = (target - now + day) % day;
  return { night, minutes: Math.ceil(gameMinutes / speed) };
}

/** Moves favourites to the top, keeping the existing order within each group. */
export function pinFavourites(rows: ServerRow[], favourites: ReadonlySet<string>): ServerRow[] {
  const pinned: ServerRow[] = [];
  const rest: ServerRow[] = [];
  for (const row of rows) (favourites.has(row.id) ? pinned : rest).push(row);
  return pinned.length === 0 ? rows : [...pinned, ...rest];
}

export const SORT_KEYS = ["name", "map", "country", "players", "time", "mods", "ping"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type Sort = { key: SortKey; descending: boolean };

export const DEFAULT_SORT: Sort = { key: "players", descending: true };

function searchTerms(search: string): string[] {
  return search.toLowerCase().split(/\s+/).filter(Boolean);
}

function serverText(row: ServerRow): string {
  return `${row.name} ${row.id} ${row.map} ${mapName(row.map)}`.toLowerCase();
}

function modsMatching(modNames: readonly string[], term: string): Set<number> {
  const found = new Set<number>();
  modNames.forEach((name, position) => {
    if (name.toLowerCase().includes(term)) found.add(position);
  });
  return found;
}

/** Every position of a mod name: different Workshop mods, such as re-uploads, can share one. */
function positionsNamed(modNames: readonly string[], name: string): Set<number> {
  const found = new Set<number>();
  modNames.forEach((other, position) => {
    if (other === name) found.add(position);
  });
  return found;
}

/** The Game version filter's choice for the DayZ version on this computer, whichever that is. */
export const MY_VERSION = "mine";

/** DayZ reports major.minor with an optional build. A bare number like 128 has no reliable meaning. */
export function parseGameVersion(version: string): number[] | null {
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(version)) return null;
  const parts = version.split(".").map(Number);
  return parts.every((part) => part <= 0xffffffff) ? parts : null;
}

/**
 * How a server's DayZ version compares with this computer's: -1 when the server's is older, 1 when it's newer, 0 when
 * they match and null when either is unknown. Only the parts both have are compared, as some servers report just
 * `1.29`.
 */
export function compareGameVersions(server: string, mine: string | null | undefined): -1 | 0 | 1 | null {
  // Check both complete strings before an earlier component can decide the result.
  if (!mine) return null;
  const theirs = parseGameVersion(server);
  const ours = parseGameVersion(mine);
  if (!theirs || !ours) return null;
  for (let i = 0; i < Math.min(theirs.length, ours.length); i++) {
    const a = theirs[i];
    const b = ours[i];
    if (a !== b) return a < b ? -1 : 1;
  }
  return 0;
}

/**
 * What the server said when last asked directly, for the ping and player filters. `players` is `null` when it
 * didn't answer.
 */
export type Reachability = {
  pingMs: number | null;
  offline: boolean;
  players?: number | null;
  maxPlayers?: number | null;
};

/**
 * A server's player count: what it said when last asked directly, or else the list's. The list is only downloaded
 * when the launcher starts or refreshes, so the server's own answer is usually newer.
 */
export function livePlayers(row: ServerRow, live: Reachability | undefined): { players: number; maxPlayers: number } {
  return live?.players != null
    ? { players: live.players, maxPlayers: live.maxPlayers ?? row.maxPlayers }
    : { players: row.players, maxPlayers: row.maxPlayers };
}

/**
 * Every search term has to match the server's name, address or map, or the
 * name of one of its mods. A server that hasn't been pinged yet passes the
 * ping filters until it has, and one whose version is unknown passes Same as
 * mine. The player filters use the server's own count once it has answered.
 * `gameVersion` is the DayZ version on this computer.
 */
export function filterServers(
  rows: ServerRow[],
  filters: Filters,
  modNames: readonly string[] = [],
  reachability: (id: string) => Reachability | undefined = () => undefined,
  gameVersion: string | null = null,
  unlisted?: ReadonlySet<string>,
  modIds: readonly number[] = [],
  currentMods?: ReadonlySet<number> | null,
): ServerRow[] {
  const terms = searchTerms(filters.search);
  const modsByTerm = terms.map((term) => modsMatching(modNames, term));
  const required = filters.requiredMods.map((name) => positionsNamed(modNames, name));
  const countries = new Set(filters.countries);
  return rows.filter((row) => {
    if (filters.readyOnly) {
      if (!currentMods || unlisted?.has(row.id) || compareGameVersions(row.version, gameVersion)) return false;
      if (row.mods.length !== row.modCount || !row.mods.every((i) => modIds[i] && currentMods.has(modIds[i])))
        return false;
    }
    const source = filters.similar;
    if (source) {
      if (
        row.id === source.id ||
        unlisted?.has(row.id) ||
        row.map !== source.map ||
        row.firstPersonOnly !== source.firstPersonOnly
      )
        return false;

      // At least half of each list must overlap. Two vanilla servers qualify together.
      const shared = row.mods.reduce((n, i) => n + Number(source.workshop.has(modIds[i])), 0);
      if (shared * 2 < Math.max(source.modCount, row.modCount)) return false;
    }
    if (unlisted?.has(row.id) && (filters.hideOffline || filters.hasPlayers || filters.maxPing !== null)) return false;
    if (filters.map && mapName(row.map) !== filters.map) return false;
    if (filters.version === MY_VERSION) {
      if (compareGameVersions(row.version, gameVersion) ?? 0) return false;
    } else if (filters.version && row.version !== filters.version) return false;
    if (countries.size > 0 && !countries.has(row.country ?? "")) return false;
    if (filters.serverType === "official" && !row.official) return false;
    if (filters.serverType === "community" && row.official) return false;
    if (filters.hasPlayers || filters.notFull) {
      const { players, maxPlayers } = livePlayers(row, reachability(row.id));
      if (filters.hasPlayers && players === 0) return false;
      if (filters.notFull && players >= maxPlayers) return false;
    }
    if (filters.maxPing !== null || filters.hideOffline) {
      const reach = reachability(row.id);
      if (filters.hideOffline && reach?.offline) return false;
      if (filters.maxPing !== null && reach && (reach.pingMs === null || reach.pingMs > filters.maxPing)) return false;
    }
    if (filters.perspective === "first" && !row.firstPersonOnly) return false;
    if (filters.perspective === "third" && row.firstPersonOnly) return false;
    if (filters.timeOfDay !== "any" && (!row.time || isNight(row.time) !== (filters.timeOfDay === "night")))
      return false;
    if (filters.mods === "vanilla" && row.modCount > 0) return false;
    if (filters.mods === "modded" && row.modCount === 0) return false;
    // A required mod no server in the list runs any more matches nothing.
    if (required.some((positions) => !row.mods.some((mod) => positions.has(mod)))) return false;
    if (filters.noPassword && row.password) return false;
    if (filters.battlEye && !row.battlEye) return false;
    if (terms.length === 0) return true;
    const text = serverText(row);
    return terms.every((term, i) => text.includes(term) || row.mods.some((mod) => modsByTerm[i].has(mod)));
  });
}

/**
 * The mod a search matched a server through, if the server's own name,
 * address and map didn't match. Shown so it's clear why the server is listed.
 */
export function matchedMod(row: ServerRow, search: string, modNames: readonly string[]): string | null {
  const text = serverText(row);
  for (const term of searchTerms(search)) {
    if (text.includes(term)) continue;
    const mod = row.mods.find((position) => modNames[position]?.toLowerCase().includes(term));
    if (mod !== undefined) return modNames[mod];
  }
  return null;
}

/**
 * Sorts a copy of the rows. Servers with no ping result yet always sink to the
 * bottom when sorting by ping, whichever direction is chosen. Countries sort by
 * `countryName`, the name shown for each code, as in the Filters menu. Player
 * counts come from `playersOf`, so they can be the servers' own.
 */
export function sortServers(
  rows: ServerRow[],
  sort: Sort,
  pingOf: (id: string) => number | null | undefined,
  countryName: (code: string) => string = (code) => code,
  playersOf: (row: ServerRow) => number = (row) => row.players,
): ServerRow[] {
  // Each count is looked up once, as a sort compares each row many times.
  const counts = new Map<ServerRow, number>();
  const playersIn = (row: ServerRow): number => {
    let count = counts.get(row);
    if (count === undefined) counts.set(row, (count = playersOf(row)));
    return count;
  };
  const direction = sort.descending ? -1 : 1;
  // Naming a country is slow next to a comparison, so each is named once.
  const countryNames = new Map<string, string>();
  const nameOf = (code: string): string => {
    let name = countryNames.get(code);
    if (name === undefined) countryNames.set(code, (name = countryName(code)));
    return name;
  };
  const compare = (a: ServerRow, b: ServerRow): number => {
    switch (sort.key) {
      case "name":
        return direction * alphabetical(a.name, b.name);
      case "map":
        return direction * mapName(a.map).localeCompare(mapName(b.map));
      case "country":
        // Servers with no country sink to the bottom either way.
        if (!a.country || !b.country) return (a.country ? 0 : 1) - (b.country ? 0 : 1);
        return direction * alphabetical(nameOf(a.country), nameOf(b.country));
      case "players":
        return direction * (playersIn(a) - playersIn(b));
      case "mods":
        return direction * (a.modCount - b.modCount);
      case "time":
        return direction * a.time.localeCompare(b.time);
      case "ping": {
        const pa = pingOf(a.id);
        const pb = pingOf(b.id);
        if (pa == null || pb == null) return (pa == null ? 1 : 0) - (pb == null ? 1 : 0);
        return direction * (pa - pb);
      }
    }
  };
  // Ties fall back to player count so busy servers surface first.
  return [...rows].sort((a, b) => compare(a, b) || playersIn(b) - playersIn(a));
}

export type Option = { value: string; count: number };

function countBy(rows: ServerRow[], key: (row: ServerRow) => string): Option[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = key(row);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ value, count }));
}

/** Maps in the list by player-facing name, A to Z. Variants of one map are merged. */
export function mapCounts(rows: ServerRow[]): Option[] {
  return countBy(rows, (row) => (row.map ? mapName(row.map) : "")).sort((a, b) => alphabetical(a.value, b.value));
}

/** Game versions in the list, newest first. */
export function versionCounts(rows: ServerRow[]): Option[] {
  return countBy(rows, (row) => row.version)
    .filter(({ value }) => parseGameVersion(value) !== null)
    .sort((a, b) => numeric(b.value, a.value));
}

/** Countries in the list by code, in the order of `name`, the name shown for each. */
export function countryCounts(rows: ServerRow[], name: (code: string) => string): Option[] {
  return countBy(rows, (row) => row.country ?? "").sort((a, b) => alphabetical(name(a.value), name(b.value)));
}

/**
 * A filter that is on, as a chip the player can remove. A label that is a plain string is a value such as a map, mod
 * or version name, shown as it is; descriptors are translated where the chip is shown.
 */
export type FilterChip = {
  key: string;
  label: MessageDescriptor | string;
  prefix?: MessageDescriptor;
  clear: Partial<Filters>;
};

const PERSPECTIVE_LABELS: Record<Exclude<Perspective, "any">, MessageDescriptor> = {
  first: msg`1PP only`,
  third: msg`3PP allowed`,
};

/**
 * The filters that narrow the list, the search aside, in the order the Filters menu shows them. `countryName` names
 * a country by its code in the interface language.
 */
export function filterChips(filters: Filters, countryName: (code: string) => string = (code) => code): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.similar)
    chips.push({ key: "similar", prefix: msg`Similar to`, label: filters.similar.name, clear: { similar: null } });
  if (filters.readyOnly) chips.push({ key: "readyOnly", label: msg`Ready to play`, clear: { readyOnly: false } });
  if (filters.map) chips.push({ key: "map", prefix: msg`Map`, label: filters.map, clear: { map: "" } });
  if (filters.version)
    chips.push({
      key: "version",
      prefix: msg`Version`,
      label: filters.version === MY_VERSION ? msg`Same as mine` : filters.version,
      clear: { version: "" },
    });
  chips.push(...countryChips(filters.countries, countryName));
  if (filters.serverType !== "any")
    chips.push({
      key: "serverType",
      label: filters.serverType === "official" ? msg`Official` : msg`Community`,
      clear: { serverType: "any" },
    });
  if (filters.hasPlayers) chips.push({ key: "hasPlayers", label: msg`Hide empty`, clear: { hasPlayers: false } });
  if (filters.notFull) chips.push({ key: "notFull", label: msg`Hide full`, clear: { notFull: false } });
  if (filters.maxPing !== null) {
    const maxPing = filters.maxPing;
    chips.push({ key: "maxPing", prefix: msg`Ping`, label: msg`under ${maxPing} ms`, clear: { maxPing: null } });
  }
  if (filters.hideOffline) chips.push({ key: "hideOffline", label: msg`Hide offline`, clear: { hideOffline: false } });
  if (filters.perspective !== "any")
    chips.push({ key: "perspective", label: PERSPECTIVE_LABELS[filters.perspective], clear: { perspective: "any" } });
  if (filters.timeOfDay !== "any")
    chips.push({
      key: "timeOfDay",
      prefix: msg`Time`,
      label: filters.timeOfDay === "day" ? msg`Day` : msg`Night`,
      clear: { timeOfDay: "any" },
    });
  if (filters.mods !== "any")
    chips.push({
      key: "mods",
      label: filters.mods === "vanilla" ? msg`Vanilla` : msg`Modded`,
      clear: { mods: "any" },
    });
  for (const name of filters.requiredMods)
    chips.push({
      key: `mod:${name}`,
      prefix: msg`Mod`,
      label: name,
      clear: { requiredMods: filters.requiredMods.filter((other) => other !== name) },
    });
  if (filters.noPassword) chips.push({ key: "noPassword", label: msg`No password`, clear: { noPassword: false } });
  if (filters.battlEye) chips.push({ key: "battlEye", label: msg`BattlEye on`, clear: { battlEye: false } });
  return chips;
}

// More countries than this outside whole continents share one chip, so picking many doesn't flood the toolbar.
const COUNTRY_CHIPS = 3;

/**
 * A chip for each whole continent chosen, then one for each other country, or a single one for all of those when
 * there are many.
 */
function countryChips(countries: string[], countryName: (code: string) => string): FilterChip[] {
  const chosen = new Set(countries);
  const without = (codes: Iterable<string>) => {
    const removed = new Set(codes);
    return { countries: countries.filter((code) => !removed.has(code)) };
  };
  const chips: FilterChip[] = [];
  for (const [continent, codes] of Object.entries(CONTINENTS))
    if (codes.every((code) => chosen.has(code))) {
      chips.push({
        key: `continent:${continent}`,
        prefix: msg`Country`,
        label: CONTINENT_NAMES[continent],
        clear: without(codes),
      });
      for (const code of codes) chosen.delete(code);
    }
  const rest = countries.filter((code) => chosen.has(code));
  if (rest.length > COUNTRY_CHIPS) {
    const count = rest.length;
    chips.push({
      key: "countries",
      label: msg`${plural(count, { one: "# country", other: "# countries" })}`,
      clear: without(rest),
    });
  } else
    for (const code of rest)
      chips.push({ key: `country:${code}`, prefix: msg`Country`, label: countryName(code), clear: without([code]) });
  return chips;
}

/** How many filters narrow the list, counting the search. */
export function activeFilterCount(filters: Filters): number {
  return Number(filters.search.trim() !== "") + filterChips(filters).length;
}

/** How many servers run each mod, busiest first. Workshop mods sharing a name are counted as one. */
export function modCounts(rows: ServerRow[], modNames: readonly string[]): Option[] {
  // Track the last row counted for each name, including reuploads with different IDs.
  const counts = new Map<string, Option & { last: number }>();
  let index = 0;
  for (const row of rows) {
    index++;
    for (const position of row.mods) {
      const value = modNames[position];
      if (!value) continue;
      const entry = counts.get(value);
      if (!entry) counts.set(value, { value, count: 1, last: index });
      else if (entry.last !== index) {
        entry.last = index;
        entry.count++;
      }
    }
  }
  return Array.from(counts.values(), ({ value, count }) => ({ value, count })).sort((a, b) => b.count - a.count);
}
