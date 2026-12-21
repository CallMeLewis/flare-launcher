import { expect, it, vi } from "vitest";
import type { backend } from "./backend";
import { createDownloads, waitForStart } from "./play";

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
