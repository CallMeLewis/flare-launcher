import { expect, it } from "vitest";
import { launchArgs } from "./launch-options";
import { DEFAULT_SETTINGS, restoreSettings } from "./settings";
import type { Settings } from "./types";

it("recovers individual broken settings without losing the chosen folder or launch preferences", () => {
  const stored = {
    dayzDir: "D:/DayZ",
    extraArgs: null,
    uiScale: 999,
    language: "unknown",
    afterLaunch: "close",
    windowed: true,
  };
  const settings = restoreSettings(stored as unknown as Settings);
  expect(settings).toEqual({ ...DEFAULT_SETTINGS, dayzDir: "D:/DayZ", afterLaunch: "close", windowed: true });
  expect(launchArgs(settings)).toBe("-skipIntro -nosplash -window");
});
