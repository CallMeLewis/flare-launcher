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
  discordStatus: true,
};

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
  return settings;
}
