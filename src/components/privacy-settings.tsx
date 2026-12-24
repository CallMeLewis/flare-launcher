import { UsageSettings } from "./usage-settings";
import { useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { SettingRow, SettingsGroup } from "@/ui";
import { Button } from "@/ui/components/button";
import { Switch } from "@/ui/components/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/alert-dialog";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/ui/components/dialog";
import { backend, errorMessage } from "@/lib/backend";
import { openReport } from "@/lib/report";
import type { Settings } from "@/lib/types";
import policy from "../../PRIVACY.md?raw";

type Choices = { settings: Settings; set: (patch: Partial<Settings>) => void };

export function ActivitySettings({ settings, set, setup = false }: Choices & { setup?: boolean }) {
  const { t } = useLingui();
  const prefix = setup ? "setup-" : "";
  return (
    <>
      <SettingRow
        id={prefix + "discord-status"}
        label={t`Discord activity`}
        description={t`Show browsing and game time on Discord while Flare is open. Your server stays private.`}
      >
        <Switch
          id={prefix + "discord-status"}
          aria-describedby={prefix + "discord-status-description"}
          checked={settings.discordStatus}
          onCheckedChange={(discordStatus) => set({ discordStatus })}
        />
      </SettingRow>
      <SettingRow
        id={prefix + "live-queries"}
        label={t`Live server queries`}
        description={t`Check ping, players and mods automatically. Server operators can see your IP address.`}
      >
        <Switch
          id={prefix + "live-queries"}
          aria-describedby={prefix + "live-queries-description"}
          checked={settings.liveQueries}
          onCheckedChange={(liveQueries) => set({ liveQueries })}
        />
      </SettingRow>
      {setup && <UsageSettings setup settings={settings} set={set} />}
    </>
  );
}

export function PrivacySettings({
  settings,
  set,
  hasHistory,
  onClearHistory,
}: Choices & { hasHistory: boolean; onClearHistory: () => void }) {
  const { t } = useLingui();
  const [action, confirm] = useState<"history" | "passwords" | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [usageOnly, setUsageOnly] = useState(false);
  const clear = t`Clear history`;
  const forget = t`Forget passwords`;
  async function remove() {
    if (action === "history") {
      onClearHistory();
      return;
    }
    if (action !== "passwords") return;
    setBusy(true);
    try {
      await backend.forgetPasswords();
      toast.success(t`Saved server passwords removed.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <SettingsGroup showTitle title={t`Activity`}>
        <ActivitySettings settings={settings} set={set} />
      </SettingsGroup>
      <SettingsGroup showTitle title={t`Usage statistics`}>
        <UsageSettings settings={settings} set={set} />
        <SettingRow id="usage-info" label={t`What’s collected`} description={t`Read the details offline in English.`}>
          <Button
            id="usage-info"
            variant="secondary"
            size="sm"
            onClick={() => {
              setUsageOnly(true);
              setShowPolicy(true);
            }}
          >
            <Trans>View details</Trans>
          </Button>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup showTitle title={t`Local data`}>
        <SettingRow
          id="remember-recent"
          label={t`Remember recently joined servers`}
          description={t`Save the last 30 servers on this computer.`}
        >
          <Switch
            id="remember-recent"
            aria-describedby="remember-recent-description"
            checked={settings.rememberRecent}
            onCheckedChange={(rememberRecent) => set({ rememberRecent })}
          />
        </SettingRow>
        <SettingRow id="clear-history" label={t`Recent servers`} description={t`Keep favourites and saved passwords.`}>
          <Button
            id="clear-history"
            variant="secondary"
            size="sm"
            disabled={!hasHistory}
            onClick={() => confirm("history")}
          >
            {clear}
          </Button>
        </SettingRow>
        <SettingRow
          id="forget-passwords"
          label={t`Saved server passwords`}
          description={t`Remove all Flare server passwords from this computer’s password store.`}
        >
          <Button
            id="forget-passwords"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => confirm("passwords")}
          >
            {forget}
          </Button>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup showTitle title={t`Diagnostics`}>
        <SettingRow
          id="privacy-report"
          label={t`Problem report`}
          description={t`Review diagnostic information before sending.`}
        >
          <Button id="privacy-report" variant="secondary" size="sm" onClick={() => openReport(null)}>
            <Trans>Send report</Trans>
          </Button>
        </SettingRow>
        <SettingRow id="policy" label={t`Privacy policy`} description={t`Read the policy offline in English.`}>
          <Button
            id="policy"
            variant="secondary"
            size="sm"
            onClick={() => {
              setUsageOnly(false);
              setShowPolicy(true);
            }}
          >
            <Trans>View policy</Trans>
          </Button>
        </SettingRow>
      </SettingsGroup>
      <AlertDialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open) confirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{action === "history" ? clear : forget}</AlertDialogTitle>
            <AlertDialogDescription>
              {action === "history"
                ? t`Remove all recent servers? Your favourites and passwords will stay saved.`
                : t`Forget all saved server passwords? You will need to enter them again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <Trans>Cancel</Trans>
            </AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void remove()}>
              {action === "history" ? clear : forget}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={showPolicy} onOpenChange={setShowPolicy}>
        <DialogContent className="signal-dialog max-w-2xl">
          <DialogTitle>{usageOnly ? t`Usage statistics` : t`Privacy policy`}</DialogTitle>
          <DialogDescription className="sr-only">
            {usageOnly ? t`Read the details offline in English.` : t`Read the policy offline in English.`}
          </DialogDescription>
          <div className="selectable max-h-[65vh] overflow-auto pr-3 text-sm leading-relaxed" tabIndex={0}>
            {(usageOnly
              ? policy.slice(
                  policy.indexOf("## Launcher usage statistics"),
                  policy.indexOf("## Updates and aggregate counts"),
                )
              : policy
            )
              .trim()
              .split(/\r?\n\r?\n/)
              .map((part) =>
                part.startsWith("## ") ? (
                  <h3 key={part} className="mb-1 mt-4 font-semibold">
                    {part.slice(3)}
                  </h3>
                ) : part.startsWith("- ") ? (
                  <ul key={part} className="mb-2 list-disc space-y-1 pl-5">
                    {part.split(/\r?\n/).map((line) => (
                      <li key={line}>{line.slice(2)}</li>
                    ))}
                  </ul>
                ) : part.startsWith("# ") ? null : (
                  <p key={part} className="mb-2">
                    {part}
                  </p>
                ),
              )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
