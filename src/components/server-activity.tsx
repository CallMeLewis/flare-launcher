import { useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/ui/components/dialog";
import { Button } from "@/ui/components/button";
import { backend } from "@/lib/backend";
import { checkWatch, peaks, type AlertKind, type Watch, type Sample } from "@/lib/activity";
import type { ServerRow } from "@/lib/types";
import type { Pings } from "@/hooks/use-pings";

export function useServerActivity(
  enabled: boolean,
  pings: Pings,
  unlisted: ReadonlySet<string>,
  onFound: (rows: ServerRow[]) => void,
) {
  const { t } = useLingui();
  const [server, show] = useState<ServerRow | null>(null);
  const [watches, setWatches] = useState<Record<string, Watch>>({});
  const { refresh, get, version } = pings;
  useEffect(() => {
    if (!enabled) {
      if (Object.keys(watches).length) setWatches({});
      return;
    }
    let active = true;
    const watching = Object.keys(watches);
    if (!watching.length) return;
    const timer = setInterval(() => {
      const missing = watching.filter((id) => unlisted.has(id) || get(id)?.offline);
      if (missing.length)
        void backend
          .queryServers(missing)
          .then((rows) => {
            if (active && rows.length) {
              onFound(rows);
              rows.forEach((row) => refresh(row.id));
            }
          })
          .catch(() => {});
      watching.filter((id) => !missing.includes(id)).forEach(refresh);
    }, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [enabled, watches, refresh, get, unlisted, onFound]);
  useEffect(() => {
    for (const [id, watch] of Object.entries(watches)) {
      const ping = get(id);
      if (!ping) continue;
      const status = checkWatch(watch, ping);
      if (status === "offline" && !watch.offline)
        setWatches((prev) => ({ ...prev, [id]: { ...watch, offline: true } }));
      if (status !== "notify") continue;
      setWatches((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      const title = watch.kind === "slot" ? t`A slot is available` : t`Server back online`;
      toast.success(title, { description: watch.name, duration: 15000 });
      void backend.serverNotification(title, watch.name).catch(() => {});
    }
  }, [version, get, watches, t]);

  function toggle(kind: AlertKind) {
    if (!enabled || !server) return;
    const { id, name } = server;
    const next = { ...watches };
    if (next[id]?.kind === kind) delete next[id];
    else {
      next[id] = { name, kind, since: Date.now(), offline: unlisted.has(id) || !!get(id)?.offline };
      refresh(id);
    }
    setWatches(next);
  }
  return {
    show,
    watches,
    dialog: server && (
      <Activity
        enabled={enabled}
        key={server.id}
        server={server}
        watch={watches[server.id]}
        toggle={toggle}
        close={() => show(null)}
      />
    ),
  };
}

function Activity({
  enabled,
  server,
  watch,
  toggle,
  close,
}: {
  enabled: boolean;
  server: ServerRow;
  watch?: Watch;
  toggle: (kind: AlertKind) => void;
  close: () => void;
}) {
  const { t, i18n } = useLingui();
  const [hours, setHours] = useState(24);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [samples, setSamples] = useState<Sample[] | null>();
  useEffect(() => {
    let closed = false;
    async function load() {
      const result = await backend.population(server.id).catch(() => null);
      if (!closed) setSamples(result);
    }
    void load();
    const timer = setInterval(() => void load(), 15 * 60_000);
    return () => {
      closed = true;
      clearInterval(timer);
    };
  }, [server.id]);
  const data = peaks(samples ?? [], hours, now);
  const max = Math.max(1, server.maxPlayers, ...data.map((p) => p.players ?? 0));
  const date = (at: number) =>
    new Date(at).toLocaleString(i18n.locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="signal-dialog">
        <DialogTitle>
          <Trans>Population and alerts</Trans>
        </DialogTitle>
        <DialogDescription className="mt-2 break-words">{server.name}</DialogDescription>
        <div className="mt-5 flex flex-wrap gap-2">
          {([24, 168, 720] as const).map((n) => (
            <Button key={n} size="sm" variant="toggle" aria-pressed={hours === n} onClick={() => setHours(n)}>
              {n === 24 ? t`24 hours` : n === 168 ? t`7 days` : t`30 days`}
            </Button>
          ))}
        </div>
        <div className="mt-4 flex h-36 items-end gap-1 border-b">
          {data.map(({ at, players }) => {
            const label = date(at) + " · " + (players ?? "—");
            return (
              <div
                key={at}
                title={label}
                aria-label={label}
                role="img"
                className="flex h-full min-w-0 flex-1 flex-col justify-end text-center"
              >
                {players !== null && (
                  <>
                    <span className="data text-[10px]">{players}</span>
                    <div className="min-h-px rounded-t-sm bg-primary" style={{ height: (100 * players) / max + "%" }} />
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>{date(data[0].at)}</span>
          <span>{date(now)}</span>
        </div>
        <p role="status" className="my-4 text-sm text-muted-foreground">
          {samples === undefined
            ? t`Loading population history…`
            : samples === null
              ? t`Population history is unavailable.`
              : data.every((point) => point.players === null)
                ? t`No observations for this period.`
                : t`Peak players recorded by Flare every hour. Gaps mean no data.`}
        </p>
        {enabled ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Button variant="toggle" aria-pressed={watch?.kind === "slot"} onClick={() => toggle("slot")}>
                {watch?.kind === "slot" ? t`Cancel slot alert` : t`Notify when a slot is available`}
              </Button>
              <Button variant="toggle" aria-pressed={watch?.kind === "online"} onClick={() => toggle("online")}>
                {watch?.kind === "online" ? t`Cancel restart alert` : t`Notify when back online`}
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              <Trans>Choose one alert per server. Alerts stop after firing or when Flare closes.</Trans>
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            <Trans>Turn on live server queries in Privacy to use alerts.</Trans>
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
