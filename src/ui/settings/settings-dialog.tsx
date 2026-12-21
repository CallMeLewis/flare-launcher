import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useFlare } from "../lib/flare";
import { Dialog, DialogContent, DialogTitle } from "../components/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/tabs";

export interface SettingsSection {
  id: string;
  label: string;
  icon: LucideIcon;
  /** What the section covers, under its title at the top of the pane. */
  description: string;
  /** Pinned to the bottom of the menu, as About is. */
  pinned?: boolean;
  /** Marks the section in the menu with a dot, for a setting that needs looking at, such as a folder not found. */
  attention?: boolean;
  content: ReactNode;
}

/**
 * Settings in a dialog: a menu of sections on the left, one shown at a time on the right under its title. Every Flare
 * app's settings look like this. `footer` sits under the pane, for an app whose settings save with a button rather
 * than as they change.
 */
export function SettingsDialog({
  open,
  onOpenChange,
  sections,
  section,
  onSectionChange,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: SettingsSection[];
  /** The section shown, for an app that opens Settings at one. Otherwise the dialog keeps track itself. */
  section?: string;
  onSectionChange?: (section: string) => void;
  footer?: ReactNode;
}) {
  const { app, t } = useFlare();
  const [chosen, setChosen] = useState(sections[0]?.id ?? "");
  const current = section ?? chosen;
  const change = (next: string) => {
    setChosen(next);
    onSectionChange?.(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        overlayClassName="signal-preferences-overlay"
        className="signal-dialog signal-preferences"
      >
        <DialogTitle>{t("Settings")}</DialogTitle>
        <Tabs value={current} onValueChange={change} orientation="vertical" className="min-h-0 flex-1 gap-0">
          <div className="signal-preferences-nav flex shrink-0 flex-col bg-muted dark:bg-[#191c19]">
            <TabsList aria-label={t("Settings")} className="w-full items-stretch justify-start bg-transparent">
              {sections.map(({ id, label, attention }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="flex-none justify-start border-0 text-muted-foreground shadow-none after:hidden hover:text-foreground data-[state=active]:text-foreground"
                >
                  {label}
                  {attention && (
                    <>
                      <span className="ml-auto size-1.5 rounded-full bg-danger" aria-hidden />
                      <span className="sr-only">{t("Needs attention")}</span>
                    </>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            <p className="mt-auto text-muted-foreground">
              {app.name} &nbsp;{app.version}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            {sections.map(({ id, label, description, content }) => (
              <TabsContent key={id} value={id} className="signal-pane min-h-0 flex-1 overflow-auto">
                <h3 className="font-display">{label}</h3>
                <p className="sr-only">{description}</p>
                {content}
              </TabsContent>
            ))}
            {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-3">{footer}</div>}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
