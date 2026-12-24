import { expect, it, vi } from "vitest";
import type { backend } from "./backend";
import { createDownloads, ensureSteam, waitForStart } from "./play";

function steam() {
  return {
    running: vi.fn<() => Promise<boolean>>(async () => false),
    offer: vi.fn<() => Promise<boolean>>(async () => true),
    open: vi.fn<() => Promise<void>>(async () => {}),
  };
}

it("uses a running Steam directly and honours a declined start", async () => {
  const api = steam();
  api.running.mockResolvedValueOnce(true);
  expect(await ensureSteam(api, () => false)).toBe("ready");
  expect(api.offer).not.toHaveBeenCalled();
  api.offer.mockResolvedValueOnce(false);
  expect(await ensureSteam(api, () => false)).toBe("cancelled");
  expect(api.open).not.toHaveBeenCalled();
});

it("opens Steam once, waits for startup and bounds the wait", async () => {
  vi.useFakeTimers();
  try {
    const api = steam();
    api.running.mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const ready = ensureSteam(api, () => false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await ready).toBe("ready");
    expect(api.open).toHaveBeenCalledOnce();
    const stalled = ensureSteam(api, () => false);
    await vi.advanceTimersByTimeAsync(20000);
    expect(await stalled).toBe("timeout");
  } finally {
    vi.useRealTimers();
  }
});

it("doesn't resume a cancelled join when Steam starts", async () => {
  const api = steam();
  const start = vi.fn<() => void>();
  const downloads = createDownloads({
    cancelModDownload: async () => {},
    downloadMods: async (_, __, cancelled) => {
      if ((await ensureSteam(api, cancelled)) !== "ready") return null;
      start();
      return true;
    },
  });
  api.offer.mockImplementationOnce(async () => {
    downloads.cancel();
    return true;
  });
  expect(await downloads.run([42], vi.fn<() => void>())).toBeNull();
  expect(api.open).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
});

it.each(["close", "minimise", "keep"] as const)("only applies %s once DayZ is running", async (action) => {
  const waitForGame = vi.fn<typeof backend.waitForGame>().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect(await waitForStart({ waitForGame }, action)).toBe("slow");
  expect(await waitForStart({ waitForGame }, action)).toBe(action);
});

it("honours cancellation even if Steam has already finished and ignores late progress", async () => {
  const cancelModDownload = vi.fn<typeof backend.cancelModDownload>(async () => {});
  const downloadMods = vi.fn<typeof backend.downloadMods>(async () => true);
  const downloads = createDownloads({ downloadMods, cancelModDownload });
  const report = vi.fn<() => void>();
  const first = downloads.run([1], report);
  downloads.cancel();
  expect(await first).toBe(false);
  expect(cancelModDownload).toHaveBeenCalledOnce();
  const next = downloads.run([2], report);
  const [, late] = downloadMods.mock.calls[0];
  late([]);
  expect(report).not.toHaveBeenCalled();
  expect(await next).toBe(true);
});
