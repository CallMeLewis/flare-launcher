import { afterEach, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { activity, active, configureUsage, deleteUsage, launched, measure } from "./usage";
import { restoreSettings } from "./settings";

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
}));
afterEach(() => {
  configureUsage(false, false);
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});
it("starts with basic only and never restores extended alone", () => {
  expect(restoreSettings({})).toMatchObject({ basicStats: true, extendedStats: false });
  expect(restoreSettings({ basicStats: false, extendedStats: true }).extendedStats).toBe(false);
  expect(restoreSettings({ extendedStats: true }).extendedStats).toBe(false);
});
it("counts UTC Monday and month boundaries independently", () => {
  const sunday = Date.parse("2026-11-29") / 86400000;
  const days = { first: sunday, last: sunday };
  expect(activity(days, sunday)).toBeNull();
  expect(activity(days, sunday + 1)).toEqual({
    kind: "active",
    fresh: false,
    weekly: true,
    monthly: false,
    retention: 1,
  });
  expect(activity({ ...days, last: sunday + 1 }, sunday + 2)).toMatchObject({
    weekly: false,
    monthly: true,
    retention: 0,
  });
  for (const age of [7, 30]) expect(activity(days, sunday + age)?.retention).toBe(age);
});
function fixture() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, v: string) => store.set(key, v),
    removeItem: (key: string) => store.delete(key),
  });
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00Z"));
  return store;
}
it("counts once per day and once per playing week without linking basic events", async () => {
  const store = fixture();
  configureUsage(true, false);
  active();
  launched();
  launched();
  measure("failed");
  vi.advanceTimersByTime(61000);
  active();
  await vi.advanceTimersByTimeAsync(1);
  expect(vi.mocked(invoke).mock.calls.map((c) => c[1])).toEqual([
    { entry: { kind: "active", fresh: true, weekly: true, monthly: true, retention: 0 } },
    { entry: { kind: "launch", weekly: true } },
    { entry: { kind: "launch", weekly: false } },
  ]);
  expect(store.has("usageSecret")).toBe(false);
  configureUsage(false, true);
  launched();
  active();
  measure("launch");
  await vi.advanceTimersByTimeAsync(1);
  expect(invoke).toHaveBeenCalledTimes(3);
  expect(store.size).toBe(0);
});
it("retains the deletion credential on failure and removes it on successful retry", async () => {
  const store = fixture();
  configureUsage(true, true);
  await vi.advanceTimersByTimeAsync(1);
  const secret = store.get("usageSecret");
  expect(secret).toBeTruthy();
  expect(invoke).toHaveBeenCalledWith("send_usage", {
    entry: { kind: "extended", metric: "session", secret, value: 1 },
  });
  vi.mocked(invoke).mockRejectedValueOnce(new Error("offline"));
  await expect(deleteUsage()).rejects.toThrow("offline");
  expect(store.get("usageSecret")).toBe(secret);
  await deleteUsage();
  expect(invoke).toHaveBeenLastCalledWith("send_usage", { entry: { kind: "delete", secret } });
  expect(store.size).toBe(0);
});
