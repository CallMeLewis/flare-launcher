import { useContext, useEffect, useState } from "react";
import {
  AboutSection,
  AppearanceSettings,
  SettingRow,
  SettingsDialog as FlareSettingsDialog,
  SettingsGroup,
} from "@/ui";
import { SettingsSearch, SettingMatch } from "@/ui/settings/settings-group";
import { PrivacySettings } from "./privacy-settings";
import { Shield, Palette, ChevronDown, CircleAlert, FolderOpen, Info, Gamepad2, SlidersHorizontal } from "lucide-react";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { Button } from "@/ui/components/button";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/components/select";
import { Switch } from "@/ui/components/switch";
import { backend, errorMessage, isPreview } from "@/lib/backend";
import { addToAppMenu } from "@/hooks/use-app-menu-offer";
import { LOCALES } from "@/lib/i18n";
import { LAUNCH_OPTIONS, launchArgs, safeParameters } from "@/lib/launch-options";
import { openReport } from "@/lib/report";
import type { AppMenu, Install, Language, Settings, Theme } from "@/lib/types";
import appIcon from "@/assets/flare.svg";

/** Shown in Settings > About. A name, so it's left out of translation. */
const AUTHOR = "CallMeLewis";
export const THEMES: { value: Theme; label: MessageDescriptor }[] = [
  { value: "light", label: msg`Light` },
  { value: "dark", label: msg`Dark` },
  { value: "system", label: msg`System` },
];

type Props = {
  hasHistory: boolean;
  onClearHistory: () => void;
  compact: boolean;
  onCompactChange: (compact: boolean) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: Settings;
  onChange: (settings: Settings) => void;
  /** `undefined` while detection is still running. */
  install: Install | null | undefined;
  /** Closes Settings and opens first-time setup again. */
  onRunSetup: () => void;
  onTour: () => void;
  section: string;
  onSectionChange: (section: string) => void;
};

export function SettingsDialog({
  hasHistory,
  onClearHistory,
  compact,
  onCompactChange,
  open,
  onOpenChange,
  settings,
  onChange,
  install,
  onRunSetup,
  onTour,
  section,
  onSectionChange,
}: Props) {
  const { t, i18n } = useLingui();
  const [rejected, setRejected] = useState<string | null>(null);
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });

  return (
    <FlareSettingsDialog
      open={open}
      onOpenChange={onOpenChange}
      section={section}
      onSectionChange={onSectionChange}
      search={{ placeholder: t`Search settings`, clear: t`Clear search`, empty: t`No matching settings` }}
      sections={[
        {
          id: "game",
          label: t`Game`,
          icon: Gamepad2,
          description: t`How DayZ starts when you join a server.`,
          content: (
            <>
              <SettingsGroup showTitle title={t`In game`}>
                <SettingRow
                  id="profile-name"
                  label={t`Character name`}
                  description={t`What other players see in DayZ.`}
                >
                  <Input
                    id="profile-name"
                    aria-describedby="profile-name-description"
                    placeholder={t`Name set in DayZ`}
                    autoComplete="off"
                    spellCheck={false}
                    value={settings.profileName}
                    onChange={(event) => set({ profileName: event.target.value })}
                    className="w-60 shrink-0"
                  />
                </SettingRow>
              </SettingsGroup>
              <SettingsGroup showTitle title={t`Startup`}>
                {LAUNCH_OPTIONS.map((option) => (
                  <SettingRow
                    key={option.key}
                    keywords={[option.flag, i18n._(option.description)]}
                    id={`option-${option.key}`}
                    label={i18n._(option.label)}
                    description={
                      <>
                        {i18n._(option.description)}{" "}
                        <code className="data font-normal whitespace-nowrap text-muted-foreground">{option.flag}</code>
                      </>
                    }
                  >
                    <Switch
                      id={`option-${option.key}`}
                      aria-describedby={`option-${option.key}-description`}
                      checked={settings[option.key]}
                      onCheckedChange={(checked) => set({ [option.key]: checked })}
                    />
                  </SettingRow>
                ))}
              </SettingsGroup>
              <SettingMatch
                terms={[t`Extra parameters`, t`Additional DayZ launch arguments`, t`Added to the command line`]}
              >
                <div className="signal-params flex flex-col">
                  <Label htmlFor="extra-args">
                    <Trans>Extra parameters</Trans>
                  </Label>
                  <Input
                    id="extra-args"
                    placeholder={t`Additional DayZ launch arguments`}
                    autoComplete="off"
                    spellCheck={false}
                    type={rejected === null ? "text" : "password"}
                    value={rejected ?? settings.extraArgs}
                    onBlur={() => setRejected(null)}
                    aria-invalid={rejected !== null}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (safeParameters(value) !== value) {
                        if (rejected === null) set({ extraArgs: safeParameters(value) });
                        setRejected(value);
                        toast.warning(t`Enter passwords in the server password dialog.`, { id: "password-argument" });
                        return;
                      }
                      setRejected(null);
                      set({ extraArgs: value });
                    }}
                    className="signal-field"
                    aria-describedby="extra-args-hint"
                  />
                  <details className="signal-arguments group text-muted-foreground">
                    <summary
                      className="flex min-h-6 w-fit cursor-pointer items-center gap-2 rounded-sm hover:text-foreground focus-visible:outline-2"
                      title={t`Added to the command line`}
                    >
                      <span id="extra-args-hint">
                        <Trans>Flare adds your character name, the server address and its mods automatically.</Trans>
                      </span>
                      <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="signal-command">
                      <span>
                        <Trans>Added to the command line</Trans>
                      </span>
                      <code className="data selectable text-foreground">
                        {launchArgs(settings) || <Trans>Nothing extra</Trans>}
                      </code>
                    </div>
                  </details>
                </div>
              </SettingMatch>
            </>
          ),
        },
        {
          id: "appearance",
          label: t`Appearance`,
          icon: Palette,
          description: t`How Flare looks.`,
          content: (
            <>
              <AppearanceSettings
                theme={settings.theme}
                onThemeChange={(theme) => set({ theme })}
                scale={settings.uiScale}
                onScaleChange={(uiScale) => set({ uiScale })}
              >
                <SettingRow
                  id="language"
                  keywords={LOCALES.map((locale) => locale.name)}
                  label={t`Language`}
                  description={t`Use your preferred language in Flare.`}
                >
                  <Select value={settings.language} onValueChange={(value) => set({ language: value as Language })}>
                    <SelectTrigger id="language" aria-describedby="language-description" className="w-60 shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="system">
                        <Trans>Match this computer</Trans>
                      </SelectItem>
                      {LOCALES.map(({ value, name }) => (
                        <SelectItem key={value} value={value}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingRow>
              </AppearanceSettings>
              <SettingsGroup showTitle title={t`Server list`}>
                <SettingRow
                  id="compact-servers"
                  label={t`Compact view`}
                  description={t`Use shorter rows to show more servers at once.`}
                >
                  <Switch
                    id="compact-servers"
                    checked={compact}
                    onCheckedChange={onCompactChange}
                    aria-describedby="compact-servers-description"
                  />
                </SettingRow>
                <SettingRow
                  id="country-flags"
                  label={t`Show country flags`}
                  description={t`Add a flag beside each country in the Region column.`}
                >
                  <Switch
                    id="country-flags"
                    checked={settings.showCountryFlags}
                    onCheckedChange={(showCountryFlags) => set({ showCountryFlags })}
                    aria-describedby="country-flags-description"
                  />
                </SettingRow>
                <SettingRow
                  id="full-country-names"
                  label={t`Show full country names`}
                  description={t`Use country names instead of two-letter codes.`}
                >
                  <Switch
                    id="full-country-names"
                    checked={settings.showFullCountryNames}
                    onCheckedChange={(showFullCountryNames) => set({ showFullCountryNames })}
                    aria-describedby="full-country-names-description"
                  />
                </SettingRow>
              </SettingsGroup>
            </>
          ),
        },
        {
          id: "launcher",
          label: t`Launcher`,
          icon: SlidersHorizontal,
          description: t`How Flare behaves on this computer.`,
          content: (
            <>
              <SettingsGroup showTitle title={t`Behaviour`}>
                <SettingRow
                  id="after-launch"
                  keywords={[t`Keep the launcher open`, t`Minimise the launcher`, t`Close the launcher`]}
                  label={t`When DayZ starts`}
                  description={t`Choose how Flare behaves when you start the game.`}
                >
                  <Select
                    value={settings.afterLaunch}
                    onValueChange={(value) => set({ afterLaunch: value as Settings["afterLaunch"] })}
                  >
                    <SelectTrigger
                      id="after-launch"
                      aria-describedby="after-launch-description"
                      className="w-60 shrink-0"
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
                <AppMenuRow />
              </SettingsGroup>
              <SettingsGroup showTitle title={t`Setup`}>
                <SettingRow
                  id="welcome-tour"
                  label={t`Welcome tour`}
                  description={t`Learn how to find a server, manage mods and join a game.`}
                >
                  <Button
                    id="welcome-tour"
                    aria-label={t`Take a tour`}
                    variant="secondary"
                    size="sm"
                    aria-describedby="welcome-tour-description"
                    onClick={onTour}
                  >
                    <Trans>Take a tour</Trans>
                  </Button>
                </SettingRow>
                <SettingRow
                  id="run-setup"
                  label={t`First-time setup`}
                  description={t`Review the choices from your first launch.`}
                >
                  <Button
                    id="run-setup"
                    aria-label={t`Run setup again`}
                    variant="secondary"
                    size="sm"
                    aria-describedby="run-setup-description"
                    onClick={onRunSetup}
                  >
                    <Trans>Run setup again</Trans>
                  </Button>
                </SettingRow>
              </SettingsGroup>
            </>
          ),
        },
        {
          id: "privacy",
          label: t`Privacy`,
          icon: Shield,
          description: t`Choose what Flare shares and remembers.`,
          content: (
            <PrivacySettings settings={settings} set={set} hasHistory={hasHistory} onClearHistory={onClearHistory} />
          ),
        },
        {
          id: "folders",
          label: t`Folders`,
          icon: FolderOpen,
          description: t`Where DayZ and its mods live on this computer.`,
          content: <FoldersSection open={open} settings={settings} onChange={set} install={install} />,
        },
        {
          id: "about",
          label: t`About`,
          icon: Info,
          description: t`Version, updates and release notes.`,
          pinned: true,
          content: <About />,
        },
      ]}
    />
  );
}

function FoldersSection({
  open,
  settings,
  onChange,
  install,
}: {
  open: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  install: Install | null | undefined;
}) {
  const { t } = useLingui();
  const searching = !!useContext(SettingsSearch).query;
  const [modCount, setModCount] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !install || searching) {
      setModCount(null);
      return;
    }
    let cancelled = false;
    backend
      .downloadedModCount(settings.dayzDir)
      .then((n) => !cancelled && setModCount(n))
      .catch(() => !cancelled && setModCount(null));
    return () => {
      cancelled = true;
    };
  }, [open, install, settings.dayzDir, searching]);

  function reveal(folder: "game" | "workshop") {
    backend
      .openFolder(settings.dayzDir, folder)
      .catch((e) => toast.error(t`Couldn't open the folder`, { description: errorMessage(e) }));
  }

  return (
    <>
      <DayzFolderField id="dayz-dir" settings={settings} onChange={onChange} install={install} />

      {install && (
        <>
          <SettingRow
            id="reveal-dayz"
            label={t`Game files`}
            description={settings.dayzDir ? t`Using this folder.` : t`DayZ detected through Steam.`}
          >
            <Button
              aria-label={t`Open DayZ folder`}
              id="reveal-dayz"
              variant="secondary"
              aria-describedby="reveal-dayz-description"
              onClick={() => reveal("game")}
            >
              <Trans>Open DayZ folder</Trans>
            </Button>
          </SettingRow>
          <SettingRow
            id="workshop-dir"
            keywords={[t`Open mods folder`, "Steam"]}
            label={t`Workshop mods`}
            description={<span className="selectable break-all">{install.workshopDir}</span>}
          >
            <Button
              aria-label={t`Open mods folder`}
              id="workshop-dir"
              variant="secondary"
              aria-describedby="workshop-dir-description"
              onClick={() => reveal("workshop")}
            >
              <Trans>Open mods folder</Trans>
            </Button>
          </SettingRow>
          {!searching && modCount !== null && (
            <p className="signal-folder-count text-muted-foreground">
              <Plural value={modCount} one="# mod" other="# mods" />{" "}
              <Trans>downloaded. Steam keeps the ones you're subscribed to up to date.</Trans>
            </p>
          )}
        </>
      )}
    </>
  );
}

/** The DayZ folder: found through Steam, or one the player chose. First-time setup shows it too when DayZ isn't found. */
export function DayzFolderField({
  id,
  settings,
  onChange,
  install,
}: {
  id: string;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  install: Install | null | undefined;
}) {
  const { t } = useLingui();

  async function browse() {
    try {
      const chosen = await backend.pickFolder(t`Choose the DayZ folder`, install?.dayzDir ?? settings.dayzDir);
      if (chosen) onChange({ dayzDir: chosen });
    } catch (e) {
      toast.error(t`Couldn't open the folder picker`, { description: errorMessage(e) });
    }
  }

  return (
    <SettingRow
      id={id}
      keywords={["Steam", t`Browse`]}
      label={t`DayZ folder`}
      description={
        <>
          <Input
            id={id}
            className="signal-path"
            autoComplete="off"
            spellCheck={false}
            placeholder={install?.dayzDir ?? t`Found automatically from Steam`}
            value={settings.dayzDir}
            title={settings.dayzDir || install?.dayzDir}
            onChange={(event) => onChange({ dayzDir: event.target.value })}
          />
          {install === null && (
            <span className="flex items-start gap-1.5 text-warning">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {settings.dayzDir
                ? t`DayZ_x64.exe isn't in that folder. Choose the folder DayZ is installed in.`
                : t`DayZ wasn't found through Steam. Choose the folder it is installed in.`}
            </span>
          )}
          {settings.dayzDir && (
            <button
              type="button"
              onClick={() => onChange({ dayzDir: "" })}
              className="underline underline-offset-2 hover:text-foreground focus-visible:outline-2"
            >
              <Trans>Find it through Steam instead</Trans>
            </button>
          )}
        </>
      }
    >
      <Button variant="secondary" onClick={browse} disabled={isPreview}>
        <FolderOpen aria-hidden />
        <Trans>Browse</Trans>
      </Button>
    </SettingRow>
  );
}

function About() {
  const { t } = useLingui();

  function openProjectPage() {
    backend.openProjectPage().catch((e) => {
      toast.error(t`Couldn't open GitHub`, { description: errorMessage(e) });
    });
  }

  return (
    <AboutSection
      icon={appIcon}
      tagline={t`Find a DayZ server, get its mods and play.`}
      author={AUTHOR}
      onOpenProject={openProjectPage}
      onReport={(message) => openReport("update", message)}
      credits={
        // DB-IP's licence (CC BY 4.0) asks for this credit.
        <p>
          <Trans>Server countries come from IP Geolocation by DB-IP (db-ip.com), under CC BY 4.0.</Trans>
        </p>
      }
    >
      <SettingRow
        id="report"
        keywords={[t`Send report`]}
        label={t`Problem report`}
        description={t`Review diagnostic information before sending.`}
      >
        <Button id="report" aria-label={t`Send report`} variant="secondary" onClick={() => openReport(null)}>
          <Trans>Send report</Trans>
        </Button>
      </SettingRow>
    </AboutSection>
  );
}

/** Linux only: whether the launcher is in the app menu, with a button to add or remove it. Hidden elsewhere. */
function AppMenuRow() {
  const { t } = useLingui();
  const [menu, setMenu] = useState<AppMenu | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () =>
    backend
      .appMenuStatus()
      .then(setMenu)
      .catch(() => setMenu(null));
  useEffect(() => void refresh(), []);
  if (!menu?.supported) return null;

  async function add() {
    setBusy(true);
    // When the file moves, the launcher reopens from the app menu and this window closes.
    if (await addToAppMenu()) await refresh();
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    try {
      await backend.removeFromAppMenu();
      toast.success(t`Removed from the app menu`, {
        description: t`The launcher stays in your Applications folder.`,
      });
    } catch (error) {
      toast.error(t`Couldn't remove Flare Launcher from the app menu`, { description: errorMessage(error) });
    }
    await refresh();
    setBusy(false);
  }

  const description = !menu.added
    ? t`Open Flare Launcher from your app menu like any other app. The file moves to your Applications folder.`
    : menu.ours
      ? t`Flare Launcher is in your app menu.`
      : t`Flare Launcher is in your app menu, added by another app. Remove it there.`;
  return (
    <SettingRow id="app-menu" label={t`App menu`} description={description}>
      {!menu.added ? (
        <Button
          id="app-menu"
          variant="secondary"
          size="sm"
          aria-describedby="app-menu-description"
          disabled={busy}
          onClick={add}
        >
          <Trans>Add to app menu</Trans>
        </Button>
      ) : menu.ours ? (
        <Button
          id="app-menu"
          variant="secondary"
          size="sm"
          aria-describedby="app-menu-description"
          disabled={busy}
          onClick={remove}
        >
          <Trans>Remove</Trans>
        </Button>
      ) : null}
    </SettingRow>
  );
}
