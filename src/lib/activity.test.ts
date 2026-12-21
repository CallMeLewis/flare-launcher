import { it, expect } from "vitest";
import { checkWatch, HOUR, peaks, type Sample, type Watch } from "./activity";
import type { PingResult } from "@/hooks/use-pings";
const reply: PingResult = {
  at: 11,
  players: 12,
  maxPlayers: 60,
  offline: false,
  queue: 0,
  misses: 0,
  cached: false,
  estimated: false,
  pingMs: 30,
};
const slot: Watch = { name: "Test", kind: "slot", since: 10, offline: false };
it("requires a fresh reply with capacity and no queue", () => {
  for (const patch of [{ at: 9 }, { players: 60 }, { players: null }, { maxPlayers: null }, { queue: 1 }])
    expect(checkWatch(slot, { ...reply, ...patch })).toBe("waiting");
  expect(checkWatch(slot, reply)).toBe("notify");
});
it("requires an outage before a return alert", () => {
  const watch: Watch = { ...slot, kind: "online" };
  expect(checkWatch(watch, reply)).toBe("waiting");
  expect(checkWatch(watch, { ...reply, players: null })).toBe("waiting");
  expect(checkWatch(watch, { ...reply, players: null, offline: true })).toBe("offline");
  expect(checkWatch({ ...watch, offline: true }, reply)).toBe("notify");
});
it("keeps observed peaks and distinguishes empty servers from missing samples", () => {
  const now = 800 * HOUR;
  const history: { a: Sample[] } = {
    a: [
      [798, 0],
      [800, 9],
      [80, 99],
    ],
  };
  expect(
    peaks(history.a, 24, now)
      .slice(-3)
      .map((x) => x.players),
  ).toEqual([0, null, 9]);
  expect(peaks(history.a, 168, now).at(-1)?.players).toBe(9);
  expect(peaks(history.a, 720, now)).toHaveLength(30);
});
