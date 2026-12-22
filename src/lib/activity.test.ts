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
  // Some servers omit the queue count even when they report free slots.
  expect(checkWatch(slot, { ...reply, queue: null })).toBe("notify");
});
it("requires an outage before a return alert", () => {
  const watch: Watch = { ...slot, kind: "online" };
  expect(checkWatch(watch, reply)).toBe("waiting");
  expect(checkWatch(watch, { ...reply, players: null })).toBe("waiting");
  expect(checkWatch(watch, { ...reply, players: null, offline: true })).toBe("offline");
  expect(checkWatch({ ...watch, offline: true }, reply)).toBe("notify");
});
it("ignores stale outages and replies from before the alert was armed", () => {
  const watch: Watch = { ...slot, kind: "online" };
  for (const at of [watch.since - 1, watch.since]) {
    expect(checkWatch(watch, { ...reply, at, players: null, offline: true })).toBe("waiting");
    expect(checkWatch({ ...watch, offline: true }, { ...reply, at })).toBe("waiting");
    expect(checkWatch(slot, { ...reply, at })).toBe("waiting");
  }
});

it.each([
  [24, 1],
  [168, 6],
  [720, 24],
])("groups the last %i hours into complete, ordered chart intervals", (hours, width) => {
  const end = 500000;
  const first = end - hours + 1;
  // The server returns newest first. Leave one interval empty and one observed at zero.
  const samples: Sample[] = [
    [end + 1, 250],
    [end, 21],
    [first + 2 * width, 0],
    [first + width - 1, 15],
    [first - 1, 250],
  ];
  if (width > 1) samples.splice(2, 0, [end - width + 1, 32]);
  const chart = peaks(samples, hours, end * HOUR + HOUR - 1);
  expect(chart).toHaveLength(hours / width);
  expect(chart.slice(0, 3)).toEqual([
    { at: first * HOUR, players: 15 },
    { at: (first + width) * HOUR, players: null },
    { at: (first + 2 * width) * HOUR, players: 0 },
  ]);
  expect(chart.at(-1)).toEqual({ at: (end - width + 1) * HOUR, players: width === 1 ? 21 : 32 });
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
