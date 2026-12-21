import type { PingResult } from "@/hooks/use-pings";

export const HOUR = 3600000;
export type Sample = [number, number];
export type AlertKind = "slot" | "online";
export type Watch = { name: string; kind: AlertKind; since: number; offline: boolean };

// Only answers received after the user armed the alert count.
export function checkWatch(watch: Watch, ping: PingResult) {
  if (ping.at <= watch.since) return "waiting";
  if (ping.players === null) return ping.offline ? "offline" : "waiting";
  if (watch.kind === "online") return watch.offline ? "notify" : "waiting";
  return ping.maxPlayers !== null && ping.players < ping.maxPlayers && !ping.queue ? "notify" : "waiting";
}

export function peaks(samples: Sample[], hours: number, now: number) {
  const width = hours === 24 ? 1 : hours === 168 ? 6 : 24;
  const start = Math.floor(now / HOUR) - hours + 1;
  const bins = Array<number | null>(hours / width).fill(null);
  for (const [hour, value] of samples) {
    const i = Math.floor((hour - start) / width);
    if (i >= 0 && i < bins.length) bins[i] = Math.max(bins[i] ?? 0, value);
  }
  return bins.map((players, i) => ({ at: (start + i * width) * HOUR, players }));
}
