import { invoke, isTauri } from "@tauri-apps/api/core";
import { storedValue, storeValue } from "../hooks/use-stored-state";

const DAY = 86400000;
const historyKey = "usageDays";
const credential = "usageSecret";
type Days = { first: number; last: number; played?: number };
const week = (day: number) => Math.floor((day + 3) / 7);
const month = (day: number) => new Date(day * DAY).toISOString().slice(0, 7);

export function activity(previous: Days | null, today: number) {
  if (previous && previous.last >= today) return null;
  const age = previous ? today - previous.first : 0;
  return {
    kind: "active",
    fresh: !previous,
    weekly: !previous || week(previous.last) !== week(today),
    monthly: !previous || month(previous.last) !== month(today),
    retention: [1, 7, 30].includes(age) ? age : 0,
  };
}
function readDays(): Days | null {
  try {
    const d = JSON.parse(storedValue(historyKey) ?? "null");
    if (
      d &&
      Number.isSafeInteger(d.first) &&
      Number.isSafeInteger(d.last) &&
      d.first >= 0 &&
      d.first <= d.last &&
      d.last < 100000
    )
      return { first: d.first, last: d.last, played: typeof d.played === "number" ? d.played : undefined };
  } catch {
    /* Reset damaged local counters. */
  }
  return null;
}
function save(days: Days) {
  const value = JSON.stringify(days);
  storeValue(historyKey, value);
  return storedValue(historyKey) === value;
}

let basic = false;
let extended = false;
let session = false;
let lastMinute = -1;
let pending = Promise.resolve();
let generation = 0;
function submit(entry: Record<string, unknown>) {
  const current = generation;
  pending = pending
    .then(async () => {
      if (current === generation) await invoke("send_usage", { entry });
    })
    .catch(() => {
      /* Best effort. Never hold up a game or retry an ambiguous write. */
    });
}

type Metric =
  | "session"
  | "minute"
  | "launch"
  | "slow"
  | "failed"
  | "download"
  | "downloadFailed"
  | "verify"
  | "verifyFailed"
  | "list"
  | "listFailed"
  | "all"
  | "favourites"
  | "recent"
  | "lan"
  | "mods";
export function measure(metric: Metric, value = 1) {
  if (!extended) return;
  const secret = storedValue(credential);
  if (secret) submit({ kind: "extended", secret, metric, value: Math.max(1, Math.min(300000, Math.round(value))) });
}
export function active() {
  if (!basic) return;
  const now = Date.now();
  const minute = Math.floor(now / 60000);
  if (lastMinute === minute) return;
  lastMinute = minute;
  const today = Math.floor(now / DAY);
  const d = readDays();
  const entry = activity(d, today);
  if (entry && save({ first: d?.first ?? today, last: today, played: d?.played })) submit(entry);
  measure("minute");
}
export function launched() {
  if (!basic) return;
  active();
  const d = readDays();
  const today = Math.floor(Date.now() / DAY);
  const weekly = !!d && (d.played === undefined || week(d.played) !== week(today)) && save({ ...d, played: today });
  submit({ kind: "launch", weekly });
  measure("launch");
}

export function configureUsage(enabled: boolean, details: boolean) {
  if (!isTauri()) return;
  if (!enabled || (extended && !details)) generation++;
  basic = enabled;
  extended = basic && details;
  if (!basic) {
    storeValue(historyKey, null);
    lastMinute = -1;
    return;
  }
  if (extended && !storedValue(credential)) {
    try {
      storeValue(credential, crypto.randomUUID());
    } catch {
      extended = false;
    }
  }
  active();
  if (extended && !session) {
    session = true;
    measure("session");
  }
}

// Give automatic close a bounded chance to deliver the detected start.
export async function finishUsage() {
  if (basic) await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 750))]);
}

export function hasUsageData() {
  return !!storedValue(credential);
}
export async function deleteUsage() {
  configureUsage(false, false);
  await pending;
  const secret = storedValue(credential);
  if (secret) await invoke("send_usage", { entry: { kind: "delete", secret } });
  storeValue(credential, null);
  session = false;
}
