import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Clock, LoaderCircle, SearchX, ServerCrash, Star } from "lucide-react";
import { toast } from "sonner";
import { plural, t as translate } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { AppShell } from "@/ui";
import { useWorkshopConsent } from "@/components/workshop-consent";
import { ServerPasswordDialog } from "@/components/server-password-dialog";
import { AppMark } from "@/components/app-mark";
import { AppSidebar, type View } from "@/components/app-sidebar";
import { GameStartDialog, type GameStart } from "@/components/game-start-dialog";
import { ServerDetail, DownloadStatus } from "@/components/server-detail";
import { useServerActivity } from "@/components/server-activity";
import { ServerTable } from "@/components/server-table";
import { ServerToolbar } from "@/components/server-toolbar";
import { InterfaceSizeOffer } from "@/components/interface-size-offer";
import { Message } from "@/components/message";
import { Button } from "@/ui/components/button";
import { useLan } from "@/hooks/use-lan";
import { usePings } from "@/hooks/use-pings";
import { useServers } from "@/hooks/use-servers";
import { useAppMenuOffer } from "@/hooks/use-app-menu-offer";
import { active, configureUsage, launched, measure, finishUsage } from "@/lib/usage";
import { UsageNotice } from "@/components/usage-settings";
import { DEFAULT_SETTINGS, restoreSettings } from "@/lib/settings";
import { storedValue, useStoredState } from "@/hooks/use-stored-state";
import { useSubscribedMods } from "@/hooks/use-subscribed-mods";
import { backend, errorMessage, hasSystemTitleBar } from "@/lib/backend";
import { readableServerName, withReportedSizes } from "@/lib/format";
import { followLanguage } from "@/lib/i18n";
import { launchArgs } from "@/lib/launch-options";
import { modState, needsDownload, serverCounts, type ModJob } from "@/lib/mods";
import { createDownloads, afterStart } from "@/lib/play";
import { replaceRows, savedLookups } from "@/lib/saved-servers";
import { reportable, useReportRequest } from "@/lib/report";
import { followTheme } from "@/lib/theme";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  NO_FILTERS,
  activeFilterCount,
  compareGameVersions,
  filterChips,
  filterServers,
  livePlayers,
  countryCounts,
  mapCounts,
  modCounts,
  pickSaved,
  pinFavourites,
  SORT_KEYS,
  similarityTarget,
  sortServers,
  versionCounts,
  type Filters,
  type Sort,
} from "@/lib/filter";
import { countryName } from "@/lib/countries";

import type { Install, PlayJob, ServerRow } from "@/lib/types";

const ModsPage = lazy(() => import("@/components/mods-page").then((module) => ({ default: module.ModsPage })));
const SettingsDialog = lazy(() =>
  import("@/components/settings-dialog").then((module) => ({ default: module.SettingsDialog })),
);
const FirstRunDialog = lazy(() =>
  import("@/components/first-run-dialog").then((module) => ({ default: module.FirstRunDialog })),
);
const WelcomeTour = lazy(() => import("@/components/welcome-tour").then((module) => ({ default: module.WelcomeTour })));
const JoinAddressDialog = lazy(() =>
  import("@/components/join-address-dialog").then((module) => ({ default: module.JoinAddressDialog })),
);
const ReportDialog = lazy(() =>
  import("@/components/report-dialog").then((module) => ({ default: module.ReportDialog })),
);

const MAX_RECENT = 30;

// Worded when they fire, in the language active then.
const onRefreshFailed = (message: string) =>
  toast.error(translate`Couldn't refresh the server list`, { description: message });
const onLanSearchFailed = (message: string) =>
  toast.error(translate`Couldn't search the network`, { description: message });
export function App() {
  const { t, i18n } = useLingui();
  const servers = useServers(onRefreshFailed);
  const lan = useLan(onLanSearchFailed);
  // Servers asked directly that aren't on the local network: found by address, or saved ones missing from the list.
  const [askedRows, setAskedRows] = useState<ServerRow[]>([]);

  const [storedSettings, setSettings] = useStoredState("settings", DEFAULT_SETTINGS);
  // Settings saved by older versions lack newer fields.
  const settings = useMemo(() => restoreSettings(storedSettings), [storedSettings]);
  const [sizeChosen, setSizeChosen] = useStoredState("interfaceSizeChosen", false);
  const [favouriteIds, setFavouriteIds] = useStoredState<string[]>("favourites", []);
  // A download can outlast a settings change. Apply the history choice at launch time.
  const rememberRecent = useRef(settings.rememberRecent);
  useEffect(() => {
    rememberRecent.current = settings.rememberRecent;
  }, [settings.rememberRecent]);
  const [recentIds, setRecentIds] = useStoredState<string[]>("recent", []);
  // The last known details of favourite and recent servers, to keep showing one that drops out of the server list.
  const [savedServers, setSavedServers] = useStoredState<Record<string, ServerRow>>("savedServers", {});
  const [storedSort, setSort] = useStoredState<Sort>("sort", DEFAULT_SORT);
  // A saved sort can name a column that no longer exists.
  const sort =
    SORT_KEYS.includes(storedSort.key) && typeof storedSort.descending === "boolean" ? storedSort : DEFAULT_SORT;
  // Standing preferences such as ping are remembered between launches; search, map, version and mods start fresh.
  const [storedFilters, setStoredFilters] = useStoredState<Record<string, unknown>>("filters", {});
  const [sessionFilters, setSessionFilters] = useState<Filters>(DEFAULT_FILTERS);
  const allFilters = useMemo<Filters>(
    () => ({ ...sessionFilters, ...pickSaved(storedFilters) }),
    [sessionFilters, storedFilters],
  );
  const [view, setView] = useState<View>("all");
  // Filters in the smaller lists are independent of the preferences saved for All servers.
  const [listFilters, setListFilters] = useState<Partial<Record<View, Filters>>>({});
  const [comparison, setComparison] = useState<Filters | null>(null);
  const filters = view === "all" ? (comparison ?? allFilters) : (listFilters[view] ?? NO_FILTERS);
  const setFilters = (next: Filters) => {
    if (view === "all") {
      if (comparison) {
        setComparison(next.similar ? next : null);
        return;
      }
      setSessionFilters(next);
      setStoredFilters(pickSaved(next));
    } else {
      setListFilters((previous) => ({ ...previous, [view]: next }));
    }
  };
  const [compact, setCompact] = useStoredState("compactServers", false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A direct address may be absent from the public list or excluded by the current filters.
  const [addressId, setAddressId] = useState<string | null>(null);
  const asked = useRef<ReturnType<typeof savedLookups> | null>(null);
  const selectAddress = useCallback((server: ServerRow) => {
    asked.current?.rememberAddress(server.id);
    setAskedRows((rows) => replaceRows(rows, [server]));
    setAddressId(server.id);
    setSelectedId(server.id);
  }, []);
  const selectRow = useCallback((id: string) => {
    setAddressId(null);
    setSelectedId(id);
  }, []);
  const changeView = (next: View) => {
    setAddressId(null);
    measure(next);
    setView(next);
  };
  const report = useReportRequest();
  // Mount on first use, then keep the dialogs mounted for their close animations and focus restoration.
  const [settingsOpen, setSettingsOpen] = useState<boolean>();
  const [settingsSection, setSettingsSection] = useState("game");
  const openFolderSettings = useCallback(() => {
    setSettingsSection("folders");
    setSettingsOpen(true);
  }, []);
  // First-time setup, shown once. Anyone with saved settings has used the launcher before, so it counts as done.
  const [setupDone, setSetupDone] = useStoredState("setupDone", storedValue("settings") !== null);
  // Save incomplete setup explicitly: editing a choice must not count as finishing setup on restart.
  useEffect(() => {
    if (!setupDone && storedValue("setupDone") === null) setSetupDone(false);
  }, [setupDone, setSetupDone]);
  useEffect(() => {
    if (typeof storedSettings.extraArgs === "string" && settings.extraArgs !== storedSettings.extraArgs)
      setSettings(settings);
  }, [settings, storedSettings, setSettings]);
  const [setupOpen, setSetupOpen] = useState(setupDone ? undefined : true);
  const { usageReviewed } = settings;
  useEffect(() => {
    if (!setupDone || !usageReviewed) return;
    configureUsage(settings.basicStats, settings.extendedStats);
    if (!settings.basicStats) return;
    window.addEventListener("pointerdown", active);
    window.addEventListener("keydown", active);
    return () => {
      window.removeEventListener("pointerdown", active);
      window.removeEventListener("keydown", active);
    };
  }, [settings.basicStats, settings.extendedStats, setupDone, usageReviewed]);
  const liveQueries = setupDone && !setupOpen && settings.liveQueries;
  const pings = usePings(liveQueries);
  const shareActivity = setupDone && !setupOpen && settings.discordStatus;
  const [tourOpen, setTourOpen] = useState(false);
  const startTour = () => {
    setSettingsOpen(false);
    changeView("all");
    setTourOpen(true);
  };
  const [linkAddress, setLinkAddress] = useState("");
  const [joinOpen, setJoinOpen] = useState<boolean>();
  const [detected, setDetected] = useState<{ folder: string; install: Install | null }>();
  const install = detected?.folder === settings.dayzDir ? detected.install : undefined;
  const [job, setJob] = useState<PlayJob | null>(null);
  const [installVersion, setInstallVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let latest = 0;
    const detect = async () => {
      const request = ++latest;
      const folder = settings.dayzDir;
      const found = await backend.detectInstall(folder).catch(() => null);
      if (cancelled || request !== latest) return;
      // Keep the same object on focus unless the install changed.
      setDetected((current) =>
        current?.folder === folder && JSON.stringify(current.install) === JSON.stringify(found)
          ? current
          : { folder, install: found },
      );
    };
    const timer = setTimeout(detect, 300);
    // DayZ can update while the launcher is open, changing its version.
    window.addEventListener("focus", detect);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("focus", detect);
    };
  }, [settings.dayzDir]);
  const gameVersion = install?.gameVersion ?? null;

  // A join link selects the server it names, for the player to look over and join.
  useEffect(() => {
    let cancelled = false;
    if (!setupDone || setupOpen) return;
    let stop: (() => void) | undefined;
    const open = async () => {
      // Checked before collecting the link, so a link collected is always shown.
      if (cancelled) return;
      const address = await backend.takeJoinLink().catch(() => null);
      if (!address) return;
      setView((current) => (current === "mods" ? "all" : current));
      if (!liveQueries || cancelled) {
        setLinkAddress(address);
        setJoinOpen(true);
        return;
      }
      const finding = toast.loading(t`Finding the server at ${address}…`);
      try {
        const server = await backend.findServer(address);
        selectAddress(server);
        const name = server.name;
        toast.success(t`Server found`, {
          id: finding,
          description: t`${name}. Select Play to join.`,
        });
      } catch (e) {
        toast.error(t`Couldn't open the join link`, { id: finding, description: errorMessage(e) });
      }
    };
    void open();
    void backend
      .onJoinLink(() => void open())
      .then((unlisten) => {
        if (cancelled) unlisten();
        else stop = unlisten;
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [setupDone, setupOpen, liveQueries, selectAddress, t]);

  useEffect(() => {
    backend.setInterfaceScale(settings.uiScale).catch(() => {});
  }, [settings.uiScale]);

  useEffect(() => followTheme(settings.theme), [settings.theme]);

  useEffect(() => followLanguage(settings.language), [settings.language]);

  useEffect(() => {
    backend.setDiscordStatus(shareActivity).catch(() => {});
  }, [shareActivity]);

  const subscribed = useSubscribedMods(install, settings.dayzDir, view === "mods" || filters.readyOnly);
  // Mods unsubscribed from this session. Steam can take a moment to update its record, so they're hidden until then.
  const [unsubscribedIds, setUnsubscribedIds] = useState<ReadonlySet<number>>(new Set());
  const subscribedMods = useMemo(
    () => subscribed.mods && subscribed.mods.filter((mod) => !unsubscribedIds.has(mod.id)),
    [subscribed.mods, unsubscribedIds],
  );
  // Once Steam's record no longer lists a mod it stops being hidden, so subscribing to it again in Steam shows it.
  useEffect(() => {
    const listed = new Set(subscribed.mods?.map((mod) => mod.id));
    setUnsubscribedIds((ids) => {
      const kept = [...ids].filter((id) => listed.has(id));
      return kept.length === ids.size ? ids : new Set(kept);
    });
  }, [subscribed.mods]);
  useAppMenuOffer(setupDone);

  const favourites = useMemo(() => new Set(favouriteIds), [favouriteIds]);
  const recents = useMemo(() => new Set(recentIds), [recentIds]);
  // Servers found by asking them directly that the server list doesn't have.
  const listedIds = useMemo(() => new Set(servers.rows.map((row) => row.id)), [servers.rows]);
  const extraRows = useMemo(
    () => replaceRows(askedRows, lan.rows).filter((row) => !listedIds.has(row.id)),
    [listedIds, askedRows, lan.rows],
  );
  const byId = useMemo(
    () => new Map([...servers.rows, ...extraRows].map((row) => [row.id, row])),
    [servers.rows, extraRows],
  );

  useEffect(() => {
    if (servers.status === "loading") return;
    setSavedServers((saved) => {
      const next: Record<string, ServerRow> = {};
      for (const id of new Set([...favouriteIds, ...recentIds])) {
        const row = byId.get(id);
        // Mod positions change with every refresh, so they aren't kept.
        const known = row ? { ...row, mods: [] } : saved[id];
        if (known) next[id] = known;
      }
      return next;
    });
  }, [servers.status, byId, favouriteIds, recentIds, setSavedServers]);

  // Saved servers missing from the server list, which leaves out servers that are offline.
  const unlistedRows = useMemo(
    () =>
      servers.status !== "loading"
        ? Object.values(savedServers)
            .filter((row) => !byId.has(row.id) && (favourites.has(row.id) || recents.has(row.id)))
            .map((row) => ({ ...row, name: readableServerName(row), players: 0 }))
        : [],
    [servers.status, savedServers, byId, favourites, recents],
  );
  const unlisted = useMemo(() => new Set(unlistedRows.map((row) => row.id)), [unlistedRows]);

  // A saved server missing from the list may be on the local network or one added by address, so it's asked
  // directly, once per server list. Servers already asked are asked again, so a refresh updates their players and mods.
  useEffect(() => {
    if (!liveQueries || servers.refreshing) {
      asked.current = null;
      return;
    }
    if (servers.status === "loading") return;
    if (asked.current?.list !== servers.rows) asked.current = savedLookups(servers.rows);
    const round = asked.current;
    void round.refresh(
      [...favouriteIds, ...recentIds],
      backend.queryServers,
      (requested, found) => setAskedRows((rows) => replaceRows(rows, found, requested)),
      () => asked.current === round,
    );
  }, [liveQueries, servers.status, servers.refreshing, servers.rows, favouriteIds, recentIds]);

  const { search: searchLan } = lan;
  useEffect(() => {
    if (view === "lan") searchLan();
  }, [view, searchLan]);

  const lists = useMemo<Record<View, ServerRow[]>>(() => {
    const unlistedFavourites = unlistedRows.filter((row) => favourites.has(row.id));
    const known = [...servers.rows, ...extraRows];
    return {
      all: [...servers.rows, ...extraRows.filter((row) => favourites.has(row.id)), ...unlistedFavourites],
      favourites: [...known.filter((row) => favourites.has(row.id)), ...unlistedFavourites],
      recent: [...known.filter((row) => recents.has(row.id)), ...unlistedRows.filter((row) => recents.has(row.id))],
      lan: lan.rows,
      mods: [],
    };
  }, [servers.rows, extraRows, lan.rows, unlistedRows, favourites, recents]);
  const inView = lists[view];
  const maps = useMemo(() => mapCounts(inView), [inView]);
  const versions = useMemo(() => versionCounts(inView), [inView]);
  const countries = useMemo(
    () => countryCounts(inView, (code) => countryName(code, i18n.locale)),
    [inView, i18n.locale],
  );
  const mods = useMemo(() => modCounts(inView, servers.modNames), [inView, servers.modNames]);
  const counts = {
    all: lists.all.length,
    favourites: lists.favourites.length,
    recent: lists.recent.length,
    lan: lists.lan.length,
    mods: subscribedMods?.length ?? null,
  };

  const { refresh: refreshMods } = subscribed;
  useEffect(() => {
    setUnsubscribedIds(new Set());
  }, [subscribed.session]);

  const modServers = useMemo(
    () => (view === "mods" && servers.status === "ready" ? serverCounts(servers.rows, servers.modIds) : null),
    [view, servers.status, servers.rows, servers.modIds],
  );
  // The favourite servers running each mod, so unsubscribing from one they need comes with a warning.
  const favouritesUsing = useMemo(() => {
    const using = new Map<number, string[]>();
    if (view !== "mods") return using;
    for (const row of lists.favourites) {
      for (const position of row.mods) {
        const id = servers.modIds[position];
        if (id !== undefined) using.set(id, [...(using.get(id) ?? []), row.name]);
      }
    }
    return using;
  }, [view, lists.favourites, servers.modIds]);

  const currentMods = useMemo(
    () =>
      filters.readyOnly && install && subscribedMods
        ? new Set(subscribedMods.filter((mod) => modState(mod) === "current").map((mod) => mod.id))
        : null,
    [filters.readyOnly, install, subscribedMods],
  );
  const search = useDeferredValue(filters.search);
  const applied = useMemo<Filters>(() => ({ ...filters, search }), [filters, search]);
  const { get: getPing, request: requestPings } = pings;
  // The ping filters need results as they arrive, like sorting by ping does. So do the player filters, which use a
  // server's own count once it has answered, though they don't need every server asked.
  const filteringByPing = filters.maxPing !== null || filters.hideOffline;
  const filteringByPlayers = filters.hasPlayers || filters.notFull;
  const filterPingVersion = filteringByPing || filteringByPlayers ? pings.version : 0;
  const filtered = useMemo(() => {
    if (view !== "all" || applied.similar || applied.readyOnly) {
      return filterServers(
        inView,
        applied,
        servers.modNames,
        getPing,
        gameVersion,
        unlisted,
        servers.modIds,
        currentMods,
      );
    }
    // Outside discovery filters, favourites stay at the top so one that empties or goes offline doesn't
    // vanish from it; only the search narrows them.
    return [
      ...filterServers(
        inView.filter((row) => favourites.has(row.id)),
        { ...NO_FILTERS, search },
        servers.modNames,
      ),
      ...filterServers(
        inView.filter((row) => !favourites.has(row.id)),
        applied,
        servers.modNames,
        getPing,
        gameVersion,
      ),
    ];
    // filterPingVersion is a dependency so ping filters update as results arrive.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [
    view,
    inView,
    applied,
    search,
    unlisted,
    favourites,
    servers.modNames,
    getPing,
    filterPingVersion,
    gameVersion,
    servers.modIds,
    currentMods,
  ]);

  const sortingByPing = sort.key === "ping";
  const pingVersion = sortingByPing ? pings.version : 0;
  // Player counts are read when the list is sorted, not as each answer arrives: they change by a player or two, and
  // re-sorting each time would move rows under the pointer. Sorting again picks up the newest counts.
  const sorted = useMemo(
    () =>
      sortServers(
        filtered,
        sort,
        (id) => getPing(id)?.pingMs,
        (code) => countryName(code, i18n.locale),
        (row) => livePlayers(row, getPing(row.id)).players,
      ),
    // pingVersion is a dependency so the order updates as results arrive.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [filtered, sort, getPing, pingVersion, i18n.locale],
  );
  // On the full list, favourites sit at the top in the chosen order.
  const listed = useMemo(
    () => (view === "all" ? pinFavourites(sorted, favourites) : sorted),
    [view, sorted, favourites],
  );
  const playersShown = useMemo(() => listed.reduce((sum, row) => sum + row.players, 0), [listed]);
  // Favourites stay at the top whatever the sort and filters, so a line under them sets apart the rest, which the sort
  // and any filters apply to. Without it a favourite above a closer server makes the sort look broken.
  const pinned = useMemo(() => {
    if (view !== "all") return 0;
    let count = 0;
    while (count < listed.length && favourites.has(listed[count].id)) count++;
    return count;
  }, [view, listed, favourites]);
  const filtering = filterChips(filters).length > 0;
  const divider =
    pinned === 0 || (pinned === listed.length && !filtering)
      ? null
      : {
          at: pinned,
          label: !filtering
            ? t`Other servers`
            : pinned < listed.length
              ? t`Servers matching your filters`
              : t`No other servers match your filters`,
        };

  // Ordering by ping needs a result for every listed server, not just those on screen.
  useEffect(() => {
    if (sortingByPing || filteringByPing) requestPings(filtered.map((row) => row.id));
  }, [sortingByPing, filteringByPing, filtered, requestPings]);

  const toggleFavourite = useCallback(
    (id: string) => setFavouriteIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id])),
    [setFavouriteIds],
  );

  // One join at a time: downloads whatever mods are missing, then starts the game,
  // unless the player only asked for the mods.
  const playing = useRef(false);
  const { ask: allowDownload, dialog: workshopDialog } = useWorkshopConsent();
  const [downloads] = useState(() => createDownloads(backend));
  const [passwordServer, setPasswordServer] = useState<ServerRow | null>(null);
  // DayZ starting, shown over the app once the mods are ready. The ref says whether the player has hidden it, so a
  // problem afterwards still reaches them as a notification.
  const [gameStart, setGameStart] = useState<GameStart | null>(null);
  const gameStartShown = useRef(false);
  const showGameStart = useCallback((next: GameStart | null) => {
    gameStartShown.current = next !== null;
    setGameStart(next);
  }, []);
  const hideGameStart = useCallback(() => showGameStart(null), [showGameStart]);
  const play = useCallback(
    async (server: ServerRow, password = "", mode: "join" | "list" | "mods" = "join") => {
      const startGame = mode !== "mods";
      if (playing.current) return;
      let starting = false;
      // Claimed straight away, as looking up a saved password can wait on the keyring.
      playing.current = true;
      try {
        setSelectedId(server.id);
        if (unlisted.has(server.id)) {
          toast.info(t`This server is offline`, {
            description: t`It isn't in the server list right now. It comes back once the server is up again.`,
          });
          return;
        }
        // A quick join from a row can beat the debounced folder check on startup.
        const detectedInstall = install === undefined ? await backend.detectInstall(settings.dayzDir) : install;
        if (!detectedInstall) {
          toast.error(t`DayZ wasn't found`, {
            description: t`Set the DayZ folder in Settings.`,
            action: { label: t`Open Settings`, onClick: openFolderSettings },
          });
          return;
        }
        // Quick joins skip the panel's version warning. Check after detection, even on the first click.
        if (mode === "list" && compareGameVersions(server.version, detectedInstall.gameVersion)) {
          toast.info(t`This server runs a different version of DayZ`, {
            description: t`It's likely to turn you away. Check the warning below before selecting Play anyway.`,
          });
          return;
        }
        // Joining from the list, by double-click or Enter, uses the password the player chose to remember.
        if (startGame && server.password && !password) {
          password = (await backend.savedPassword(server.id).catch(() => null)) ?? "";
        }
        // Without its password the server turns the player away only after the mods download and DayZ starts.
        if (startGame && server.password && !password) {
          setPasswordServer(server);
          return;
        }
        const job: Omit<PlayJob, "phase"> = {
          serverId: server.id,
          startsGame: startGame,
          progress: [],
          sizes: {},
          outdated: [],
        };
        setJob({ ...job, phase: "checking" });
        const mods = await backend.serverMods(server.id);
        const ids = mods.map((mod) => mod.steamWorkshopId);
        if (ids.includes(0))
          throw new Error(t`A required mod has no Workshop ID. Ask the server owner for installation instructions.`);
        const check = await backend.installedMods(settings.dayzDir, ids);
        const installed = new Set(check.installed);
        const missing = ids.filter((id) => !installed.has(id));

        if (!startGame && missing.length === 0) {
          toast.info(check.unverified.length ? t`Mod versions unconfirmed` : t`Every mod is already up to date`, {
            description: server.name,
          });
          return;
        }

        if (missing.length > 0) {
          if (!(await allowDownload())) return;
          // Downloading subscribes to them again.
          setUnsubscribedIds((ids) => new Set([...ids].filter((id) => !missing.includes(id))));
          const queued = missing.map((id) => ({ id, status: "queued" as const, downloaded: 0, total: 0 }));
          const { sizes, outdated } = check;
          setJob({ ...job, phase: "downloading", progress: queued, sizes, outdated });
          const finished = await downloads
            .run(missing, (progress) =>
              setJob(
                (current) => current && { ...current, progress, sizes: withReportedSizes(current.sizes, progress) },
              ),
            )
            .catch((e: unknown) => {
              measure("downloadFailed");
              throw e;
            });
          if (finished) measure("download");
          setInstallVersion((version) => version + 1);
          void refreshMods();
          if (finished === null) return;
          if (!finished) {
            toast.info(t`Download cancelled`, {
              description: t`Steam will finish downloading these mods in the background.`,
            });
            return;
          }
          if (!startGame) {
            const name = server.name;
            const count = missing.length;
            toast.success(t`Mods ready`, {
              description: t`${plural(count, { one: "# mod", other: "# mods" })} downloaded for ${name}`,
            });
            return;
          }
        }

        setJob({ ...job, phase: "starting", startsGame: true });
        const start: GameStart = { server, modCount: ids.length, stage: "starting" };
        showGameStart(start);
        starting = true;
        const running = await backend.launch({
          serverId: server.id,
          dayzDir: settings.dayzDir || null,
          profileName: settings.profileName || null,
          password: password || null,
          extraArgs: launchArgs(settings) || null,
        });
        if (rememberRecent.current)
          setRecentIds((ids) => [server.id, ...ids.filter((id) => id !== server.id)].slice(0, MAX_RECENT));
        // Joining keeps showing DayZ starting until the game is running: on Linux, Steam and Proton take a while first.
        const action = afterStart(running, settings.afterLaunch);
        if (action === "slow") measure("slow");
        else launched();
        if (action === "slow") {
          if (gameStartShown.current) showGameStart({ ...start, stage: "slow" });
          else
            toast.info(
              t`DayZ hasn't started yet`,
              reportable("slowStart", null, t`It may still be loading. If it doesn't open, check Steam for a message.`),
            );
        } else if (action === "keep") {
          if (gameStartShown.current) showGameStart({ ...start, stage: "running" });
        } else {
          // Out of the way along with the window, so it isn't still there when the launcher comes back.
          showGameStart(null);
        }
        if (action === "minimise") void backend.minimiseWindow();
        if (action === "close") void finishUsage().then(() => backend.closeWindow());
      } catch (e) {
        if (starting) measure("failed");
        setInstallVersion((version) => version + 1);
        if (gameStartShown.current) {
          setGameStart((current) => current && { ...current, stage: "failed", error: errorMessage(e), failure: e });
        } else {
          toast.error(
            startGame ? t`Couldn't start DayZ` : t`Couldn't download the mods`,
            reportable(startGame ? "join" : "modDownload", e, errorMessage(e)),
          );
        }
      } finally {
        playing.current = false;
        setJob(null);
      }
    },
    [
      allowDownload,
      downloads,
      install,
      settings,
      setRecentIds,
      unlisted,
      showGameStart,
      t,
      refreshMods,
      openFolderSettings,
    ],
  );

  const playFromList = useCallback((server: ServerRow) => void play(server, "", "list"), [play]);

  // Updates or verifies mods from the mods page. Both are the same request to Steam, which checks an installed mod's
  // files before downloading what's missing. Shares the lock with joining, as both talk to Steam.
  const [modJob, setModJob] = useState<ModJob | null>(null);
  const runModJob = useCallback(
    async (kind: ModJob["kind"], ids: number[]) => {
      if (playing.current || ids.length === 0) return;
      playing.current = true;
      const count = ids.length;
      setModJob({ kind, progress: ids.map((id) => ({ id, status: "queued" as const, downloaded: 0, total: 0 })) });
      try {
        if (!(await allowDownload())) return;
        // Progress arriving after the job ended is dropped, so it can't bring the finished job back.
        const finished = await downloads.run(ids, (progress) => setModJob((current) => current && { kind, progress }));
        if (finished === null) return;
        if (finished) measure(kind === "verify" ? "verify" : "download");
        if (kind === "verify") {
          if (finished) {
            toast.success(t`Mods verified`, {
              description: t`Steam checked ${plural(count, { one: "# mod", other: "# mods" })} and downloaded again any files that were missing or incomplete.`,
            });
          } else {
            toast.info(t`Verify cancelled`, { description: t`Steam will finish any repairs it had started.` });
          }
        } else if (finished) {
          toast.success(t`Mods up to date`, {
            description: t`${plural(count, { one: "# mod", other: "# mods" })} downloaded.`,
          });
        } else {
          toast.info(t`Update cancelled`, {
            description: t`Steam will finish downloading these mods in the background.`,
          });
        }
      } catch (e) {
        measure(kind === "verify" ? "verifyFailed" : "downloadFailed");
        toast.error(
          kind === "verify" ? t`Couldn't verify the mods` : t`Couldn't update the mods`,
          reportable(kind === "verify" ? "modVerify" : "modUpdate", e, errorMessage(e)),
        );
      } finally {
        playing.current = false;
        setModJob(null);
        setInstallVersion((version) => version + 1);
        void refreshMods();
      }
    },
    [allowDownload, downloads, refreshMods, t],
  );

  const updateMods = useCallback((ids: number[]) => void runModJob("update", ids), [runModJob]);
  const verifyMods = useCallback((ids: number[]) => void runModJob("verify", ids), [runModJob]);

  const unsubscribeMods = useCallback(
    async (ids: number[], progress: (completed: number) => void) => {
      if (playing.current) throw new Error(t`Wait for the mods to finish downloading, then try again.`);
      playing.current = true;
      try {
        return await backend.unsubscribeMods(ids, (completed, removed) => {
          progress(completed);
          if (removed.length) setUnsubscribedIds((current) => new Set([...current, ...removed]));
        });
      } finally {
        playing.current = false;
        setInstallVersion((version) => version + 1);
        void refreshMods();
      }
    },
    [refreshMods, t],
  );

  function cancelDownload() {
    // The Cancel button disappears with the progress panel.
    document.querySelector<HTMLElement>('main [role="grid"]')?.focus({ preventScroll: true });
    downloads.cancel();
  }

  // Keep the player's choice when it is in this list. A newly opened list has a
  // usable deck immediately and an empty list never inherits another list's deck.
  const selectedRow = useMemo(() => listed.find((row) => row.id === selectedId), [listed, selectedId]);
  const direct = addressId && addressId === selectedId ? byId.get(addressId) : undefined;
  const listFailed = servers.status === "error" && view === "all" && !direct;
  const selected = listFailed ? undefined : (selectedRow ?? direct ?? listed[0]);
  const installedIds = useMemo(
    () =>
      install && subscribedMods
        ? new Set(subscribedMods.filter((mod) => mod.installed && !needsDownload(mod)).map((mod) => mod.id))
        : null,
    [install, subscribedMods],
  );
  const rememberOnline = useCallback((found: ServerRow[]) => setAskedRows((rows) => replaceRows(rows, found)), []);
  const activity = useServerActivity(liveQueries, pings, unlisted, rememberOnline);
  async function importFavourites() {
    try {
      const ids = await backend.importDzsa();
      if (!ids) return;
      const added = ids.filter((id) => !favourites.has(id));
      if (!added.length) {
        toast.info(t`No new DZSA favourites found`);
        return;
      }
      setFavouriteIds((prev) => [...new Set([...prev, ...added])]);
      const count = added.length;
      toast.success(t`DZSA favourites added: ${count}`);
    } catch {
      toast.error(t`Couldn't import DZSA favourites. Choose DZSA’s settings.json file.`);
    }
  }
  const selectedPing = selected && pings.get(selected.id);

  return (
    <>
      {workshopDialog}
      {activity.dialog}
      <AppShell
        mark={<AppMark className="size-6" />}
        markClassName="text-primary"
        // Linux keeps the system title bar.
        systemTitleBar={hasSystemTitleBar}
        sidebar={
          <AppSidebar
            view={view}
            onViewChange={changeView}
            counts={counts}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        }
      >
        {view === "mods" ? (
          <Suspense fallback={<main aria-busy="true" className="flex-1" />}>
            <ModsPage
              key={subscribed.session ?? "signed-out"}
              state={{ ...subscribed, mods: subscribedMods }}
              searchingForDayz={install === undefined}
              servers={modServers}
              favouritesUsing={favouritesUsing}
              job={modJob}
              busy={job !== null || modJob !== null}
              onUpdate={updateMods}
              onVerify={verifyMods}
              onCancelUpdate={cancelDownload}
              onUnsubscribe={unsubscribeMods}
              onOpenSettings={openFolderSettings}
              onBrowseServers={() => setView("all")}
            />
          </Suspense>
        ) : (
          <>
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              {setupDone && !setupOpen && !tourOpen && !sizeChosen && settings.uiScale === 1 && (
                <InterfaceSizeOffer
                  onChoose={(uiScale) => {
                    setSizeChosen(true);
                    if (uiScale !== 1) setSettings({ ...settings, uiScale });
                  }}
                />
              )}
              {/* Saved servers and LAN can still be queried when the public list fails. */}
              {listFailed ? (
                <Message
                  icon={<ServerCrash className="size-6" aria-hidden />}
                  title={t`The server list couldn't be loaded`}
                  description={servers.error}
                  action={
                    <Button onClick={servers.refresh} aria-busy={servers.refreshing} disabled={servers.refreshing}>
                      {servers.refreshing ? (
                        <>
                          <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
                          <Trans>Trying again…</Trans>
                        </>
                      ) : (
                        <Trans>Try again</Trans>
                      )}
                    </Button>
                  }
                />
              ) : (
                <>
                  <ServerToolbar
                    title={{ all: t`All servers`, favourites: t`Favourites`, recent: t`Recent`, lan: t`LAN` }[view]}
                    total={inView.length}
                    players={playersShown}
                    filters={filters}
                    onChange={setFilters}
                    maps={maps}
                    versions={versions}
                    gameVersion={gameVersion}
                    countries={countries}
                    mods={mods}
                    shown={listed.length}
                    refreshing={view === "lan" ? lan.searching : servers.refreshing}
                    onRefresh={view === "lan" ? lan.search : servers.refresh}
                    refreshLabel={view === "lan" ? t`Search the network again` : t`Refresh server list`}
                    onImport={view === "favourites" ? () => void importFavourites() : undefined}
                    onAddServer={() => setJoinOpen(true)}
                  />
                  <ServerTable
                    compact={compact}
                    showCountryFlags={settings.showCountryFlags}
                    showFullCountryNames={settings.showFullCountryNames}
                    installedIds={installedIds}
                    modIds={servers.modIds}
                    rows={listed}
                    loading={view === "lan" ? !lan.searched : servers.status === "loading"}
                    sort={sort}
                    onSort={setSort}
                    selectedId={direct && !selectedRow ? null : (selected?.id ?? null)}
                    onSelect={selectRow}
                    onPlay={playFromList}
                    onActivity={activity.show}
                    watching={activity.watches}
                    onSimilar={(row) => {
                      changeView("all");
                      setSelectedId(null);
                      setComparison({
                        ...NO_FILTERS,
                        readyOnly: filters.readyOnly,
                        similar: similarityTarget(row, servers.modIds),
                      });
                    }}
                    onLoadMods={(server) => void play(server, "", "mods")}
                    favourites={favourites}
                    unlisted={unlisted}
                    onToggleFavourite={toggleFavourite}
                    pings={pings}
                    search={search}
                    modNames={servers.modNames}
                    gameVersion={gameVersion}
                    divider={divider}
                    empty={
                      inView.length === 0 && view === "lan" ? (
                        <div className="signal-lan flex flex-col items-center text-center">
                          <div className="signal-art rounded-xl" aria-hidden />
                          <h2 className="font-display">
                            <Trans>No LAN servers found</Trans>
                          </h2>
                          <p className="text-muted-foreground">
                            <Trans>Check that the server is running on your local network.</Trans>
                          </p>
                          <Button
                            className="signal-control"
                            onClick={lan.search}
                            aria-busy={lan.searching}
                            disabled={lan.searching}
                          >
                            {lan.searching ? (
                              <>
                                <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
                                <Trans>Searching…</Trans>
                              </>
                            ) : (
                              <Trans>Refresh LAN</Trans>
                            )}
                          </Button>
                        </div>
                      ) : inView.length === 0 && view !== "all" ? (
                        <Message
                          icon={view === "favourites" ? <Star aria-hidden /> : <Clock aria-hidden />}
                          title={view === "favourites" ? t`No favourites yet` : t`No recent servers`}
                          description={
                            view === "favourites"
                              ? t`Star a server to keep it here.`
                              : t`Servers you join from the launcher show up here.`
                          }
                          action={
                            <Button variant="secondary" onClick={() => setView("all")}>
                              <Trans>Browse all servers</Trans>
                            </Button>
                          }
                        />
                      ) : (
                        <Message
                          icon={<SearchX className="size-6" aria-hidden />}
                          title={t`No servers match`}
                          description={t`Try a different search or fewer filters.`}
                          action={
                            activeFilterCount(applied) > 0 && (
                              <Button variant="secondary" onClick={() => setFilters({ ...NO_FILTERS })}>
                                <Trans>Clear filters</Trans>
                              </Button>
                            )
                          }
                        />
                      )
                    }
                  />
                </>
              )}
            </main>

            {selected && (
              <ServerDetail
                server={selected}
                liveQueries={liveQueries}
                ping={selectedPing}
                offline={unlisted.has(selected.id) ? "unlisted" : selectedPing?.offline ? "not-answering" : null}
                install={install ?? null}
                dayzDir={settings.dayzDir}
                favourite={favourites.has(selected.id)}
                onToggleFavourite={toggleFavourite}
                job={job?.serverId === selected.id ? job : null}
                busy={job !== null || modJob !== null}
                installVersion={installVersion}
                onPlay={(server) => (server.password ? setPasswordServer(server) : void play(server))}
                onLoad={(server) => void play(server, "", "mods")}
                onCancelDownload={cancelDownload}
                onOpenSettings={openFolderSettings}
                onRefreshPlayers={(id) => {
                  if (unlisted.has(id)) {
                    void backend
                      .queryServers([id])
                      .then((rows) => {
                        if (rows.length) {
                          rememberOnline(rows);
                          pings.refresh(id);
                        } else toast.info(t`This server is offline`);
                      })
                      .catch((e) => toast.error(errorMessage(e)));
                  } else pings.refresh(id);
                }}
              />
            )}
          </>
        )}
        {job?.phase === "downloading" && (view === "mods" || job.serverId !== selected?.id) && (
          <div className="signal-background-download relative shrink-0 bg-card">
            <div className="flex min-w-0 items-center gap-4">
              <p className="w-1/4 truncate font-medium">{byId.get(job.serverId)?.name ?? job.serverId}</p>
              <DownloadStatus
                progress={job.progress}
                sizes={job.sizes}
                outdated={job.outdated}
                startsGame={job.startsGame}
                onCancel={cancelDownload}
              />
            </div>
          </div>
        )}
      </AppShell>

      {passwordServer && (
        <ServerPasswordDialog
          key={passwordServer.id}
          server={passwordServer}
          onClose={() => setPasswordServer(null)}
          onContinue={(password) => {
            setPasswordServer(null);
            void play(passwordServer, password);
          }}
        />
      )}
      <GameStartDialog start={gameStart} onClose={hideGameStart} onOpenFolders={openFolderSettings} />

      {report && (
        <Suspense fallback={null}>
          <ReportDialog dayzDir={settings.dayzDir} />
        </Suspense>
      )}

      {setupDone && !usageReviewed && (
        <UsageNotice settings={settings} done={(next) => setSettings({ ...next, usageReviewed: true })} />
      )}
      {setupOpen !== undefined && (
        <Suspense fallback={null}>
          <FirstRunDialog
            open={setupOpen}
            settings={settings}
            install={install}
            onChange={setSettings}
            onDone={(tour) => {
              setSetupOpen(false);
              setSettings({ ...settings, usageReviewed: true });
              setSetupDone(true);
              if (tour) startTour();
            }}
          />
        </Suspense>
      )}

      {tourOpen && (
        <Suspense fallback={null}>
          <WelcomeTour
            listFailed={listFailed}
            canPreview={!!selected && !(job?.phase === "downloading" && job.serverId === selected.id)}
            onClose={() => setTourOpen(false)}
          />
        </Suspense>
      )}

      {joinOpen !== undefined && (
        <Suspense fallback={null}>
          <JoinAddressDialog
            key={linkAddress}
            initialAddress={linkAddress}
            open={joinOpen}
            onOpenChange={(open) => {
              setJoinOpen(open);
              if (!open) setLinkAddress("");
            }}
            onFound={(server) => {
              selectAddress(server);
              const name = server.name;
              toast.success(t`Server found`, {
                description: t`${name}. Select Play to join.`,
              });
            }}
          />
        </Suspense>
      )}

      {settingsOpen !== undefined && (
        <Suspense fallback={null}>
          <SettingsDialog
            onClearHistory={() => {
              asked.current = null;
              setRecentIds([]);
              setAskedRows((rows) => rows.filter((row) => !recents.has(row.id) || favourites.has(row.id)));
              setSavedServers((saved) =>
                Object.fromEntries(Object.entries(saved).filter(([id]) => favourites.has(id))),
              );
            }}
            hasHistory={recentIds.length > 0}
            compact={compact}
            onCompactChange={setCompact}
            section={settingsSection}
            onSectionChange={setSettingsSection}
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            settings={settings}
            onChange={(next) => {
              if (next.uiScale !== settings.uiScale) setSizeChosen(true);
              setSettings(next);
            }}
            install={install}
            onTour={startTour}
            onRunSetup={() => {
              setSettingsOpen(false);
              setSetupOpen(true);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
