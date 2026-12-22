import { useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { Compass } from "lucide-react";
import { desktopPlatform, SettingRow, SettingsGroup } from "@/ui";
import { DayzFolderField, THEMES } from "@/components/settings-dialog";
import { Button } from "@/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/ui/components/dialog";
import { Input } from "@/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/components/select";
import { Switch } from "@/ui/components/switch";
import { addToAppMenu, markAppMenuOffered } from "@/hooks/use-app-menu-offer";
import { backend } from "@/lib/backend";
import type { Install, Settings, Theme } from "@/lib/types";

type Props = {
  open: boolean;
  settings: Settings;
  /** `undefined` while DayZ is still being looked for. */
  install: Install | null | undefined;
  onChange: (settings: Settings) => void;
  onDone: (tour: boolean) => void;
};

/**
 * The few choices worth making before the first game, shown once. Each applies as it's made, like Settings, so leaving
 * at any point keeps what was chosen and every other setting keeps its default.
 */
export function FirstRunDialog({ open, settings, install, onChange, onDone }: Props) {
  const { t, i18n } = useLingui();
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  // Only an AppImage that isn't in the app menu yet is offered it, and it's added on finishing: adding may move the
  // launcher and reopen it.
  const [offerAppMenu, setOfferAppMenu] = useState(false);
  const [addAppMenu, setAddAppMenu] = useState(true);
  useEffect(() => {
    if (!open) return;
    backend
      .appMenuStatus()
      .then((menu) => setOfferAppMenu(menu.supported && !menu.added))
      .catch(() => setOfferAppMenu(false));
  }, [open]);

  const finish = (tour = false) => {
    if (offerAppMenu) {
      // Answered here, so the launcher doesn't offer it again.
      markAppMenuOffered();
      if (addAppMenu) void addToAppMenu();
    }
    onDone(tour);
  };

  const platform = desktopPlatform();
  const skipIntro = settings.skipIntro && settings.noSplash;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish()}>
      {/* Scrolls rather than running off a short window: on Linux it can hold an extra row for the app menu. */}
      <DialogContent className="signal-dialog signal-setup">
        <DialogTitle>
          <Trans>Welcome to Flare Launcher</Trans>
        </DialogTitle>
        <DialogDescription className="sr-only">
          <Trans>A few choices before your first game. You can change any of them later in Settings.</Trans>
        </DialogDescription>
        <div className="signal-art" aria-hidden />
        {/* Where DayZ is, so a player it wasn't found for learns here rather than from a greyed-out Play. */}
        {install && !settings.dayzDir ? (
          <p title={install.dayzDir} className="signal-detected text-success">
            <span aria-hidden>✓ &nbsp;</span>
            <Trans>DayZ found through Steam</Trans>
          </p>
        ) : (
          install !== undefined && (
            <DayzFolderField id="setup-dayz-dir" settings={settings} onChange={set} install={install} />
          )
        )}

        <SettingsGroup title={t`In game`}>
          <SettingRow
            id="setup-profile-name"
            label={t`Character name`}
            description={t`Leave blank to use the name set in DayZ.`}
          >
            <Input
              id="setup-profile-name"
              aria-describedby="setup-profile-name-description"
              placeholder={t`Name set in DayZ`}
              autoComplete="off"
              spellCheck={false}
              value={settings.profileName}
              onChange={(event) => set({ profileName: event.target.value })}
              className="w-52 shrink-0"
            />
          </SettingRow>
          <SettingRow
            id="setup-skip-intro"
            label={t`Skip the intro and splash screens`}
            description={t`Go straight to loading.`}
          >
            <Switch
              id="setup-skip-intro"
              aria-describedby="setup-skip-intro-description"
              checked={skipIntro}
              onCheckedChange={(checked) => set({ skipIntro: checked, noSplash: checked })}
            />
          </SettingRow>
        </SettingsGroup>

        <SettingsGroup title={t`Launcher`}>
          <SettingRow id="setup-theme" label={t`Theme`} description={t`Follow ${platform} or choose a theme.`}>
            <Select value={settings.theme} onValueChange={(value) => set({ theme: value as Theme })}>
              <SelectTrigger id="setup-theme" aria-describedby="setup-theme-description">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {THEMES.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {i18n._(label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
          <SettingRow
            id="setup-after-launch"
            label={t`When DayZ starts`}
            description={t`Choose what happens to Flare.`}
          >
            <Select
              value={settings.afterLaunch}
              onValueChange={(value) => set({ afterLaunch: value as Settings["afterLaunch"] })}
            >
              <SelectTrigger
                id="setup-after-launch"
                aria-describedby="setup-after-launch-description"
                className="w-52 shrink-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="keep">
                  <Trans>Keep the launcher open</Trans>
                </SelectItem>
                <SelectItem value="minimise">
                  <Trans>Minimise the launcher</Trans>
                </SelectItem>
                <SelectItem value="close">
                  <Trans>Close the launcher</Trans>
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
          {/* On by default, so it's offered here: it tells the player's friends something about them. */}
          <SettingRow
            id="setup-discord-status"
            label={t`Discord activity`}
            description={
              settings.afterLaunch === "close"
                ? t`Lets your Discord friends see you're using Flare Launcher. It closes when DayZ starts, so they won't see when you're in game.`
                : t`Show when you’re using Flare Launcher.`
            }
          >
            <Switch
              id="setup-discord-status"
              aria-describedby="setup-discord-status-description"
              checked={settings.discordStatus}
              onCheckedChange={(checked) => set({ discordStatus: checked })}
            />
          </SettingRow>
          {offerAppMenu && (
            <SettingRow
              id="setup-app-menu"
              label={t`Add to the app menu`}
              description={t`Open Flare Launcher like any other app. The file moves to your Applications folder.`}
            >
              <Switch
                id="setup-app-menu"
                aria-describedby="setup-app-menu-description"
                checked={addAppMenu}
                onCheckedChange={setAddAppMenu}
              />
            </SettingRow>
          )}
        </SettingsGroup>

        <DialogFooter>
          <Button variant="ghost" onClick={() => finish()}>
            <Trans>Start browsing</Trans>
          </Button>
          <Button className="signal-control" onClick={() => finish(true)}>
            <Compass aria-hidden />
            <Trans>Take a tour</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
