import type { backend } from "./backend";
import type { ModProgress, Settings } from "./types";

/** Wait for Steam to start without losing the player's original operation. */
export async function ensureSteam(
  api: { running: () => Promise<boolean>; offer: () => Promise<boolean>; open: () => Promise<void> },
  cancelled: () => boolean,
): Promise<"ready" | "cancelled" | "timeout"> {
  if (await api.running()) return cancelled() ? "cancelled" : "ready";
  if (cancelled() || !(await api.offer()) || cancelled()) return "cancelled";
  await api.open();
  for (let poll = 0; poll < 40; poll++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (cancelled()) return "cancelled";
    if (await api.running()) return cancelled() ? "cancelled" : "ready";
  }
  return "timeout";
}

// A Steam completion may already be on its way when the player cancels. Remember
// cancellation here too, so that completion can never start DayZ.
export function createDownloads(api: Pick<typeof backend, "downloadMods" | "cancelModDownload">) {
  let active: { cancelled: boolean } | undefined;
  return {
    async run(ids: number[], report: (progress: ModProgress[]) => void) {
      const job = { cancelled: false };
      active = job;
      try {
        const finished = await api.downloadMods(
          ids,
          (progress) => {
            if (active === job && !job.cancelled) report(progress);
          },
          () => job.cancelled,
        );
        if (finished === null) return null;
        return finished && !job.cancelled;
      } finally {
        active = undefined;
      }
    },
    cancel() {
      if (!active || active.cancelled) return;
      active.cancelled = true;
      void api.cancelModDownload().catch(() => {});
    },
  };
}

export async function waitForStart(api: Pick<typeof backend, "waitForGame">, afterLaunch: Settings["afterLaunch"]) {
  return (await api.waitForGame(90)) ? afterLaunch : "slow";
}
