import type { ReactNode } from "react";
import { FlareProvider, type InstallNotice } from "@/ui";
import { useLingui } from "@lingui/react/macro";
import { backendText } from "@/lib/backend-messages";

/** The shared interface's messages (SHARED_MESSAGES) in the launcher's language, looked up by their English. */
function translate(message: string, values?: Record<string, string | number>): string {
  return backendText({ message, values: values ?? {} });
}

/** What the update's install prompt adds: the game isn't closed with the launcher. */
function useInstallNotice(): InstallNotice {
  const { t } = useLingui();
  return { note: t`If DayZ is running, it will keep running.` };
}

/**
 * Gives the window frame (src/ui) the launcher's name, version and notes, in the player's language.
 * Inside the I18nProvider, so it follows a change of language.
 */
export function SharedInterface({ children }: { children: ReactNode }) {
  const { i18n, t } = useLingui();
  // Use the changelog directly for versions without translated highlights.
  const highlights =
    __APP_VERSION__ === "1.9.0"
      ? [
          {
            title: t`Refresh a single server`,
            detail: t`Check players, queue, ping and mods again from the server panel.`,
          },
          { title: t`Clearer labels`, detail: t`Table headings and badges now use sentence case.` },
          { title: t`Automatic updates`, detail: t`Download updates in the background and install when Flare closes.` },
        ]
      : undefined;
  return (
    <FlareProvider
      app={{
        name: "Flare Launcher",
        version: __APP_VERSION__,
        releaseNotes: __APP_RELEASE_NOTES__,
        releaseDate: __APP_RELEASE_DATE__,
        highlights,
      }}
      translate={translate}
      locale={i18n.locale}
      useInstallNotice={useInstallNotice}
    >
      {children}
    </FlareProvider>
  );
}
