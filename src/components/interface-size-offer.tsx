import { useSyncExternalStore } from "react";
import { Trans } from "@lingui/react/macro";
import { ZoomIn } from "lucide-react";
import { backend } from "@/lib/backend";
import { suggestedScale } from "@/lib/settings";
import { Button } from "@/ui/components/button";

function subscribe(update: () => void) {
  window.addEventListener("resize", update);
  // Moving between monitors with the same DPI needn't resize the window.
  const stop = backend.onWindowMoved(update).catch(() => undefined);
  return () => {
    window.removeEventListener("resize", update);
    void stop.then((unlisten) => unlisten?.());
  };
}

function recommendation() {
  return suggestedScale(window.screen, window.innerWidth, window.innerHeight);
}

export function InterfaceSizeOffer({ onChoose }: { onChoose: (scale: number) => void }) {
  const scale = useSyncExternalStore(subscribe, recommendation);
  if (!scale) return null;
  const percent = Math.round(scale * 100);
  return (
    <div className="flex shrink-0 items-center justify-center gap-3 border-b bg-card px-[var(--gutter)] py-3">
      <ZoomIn className="size-5 shrink-0 text-primary" aria-hidden />
      <p className="mr-3">
        <span className="block text-lg font-semibold">
          <Trans>Would you like larger text and controls?</Trans>
        </span>
        <span className="text-base text-muted-foreground">
          <Trans>You can change this later in Settings → Appearance.</Trans>
        </span>
      </p>
      <Button variant="secondary" size="lg" className="text-base" onClick={() => onChoose(scale)}>
        <Trans>Use {percent}%</Trans>
      </Button>
      <Button variant="ghost" size="lg" className="text-base" onClick={() => onChoose(1)}>
        <Trans>Keep 100%</Trans>
      </Button>
    </div>
  );
}
