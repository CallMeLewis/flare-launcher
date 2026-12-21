import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { useFlare } from "../lib/flare";

async function appWindow() {
  const { isTauri } = await import("@tauri-apps/api/core");
  if (!isTauri()) return null;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

/**
 * The window's own title bar, in place of the Windows one: the app's mark and name, then the caption buttons.
 * Dragging it moves the window, double-clicking it maximises, and the caption buttons follow Windows' size and
 * behaviour so the window still feels native. Closing goes through the usual close request, so an app that asks
 * before closing still asks.
 */
export function TitleBar({
  mark,
  children,
  systemTitleBar,
  markClassName = "bg-primary/15 text-primary",
}: {
  /** The app's mark, such as the flare from its icon, drawn in the current text colour at `size-3.5`. */
  mark: ReactNode;
  children?: ReactNode;
  systemTitleBar?: boolean;
  /** The tile behind the mark: the app's colour, faint, with the mark in it at full strength. */
  markClassName?: string;
}) {
  const { app, t } = useFlare();
  const maximised = useMaximised();

  return (
    <header className="signal-bar flex shrink-0 items-center bg-card select-none dark:bg-[#101211]">
      {/* Drags only start on the element marked as the drag region, so the brand inside lets clicks pass through. */}
      <div data-tauri-drag-region className="signal-brand flex h-full shrink-0 items-center">
        <span className={cn("pointer-events-none flex items-center justify-center rounded", markClassName)} aria-hidden>
          {mark}
        </span>
        <span className="pointer-events-none font-display whitespace-nowrap max-lg:hidden dark:text-[#f7f4e9]">
          {app.name}
        </span>
      </div>

      {children}
      {!systemTitleBar && (
        <div className="signal-captions flex h-full items-center">
          <CaptionButton
            icon="minimise"
            label={t("Minimise")}
            onClick={() => void appWindow().then((w) => w?.minimize())}
          />
          <CaptionButton
            icon="maximise"
            label={maximised ? t("Restore down") : t("Maximise")}
            onClick={() => void appWindow().then((w) => w?.toggleMaximize())}
          />
          <CaptionButton icon="close" label={t("Close")} onClick={() => void appWindow().then((w) => w?.close())} />
        </div>
      )}
    </header>
  );
}

function CaptionButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: "minimise" | "maximise" | "close";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // Out of the Tab order, like the Windows caption buttons; Alt+F4 and Win+arrow keys still work.
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "flex h-full items-center justify-center transition-colors duration-100",
        icon === "close" ? "hover:bg-caption-close hover:text-white" : "hover:bg-accent hover:text-foreground",
      )}
    >
      <span className={`signal-icon signal-${icon}`} aria-hidden />
    </button>
  );
}

/** Whether the window is maximised, so the middle button can offer to restore it. */
function useMaximised(): boolean {
  const [maximised, setMaximised] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    void appWindow().then(async (w) => {
      if (!w || cancelled) return;
      const update = () => void w.isMaximized().then((value) => !cancelled && setMaximised(value));
      update();
      const unlisten = await w.onResized(update);
      if (cancelled) unlisten();
      else stop = unlisten;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);
  return maximised;
}
