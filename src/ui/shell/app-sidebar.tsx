import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import { useFlare } from "../lib/flare";
import { Button } from "../components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/tooltip";
import { UpdateButton } from "../updates/update-button";

export interface SidebarItem<Id extends string> {
  id: Id;
  label: string;
  icon: LucideIcon;
  /** Count included in the navigation tooltip and accessible name. */
  badge?: string;
  /** What the badge means to a screen reader, such as "42% done". */
  badgeLabel?: string;
  /** Marks the page with a pulsing dot while it's working, such as building, also when the sidebar is folded. */
  busy?: boolean;
}

export interface SidebarSection<Id extends string> {
  /** Names the section's navigation for screen readers. */
  label: string;
  items: SidebarItem<Id>[];
}

export function AppSidebar<Id extends string>({
  sections,
  active,
  onSelect,
  onOpenSettings,
}: {
  sections: SidebarSection<Id>[];
  active: Id;
  onSelect: (id: Id) => void;
  onOpenSettings: () => void;
}) {
  const { t } = useFlare();
  const link = ({ id, label, icon: Icon, badge, badgeLabel, busy }: SidebarItem<Id>) => {
    const current = id === active;
    return (
      <button
        key={id}
        data-page={id}
        type="button"
        aria-current={current ? "page" : undefined}
        title={badge === undefined ? label : `${label} (${badge})`}
        onClick={() => onSelect(id)}
        className={cn(
          "signal-tab relative flex h-full shrink-0 items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2",
          current
            ? "text-foreground before:absolute before:bottom-0 before:bg-primary"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Icon className="size-4 lg:hidden" aria-hidden />
        <span className="min-w-0 truncate max-lg:sr-only">{label}</span>
        {badge !== undefined && (
          <span className="sr-only" aria-label={badgeLabel}>
            {badge}
          </span>
        )}
        {busy && (
          <span
            className={cn(
              "size-1.5 animate-pulse rounded-full bg-warning motion-reduce:animate-none max-xl:absolute max-xl:top-2 max-xl:right-2",
              badge === undefined && "xl:ml-auto",
            )}
          >
            <span className="sr-only">{t("Working")}</span>
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-1 items-center">
      {sections.map((section) => (
        <nav key={section.label} aria-label={section.label} className="flex h-full">
          {section.items.map(link)}
        </nav>
      ))}
      <div data-tauri-drag-region className="h-full flex-1" />
      <div className="signal-settings flex shrink-0 items-center gap-2">
        <UpdateButton />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("Settings")}
              onClick={onOpenSettings}
              className="text-muted-foreground hover:text-foreground"
            >
              <span className="signal-icon signal-sliders" aria-hidden />
              <span className="max-xl:sr-only">{t("Settings")}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("Settings")}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
