import { useLayoutEffect, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { ArrowRight, Check, Package, Play, Search, Settings, Star } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import { Button } from "@/ui/components/button";
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/ui/components/dialog";
import "./welcome-tour.css";

/** Keep the highlighted control visible but behind the modal, especially Play. */
function useSpotlight(selector: string) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    const target = document.querySelector(selector);
    const measure = () => setRect(target?.getBoundingClientRect() ?? null);
    measure();
    const observer = new ResizeObserver(measure);
    if (target) observer.observe(target);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [selector]);
  return rect;
}

type Props = {
  listFailed: boolean;
  canPreview: boolean;
  onClose: () => void;
};

export function WelcomeTour({ listFailed, canPreview, onClose }: Props) {
  const { t } = useLingui();
  const [index, setIndex] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const steps = [
    {
      target: listFailed ? '[data-page="all"]' : ".signal-find",
      icon: Search,
      title: t`Find a server`,
      body: t`Search by server name, map or mod. Open Filters to narrow the list by ping, perspective or country.`,
    },
    {
      target: '[data-page="favourites"]',
      icon: Star,
      title: t`Save your favourites`,
      body: t`Select the star beside a server to save it here. Forgot to star one? Recent shows the servers you’ve joined.`,
    },
    {
      target: '[data-page="mods"]',
      icon: Package,
      title: t`Manage your mods`,
      body: t`Open Mods to check for updates, verify files or unsubscribe from Workshop mods you no longer use.`,
    },
    canPreview
      ? {
          target: ".signal-actions",
          icon: Play,
          title: t`Join the game`,
          body: t`Select a server and open Details to check its settings and mods. Choose Play to download missing mods and launch DayZ.`,
        }
      : {
          target: ".signal-settings > button:not(.signal-update)",
          icon: Settings,
          title: t`Make Flare your own`,
          body: t`Open Settings and choose Appearance to change the interface size, use shorter rows or show country flags.`,
        },
  ];
  const step = steps[index];
  const last = index === steps.length - 1;
  const rect = useSpotlight(step.target);
  const above = rect && rect.top > window.innerHeight / 2;
  const gap = 22;
  const edge = rect ? (above ? window.innerHeight - rect.top : rect.bottom) + gap : 0;
  const advance = () => (last ? onClose() : setIndex(index + 1));
  const back = () => {
    if (index === 1) next.current?.focus();
    setIndex(Math.max(0, index - 1));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay className="signal-tour-overlay">
          {rect && (
            <div
              className="signal-spotlight"
              style={{
                left: rect.left - 5,
                top: Math.max(2, rect.top - 5),
                width: rect.width + 10,
                height: rect.height + (rect.top < 5 ? 3 : 10),
              }}
            />
          )}
        </DialogOverlay>
        <RadixDialog.Content
          className="signal-dialog signal-tour fixed z-50 outline-none"
          style={
            rect
              ? {
                  left: `clamp(16px, ${rect.left + rect.width / 2}px - 220px, 100vw - 456px)`,
                  [above ? "bottom" : "top"]: edge,
                  maxHeight: `calc(100dvh - ${edge + 16}px)`,
                }
              : { left: "50%", top: "50%", translate: "-50% -50%" }
          }
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            next.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.querySelector<HTMLElement>('[data-page="all"]')?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") advance();
            else if (event.key === "ArrowLeft") back();
          }}
        >
          <div className="mb-3 flex items-center gap-2 text-primary">
            <step.icon className="size-5" aria-hidden />
            <span className="text-sm font-semibold">
              <Trans>Welcome tour</Trans>
            </span>
            <span className="data ml-auto text-xs text-muted-foreground">
              {index + 1} / {steps.length}
            </span>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <DialogTitle>{step.title}</DialogTitle>
            <DialogDescription className="mt-2">{step.body}</DialogDescription>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
            {!last && (
              <Button variant="ghost" className="mr-auto" onClick={onClose}>
                <Trans>Skip tour</Trans>
              </Button>
            )}
            {index > 0 && (
              <Button variant="secondary" onClick={back}>
                <Trans>Back</Trans>
              </Button>
            )}
            <Button ref={next} onClick={advance}>
              {last ? (
                <>
                  <Trans>Done</Trans>
                  <Check aria-hidden />
                </>
              ) : (
                <>
                  <Trans>Next</Trans>
                  <ArrowRight aria-hidden />
                </>
              )}
            </Button>
          </div>
        </RadixDialog.Content>
      </DialogPortal>
    </Dialog>
  );
}
