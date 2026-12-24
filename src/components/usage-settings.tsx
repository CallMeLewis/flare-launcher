import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { SettingRow, SettingsGroup } from "@/ui";
import { Switch } from "@/ui/components/switch";
import { Button } from "@/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/ui/components/dialog";
import { deleteUsage, hasUsageData } from "@/lib/usage";
import type { Settings } from "@/lib/types";

type Choices = { settings: Settings; set: (patch: Partial<Settings>) => void };
export function UsageSettings({ settings, set, setup = false }: Choices & { setup?: boolean }) {
  const { t } = useLingui();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const prefix = setup ? "setup-" : "";
  const remove = t`Delete detailed data`;
  async function erase() {
    setBusy(true);
    set({ basicStats: false, extendedStats: false });
    try {
      await deleteUsage();
      toast.success(t`Detailed usage data deleted.`);
    } catch {
      toast.error(t`Flare couldn’t delete your detailed data. Sharing is off. Try again when you’re online.`);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <>
      <SettingRow
        id={prefix + "basic-stats"}
        label={t`Basic usage statistics`}
        description={t`Help us understand how often people return to Flare and launch DayZ. It sends your Flare version, operating system and update channel without an installation ID.`}
      >
        <Switch
          id={prefix + "basic-stats"}
          aria-describedby={prefix + "basic-stats-description"}
          disabled={busy}
          checked={settings.basicStats}
          onCheckedChange={(basicStats) => set(basicStats ? { basicStats } : { basicStats, extendedStats: false })}
        />
      </SettingRow>
      <SettingRow
        id={prefix + "extended-stats"}
        label={t`Detailed usage statistics`}
        description={t`Share which features you use and how long you’re active. Flare also records server list load times and whether DayZ launches, mod downloads and file checks succeed. Flare links these details to a random installation ID for 90 days.`}
      >
        <Switch
          id={prefix + "extended-stats"}
          aria-describedby={prefix + "extended-stats-description"}
          disabled={busy || !settings.basicStats}
          checked={settings.extendedStats}
          onCheckedChange={(extendedStats) => set({ extendedStats })}
        />
      </SettingRow>
      {!setup && (
        <SettingRow
          id="erase-usage"
          label={t`Detailed usage data`}
          description={t`Turn off both settings and delete the detailed data linked to this installation.`}
        >
          <Button
            id="erase-usage"
            size="sm"
            variant="secondary"
            disabled={busy || (!settings.extendedStats && !hasUsageData())}
            onClick={() => setConfirm(true)}
          >
            {remove}
          </Button>
        </SettingRow>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="signal-dialog">
          <DialogTitle>{remove}</DialogTitle>
          <DialogDescription>
            <Trans>
              Delete the detailed data for this installation and turn off both settings? Basic counts have no
              installation ID, so they can’t be removed individually.
            </Trans>
          </DialogDescription>
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>
              <Trans>Cancel</Trans>
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void erase()}>
              {remove}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function UsageNotice({ settings, done }: { settings: Settings; done: (next: Settings) => void }) {
  const [draft, update] = useState(settings);
  const { t } = useLingui();
  function decline() {
    done({ ...settings, basicStats: false, extendedStats: false });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) decline();
      }}
    >
      <DialogContent className="signal-dialog max-w-xl">
        <DialogTitle>
          <Trans>Usage statistics</Trans>
        </DialogTitle>
        <DialogDescription>
          <Trans>
            Choose which statistics to share with Flare. You can change this at any time in Settings → Privacy.
          </Trans>
        </DialogDescription>
        <SettingsGroup title={t`Usage statistics`}>
          <UsageSettings setup settings={draft} set={(patch) => update({ ...draft, ...patch })} />
        </SettingsGroup>
        <DialogFooter>
          <Button variant="secondary" onClick={decline}>
            <Trans>Don’t share</Trans>
          </Button>
          <Button onClick={() => done(draft)}>
            <Trans>Save choices</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
