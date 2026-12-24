import { expect, test } from "vitest";
import { filterServers, modCounts, NO_FILTERS, sortServers } from "./filter";
import type { ServerRow } from "./types";

// Reproducible distribution with mixed-case names, repeated countries and busy servers.
const countries = ["GB", "US", "DE", "FR", "AU", "CA", "NL", "ES"];
const rows = Array.from({ length: 10000 }, (_, index): ServerRow => {
  const n = (index * 7919) % 10000;
  return {
    id: "server-" + n,
    name: (n % 2 ? "Survival " : "survival ") + n,
    ip: "192.0.2.1",
    queryPort: 2303,
    gamePort: 2302,
    country: countries[n % countries.length],
    map: n % 3 ? "chernarusplus" : "enoch",
    players: n % 61,
    maxPlayers: 60,
    password: false,
    firstPersonOnly: false,
    official: false,
    verified: false,
    battlEye: true,
    version: "1.30",
    time: "12:00",
    timeAcceleration: null,
    modCount: 2,
    mods: [0, 1],
  };
});
test("profile server list", () => {
  function measure(label: string, run: () => unknown[]) {
    const times: number[] = [];
    for (let i = 0; i < 11; i++) {
      const start = performance.now();
      const result = run();
      times.push(performance.now() - start);
      expect(result.length).toBeGreaterThan(0);
    }
    console.log(label, times.sort((a, b) => a - b)[5].toFixed(2), "ms median");
  }
  // A long tail of Workshop items with common dependencies and duplicate names.
  const names = Array.from({ length: 20000 }, (_, i) => "Mod " + (i % 19000));
  const modded = rows.map((row, i) => ({
    ...row,
    modCount: 20,
    mods: Array.from({ length: 20 }, (_, j) => (j < 5 ? j : (i * 23 + j) % names.length)),
  }));
  for (const key of ["players", "name", "country"] as const) {
    measure("10k sort " + key, () => sortServers(rows, { key, descending: false }, () => null));
  }
  measure("10k search", () => filterServers(rows, { ...NO_FILTERS, search: "survival livonia" }, ["CF", "Map"]));
  measure("10k mod counts", () => modCounts(modded, names));
}, 30000);
