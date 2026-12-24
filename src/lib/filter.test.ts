import * as fc from "fast-check";
import { i18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { CONTINENTS, continentOfCountry } from "./continents";
import {
  DEFAULT_FILTERS,
  MY_VERSION,
  activeFilterCount,
  compareGameVersions,
  countryCounts,
  filterServers,
  mapCounts,
  matchedMod,
  filterChips,
  livePlayers,
  modCounts,
  pickSaved,
  pinFavourites,
  similarityTarget,
  sortServers,
  untilDayChange,
  versionCounts,
  type Filters,
  type Reachability,
} from "./filter";
import type { ServerRow } from "./types";

describe("server discovery", () => {
  const source = server({ id: "source", modCount: 2, mods: [0, 1] });
  const vanilla = server({ id: "vanilla" });
  it("requires a complete current inventory and excludes known game mismatches", () => {
    const rows = [source, vanilla, { ...source, id: "partial", mods: [0] }, { ...vanilla, id: "old", version: "1.28" }];
    const ready = (current: Set<number> | null) =>
      filterServers(rows, { ...DEFAULT_FILTERS, readyOnly: true }, [], undefined, "1.29", undefined, [10, 20], current);
    expect(ready(null)).toEqual([]);
    expect(ready(new Set([10]))).toEqual([vanilla]);
    expect(ready(new Set([10, 20]))).toEqual([source, vanilla]);
  });
  it("matches half of both mod lists by Workshop ID even after a list refresh", () => {
    const similar = similarityTarget(source, [10, 20]);
    const match = { ...source, id: "half", mods: [0, 2] };
    const rows = [
      source,
      match,
      { ...match, id: "other", mods: [0, 1] },
      { ...match, id: "larger", modCount: 3, mods: [0, 1, 2] },
      { ...match, id: "map", map: "namalsk" },
      { ...match, id: "1pp", firstPersonOnly: true },
      vanilla,
    ];
    expect(filterServers(rows, { ...DEFAULT_FILTERS, similar }, [], undefined, null, undefined, [30, 40, 10])).toEqual([
      match,
    ]);
  });
  it("matches vanilla with other vanilla servers only", () => {
    const other = { ...vanilla, id: "other" };
    expect(
      filterServers([vanilla, source, other], { ...DEFAULT_FILTERS, similar: similarityTarget(vanilla, []) }),
    ).toEqual([other]);
  });
});

function server(overrides: Partial<ServerRow> & { id: string }): ServerRow {
  return {
    ip: overrides.id.split(":")[0],
    queryPort: 2303,
    gamePort: 2302,
    name: overrides.id,
    map: "chernarusplus",
    players: 10,
    maxPlayers: 60,
    password: false,
    firstPersonOnly: false,
    official: false,
    verified: false,
    battlEye: true,
    version: "1.29",
    time: "12:00",
    country: null,
    timeAcceleration: null,
    modCount: 0,
    mods: [],
    ...overrides,
  };
}

const rows = [
  server({ id: "1.1.1.1:2303", name: "Rearmed EU4", players: 60, maxPlayers: 60, modCount: 20, time: "18:40" }),
  server({ id: "2.2.2.2:2303", name: "Vanilla Livonia", map: "enoch", players: 0, time: "06:10" }),
  server({
    id: "3.3.3.3:2303",
    name: "Hardcore 1PP",
    players: 25,
    firstPersonOnly: true,
    password: true,
    time: "23:05",
  }),
  server({
    id: "4.4.4.4:2303",
    name: "alpha namalsk",
    map: "namalsk",
    players: 25,
    modCount: 3,
    time: "09:00",
    version: "1.28.160123",
  }),
];

const filtered = (filters: Partial<Filters>) =>
  filterServers(rows, { ...DEFAULT_FILTERS, ...filters }).map((r) => r.name);

describe("compareGameVersions", () => {
  it("compares versions by their numbers", () => {
    expect(compareGameVersions("1.30.164200", "1.30.164200")).toBe(0);
    expect(compareGameVersions("1.29.163709", "1.30.164200")).toBe(-1);
    expect(compareGameVersions("1.30.164078", "1.30.164200")).toBe(-1);
    expect(compareGameVersions("1.31.165000", "1.30.164200")).toBe(1);
    expect(compareGameVersions("1.100.1", "1.9.1")).toBe(1);
  });

  it("compares only the parts both versions have", () => {
    expect(compareGameVersions("1.30", "1.30.164200")).toBe(0);
    expect(compareGameVersions("1.29", "1.30.164200")).toBe(-1);
  });

  it("can't compare an unknown version", () => {
    expect(compareGameVersions("", "1.30.164200")).toBeNull();
    expect(compareGameVersions("1.30.164200", null)).toBeNull();
    expect(compareGameVersions("1.30.beta", "1.30.164200")).toBeNull();
  });

  it.each(["128", "128.foo", "1.29.beta", "1..1", "1.30.", "1.30.1.2", "1e2.30", "1.-1", " 1.30", "1.30.4294967296"])(
    "treats %s as unknown even when an earlier part differs",
    (version) => {
      expect(compareGameVersions(version, "1.30.164484")).toBeNull();
      expect(compareGameVersions("1.30.164484", version)).toBeNull();
      expect(compareGameVersions(version, "1.30")).toBeNull();
    },
  );
});

describe("filterServers", () => {
  it("doesn't exclude a server with an unknown version as incompatible", () => {
    const unknown = server({ id: "1.2.3.4:2303", version: "128", mods: [], modCount: 0 });
    const filters = { ...DEFAULT_FILTERS, readyOnly: true, version: MY_VERSION };
    expect(filterServers([unknown], filters, [], undefined, "1.30.164484", undefined, [], new Set())).toEqual([
      unknown,
    ]);
  });

  it("shows empty servers unless the player opts to hide them", () => {
    expect(filtered({})).toContain("Vanilla Livonia");
    expect(filtered({ hasPlayers: true })).not.toContain("Vanilla Livonia");
  });

  it("matches every search term against name, address and map name", () => {
    expect(filtered({ search: "livonia" })).toEqual(["Vanilla Livonia"]);
    expect(filtered({ search: "ALPHA nam" })).toEqual(["alpha namalsk"]);
    expect(filtered({ search: "3.3.3.3" })).toEqual(["Hardcore 1PP"]);
    expect(filtered({ search: "rearmed livonia" })).toEqual([]);
  });

  it("finds servers by the name of a mod they run", () => {
    const modNames = ["CF", "DayZ-Expansion-Core", "Mag Obfuscation"];
    const modded = [
      server({ id: "1.1.1.1:2303", name: "Rearmed EU4", modCount: 2, mods: [0, 1] }),
      server({ id: "2.2.2.2:2303", name: "Namalsk Expansion PvE", map: "namalsk", modCount: 1, mods: [0] }),
      server({ id: "3.3.3.3:2303", name: "Hardcore", modCount: 1, mods: [2] }),
    ];
    const search = (text: string) =>
      filterServers(modded, { ...DEFAULT_FILTERS, hasPlayers: false, search: text }, modNames).map((r) => r.name);

    expect(search("expansion")).toEqual(["Rearmed EU4", "Namalsk Expansion PvE"]);
    expect(search("mag obf")).toEqual(["Hardcore"]);
    // Terms can match the server and its mods in any combination.
    expect(search("rearmed cf")).toEqual(["Rearmed EU4"]);
    expect(search("hardcore expansion")).toEqual([]);

    expect(matchedMod(modded[0], "expansion", modNames)).toBe("DayZ-Expansion-Core");
    // Matching through the server's own name needs no mod to explain it.
    expect(matchedMod(modded[1], "expansion", modNames)).toBeNull();
    expect(matchedMod(modded[2], "", modNames)).toBeNull();
  });

  it("applies each toggle", () => {
    expect(filtered({ notFull: true })).not.toContain("Rearmed EU4");
    expect(filtered({ noPassword: true })).not.toContain("Hardcore 1PP");
    expect(filtered({ perspective: "first" })).toEqual(["Hardcore 1PP"]);
    expect(filtered({ perspective: "third" })).not.toContain("Hardcore 1PP");
    expect(filtered({ map: "Livonia" })).toEqual(["Vanilla Livonia"]);
    expect(filtered({ version: "1.28.160123" })).toEqual(["alpha namalsk"]);
    // Same as mine knows `1.29` and `1.29.163709` as the same version, and does nothing until the version is known.
    const mine = (gameVersion: string | null) =>
      filterServers(rows, { ...DEFAULT_FILTERS, hasPlayers: false, version: MY_VERSION }, [], undefined, gameVersion);
    expect(mine("1.29.163709").map((r) => r.name)).not.toContain("alpha namalsk");
    expect(mine("1.29.163709")).toHaveLength(3);
    expect(mine(null)).toHaveLength(4);
    expect(filtered({ mods: "vanilla" })).toEqual(["Vanilla Livonia", "Hardcore 1PP"]);
    expect(filtered({ mods: "modded" })).toEqual(["Rearmed EU4", "alpha namalsk"]);
    expect(filtered({ timeOfDay: "night" })).toEqual(["Hardcore 1PP"]);
    expect(filtered({ timeOfDay: "day" })).toEqual(["Rearmed EU4", "Vanilla Livonia", "alpha namalsk"]);
  });

  it("filters by server type and BattlEye", () => {
    const mixed = [
      server({ id: "1.1.1.1:2303", name: "Official", official: true }),
      server({ id: "2.2.2.2:2303", name: "No BattlEye", battlEye: false }),
    ];
    const names = (filters: Partial<Filters>) =>
      filterServers(mixed, { ...DEFAULT_FILTERS, ...filters }).map((r) => r.name);
    expect(names({ serverType: "official" })).toEqual(["Official"]);
    expect(names({ serverType: "community" })).toEqual(["No BattlEye"]);
    expect(names({ battlEye: true })).toEqual(["Official"]);
  });

  it("needs every required mod, matched by name", () => {
    const modNames = ["CF", "Expansion"];
    const modded = [
      server({ id: "1.1.1.1:2303", name: "Both", modCount: 2, mods: [0, 1] }),
      server({ id: "2.2.2.2:2303", name: "CF only", modCount: 1, mods: [0] }),
    ];
    const names = (requiredMods: string[]) =>
      filterServers(modded, { ...DEFAULT_FILTERS, requiredMods }, modNames).map((r) => r.name);
    expect(names(["CF"])).toEqual(["Both", "CF only"]);
    expect(names(["CF", "Expansion"])).toEqual(["Both"]);
    expect(names(["Gone from the list"])).toEqual([]);
  });

  it("counts every Workshop mod sharing a required mod's name", () => {
    const modNames = ["Code Lock", "Code Lock"];
    const modded = [
      server({ id: "1.1.1.1:2303", name: "First", modCount: 1, mods: [0] }),
      server({ id: "2.2.2.2:2303", name: "Second", modCount: 1, mods: [1] }),
    ];
    const names = filterServers(modded, { ...DEFAULT_FILTERS, requiredMods: ["Code Lock"] }, modNames).map(
      (r) => r.name,
    );
    expect(names).toEqual(["First", "Second"]);
  });

  it("keeps servers not pinged yet until their ping is known", () => {
    const reach = {
      "1.1.1.1:2303": { pingMs: 40, offline: false },
      "3.3.3.3:2303": { pingMs: 140, offline: false },
      "4.4.4.4:2303": { pingMs: null, offline: true },
    } as Record<string, { pingMs: number | null; offline: boolean }>;
    const names = (filters: Partial<Filters>) =>
      filterServers(rows, { ...DEFAULT_FILTERS, hasPlayers: false, ...filters }, [], (id) => reach[id]).map(
        (r) => r.name,
      );
    expect(names({ maxPing: 100 })).toEqual(["Rearmed EU4", "Vanilla Livonia"]);
    expect(names({ hideOffline: true })).toEqual(["Rearmed EU4", "Vanilla Livonia", "Hardcore 1PP"]);
  });

  it("judges players by the server's own count once it has answered", () => {
    // The list says Rearmed is full and Livonia empty; the servers have since said otherwise.
    const reach: Record<string, Reachability> = {
      "1.1.1.1:2303": { pingMs: 40, offline: false, players: 58, maxPlayers: 60 },
      "2.2.2.2:2303": { pingMs: 40, offline: false, players: 3, maxPlayers: 60 },
      "3.3.3.3:2303": { pingMs: null, offline: false, players: null, maxPlayers: null },
    };
    const names = (filters: Partial<Filters>) =>
      filterServers(rows, { ...DEFAULT_FILTERS, hasPlayers: false, ...filters }, [], (id) => reach[id]).map(
        (r) => r.name,
      );
    expect(names({ notFull: true })).toContain("Rearmed EU4");
    expect(names({ hasPlayers: true })).toContain("Vanilla Livonia");
    // A server that didn't answer keeps the list's count.
    expect(names({ hasPlayers: true })).toContain("Hardcore 1PP");
  });
});

describe("livePlayers", () => {
  const row = server({ id: "1.1.1.1:2303", players: 60, maxPlayers: 60 });

  it("prefers the server's own count, falling back to the list's", () => {
    expect(livePlayers(row, { pingMs: 9, offline: false, players: 41, maxPlayers: 64 })).toEqual({
      players: 41,
      maxPlayers: 64,
    });
    expect(livePlayers(row, { pingMs: null, offline: true, players: null, maxPlayers: null })).toEqual({
      players: 60,
      maxPlayers: 60,
    });
    expect(livePlayers(row, undefined)).toEqual({ players: 60, maxPlayers: 60 });
  });
});

describe("sortServers", () => {
  it("sorts mod counts numerically and keeps vanilla servers at zero", () => {
    const counts = (descending: boolean) =>
      sortServers(rows, { key: "mods", descending }, () => null).map((row) => row.modCount);
    expect(counts(false)).toEqual([0, 0, 3, 20]);
    expect(counts(true)).toEqual([20, 3, 0, 0]);
  });
  const names = (
    key: Parameters<typeof sortServers>[1]["key"],
    descending: boolean,
    pings: Record<string, number | null> = {},
  ) => sortServers(rows, { key, descending }, (id) => pings[id]).map((r) => r.name);

  it("sorts by players, leaving the input untouched", () => {
    expect(names("players", true)[0]).toBe("Rearmed EU4");
    expect(names("players", false)[0]).toBe("Vanilla Livonia");
    expect(rows[0].name).toBe("Rearmed EU4");
  });

  it("sorts by the player counts it's given", () => {
    const live: Record<string, number> = { "2.2.2.2:2303": 99 };
    const sorted = sortServers(
      rows,
      { key: "players", descending: true },
      () => undefined,
      undefined,
      (row) => live[row.id] ?? row.players,
    );
    expect(sorted[0].name).toBe("Vanilla Livonia");
  });

  it("sorts names without regard to case", () => {
    expect(names("name", false)).toEqual(["alpha namalsk", "Hardcore 1PP", "Rearmed EU4", "Vanilla Livonia"]);
  });

  it("sorts by in-game time", () => {
    expect(names("time", false)).toEqual(["Vanilla Livonia", "alpha namalsk", "Rearmed EU4", "Hardcore 1PP"]);
  });

  it("keeps servers without a ping at the bottom in both directions", () => {
    const pings = { "1.1.1.1:2303": 80, "3.3.3.3:2303": 20, "4.4.4.4:2303": null };
    expect(names("ping", false, pings).slice(0, 2)).toEqual(["Hardcore 1PP", "Rearmed EU4"]);
    expect(names("ping", true, pings).slice(0, 2)).toEqual(["Rearmed EU4", "Hardcore 1PP"]);
  });
});

describe("helpers", () => {
  it("lists maps A to Z by display name, merging variants of one map", () => {
    const withGloom = [
      ...rows,
      server({ id: "5.5.5.5:2303", map: "chernarusplusgloom" }),
      server({ id: "6.6.6.6:2303", map: "" }),
    ];
    expect(mapCounts(withGloom)).toEqual([
      { value: "Chernarus", count: 3 },
      { value: "Livonia", count: 1 },
      { value: "Namalsk", count: 1 },
    ]);
    expect(filterServers(withGloom, { ...DEFAULT_FILTERS, hasPlayers: false, map: "Chernarus" })).toHaveLength(3);
  });

  it("lists versions newest first, comparing numbers rather than text", () => {
    const mixed = [
      ...rows,
      server({ id: "7.7.7.7:2303", version: "1.9.100" }),
      server({ id: "8.8.8.8:2303", version: "" }),
      server({ id: "9.9.9.9:2303", version: "128" }),
      server({ id: "9.9.9.9:2304", version: "1.29.beta" }),
    ];
    expect(versionCounts(mixed).map((v) => v.value)).toEqual(["1.29", "1.28.160123", "1.9.100"]);
    expect(versionCounts(mixed)[0].count).toBe(3);
  });

  it("counts active filters", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(
      activeFilterCount({ ...DEFAULT_FILTERS, search: " x ", map: "Livonia", version: "1.29", mods: "modded" }),
    ).toBe(4);
  });
});

describe("pickSaved", () => {
  it("keeps only the remembered filters", () => {
    expect(
      pickSaved({ ...DEFAULT_FILTERS, hasPlayers: true, notFull: true, maxPing: 80, map: "Livonia", search: "x" }),
    ).toEqual({
      hasPlayers: true,
      notFull: true,
      maxPing: 80,
      hideOffline: false,
      perspective: "any",
      serverType: "any",
      noPassword: false,
      battlEye: false,
    });
  });

  it("falls back to the defaults for missing or malformed values", () => {
    expect(pickSaved({ noPassword: "yes", maxPing: -5, perspective: "sideways" })).toMatchObject({
      hasPlayers: false,
      noPassword: false,
      maxPing: null,
      perspective: "any",
    });
  });

  it("carries over the first person toggle older versions saved", () => {
    expect(pickSaved({ firstPersonOnly: true }).perspective).toBe("first");
  });
});

describe("filterChips", () => {
  it("lists what narrows the list, each with what removing it changes", () => {
    const chips = filterChips({
      ...DEFAULT_FILTERS,
      hasPlayers: true,
      map: "Livonia",
      maxPing: 80,
      requiredMods: ["CF", "Expansion"],
    });
    const text = (label: (typeof chips)[number]["label"]) => (typeof label === "string" ? label : i18n._(label));
    expect(chips.map((chip) => [chip.prefix ? i18n._(chip.prefix) : "", text(chip.label)])).toEqual([
      ["Map", "Livonia"],
      ["", "Hide empty"],
      ["Ping", "under 80 ms"],
      ["Mod", "CF"],
      ["Mod", "Expansion"],
    ]);
    expect(chips[3].clear).toEqual({ requiredMods: ["Expansion"] });
  });

  it("counts mods by how many servers run them, busiest first", () => {
    const modded = [server({ id: "1.1.1.1:2303", mods: [0, 1] }), server({ id: "2.2.2.2:2303", mods: [1] })];
    expect(modCounts(modded, ["CF", "Expansion"])).toEqual([
      { value: "Expansion", count: 2 },
      { value: "CF", count: 1 },
    ]);
  });

  it("counts Workshop mods sharing a name as one mod", () => {
    const modded = [server({ id: "1.1.1.1:2303", mods: [0, 1] }), server({ id: "2.2.2.2:2303", mods: [1] })];
    expect(modCounts(modded, ["Code Lock", "Code Lock"])).toEqual([{ value: "Code Lock", count: 2 }]);
  });
});

describe("pinFavourites", () => {
  it("puts favourites first without reordering either group", () => {
    const names = pinFavourites(rows, new Set(["4.4.4.4:2303", "2.2.2.2:2303"])).map((r) => r.name);
    expect(names).toEqual(["Vanilla Livonia", "alpha namalsk", "Rearmed EU4", "Hardcore 1PP"]);
  });

  it("returns the same list when nothing is a favourite", () => {
    expect(pinFavourites(rows, new Set())).toBe(rows);
  });
});

describe("countries", () => {
  const placed = [
    server({ id: "1.1.1.1:2303", country: "DE" }),
    server({ id: "2.2.2.2:2303", country: "FR" }),
    server({ id: "3.3.3.3:2303", country: "DE" }),
    server({ id: "4.4.4.4:2303" }),
  ];
  const names: Record<string, string> = { DE: "Germany", FR: "France" };

  it("keeps only the chosen countries' servers", () => {
    const only = (countries: string[]) =>
      filterServers(placed, { ...DEFAULT_FILTERS, hasPlayers: false, countries }).map((r) => r.id);
    expect(only(["DE"])).toEqual(["1.1.1.1:2303", "3.3.3.3:2303"]);
    expect(only(["DE", "FR"])).toEqual(["1.1.1.1:2303", "2.2.2.2:2303", "3.3.3.3:2303"]);
    expect(only([])).toHaveLength(4);
  });

  it("puts every country in one continent", () => {
    const seen = Object.values(CONTINENTS).flat();
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true);
    expect(continentOfCountry("DE")).toBe("150");
    expect(continentOfCountry("US")).toBe("003");
  });

  it("shows a whole continent as one chip and many other countries as one", () => {
    const countries = [...CONTINENTS["009"], "DE", "FR", "US", "BR"];
    const chips = filterChips({ ...DEFAULT_FILTERS, hasPlayers: false, countries });
    expect(chips.map((chip) => chip.key)).toEqual(["continent:009", "countries"]);
    expect(chips[0].clear).toEqual({ countries: ["DE", "FR", "US", "BR"] });
    expect(chips[1].clear).toEqual({ countries: CONTINENTS["009"] });
    const few = filterChips({ ...DEFAULT_FILTERS, hasPlayers: false, countries: ["DE", "FR"] });
    expect(few.map((chip) => [chip.label, chip.clear])).toEqual([
      ["DE", { countries: ["FR"] }],
      ["FR", { countries: ["DE"] }],
    ]);
  });

  it("counts countries in the order of their names", () => {
    expect(countryCounts(placed, (code) => names[code])).toEqual([
      { value: "FR", count: 1 },
      { value: "DE", count: 2 },
    ]);
  });

  it("sorts countries by their names", () => {
    const sorted = sortServers(
      placed,
      { key: "country", descending: false },
      () => null,
      (code) => names[code],
    );
    expect(sorted.map((r) => r.id)).toEqual(["2.2.2.2:2303", "1.1.1.1:2303", "3.3.3.3:2303", "4.4.4.4:2303"]);
  });

  it("sorts servers with no country last either way", () => {
    for (const descending of [false, true])
      expect(sortServers(placed, { key: "country", descending }, () => null).at(-1)?.id).toBe("4.4.4.4:2303");
  });
});

describe("untilDayChange", () => {
  it("counts real minutes until night falls", () => {
    expect(untilDayChange("18:00", 1)).toEqual({ night: false, minutes: 120 });
    expect(untilDayChange("18:00", 4)).toEqual({ night: false, minutes: 30 });
  });

  it("counts until daybreak at night, across midnight", () => {
    expect(untilDayChange("22:30", 2)).toEqual({ night: true, minutes: 195 });
    expect(untilDayChange("04:59", null)).toEqual({ night: true, minutes: 1 });
  });

  it("moves the clock on by the time since the server reported it", () => {
    // Half an hour at 4x speed is two hours in game.
    expect(untilDayChange("18:00", 4, 30 * 60_000)).toEqual({ night: true, minutes: 135 });
  });

  it("gives up on a time it can't read", () => {
    expect(untilDayChange("", 1)).toBeNull();
  });
});

it("filters offline saved servers even when their previous ping still has players", () => {
  const stale = () => ({ pingMs: 15, offline: false, players: 20 });
  for (const flag of [{ hideOffline: true }, { hasPlayers: true }, { maxPing: 50 }]) {
    const filters = { ...DEFAULT_FILTERS, hasPlayers: false, ...flag };
    expect(filterServers(rows, filters, [], stale, null, new Set([rows[0].id]))).toEqual(rows.slice(1));
  }
});

it("combines player and password filters without changing server order", () => {
  const entry = fc.record({ players: fc.integer({ min: 0, max: 60 }), password: fc.boolean() });
  fc.assert(
    fc.property(fc.array(entry), fc.boolean(), fc.boolean(), (items, notFull, noPassword) => {
      const list = items.map((item, i) => server({ ...item, id: String(i) }));
      const actual = filterServers(list, { ...DEFAULT_FILTERS, hasPlayers: true, notFull, noPassword });
      expect(actual).toEqual(
        list.filter((row) => row.players > 0 && (!notFull || row.players < 60) && (!noPassword || !row.password)),
      );
    }),
  );
});
