import { safeParameters } from "./launch-options";
import { LOCALES } from "./i18n";
import type { Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  profileName: "",
  dayzDir: "",
  extraArgs: "",
  uiScale: 1,
  theme: "system",
  language: "system",
  showCountryFlags: false,
  showFullCountryNames: false,
  skipIntro: true,
  noSplash: true,
  noPause: false,
  windowed: false,
  afterLaunch: "keep",
  discordStatus: false,
  liveQueries: true,
  usageReviewed: false,
  basicStats: true,
  extendedStats: false,
  rememberRecent: true,
};

/** At the default zoom, screen dimensions already account for desktop scaling.
 * Leave a 1440p desktop alone, including 4K at 150%. Reserve 150% zoom for
 * windows that will still have at least the launcher's 1120 × 640 layout. */
export function suggestedScale(screen: Pick<Screen, "width" | "height">, width: number, height: number) {
  if (screen.width < 3000 || screen.height < 1600) return null;
  if (screen.width >= 3600 && screen.height >= 2000 && width >= 1680 && height >= 960) return 1.5;
  return 1.25;
}

/** Keep valid preferences when an older or damaged settings record is loaded. */
export function restoreSettings(stored: Partial<Settings>): Settings {
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings) as (keyof Settings)[]) {
    const value = stored[key];
    if (typeof value === typeof settings[key]) Object.assign(settings, { [key]: value });
  }
  if (!LOCALES.some(({ value }) => value === settings.language)) settings.language = "system";
  if (!["light", "dark"].includes(settings.theme)) settings.theme = "system";
  if (!["close", "minimise"].includes(settings.afterLaunch)) settings.afterLaunch = "keep";
  if (!(settings.uiScale >= 0.9 && settings.uiScale <= 1.5)) settings.uiScale = 1;
  settings.extraArgs = safeParameters(settings.extraArgs);
  if (typeof stored.basicStats !== "boolean") settings.usageReviewed = false;
  if (!settings.basicStats || stored.basicStats !== true) settings.extendedStats = false;
  return settings;
}
