import type { ReactNode } from "react";
import { desktopPlatform } from "../lib/desktop";
import { useFlare } from "../lib/flare";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/select";
import { SettingRow, SettingsGroup } from "./settings-group";

export type Theme = "light" | "dark" | "system";

/** The interface sizes on offer, as a share of the normal size. */
export const INTERFACE_SCALES = [0.9, 1, 1.1, 1.25, 1.5];

/** Shows the window at a size (from `INTERFACE_SCALES`) by zooming its webview. Needs `core:webview:allow-set-webview-zoom`. */
export async function setInterfaceScale(scale: number): Promise<void> {
  const { isTauri } = await import("@tauri-apps/api/core");
  if (!isTauri()) return;
  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  await getCurrentWebview().setZoom(scale);
}

/**
 * The Appearance group of Settings: the theme and the interface size. The app keeps both, applies the theme and calls
 * `setInterfaceScale` when the size changes. `children` are the app's own rows, shown first, such as its language.
 */
export function AppearanceSettings({
  theme,
  onThemeChange,
  scale,
  onScaleChange,
  children,
}: {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  scale: number;
  onScaleChange: (scale: number) => void;
  children?: ReactNode;
}) {
  const { t } = useFlare();
  const names: Record<Theme, string> = { light: t("Light"), dark: t("Dark"), system: t("System") };
  return (
    <SettingsGroup title={t("Appearance")}>
      {children}
      <SettingRow
        id="theme"
        label={t("Theme")}
        description={t("Follow {platform} or select a colour scheme.", { platform: desktopPlatform() })}
      >
        <Select value={theme} onValueChange={(value) => onThemeChange(value as Theme)}>
          <SelectTrigger id="theme" aria-describedby="theme-description">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(names).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
      <SettingRow id="ui-scale" label={t("Interface size")} description={t("Scale text, controls and server rows.")}>
        <Select value={String(scale)} onValueChange={(value) => onScaleChange(Number(value))}>
          <SelectTrigger id="ui-scale" aria-describedby="ui-scale-description">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {INTERFACE_SCALES.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {Math.round(option * 100)}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
    </SettingsGroup>
  );
}
