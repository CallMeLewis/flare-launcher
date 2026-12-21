import type { ReactNode } from "react";
import { TitleBar } from "./title-bar";

export function AppShell({
  mark,
  markClassName,
  systemTitleBar = false,
  sidebar,
  children,
}: {
  /** The app's mark for the title bar. */
  mark: ReactNode;
  markClassName?: string;
  /** The window has the system's title bar instead of this app's own, as on Linux. */
  systemTitleBar?: boolean;
  sidebar: ReactNode;
  /** The current page and its launch controls. */
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <TitleBar mark={mark} markClassName={markClassName} systemTitleBar={systemTitleBar}>
        {sidebar}
      </TitleBar>
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
