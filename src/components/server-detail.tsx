import { mapArtwork } from "@/lib/map-artwork";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import {
  BadgeCheck,
  Check,
  Download,
  Eye,
  Gauge,
  Globe,
  MapPin,
  ShieldCheck,
  Tag,
  CircleAlert,
  CircleX,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { MapCountDialog } from "@/components/map-count-dialog";
import { PingValue, QueueValue } from "@/components/server-table";
import { DAWN, DUSK, compareGameVersions, livePlayers, parseGameVersion, untilDayChange } from "@/lib/filter";
import { Button } from "@/ui/components/button";
import { Progress } from "@/ui/components/progress";
import { Skeleton } from "@/ui/components/skeleton";
import { useLowMapCount } from "@/hooks/use-low-map-count";
import type { PingResult } from "@/hooks/use-pings";
import { backend, errorMessage } from "@/lib/backend";
import { countryName } from "@/lib/countries";
import {
  downloadBytes,
  downloadFraction,
  downloadRate,
  remainingTime,
  formatAgo,
  formatBytes,
  formatMinutes,
  joinAddress,
} from "@/lib/format";
import { copyJoinLink } from "@/lib/share";
import { mapName } from "@/lib/maps";
import type { Install, Mod, ModProgress, PlayJob, ServerModCheck, ServerRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import "./server-detail.css";

type Props = {
  server: ServerRow;
  liveQueries: boolean;
  ping: PingResult | undefined;
  /**
   * Why the server looks offline: missing from the server list, or listed but not answering. A listed server may
   * just be restarting, so it can still be joined.
   */
  offline: "unlisted" | "not-answering" | null;
  /** `null` when DayZ could not be located, so mods cannot be checked. */
  install: Install | null;
  dayzDir: string;
  favourite: boolean;
  onToggleFavourite: (id: string) => void;
  /** The join in progress for this server, if there is one. */
  job: PlayJob | null;
  /** True while any server is being joined, so a second join can't start. */
  busy: boolean;
  /** Changes when mods finish downloading, to re-check what is installed. */
  installVersion: number;
  onPlay: (server: ServerRow) => void;
  /** Downloads the missing mods without starting the game. */
  onLoad: (server: ServerRow) => void;
  onCancelDownload: () => void;
  onOpenSettings: () => void;
  /** Asks the server for its players and queue again. */
  onRefreshPlayers: (id: string) => void;
};

/** How often to ask a server again while it runs a different version of a mod. */
const DIFFERING_RECHECK_MS = 60_000;

/** Whether two lists hold the same mods in the same order. Sources can name a mod differently without it changing. */
function sameMods(a: Mod[] | null, b: Mod[]) {
  return a !== null && a.length === b.length && a.every((mod, i) => mod.steamWorkshopId === b[i].steamWorkshopId);
}

export function ServerDetail({
  server,
  liveQueries,
  ping,
  offline,
  install,
  dayzDir,
  favourite,
  onToggleFavourite,
  job,
  busy,
  installVersion,
  onPlay,
  onLoad,
  onCancelDownload,
  onOpenSettings,
  onRefreshPlayers,
}: Props) {
  const { t, i18n } = useLingui();
  const [expanded, setExpanded] = useState(false);
  const [previewLimit, setPreviewLimit] = useState(1);
  const measurePreviews = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    // Reserve room for the remaining count, then budget for a name and size per mod.
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      const limit = Math.max(1, Math.min(3, Math.floor((entry.contentRect.width - 48) / 210)));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPreviewLimit(limit));
    });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  const detailsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded) detailsRef.current?.focus({ preventScroll: true });
  }, [expanded]);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [mods, setMods] = useState<Mod[] | null>(null);
  const [installed, setInstalled] = useState<ReadonlySet<number> | null>(null);
  // The size of each mod on the Workshop, and which installed ones are out of date, to say what joining downloads.
  const [sizes, setSizes] = useState<Record<number, number>>({});
  const [outdated, setOutdated] = useState<ReadonlySet<number>>(new Set());
  // Up-to-date mods the server runs a different version of, with when each was updated on the Workshop. The server
  // hasn't downloaded the update, or hasn't restarted since.
  const [differing, setDiffering] = useState<ReadonlyMap<number, number | null>>(new Map());
  // The mod list couldn't be loaded; bumping modsAttempt loads it again.
  const [modsFailed, setModsFailed] = useState(false);
  const [modsAttempt, setModsAttempt] = useState(0);
  // Which mods are installed couldn't be checked. Play still works: joining checks the mods again.
  const [checkFailed, setCheckFailed] = useState(false);
  const [unverified, setUnverified] = useState<ReadonlySet<number>>(new Set());
  const [unreadable, setUnreadable] = useState<ReadonlySet<number>>(new Set());
  const [serverCheck, setServerCheck] = useState<"pending" | "confirmed" | "cached">("pending");
  // When this copy of the server arrived, and the time now, to work out how far its clock has moved on since.
  const [receivedAt, setReceivedAt] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  const lowMapCount = useLowMapCount();
  const serverVersion = parseGameVersion(server.version) ? server.version : "";
  const gameVersion = install?.gameVersion ?? null;
  const versionDiffers = compareGameVersions(serverVersion, gameVersion);
  // A version mismatch needs a warning before the player launches.
  const wrongVersion = versionDiffers === -1 || versionDiffers === 1;
  const [mapCountOpen, setMapCountOpen] = useState(false);
  // Shows on the address for a moment after copying it.
  const [copied, setCopied] = useState(false);
  // While the refresh button is asking the server again.
  const [refreshing, setRefreshing] = useState(false);

  const unlisted = offline === "unlisted";
  const canCheckMods = install !== null && !unlisted;

  // Only the latest check of which mods are installed counts, so a slow answer for the server selected before can't
  // overwrite this one's.
  const latestCheck = useRef(0);

  // The mods on show, and what they were loaded from the server list for: which server, which attempt and whether
  // it was listed. A refresh of the same server doesn't load them again: checkMods asks the server itself, so the
  // panel keeps what's on show until it answers instead of blanking.
  const shown = useRef<{ id: string; loaded: string; mods: Mod[] | null }>({ id: "", loaded: "", mods: null });

  /** Shows a list of the server's mods. A different list clears what was found about the old one. */
  const showMods = useCallback((list: Mod[]) => {
    if (sameMods(shown.current.mods, list)) return;
    shown.current.mods = list;
    setUnverified(new Set());
    setUnreadable(new Set());
    setCheckFailed(false);
    setMods(list);
    setInstalled(null);
    setSizes({});
    setOutdated(new Set());
    setDiffering(new Map());
  }, []);

  useEffect(() => {
    const loaded = `${modsAttempt}:${unlisted}`;
    const current = () => shown.current.id === server.id && shown.current.loaded === loaded;
    if (current()) return;
    latestCheck.current += 1;
    shown.current = { id: server.id, loaded, mods: null };
    setMods(null);
    setInstalled(null);
    setSizes({});
    setOutdated(new Set());
    setDiffering(new Map());
    setModsFailed(false);
    setCheckFailed(false);
    setUnverified(new Set());
    setUnreadable(new Set());
    setServerCheck("pending");
    // Only the server list knows a server's mods.
    if (unlisted) return;
    // Not cancelled when the effect cleans up, which development runs do straight away: an answer counts as long as
    // it's still for the server and attempt on show.
    backend
      .serverMods(server.id)
      .then((list) => current() && showMods(list))
      .catch(() => {
        if (!current()) return;
        showMods([]);
        setModsFailed(true);
      });
  }, [server.id, modsAttempt, unlisted, showMods]);

  useEffect(() => {
    setReceivedAt(Date.now());
    setNow(Date.now());
  }, [server]);

  useEffect(() => {
    setCopied(false);
  }, [server.id]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (unlisted || !server.time) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => setNow(Date.now());
    const sync = () => {
      clearInterval(timer);
      if (!document.hidden) {
        update();
        timer = setInterval(update, 30_000);
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      clearInterval(timer);
    };
  }, [unlisted, server.time]);

  /** Takes in what the server said about its own mods: which it runs now, and which differ from the copies here. */
  const takeAnswer = useCallback(
    (check: number, serverId: string, found: ServerModCheck) => {
      if (check !== latestCheck.current) return;
      setServerCheck(found.mods ? "confirmed" : "cached");
      if (found.mods) {
        setModsFailed(false);
        // Different from the list on show when the server changed its mods since the list was made. Showing them
        // checks them again.
        showMods(found.mods);
      } else {
        // The server didn't answer, so the list is all there is to go on. It may have changed with a refresh.
        backend
          .serverMods(serverId)
          .then((list) => check === latestCheck.current && showMods(list))
          .catch(() => {});
      }
      setUnreadable(new Set(found.unreadable));
      setDiffering(new Map(found.differing.map((m) => [m.id, m.updatedAt])));
    },
    [showMods],
  );

  const checkMods = useCallback(
    async (manual = false) => {
      if (!mods || unlisted || shown.current.id !== server.id || shown.current.mods !== mods) return;
      const check = ++latestCheck.current;
      const direct = manual || liveQueries;
      setServerCheck(direct ? "pending" : "cached");
      // Asks the server, so it can be slow: Play doesn't wait for it.
      const asked = direct
        ? backend
            .checkServerMods(dayzDir, server.id)
            .catch(() => ({ mods: null, differing: [], unreadable: [] }))
            .then((found) => takeAnswer(check, server.id, found))
        : Promise.resolve();
      if (!canCheckMods) return asked;
      const found = await backend
        .installedMods(
          dayzDir,
          mods.map((mod) => mod.steamWorkshopId),
          manual,
        )
        .catch(() => null);
      if (check === latestCheck.current) {
        setCheckFailed(!found);
        setUnverified(new Set(found?.unverified));
        if (found) {
          setInstalled(new Set(found.installed));
          setOutdated(new Set(found.outdated));
          setSizes(found.sizes);
        }
      }
      await asked;
    },
    [liveQueries, server, mods, unlisted, canCheckMods, dayzDir, takeAnswer],
  );

  // Also re-check when the window regains focus, in case mods changed in Steam.
  useEffect(() => {
    const recheck = () => void checkMods();
    // Skip rows the player passes through while navigating with the keyboard.
    const generation = latestCheck.current;
    const timer = setTimeout(() => {
      if (generation === latestCheck.current) recheck();
    }, 200);
    const focus = () => {
      clearTimeout(timer);
      recheck();
    };
    window.addEventListener("focus", focus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
    };
  }, [checkMods, installVersion]);

  /** Asks the server again for its players, queue and mods, and checks the mods here against them. */
  async function refresh() {
    onRefreshPlayers(server.id);
    setRefreshing(true);
    try {
      await checkMods(true);
    } finally {
      setRefreshing(false);
    }
  }

  // While the server runs a different version, ask again every minute, so the warning goes once it updates and restarts.
  const anyDiffering = differing.size > 0;
  useEffect(() => {
    if (!liveQueries || !anyDiffering || unlisted) return;
    const timer = setInterval(() => {
      const check = latestCheck.current;
      backend
        .checkServerMods(dayzDir, server.id)
        .catch(() => ({ mods: null, differing: [], unreadable: [] }))
        .then((found) => takeAnswer(check, server.id, found));
    }, DIFFERING_RECHECK_MS);
    return () => clearInterval(timer);
  }, [liveQueries, anyDiffering, unlisted, dayzDir, server.id, takeAnswer]);

  const downloading = job?.phase === "downloading" ? job.progress : null;
  const progressById = useMemo(() => new Map(downloading?.map((p) => [p.id, p])), [downloading]);

  const toDownload = mods && installed ? mods.filter((mod) => !installed.has(mod.steamWorkshopId)) : [];
  const missing = toDownload.length;
  // Only given when the Workshop said how big every one is, so the total is never short.
  const downloadSize = toDownload.every((mod) => sizes[mod.steamWorkshopId] !== undefined)
    ? formatBytes(
        toDownload.reduce((sum, mod) => sum + sizes[mod.steamWorkshopId], 0),
        "total",
      )
    : null;
  // An update downloads only what changed, so the Workshop's size is the most it can be.
  const updating = toDownload.some((mod) => outdated.has(mod.steamWorkshopId));
  // A mod still to download is counted as missing, not as differing.
  const differs = (id: number) => differing.has(id) && installed?.has(id) === true;
  const differingCount = mods ? mods.filter((mod) => differs(mod.steamWorkshopId)).length : 0;
  const checking = canCheckMods && !checkFailed && (mods === null || (mods.length > 0 && installed === null));
  // Read down each column, keeping missing and mismatched mods at the top.
  const orderedMods =
    mods && installed && (missing || differingCount)
      ? [
          ...toDownload,
          ...mods.filter((mod) => differs(mod.steamWorkshopId)),
          ...mods.filter((mod) => installed.has(mod.steamWorkshopId) && !differs(mod.steamWorkshopId)),
        ]
      : mods;
  const modCount = mods?.length ?? server.modCount;
  const installedCount = modCount - missing;
  const vanilla = !unlisted && !modsFailed && mods?.length === 0;
  const incomplete = unverified.size > 0 || (canCheckMods && unreadable.size > 0);
  const warning =
    serverCheck === "cached" ? t`Server mod list unconfirmed` : incomplete ? t`Mod versions unconfirmed` : null;
  const modSummary = checking ? (
    t`Checking mods`
  ) : modsFailed ? (
    t`Couldn't load this server's mods.`
  ) : mods?.length === 0 && serverCheck !== "confirmed" ? (
    (warning ?? t`Checking mods`)
  ) : mods?.length === 0 ? (
    t`This is a vanilla server. No mods needed.`
  ) : checkFailed ? (
    t`Couldn't check your mods`
  ) : !installed || !mods ? (
    t`${plural(modCount, { one: "# mod", other: "# mods" })}`
  ) : missing ? (
    <>
      {t`${plural(installedCount, { one: "# installed", other: "# installed" })}`}{" "}
      <span aria-hidden>&nbsp;·&nbsp;</span>{" "}
      {updating
        ? t`${plural(missing, { one: "# to download", other: "# to download" })}`
        : t`${plural(missing, { one: "# missing", other: "# missing" })}`}
    </>
  ) : differingCount ? (
    t`${plural(differingCount, { one: "# differs from the server", other: "# differ from the server" })}`
  ) : (
    (warning ?? (serverCheck === "pending" ? t`Checking mods` : t`All up to date`))
  );
  const sizeLabel =
    missing === 0 ? null : downloadSize === null ? t`Size unknown` : updating ? t`up to ${downloadSize}` : downloadSize;
  const closeDetails = () => {
    setExpanded(false);
    toggleRef.current?.focus({ preventScroll: true });
  };
  const modSize = (id: number) => {
    const bytes = sizes[id];
    if (bytes === undefined) return null;
    return outdated.has(id) ? t`up to ${formatBytes(bytes, "compact")}` : formatBytes(bytes, "compact");
  };
  const modRow = (mod: Mod) => (
    <ModRow
      key={mod.steamWorkshopId || mod.name}
      mod={mod}
      size={modSize(mod.steamWorkshopId)}
      installed={installed ? installed.has(mod.steamWorkshopId) : null}
      differs={differs(mod.steamWorkshopId)}
      unverified={unverified.has(mod.steamWorkshopId) || unreadable.has(mod.steamWorkshopId)}
      updatedAt={differing.get(mod.steamWorkshopId) ?? null}
      progress={progressById.get(mod.steamWorkshopId)}
    />
  );
  const address = joinAddress(server);
  const { players, maxPlayers } = livePlayers(server, ping);
  const queue = offline === null && ping?.queue ? ping.queue : 0;
  const canPlay = canCheckMods && !checking && !busy;
  const speed = server.timeAcceleration ? i18n.number(server.timeAcceleration) : "";
  // What an unlisted server last reported is long out of date.
  const dayChange = unlisted ? null : untilDayChange(server.time, server.timeAcceleration, now - receivedAt);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      toast.error(t`Couldn't copy the address`);
    }
  }

  return (
    <aside
      aria-label={t`Server details`}
      data-expanded={expanded}
      className="signal-server relative shrink-0 bg-card dark:bg-[#1a1816]"
      onKeyDown={(event) => {
        if (expanded && event.key === "Escape" && !event.defaultPrevented) {
          closeDetails();
        }
      }}
    >
      <div className="max-h-[24vh] overflow-auto empty:hidden [&>*]:mx-4 [&>*]:my-2">
        {offline && (
          <Notice>
            {unlisted
              ? t`This server isn't in the server list right now, so it's probably offline.`
              : t`This server isn't answering, so it's probably offline or restarting. You can still try to join.`}
          </Notice>
        )}
        {expanded && liveQueries && !unlisted && !downloading && serverCheck === "cached" && (
          <Notice>{t`The server didn't confirm its mods. Using the last known list. Refresh this server to try again.`}</Notice>
        )}
        {expanded && !unlisted && !downloading && unverified.size > 0 && (
          <Notice>{t`Some installed versions couldn't be checked against the Workshop. You can still join.`}</Notice>
        )}
        {versionDiffers === -1 && (
          <Notice>
            {t`This server runs an older version of DayZ (${serverVersion}) than this computer (${gameVersion}). It's likely to turn you away until it updates.`}
          </Notice>
        )}
        {versionDiffers === 1 && (
          <Notice>
            {t`This server runs a newer version of DayZ (${serverVersion}) than this computer (${gameVersion}). Update DayZ in Steam, then join.`}
          </Notice>
        )}
        {differingCount > 0 && !downloading && !incomplete && (
          <Notice>
            {t`${plural(differingCount, {
              one: "The server doesn't have the latest version of # mod. You can usually still join, but it may not work as it should until the server updates.",
              other:
                "The server doesn't have the latest version of # mods. You can usually still join, but they may not work as they should until the server updates.",
            })}`}
          </Notice>
        )}
        {lowMapCount.limit !== null && (
          <Notice>
            <Trans>
              DayZ may freeze on this computer because a system memory setting is too low.{" "}
              <button
                type="button"
                onClick={() => setMapCountOpen(true)}
                className="font-medium text-foreground underline underline-offset-2"
              >
                How to fix it
              </button>
            </Trans>
          </Notice>
        )}
        {lowMapCount.limit !== null && (
          <MapCountDialog
            limit={lowMapCount.limit}
            open={mapCountOpen}
            onOpenChange={setMapCountOpen}
            onDismiss={lowMapCount.dismiss}
          />
        )}
        {install === null && (
          <Notice>
            <Trans>
              DayZ wasn't found on this computer.{" "}
              <button
                type="button"
                onClick={onOpenSettings}
                className="font-medium text-foreground underline underline-offset-2"
              >
                Set the DayZ folder
              </button>{" "}
              to play.
            </Trans>
          </Notice>
        )}
      </div>
      <footer className="signal-deck relative grid items-center">
        <div
          className="signal-art row-span-2 self-stretch max-xl:hidden"
          style={mapArtwork(server.map, expanded ? "detail" : "wide")}
          aria-hidden
        />
        <div className="signal-identity flex min-w-0 flex-col">
          <div className="flex min-w-0 items-center gap-3">
            <h2 title={server.name} className="truncate font-semibold">
              {server.name}
            </h2>
            <div className="signal-map-label flex shrink-0 items-center">
              <button
                type="button"
                className="signal-deck-star flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-pressed={favourite}
                aria-label={favourite ? t`Remove from favourites` : t`Add to favourites`}
                onClick={() => onToggleFavourite(server.id)}
              >
                <span className={cn("signal-icon", favourite ? "signal-star-filled" : "signal-star")} aria-hidden />
              </button>
              <span className="truncate font-medium max-xl:hidden">
                {server.firstPersonOnly && (
                  <>
                    <Trans>1PP</Trans> ·{" "}
                  </>
                )}
                {mapName(server.map)}
              </span>
            </div>
          </div>
          <div className="signal-stats flex items-center data whitespace-nowrap text-muted-foreground">
            <button
              type="button"
              title={t`Copy address`}
              className="min-w-0 truncate hover:text-foreground focus-visible:outline-2"
              onClick={copyAddress}
            >
              {copied ? t`Copied` : address}
            </button>
            <span className="sr-only" role="status">
              {copied ? t`Address copied` : ""}
            </span>
            <span aria-hidden>·</span>
            <span>
              {unlisted ? (
                "–"
              ) : (
                <>
                  {players}/{maxPlayers}
                  <span className="max-2xl:sr-only">
                    {" "}
                    <Trans>players</Trans>
                  </span>
                </>
              )}
            </span>
            {queue > 0 && <QueueValue queue={queue} short />}
            <span aria-hidden>·</span>
            <PingValue ping={ping} offline={offline !== null} />
          </div>
          {!unlisted && server.time && (
            <div className="signal-clock flex min-w-0 items-center">
              <span>{server.time}</span>
              {dayChange && (
                <>
                  <span>·</span>
                  <span
                    className="truncate"
                    title={
                      dayChange.night
                        ? t`Real time until day breaks on this server. Some servers speed up the night, so it may come sooner.`
                        : t`Real time until night falls on this server.`
                    }
                  >
                    {dayChange.night ? t`Sunrise in` : t`Sunset in`} {formatMinutes(dayChange.minutes)}
                  </span>
                </>
              )}
              <Daylight time={server.time} />
            </div>
          )}
        </div>
        {downloading && job ? (
          <DownloadStatus
            progress={downloading}
            sizes={job.sizes}
            outdated={job.outdated}
            startsGame={job.startsGame}
            onCancel={onCancelDownload}
            mods={mods}
          />
        ) : (
          <>
            <div className="signal-recap flex min-w-0 flex-col justify-center">
              <p className={cn("truncate font-medium", warning && "text-warning")} role="status">
                {modSummary}
                {sizeLabel && <> &nbsp;({sizeLabel})</>}
                {warning && (missing > 0 || differingCount > 0) && <> · {warning}</>}
              </p>
              {missing > 0 && (
                <div ref={measurePreviews} inert={expanded} className="signal-download-chips flex min-w-0 gap-3">
                  {toDownload.slice(0, previewLimit).map((mod) => {
                    const size = modSize(mod.steamWorkshopId);
                    return (
                      <button
                        key={mod.steamWorkshopId || mod.name}
                        className="flex min-w-0 items-center gap-3 rounded-md bg-warning/10 font-medium text-warning focus-visible:outline-2 dark:bg-[#322b26]"
                        title={mod.name}
                        onClick={() => setExpanded(true)}
                      >
                        <span aria-hidden>↓</span>
                        <span className="truncate">{mod.name}</span>
                        {size && (
                          <span className="shrink-0 whitespace-nowrap">
                            · &nbsp;
                            {size}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {missing > previewLimit && (
                    <button className="shrink-0 text-warning focus-visible:outline-2" onClick={() => setExpanded(true)}>
                      +{missing - previewLimit}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="signal-actions flex items-center">
              <Button
                ref={toggleRef}
                variant="secondary"
                className="signal-control"
                aria-expanded={expanded}
                aria-controls="server-details"
                onClick={() => (expanded ? closeDetails() : setExpanded(true))}
              >
                <Trans>Details</Trans>
                <span className="signal-toggle-arrow" aria-hidden>
                  ↑
                </span>
              </Button>
              <Button
                variant={wrongVersion ? "warning" : "default"}
                className="signal-control"
                aria-busy={!!job || checking}
                disabled={!canPlay}
                onClick={() => onPlay(server)}
              >
                {job || checking ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
                ) : wrongVersion ? (
                  <TriangleAlert aria-hidden />
                ) : (
                  <Play aria-hidden />
                )}
                {job?.phase === "starting"
                  ? t`Starting DayZ…`
                  : job || checking
                    ? t`Checking mods`
                    : wrongVersion
                      ? t`Play anyway`
                      : missing > 0
                        ? t`${plural(missing, { one: "Download # mod and play", other: "Download # mods and play" })}`
                        : t`Play`}
              </Button>
            </div>
          </>
        )}
        <div
          inert={!expanded}
          ref={detailsRef}
          tabIndex={-1}
          id="server-details"
          className="signal-extra min-w-0 focus:outline-none"
        >
          <div className="min-h-0 overflow-clip">
            <div className="signal-detail-grid grid">
              <section className="signal-overview min-w-0">
                <div className="signal-overview-heading flex items-center gap-2">
                  <h2 className="font-display mr-auto">
                    <Trans>Server details</Trans>
                  </h2>
                  {server.verified && (
                    <span
                      className="shrink-0 text-verified"
                      title={t`Verified owner: they've proved they run this server.`}
                    >
                      <BadgeCheck
                        className="size-4"
                        role="img"
                        aria-label={t`Verified owner: they've proved they run this server.`}
                      />
                    </span>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title={t`Copy join link`}
                    aria-label={t`Copy join link`}
                    onClick={() => void copyJoinLink(server)}
                  >
                    <Link2 aria-hidden />
                  </Button>
                  {(!unlisted || !liveQueries) && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title={t`Refresh this server`}
                      aria-label={t`Refresh this server`}
                      disabled={refreshing}
                      onClick={() => void refresh()}
                    >
                      <RefreshCw className={cn(refreshing && "animate-spin")} aria-hidden />
                    </Button>
                  )}
                </div>
                <dl className="signal-facts">
                  <div>
                    <dt>
                      <MapPin aria-hidden />
                      <Trans>Map</Trans>
                    </dt>
                    <dd>{mapName(server.map)}</dd>
                  </div>
                  {server.country && (
                    <div>
                      <dt>
                        <Globe aria-hidden />
                        <Trans>Country</Trans>
                      </dt>
                      <dd>{countryName(server.country, i18n.locale)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>
                      <Eye aria-hidden />
                      <Trans>Perspective</Trans>
                    </dt>
                    <dd>{server.firstPersonOnly ? t`First person only` : t`First and third person`}</dd>
                  </div>
                  {speed && !unlisted && (
                    <div>
                      <dt>
                        <Gauge aria-hidden />
                        <Trans>Time</Trans>
                      </dt>
                      <dd>{t`${speed}× speed`}</dd>
                    </div>
                  )}
                  {server.battlEye && (
                    <div>
                      <dt>
                        <ShieldCheck aria-hidden />
                        <Trans>Anti-cheat</Trans>
                      </dt>
                      <dd>BattlEye</dd>
                    </div>
                  )}
                  {serverVersion && (
                    <div>
                      <dt>
                        <Tag aria-hidden />
                        <Trans>Game version</Trans>
                      </dt>
                      <dd>{serverVersion}</dd>
                    </div>
                  )}
                </dl>
              </section>
              <section className="signal-requirements flex min-h-0 min-w-0 flex-col">
                <div className="signal-required-heading flex shrink-0 items-center">
                  {!vanilla && (
                    <>
                      <h3 id="required-mods-title" className="font-display whitespace-nowrap">
                        <Trans>Required mods</Trans>
                        {orderedMods && (
                          <span className="data ml-2 text-sm font-normal text-muted-foreground">
                            {orderedMods.length}
                          </span>
                        )}
                      </h3>
                      {downloading && (
                        <span className="min-w-0 truncate text-muted-foreground max-lg:hidden">{modSummary}</span>
                      )}
                      {!downloading && (missing > 0 || checkFailed) && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy || !canCheckMods || checking || modsFailed}
                          onClick={() => onLoad(server)}
                        >
                          <Download aria-hidden />
                          <Trans>Download mods only</Trans>
                        </Button>
                      )}
                    </>
                  )}
                  {downloading && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="ml-auto"
                      aria-label={t`Close`}
                      onClick={closeDetails}
                    >
                      <X aria-hidden />
                    </Button>
                  )}
                </div>
                <div key={server.id} className="signal-mod-scroll min-h-0 overflow-auto overscroll-contain">
                  {unlisted ? (
                    <p className="text-muted-foreground">
                      <Trans>The mods show again once the server is back in the list.</Trans>
                    </p>
                  ) : modsFailed ? (
                    <Button variant="secondary" className="signal-control" onClick={() => setModsAttempt((n) => n + 1)}>
                      <Trans>Try again</Trans>
                    </Button>
                  ) : orderedMods === null ? (
                    <div className="flex flex-col gap-4" aria-busy="true">
                      {Array.from({ length: Math.min(modCount, 7) }, (_, i) => (
                        <Skeleton key={i} className="h-5 w-1/2" />
                      ))}
                    </div>
                  ) : (
                    orderedMods.length > 0 && (
                      <ul className="signal-required" aria-labelledby="required-mods-title">
                        {orderedMods.map(modRow)}
                      </ul>
                    )
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      </footer>
    </aside>
  );
}

/** Mark the same reported time as the clock, with the game's daylight interval highlighted. */
function Daylight({ time }: { time: string }) {
  const [hours, minutes] = time.split(":").map(Number);
  return (
    <span aria-hidden className="relative hidden h-1 flex-1 self-center bg-[#566572] 2xl:block">
      <span
        className="absolute h-full bg-[#edb678]"
        style={{ left: `${(DAWN / 24) * 100}%`, width: `${((DUSK - DAWN) / 24) * 100}%` }}
      />
      <span
        className="absolute -top-1.5 h-4 w-[3px] bg-foreground"
        style={{ left: `${((hours + minutes / 60) / 24) * 100}%` }}
      />
    </span>
  );
}

function ModRow({
  mod,
  size,
  installed,
  differs,
  unverified,
  updatedAt,
  progress,
}: {
  mod: Mod;
  size: string | null;
  /** `null` while unknown. */
  installed: boolean | null;
  /** Installed, but the server runs a different version. */
  differs: boolean;
  unverified: boolean;
  /** When a differing mod was updated on the Workshop, if known. */
  updatedAt: number | null;
  progress: ModProgress | undefined;
}) {
  const { t } = useLingui();
  const name = mod.name;
  const status =
    progress?.status ?? (installed === null ? null : !installed ? "missing" : differs ? "differs" : "installed");
  const percent = progress && progress.total > 0 ? Math.floor((progress.downloaded / progress.total) * 100) : null;
  const updated = updatedAt === null ? null : formatAgo(updatedAt);

  return (
    <li
      className={cn("group flex min-w-0 items-center gap-3 hover:bg-accent/50", status === "missing" && "text-warning")}
    >
      {status === "installed" && unverified && !progress ? (
        <span title={t`Version unconfirmed`}>
          <CircleAlert className="size-4 shrink-0 text-warning" role="img" aria-label={t`Version unconfirmed`} />
        </span>
      ) : status === "installed" ? (
        <Check className="size-4 shrink-0 text-muted-foreground" role="img" aria-label={t`Installed`} />
      ) : status === "differs" ? (
        <span
          className="shrink-0"
          title={
            unverified
              ? t`Different version from the server`
              : updated === null
                ? t`The server doesn't have the latest version from the Workshop`
                : t`The server doesn't have the latest version from the Workshop, updated ${updated}`
          }
        >
          <TriangleAlert
            className="size-3.5 text-warning"
            role="img"
            aria-label={t`Different version from the server`}
          />
        </span>
      ) : status === "missing" ? (
        <Download className="size-4 shrink-0" role="img" aria-label={t`Missing or out of date`} />
      ) : status === "downloading" ? (
        <Loader2
          className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
          role="img"
          aria-label={t`Downloading`}
        />
      ) : status === "queued" ? (
        <Clock className="size-3.5 shrink-0 text-muted-foreground" role="img" aria-label={t`Waiting to download`} />
      ) : status === "failed" ? (
        <CircleX className="size-3.5 shrink-0 text-danger" role="img" aria-label={t`Download failed`} />
      ) : (
        <span className="size-3.5 shrink-0" />
      )}
      <span className="min-w-0 flex-1 truncate" title={mod.name}>
        {mod.name}
      </span>
      {status === "missing" && size && <span className="data shrink-0 text-xs text-muted-foreground">{size}</span>}
      {!mod.steamWorkshopId ? (
        <span className="shrink-0 text-xs text-warning">{t`No Workshop ID`}</span>
      ) : status === "downloading" || status === "queued" ? (
        <span className="data shrink-0 text-xs text-muted-foreground">
          {status === "queued" ? t`Waiting` : percent === null ? t`Starting` : `${percent}%`}
        </span>
      ) : (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t`Open ${name} in the Steam Workshop`}
          title={t`Open in the Steam Workshop`}
          onClick={() =>
            backend
              .openWorkshopPage(mod.steamWorkshopId)
              .catch((e) => toast.error(t`Couldn't open the Workshop page`, { description: errorMessage(e) }))
          }
          className="shrink-0 text-muted-foreground hover:text-foreground [&_svg]:size-4"
        >
          <ExternalLink aria-hidden />
        </Button>
      )}
    </li>
  );
}

/** Sample Steam's cumulative byte count. Clear the rate on a stall or restart.
 * Per-mod totals can appear or shrink during an update, so don't extrapolate
 * across changes to the total. */
function useDownloadRate(bytes: ReturnType<typeof downloadBytes>) {
  const total = bytes?.total;
  const downloaded = bytes?.downloaded;
  const current = useRef(downloaded);
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    current.current = downloaded;
  }, [downloaded]);
  useEffect(() => {
    setRate(null);
    if (total === undefined || current.current === undefined) return;
    let last = current.current;
    let time = performance.now();
    const timer = setInterval(() => {
      const next = current.current;
      if (next === undefined) return;
      const now = performance.now();
      setRate(downloadRate(last, next, now - time));
      last = next;
      time = now;
    }, 1500);
    return () => clearInterval(timer);
  }, [total]);
  return rate;
}

export function DownloadStatus({
  progress,
  sizes,
  outdated,
  startsGame,
  mods,
  onCancel,
}: {
  progress: ModProgress[];
  /** Each mod's size, where known. */
  sizes: Record<number, number>;
  /** Mods being updated, which download only what changed. */
  outdated: number[];
  /** Whether DayZ starts once the mods are in. */
  startsGame: boolean;
  mods?: Mod[] | null;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const done = progress.filter((p) => p.status === "installed").length;
  const count = progress.length;
  // Across every mod when all their sizes are known. Otherwise only the mods Steam is downloading right now, the only
  // ones it reports sizes for.
  const bytes = downloadBytes(progress, sizes);
  const overall = bytes !== null;
  const rate = useDownloadRate(bytes);
  const active = progress.filter((p) => p.status === "downloading");
  const { downloaded, total } = bytes ?? {
    downloaded: active.reduce((sum, p) => sum + p.downloaded, 0),
    total: active.reduce((sum, p) => sum + p.total, 0),
  };
  // An update Steam hasn't started on yet counts at its full size, though only what changed downloads.
  const atMost = overall && progress.some((p) => outdated.includes(p.id) && p.status === "queued");
  const downloadedSize = formatBytes(downloaded, "compact");
  const totalSize = formatBytes(total, "total");
  const fraction = overall && total > 0 ? downloaded / total : downloadFraction(progress);

  const current = mods?.find((mod) => mod.steamWorkshopId === active[0]?.id);
  return (
    <div className="signal-download flex min-w-0 items-center gap-4">
      <Progress value={fraction * 100} aria-label={t`Mod download progress`} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {t`${plural(count, { one: "Downloading # mod", other: "Downloading # mods" })}`} &nbsp;· &nbsp;
          {Math.floor(fraction * 100)}%
          <span className="sr-only" aria-live="polite">
            <Trans>
              {done} of {count}
            </Trans>
          </span>
        </p>
        <p className="truncate text-muted-foreground">
          {current && <>{current.name} &nbsp; · &nbsp; </>}
          {total === 0
            ? t`Waiting for Steam`
            : atMost
              ? t`${downloadedSize} of up to ${totalSize}`
              : t`${downloadedSize} of ${totalSize}`}
          {rate !== null && overall && downloaded < total && (
            <>
              &nbsp; · &nbsp;{formatBytes(rate, "compact")}/s
              {!atMost && <>&nbsp; · &nbsp;{remainingTime(total - downloaded, rate)}</>}
            </>
          )}
        </p>
      </div>
      {startsGame && (
        <span className="font-medium max-xl:sr-only">
          <Trans>Start DayZ when ready</Trans>
        </span>
      )}
      <Button className="signal-control" variant="ghost" onClick={onCancel}>
        <Trans>Cancel download</Trans>
      </Button>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-md border border-warning/25 bg-warning/10 p-2.5 text-xs leading-relaxed text-foreground/90">
      <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
