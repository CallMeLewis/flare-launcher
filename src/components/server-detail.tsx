import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Moon,
  Play,
  RefreshCw,
  Star,
  Sun,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { CountryFlag } from "@/components/country-flag";
import { MapCountDialog } from "@/components/map-count-dialog";
import { PingValue, QueueValue } from "@/components/server-table";
import { compareGameVersions, isNight, livePlayers, untilDayChange } from "@/lib/filter";
import { Button } from "@/ui/components/button";
import { Checkbox } from "@/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/dropdown-menu";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { Progress } from "@/ui/components/progress";
import { Skeleton } from "@/ui/components/skeleton";
import { useLowMapCount } from "@/hooks/use-low-map-count";
import type { PingResult } from "@/hooks/use-pings";
import { backend, errorMessage } from "@/lib/backend";
import { countryName } from "@/lib/countries";
import { downloadBytes, downloadFraction, formatAgo, formatBytes, formatMinutes, joinAddress } from "@/lib/format";
import { copyJoinLink } from "@/lib/share";
import { mapName } from "@/lib/maps";
import type { Install, Mod, ModProgress, PlayJob, ServerModCheck, ServerRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  server: ServerRow;
  ping: PingResult | undefined;
  /** `null` when DayZ could not be located, so mods cannot be checked. */
  /**
   * Why the server looks offline: missing from the server list, or listed but not answering. A listed server may
   * just be restarting, so it can still be joined.
   */
  offline: "unlisted" | "not-answering" | null;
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
  onPlay: (server: ServerRow, password: string) => void;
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
  const [mods, setMods] = useState<Mod[] | null>(null);
  const [installed, setInstalled] = useState<ReadonlySet<number> | null>(null);
  // The size of each mod on the Workshop, and which installed ones are out of date, to say what joining downloads.
  const [sizes, setSizes] = useState<Record<number, number>>({});
  const [outdated, setOutdated] = useState<ReadonlySet<number>>(new Set());
  // Up-to-date mods the server runs a different version of, with when each was updated on the Workshop. The server
  // hasn't downloaded the update, or hasn't restarted since.
  const [differing, setDiffering] = useState<ReadonlyMap<number, number | null>>(new Map());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  // Whether the password store holds a password for this server.
  const [saved, setSaved] = useState(false);
  const [storeAvailable, setStoreAvailable] = useState(true);
  // The mod list couldn't be loaded; bumping modsAttempt loads it again.
  const [modsFailed, setModsFailed] = useState(false);
  const [modsAttempt, setModsAttempt] = useState(0);
  // Which mods are installed couldn't be checked. Play still works: joining checks the mods again.
  const [checkFailed, setCheckFailed] = useState(false);
  // When this copy of the server arrived, and the time now, to work out how far its clock has moved on since.
  const [receivedAt, setReceivedAt] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  const lowMapCount = useLowMapCount();
  const serverVersion = server.version;
  const gameVersion = install?.gameVersion ?? null;
  const versionDiffers = compareGameVersions(serverVersion, gameVersion);
  // The server is likely to turn the player away, so Play isn't shown in green, which means ready to go.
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
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    backend
      .passwordStoreAvailable()
      .then(setStoreAvailable)
      .catch(() => setStoreAvailable(false));
  }, []);

  // Only a different server resets the password, not loading the same server's mods again. A remembered one fills in.
  useEffect(() => {
    let cancelled = false;
    setPassword("");
    setShowPassword(false);
    setRemember(false);
    setSaved(false);
    if (!server.password) return;
    backend
      .savedPassword(server.id)
      .then((stored) => {
        if (cancelled || stored === null) return;
        // Anything typed while it loaded wins.
        setPassword((typed) => typed || stored);
        setRemember(true);
        setSaved(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [server.id, server.password]);

  // Unticking Remember forgets the password straight away; ticking it saves the password when the player joins.
  const changeRemember = (checked: boolean) => {
    setRemember(checked);
    if (checked || !saved) return;
    backend
      .forgetPassword(server.id)
      .then(() => setSaved(false))
      .catch((e) => toast.error(t`Couldn't forget the password`, { description: errorMessage(e) }));
  };

  /** Takes in what the server said about its own mods: which it runs now, and which differ from the copies here. */
  const takeAnswer = useCallback(
    (check: number, serverId: string, found: ServerModCheck) => {
      if (check !== latestCheck.current) return;
      if (found.mods) {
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
      setDiffering(new Map(found.differing.map((m) => [m.id, m.updatedAt])));
    },
    [showMods],
  );

  const checkMods = useCallback(async () => {
    if (!mods || unlisted) return;
    const check = ++latestCheck.current;
    // Asks the server, so it can be slow: Play doesn't wait for it.
    const asked = backend
      .checkServerMods(dayzDir, server.id)
      .then((found) => takeAnswer(check, server.id, found))
      .catch(() => {});
    if (!canCheckMods) return asked;
    const found = await backend
      .installedMods(
        dayzDir,
        mods.map((mod) => mod.steamWorkshopId),
      )
      .catch(() => null);
    if (check === latestCheck.current) {
      setCheckFailed(!found);
      if (found) {
        setInstalled(new Set(found.installed));
        setOutdated(new Set(found.outdated));
        setSizes(found.sizes);
      }
    }
    await asked;
    // installVersion is a dependency so a finished download triggers a re-check, and server so a refresh does.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [server, mods, unlisted, canCheckMods, dayzDir, installVersion, takeAnswer]);

  // Also re-check when the window regains focus, in case mods changed in Steam.
  useEffect(() => {
    void checkMods();
    window.addEventListener("focus", checkMods);
    return () => window.removeEventListener("focus", checkMods);
  }, [checkMods]);

  /** Asks the server again for its players, queue and mods, and checks the mods here against them. */
  async function refresh() {
    onRefreshPlayers(server.id);
    setRefreshing(true);
    try {
      await checkMods();
    } finally {
      setRefreshing(false);
    }
  }

  // While the server runs a different version, ask again every minute, so the warning goes once it updates and restarts.
  const anyDiffering = differing.size > 0;
  useEffect(() => {
    if (!anyDiffering || unlisted) return;
    const timer = setInterval(() => {
      const check = latestCheck.current;
      backend
        .checkServerMods(dayzDir, server.id)
        .then((found) => takeAnswer(check, server.id, found))
        .catch(() => {});
    }, DIFFERING_RECHECK_MS);
    return () => clearInterval(timer);
  }, [anyDiffering, unlisted, dayzDir, server.id, takeAnswer]);

  const downloading = job?.phase === "downloading" ? job.progress : null;
  const progressById = useMemo(() => new Map(downloading?.map((p) => [p.id, p])), [downloading]);

  const toDownload = mods && installed ? mods.filter((mod) => !installed.has(mod.steamWorkshopId)) : [];
  const missing = toDownload.length;
  // Only given when the Workshop said how big every one is, so the total is never short.
  const downloadSize = toDownload.every((mod) => sizes[mod.steamWorkshopId] !== undefined)
    ? formatBytes(toDownload.reduce((sum, mod) => sum + sizes[mod.steamWorkshopId], 0))
    : null;
  // An update downloads only what changed, so the Workshop's size is the most it can be.
  const updating = toDownload.some((mod) => outdated.has(mod.steamWorkshopId));
  // A mod still to download is counted as missing, not as differing.
  const differs = (id: number) => differing.has(id) && installed?.has(id) === true;
  const differingCount = mods ? mods.filter((mod) => differs(mod.steamWorkshopId)).length : 0;
  const checking = canCheckMods && !checkFailed && (mods === null || (mods.length > 0 && installed === null));
  // Once any mod needs something doing, the list splits by what it needs, so those aren't lost among the rest.
  const modGroups =
    mods && installed && (missing > 0 || differingCount > 0)
      ? [
          { key: "missing", label: t`To download`, mods: toDownload },
          {
            key: "differs",
            label: t`Different from the server`,
            mods: mods.filter((mod) => differs(mod.steamWorkshopId)),
          },
          {
            key: "current",
            label: t`Up to date`,
            mods: mods.filter((mod) => installed.has(mod.steamWorkshopId) && !differs(mod.steamWorkshopId)),
          },
        ].filter((group) => group.mods.length > 0)
      : null;
  const modRow = (mod: Mod) => (
    <ModRow
      key={mod.steamWorkshopId}
      mod={mod}
      installed={installed ? installed.has(mod.steamWorkshopId) : null}
      differs={differs(mod.steamWorkshopId)}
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

  /** Play, from the button or Enter in the password field. Saves the password first when Remember is ticked. */
  function join() {
    if (!canPlay) return;
    if (server.password && remember && password) {
      backend
        .savePassword(server.id, password)
        .then(() => setSaved(true))
        .catch((e) => toast.error(t`Couldn't remember the password`, { description: errorMessage(e) }));
    }
    onPlay(server, password);
  }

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
      className="flex w-[300px] shrink-0 lg:w-[340px] xl:w-[400px] flex-col border-l bg-card"
    >
      <header className="flex flex-col gap-3 border-b p-4">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2
              title={server.name}
              className="selectable line-clamp-3 text-base leading-snug font-semibold break-words"
            >
              {server.name}
            </h2>
            <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{mapName(server.map)}</span>
              </span>
              {server.country && (
                <span className="flex min-w-0 items-center gap-1.5">
                  <CountryFlag code={server.country} decorative />
                  <span className="truncate" title={countryName(server.country, i18n.locale)}>
                    {countryName(server.country, i18n.locale)}
                  </span>
                </span>
              )}
              {server.verified && (
                <span
                  className="flex items-center gap-1.5 text-verified"
                  title={t`Verified owner: they've proved they run this server.`}
                >
                  <BadgeCheck className="size-3.5" aria-hidden />
                  <Trans>Verified owner</Trans>
                </span>
              )}
            </p>
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0">
            {!unlisted && (
              <Button
                variant="ghost"
                size="icon-sm"
                title={t`Refresh this server`}
                aria-label={t`Refresh this server`}
                aria-busy={refreshing}
                // Not disabled while it asks, which would dim the turning icon: a second press just waits for the first.
                onClick={() => !refreshing && void refresh()}
              >
                <RefreshCw
                  className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")}
                  aria-hidden
                />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={favourite ? t`Remove from favourites` : t`Add to favourites`}
              aria-pressed={favourite}
              onClick={() => onToggleFavourite(server.id)}
              className={cn(favourite && "text-warning hover:text-warning")}
            >
              <Star className="size-4" fill={favourite ? "currentColor" : "none"} aria-hidden />
            </Button>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            title={t`Copy address`}
            onClick={copyAddress}
            className="group flex h-8 min-w-0 flex-1 items-stretch overflow-hidden rounded-md border border-input bg-background text-left transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 px-2.5">
              <Globe className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="data flex min-w-0 text-xs">
                <span className="truncate">{server.ip}</span>
                <span className="text-muted-foreground">:{server.gamePort}</span>
              </span>
            </span>
            <span
              className={cn(
                "flex shrink-0 items-center gap-1.5 border-l px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-150 group-hover:text-foreground",
                copied && "text-success group-hover:text-success",
              )}
            >
              {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {copied ? t`Copied` : t`Copy`}
            </span>
          </button>
          <Button
            variant="outline"
            size="icon-sm"
            title={t`Copy join link`}
            aria-label={t`Copy join link`}
            onClick={() => void copyJoinLink(server)}
          >
            <Link2 aria-hidden />
          </Button>
        </div>
        <span className="sr-only" aria-live="polite">
          {copied ? t`Address copied` : ""}
        </span>
      </header>

      {/* The three things players compare servers by, large, then the rest as a short list. */}
      <dl className="grid grid-cols-3 divide-x border-b">
        <Tile label={t`Players`}>
          {unlisted ? (
            <span className="data">–</span>
          ) : (
            <>
              <span className="data">
                {players}
                <span className="text-sm text-muted-foreground">/{maxPlayers}</span>
              </span>
              {/* Written as in the list, so each figure is one line and the three line up. */}
              {queue > 0 && (
                <span className="[&>span]:text-sm">
                  <QueueValue queue={queue} short />
                </span>
              )}
            </>
          )}
        </Tile>
        <Tile label={t`Ping`}>
          <span className="whitespace-nowrap">
            <span className="data">
              <PingValue ping={ping} offline={offline !== null} unit={false} />
            </span>
            {ping?.pingMs != null && offline === null && (
              <span className="data ml-1 text-xs text-muted-foreground">ms</span>
            )}
          </span>
        </Tile>
        <Tile label={t`In-game time`}>
          {/* What an unlisted server last reported is long out of date. */}
          {server.time && !unlisted ? (
            <span className="flex items-center gap-1.5">
              {isNight(server.time) ? (
                <Moon className="size-4 shrink-0 text-muted-foreground" role="img" aria-label={t`Night`} />
              ) : (
                <Sun className="size-4 shrink-0 text-muted-foreground" role="img" aria-label={t`Day`} />
              )}
              <span className="data">{server.time}</span>
            </span>
          ) : (
            <span className="data">–</span>
          )}
        </Tile>
      </dl>

      <dl className="flex flex-col gap-1.5 border-b px-4 py-3">
        <Stat label={dayChange?.night ? t`Daylight in` : t`Dark in`}>
          {dayChange ? (
            <span
              className="data"
              title={
                dayChange.night
                  ? t`Real time until day breaks on this server. Some servers speed up the night, so it may come sooner.`
                  : t`Real time until night falls on this server.`
              }
            >
              {formatMinutes(dayChange.minutes)}
            </span>
          ) : (
            <span className="data">–</span>
          )}
        </Stat>
        {/* Here rather than beside the time, which leaves the figure too wide for its column. */}
        {server.timeAcceleration && server.timeAcceleration !== 1 && !unlisted ? (
          <Stat label={t`Time speed`}>
            <span className="data">×{speed}</span>
          </Stat>
        ) : null}
        <Stat label={t`Perspective`}>{server.firstPersonOnly ? t`First person only` : t`First and third person`}</Stat>
        <Stat label={t`Version`}>
          <span className="data">{server.version || "–"}</span>
        </Stat>
      </dl>

      <section aria-labelledby="mods-heading" className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
          <h3 id="mods-heading" className="text-xs font-medium text-muted-foreground">
            <Trans>Mods</Trans>
            {mods && mods.length > 0 && <span className="data ml-1.5">{mods.length}</span>}
          </h3>
          {mods && mods.length > 0 && installed && !downloading && (
            <p
              className={cn("text-xs", missing > 0 || differingCount > 0 ? "text-muted-foreground" : "text-success")}
              aria-live="polite"
            >
              {missing > 0 ? (
                <>
                  {t`${plural(missing, { one: "# to download", other: "# to download" })}`}
                  {downloadSize !== null && (
                    <>
                      {" · "}
                      <span className="data">{updating ? t`up to ${downloadSize}` : downloadSize}</span>
                    </>
                  )}
                </>
              ) : differingCount > 0 ? (
                t`${plural(differingCount, { one: "# differs from the server", other: "# differ from the server" })}`
              ) : (
                t`All up to date`
              )}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {unlisted ? (
            <p className="px-2 py-1 text-[13px] text-muted-foreground">
              <Trans>The mods show again once the server is back in the list.</Trans>
            </p>
          ) : mods === null ? (
            <div className="flex flex-col gap-2 px-2 py-1" aria-busy="true">
              {Array.from({ length: Math.min(server.modCount, 8) }, (_, i) => (
                <Skeleton key={i} className="h-4" style={{ width: `${45 + ((i * 29) % 40)}%` }} />
              ))}
            </div>
          ) : modsFailed ? (
            <div className="flex flex-col items-start gap-2 px-2 py-1">
              <p className="text-[13px] text-muted-foreground">
                <Trans>Couldn't load this server's mods.</Trans>
              </p>
              <Button variant="secondary" size="sm" onClick={() => setModsAttempt((n) => n + 1)}>
                <Trans>Try again</Trans>
              </Button>
            </div>
          ) : mods.length === 0 ? (
            <p className="px-2 py-1 text-[13px] text-muted-foreground">
              <Trans>This is a vanilla server. No mods needed.</Trans>
            </p>
          ) : modGroups ? (
            <div className="flex flex-col gap-2">
              {modGroups.map((group, index) => (
                <div key={group.key} className={cn(index > 0 && "mx-2 border-t pt-1 [&>ul]:-mx-2 [&>h4]:px-0")}>
                  <h4
                    id={`mods-${group.key}`}
                    className="flex items-baseline gap-1.5 px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                  >
                    {group.label}
                    <span className="data">{group.mods.length}</span>
                  </h4>
                  <ul aria-labelledby={`mods-${group.key}`} className="flex flex-col">
                    {group.mods.map(modRow)}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="flex flex-col">{mods.map(modRow)}</ul>
          )}
        </div>
      </section>

      <footer className="flex flex-col gap-3 p-4">
        {offline && (
          <Notice>
            {unlisted
              ? t`This server isn't in the server list right now, so it's probably offline.`
              : t`This server isn't answering, so it's probably offline or restarting. You can still try to join.`}
          </Notice>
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
        {differingCount > 0 && !downloading && (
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

        {server.password && !downloading && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="server-password" className="text-xs text-muted-foreground">
                <Lock className="size-3" aria-hidden />
                <Trans>Server password</Trans>
              </Label>
              <div className="relative">
                <Input
                  id="server-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    join();
                  }}
                  aria-describedby="server-password-hint"
                  className="h-8 pr-9"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? t`Hide password` : t`Show password`}
                  title={showPassword ? t`Hide password` : t`Show password`}
                  className="absolute top-1 right-1 text-muted-foreground"
                >
                  {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
              <span id="server-password-hint" className="text-xs text-muted-foreground">
                <Trans>If it&rsquo;s wrong, the server turns you away once DayZ has loaded.</Trans>
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="remember-password"
                checked={remember}
                disabled={!storeAvailable}
                onCheckedChange={(state) => changeRemember(state === true)}
                aria-describedby={storeAvailable && !remember ? undefined : "remember-password-hint"}
                className="mt-px"
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="remember-password" className="text-[13px] leading-4 font-normal">
                  <Trans>Remember password</Trans>
                </Label>
                {!storeAvailable ? (
                  <span id="remember-password-hint" className="text-xs text-muted-foreground">
                    <Trans>Needs a password store on this computer, such as GNOME Keyring or KWallet.</Trans>
                  </span>
                ) : (
                  // It's only saved on joining, so ticking the box alone would otherwise look like it had done nothing.
                  remember && (
                    <span id="remember-password-hint" className="text-xs text-muted-foreground">
                      {saved ? t`Saved on this computer.` : t`Saved when you select Play.`}
                    </span>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {downloading ? (
          <DownloadStatus
            progress={downloading}
            sizes={job?.sizes ?? {}}
            outdated={job?.outdated ?? []}
            startsGame={job?.startsGame ?? true}
            onCancel={onCancelDownload}
          />
        ) : (
          <div className="flex">
            <Button
              size="lg"
              variant={wrongVersion ? "secondary" : "default"}
              disabled={!canPlay}
              onClick={join}
              // While joining this server the button shows progress, so it isn't greyed out like a disabled one.
              className={cn("min-w-0 flex-1 rounded-r-none font-semibold", job && "disabled:opacity-100")}
            >
              {job || checking ? (
                <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
              ) : missing > 0 ? (
                <Download aria-hidden />
              ) : (
                <Play fill="currentColor" aria-hidden />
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="lg"
                  variant={wrongVersion ? "secondary" : "default"}
                  aria-label={t`More options`}
                  disabled={!canCheckMods || checking || busy}
                  className={cn(
                    "rounded-l-none border-l px-3",
                    wrongVersion ? "border-foreground/15" : "border-primary-foreground/25",
                  )}
                >
                  <ChevronDown aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-72">
                <DropdownMenuItem
                  disabled={missing === 0}
                  onSelect={() => onLoad(server)}
                  className="items-start gap-2.5 py-2"
                >
                  <Download className="mt-0.5" aria-hidden />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium">
                      <Trans>Download mods only</Trans>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {missing > 0
                        ? t`${plural(missing, {
                            one: "Gets the # missing or out-of-date mod ready, without starting DayZ.",
                            other: "Gets the # missing or out-of-date mods ready, without starting DayZ.",
                          })}`
                        : t`Every mod for this server is installed and up to date.`}
                    </span>
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </footer>
    </aside>
  );
}

function ModRow({
  mod,
  installed,
  differs,
  updatedAt,
  progress,
}: {
  mod: Mod;
  /** `null` while unknown. */
  installed: boolean | null;
  /** Installed, but the server runs a different version. */
  differs: boolean;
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
    <li className="group flex h-8 items-center gap-2 rounded-md px-2 text-[13px] hover:bg-accent/50">
      {status === "installed" ? (
        <CircleCheck className="size-3.5 shrink-0 text-muted-foreground" role="img" aria-label={t`Installed`} />
      ) : status === "differs" ? (
        <span
          className="shrink-0"
          title={
            updated === null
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
        <CircleAlert className="size-3.5 shrink-0 text-warning" role="img" aria-label={t`Missing or out of date`} />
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
      {status === "downloading" || status === "queued" ? (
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
          // Faint until the row is hovered, like on the Mods page, rather than hidden until then.
          className="shrink-0 text-foreground/70 hover:text-foreground [&_svg]:size-4"
        >
          <ExternalLink aria-hidden />
        </Button>
      )}
    </li>
  );
}

function DownloadStatus({
  progress,
  sizes,
  outdated,
  startsGame,
  onCancel,
}: {
  progress: ModProgress[];
  /** Each mod's size, where known. */
  sizes: Record<number, number>;
  /** Mods being updated, which download only what changed. */
  outdated: number[];
  /** Whether DayZ starts once the mods are in. */
  startsGame: boolean;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const done = progress.filter((p) => p.status === "installed").length;
  const count = progress.length;
  // Across every mod when all their sizes are known. Otherwise only the mods Steam is downloading right now, the only
  // ones it reports sizes for.
  const bytes = downloadBytes(progress, sizes);
  const overall = bytes !== null;
  const active = progress.filter((p) => p.status === "downloading");
  const { downloaded, total } = bytes ?? {
    downloaded: active.reduce((sum, p) => sum + p.downloaded, 0),
    total: active.reduce((sum, p) => sum + p.total, 0),
  };
  // An update Steam hasn't started on yet counts at its full size, though only what changed downloads.
  const atMost = overall && progress.some((p) => outdated.includes(p.id) && p.status === "queued");
  const downloadedSize = formatBytes(downloaded);
  const totalSize = formatBytes(total);
  const fraction = overall && total > 0 ? downloaded / total : downloadFraction(progress);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-medium">
            {startsGame ? t`Downloading mods, then starting DayZ` : t`Downloading mods`}
          </span>
          <span className="data text-xs text-muted-foreground" aria-live="polite">
            <Trans>
              {done} of {count}
            </Trans>
          </span>
        </div>
        <Progress value={fraction * 100} aria-label={t`Mod download progress`} />
        <p className="data text-xs text-muted-foreground">
          {total === 0
            ? t`Waiting for Steam`
            : atMost
              ? t`${downloadedSize} of up to ${totalSize}`
              : t`${downloadedSize} of ${totalSize}`}
        </p>
      </div>
      <Button variant="secondary" onClick={onCancel} className="w-full">
        <Trans>Cancel</Trans>
      </Button>
    </div>
  );
}

/** One of the large figures under the server's name. */
function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      {/* A figure too wide for its column, such as a full server's queue in a narrow panel, wraps rather than
          running past the edge. */}
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 text-lg leading-6 font-medium">{children}</dd>
    </div>
  );
}

/** A line of the short list under the large figures: its name on the left, its value on the right. */
function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-4 text-[13px]">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="truncate text-right" title={typeof children === "string" ? children : undefined}>
        {children}
      </dd>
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
