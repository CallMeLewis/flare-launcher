import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { useFlare } from "../lib/flare";
import { Button } from "../components/button";
import type { UpdaterText } from "../updates/types";
import { SettingMatch } from "./settings-group";
import { UpdatesSettings } from "../updates/updates-settings";

/**
 * Settings > About in every Flare app: the app's icon, name, what it does and who made it, then its updates. `children`
 * come after, for the app's own facts (such as the engine it runs), and `credits` last, for the notices its licences
 * ask for.
 */
export function AboutSection({
  icon,
  tagline,
  author = "CallMeLewis",
  onOpenProject,
  onReport,
  children,
  credits,
}: {
  /** The app's icon, at least 112px across. */
  icon: string;
  /** What the app does, in one line. */
  tagline: string;
  author?: string;
  /** Opens the app's GitHub page. */
  onOpenProject: () => void;
  /** Adds "Send report" to a failed update. */
  onReport?: (message: UpdaterText) => void;
  children?: ReactNode;
  credits?: ReactNode;
}) {
  const { t } = useFlare();
  return (
    <>
      <UpdatesSettings icon={icon} tagline={tagline} onReport={onReport} />
      {children}
      <SettingMatch terms={[author, t("View on GitHub")]}>
        <div className="signal-credits flex flex-wrap items-center justify-between gap-x-3 text-muted-foreground">
          <p className="text-sm">{t("Made by {author}", { author })}</p>
          <Button variant="link" size="sm" className="shrink-0 px-0" onClick={onOpenProject}>
            <ExternalLink aria-hidden />
            {t("View on GitHub")}
          </Button>
        </div>

        {credits && <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{credits}</div>}
      </SettingMatch>
    </>
  );
}
