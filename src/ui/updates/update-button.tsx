import { useState } from "react";
import { Download, RefreshCw, RotateCw } from "lucide-react";
import "./update-button.css";
import { useFlare, type Translate } from "../lib/flare";
import { Button } from "../components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/tooltip";
import { updates } from "./api";
import { InstallUpdateDialog } from "./install-update-dialog";
import { releaseNoteItems } from "./notes";
import { ReleaseNotesList } from "./release-notes";
import type { UpdateStatus } from "./types";
import { useUpdateStatus } from "./use-update-status";

function label(status: UpdateStatus, t: Translate, appName: string, locale: string): string {
  switch (status.state) {
    case "checking":
      return t("Checking for updates…");
    case "available":
      return t("Download version {version}", { version: status.version });
    case "downloading":
      return t("Downloading update… {percent}%", { percent: Math.floor(status.percent) });
    case "ready":
      return status.installsOnClose
        ? t("Version {version} will install when you close {app}. Select to install it now.", {
            version: status.version,
            app: appName,
          })
        : t("Restart to update to version {version}", { version: status.version });
    case "error":
      return t("{error} Select to try again.", { error: t(status.message.message, status.message.values) });
    case "upToDate": {
      const time = new Date(status.checkedAt).toLocaleTimeString(locale, { timeStyle: "short" });
      return t("{app} is up to date (checked at {time}). Select to check again.", { app: appName, time });
    }
    default:
      return t("Check for updates");
  }
}

/** Title-bar update actions. Manual checks are always available in Settings. */
export function UpdateButton() {
  const { app, t, locale } = useFlare();
  const status = useUpdateStatus();
  // The version the install dialog was opened for. Once that version isn't the one ready to install, after a failed
  // install or a newer one replacing it, the dialog closes rather than coming back by itself for the next one.
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  // Manual checks live in Settings. Keep the title bar quiet until there is something to show.
  if (status.state === "unsupported" || status.state === "idle" || status.state === "upToDate") return null;

  const busy = status.state === "checking" || status.state === "downloading";
  const text = label(status, t, app.name, locale);
  // What the new version changes, shown with the label while it is on offer (hover or keyboard focus).
  const notes = "notes" in status ? releaseNoteItems(status.notes) : [];

  const percent = status.state === "downloading" ? Math.floor(Math.max(0, Math.min(100, status.percent))) : null;
  const caption =
    status.state === "available"
      ? t("Update available")
      : status.state === "ready"
        ? t("Restart to update")
        : percent !== null
          ? t("Downloading {percent}%", { percent })
          : status.state === "error"
            ? t("Try again")
            : t("Checking…");
  const Icon =
    status.state === "ready"
      ? RotateCw
      : status.state === "checking" || status.state === "error"
        ? RefreshCw
        : Download;

  function onClick() {
    if (busy) return;
    if (status.state === "available") void updates.download();
    else if (status.state === "ready") setConfirmFor(status.version);
    else void updates.check();
  }

  return (
    <>
      {/* A short delay so the release notes don't pop up while the pointer is just passing over. */}
      <Tooltip delayDuration={500}>
        <TooltipTrigger asChild>
          {/* aria-disabled rather than disabled while busy, so the tooltip still shows progress. */}
          <Button
            variant="ghost"
            size="sm"
            className="signal-update"
            data-phase={status.state}
            aria-label={caption}
            aria-description={text}
            aria-busy={busy}
            aria-disabled={busy || undefined}
            onClick={onClick}
          >
            {percent !== null && (
              <span className="signal-update-progress" aria-hidden style={{ transform: `scaleX(${percent / 100})` }} />
            )}
            <Icon aria-hidden className="size-4" />
            <span className="truncate tabular-nums">{caption}</span>
          </Button>
        </TooltipTrigger>
        {notes.length > 0 ? (
          // A card in the theme's colours rather than the inverted tooltip. No arrow, like the menus: the card sits
          // beside the button, and the arrow's tooltip colour would stand out against it.
          <TooltipContent
            side="bottom"
            align="end"
            className="block max-w-sm bg-popover px-3.5 py-3 text-popover-foreground shadow-md ring-1 ring-border **:data-[slot=tooltip-arrow]:invisible"
          >
            <p className="font-semibold">{text}</p>
            <p className="mt-2 font-medium opacity-80">{t("What's new")}</p>
            <ReleaseNotesList items={notes} className="mt-1 leading-relaxed" />
          </TooltipContent>
        ) : (
          <TooltipContent side="bottom">{text}</TooltipContent>
        )}
      </Tooltip>
      {/* Announces state changes without reading out every percent of the download. */}
      <span className="sr-only" aria-live="polite">
        {status.state === "downloading"
          ? t("Downloading update")
          : busy || status.state === "available" || status.state === "ready"
            ? text
            : ""}
      </span>

      {status.state === "ready" && (
        <InstallUpdateDialog
          version={status.version}
          open={confirmFor === status.version}
          onOpenChange={(open) => setConfirmFor(open ? status.version : null)}
        />
      )}
    </>
  );
}
