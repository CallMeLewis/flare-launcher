import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { Settings } from "./types";

type Toggle = "skipIntro" | "noSplash" | "noPause" | "windowed";

/** Game options offered as switches, each mapping to one DayZ startup flag. */
export const LAUNCH_OPTIONS: { key: Toggle; flag: string; label: MessageDescriptor; description: MessageDescriptor }[] =
  [
    {
      key: "skipIntro",
      flag: "-skipIntro",
      label: msg`Skip the intro`,
      description: msg`Go straight to loading.`,
    },
    {
      key: "noSplash",
      flag: "-nosplash",
      label: msg`Skip the splash screens`,
      description: msg`Hide the starting logos.`,
    },
    {
      key: "noPause",
      flag: "-noPause",
      label: msg`Keep running in the background`,
      description: msg`Keep DayZ active when you switch windows.`,
    },
    {
      key: "windowed",
      flag: "-window",
      label: msg`Windowed mode`,
      description: msg`Start DayZ in a window.`,
    },
  ];

// Discard the tail on migration. A quoted password can contain spaces and option-like text.
export function safeParameters(value: string): string {
  return value.replace(/(^|\s)["']*[-+/]+password(?=["'=:\s]|$).*/is, "");
}

/** The extra startup flags the settings add to every launch. */
export function launchArgs(settings: Settings): string {
  const flags = LAUNCH_OPTIONS.filter((option) => settings[option.key]).map((option) => option.flag);
  const extra = safeParameters(settings.extraArgs).trim();
  return [...flags, ...(extra ? [extra] : [])].join(" ");
}
