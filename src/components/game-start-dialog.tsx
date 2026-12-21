import { mapArtwork } from "@/lib/map-artwork";
import { useEffect } from "react";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/ui/components/dialog";
import { openReport } from "@/lib/report";
import type { ServerRow } from "@/lib/types";

/**
 * DayZ starting for a server, once its mods are ready. The launcher can follow it until the game opens; loading and
 * joining happen inside the game, where only DayZ's own loading screen shows how far it has got.
 */
export type GameStart = {
  server: ServerRow;
  modCount: number;
  /** `slow` when the game hasn't opened in time, `failed` when it couldn't be started. */
  stage: "starting" | "running" | "slow" | "failed";
  error?: string;
  /** What the failed command rejected with, for a problem report. */
  failure?: unknown;
};

/** How long the finished dialog stays up before closing itself. */
const CLOSE_AFTER_MS = 4000;

export function GameStartDialog({
  start,
  onClose,
  onOpenFolders,
}: {
  start: GameStart | null;
  onClose: () => void;
  onOpenFolders: () => void;
}) {
  const { t } = useLingui();
  const stage = start?.stage;
  useEffect(() => {
    if (stage !== "running") return;
    const timer = setTimeout(onClose, CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [stage, onClose]);

  if (!start) return null;
  const { server, modCount } = start;
  const failed = stage === "failed";
  const running = stage === "running";
  const report = () => {
    onClose();
    openReport(failed ? "join" : "slowStart", start.failure ?? null);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="signal-dialog signal-start" data-stage={stage}>
        <DialogTitle>{failed ? t`DayZ couldn’t start` : running ? t`DayZ is running` : t`Starting DayZ`}</DialogTitle>
        {failed ? (
          <>
            <DialogDescription className="selectable break-words" role="alert">
              {start.error || t`Couldn't start DayZ`}
            </DialogDescription>
            <p className="text-muted-foreground">
              <Trans>Check the DayZ folder in Settings, then try launching again.</Trans>
            </p>
            <p className="text-muted-foreground">
              <Trans>Your selected server and downloaded mods are still available.</Trans>
            </p>
            <DialogFooter>
              <Button className="signal-control mr-auto" variant="secondary" onClick={report}>
                <Trans>Send report</Trans>
              </Button>
              <Button
                className="signal-control"
                onClick={() => {
                  onClose();
                  onOpenFolders();
                }}
              >
                <Trans>Open folder settings</Trans>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="signal-art" style={mapArtwork(server.map, "launch")} aria-hidden />
            <p className="signal-start-name font-semibold break-words">{server.name}</p>
            <DialogDescription className="sr-only">
              {server.ip}:{server.gamePort}
            </DialogDescription>
            <div aria-live="polite" className="signal-start-status">
              {running ? (
                <p className="text-muted-foreground">
                  <Trans>Continue joining the server in DayZ.</Trans>
                </p>
              ) : (
                <>
                  <p className="text-success">
                    <span aria-hidden>✓ &nbsp;</span>
                    {modCount === 0
                      ? t`This server doesn't need any mods.`
                      : t`${plural(modCount, { one: "# mod ready", other: "All # mods ready" })}`}
                  </p>
                  {stage === "slow" ? (
                    <p className="text-warning">
                      <Trans>DayZ hasn’t opened yet. Check Steam for a message if it takes longer than usual.</Trans>
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      <span aria-hidden>◷ &nbsp;</span>
                      <Trans>Waiting for DayZ to open</Trans>
                    </p>
                  )}
                </>
              )}
            </div>
            <DialogFooter>
              {stage === "slow" && (
                <Button className="signal-control mr-auto" variant="secondary" onClick={report}>
                  <Trans>Send report</Trans>
                </Button>
              )}
              {stage === "starting" && (
                <p className="mr-auto text-muted-foreground">
                  <Trans>Joining continues inside DayZ.</Trans>
                </p>
              )}
              <Button className="signal-control" variant={running ? "default" : "ghost"} onClick={onClose}>
                {stage === "starting" ? t`Hide` : t`Close`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
