import { expect, test } from "vitest";
import { filterServers, NO_FILTERS, sortServers } from "./filter";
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
  function measure(label: string, run: () => ServerRow[]) {
    const times: number[] = [];
    for (let i = 0; i < 11; i++) {
      const start = performance.now();
      const result = run();
      times.push(performance.now() - start);
      expect(result.length).toBeGreaterThan(0);
    }
    console.log(label, times.sort((a, b) => a - b)[5].toFixed(2), "ms median");
  }
  for (const key of ["players", "name", "country"] as const) {
    measure("10k sort " + key, () => sortServers(rows, { key, descending: false }, () => null));
  }
  measure("10k search", () => filterServers(rows, { ...NO_FILTERS, search: "survival livonia" }, ["CF", "Map"]));
}, 30000);
