import { useCallback, useState } from "react";
import { Trans } from "@lingui/react/macro";
import { storedValue, storeValue } from "@/hooks/use-stored-state";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/ui/components/alert-dialog";

const KEY = "workshopNoticeAccepted";

// The launcher's single download lock covers the time spent reviewing this dialog.
export function useWorkshopConsent() {
  const [answer, setAnswer] = useState<((accepted: boolean) => void) | null>(null);
  const ask = useCallback(() => {
    if (storedValue(KEY) === "true") return Promise.resolve(true);
    return new Promise<boolean>((resolve) => setAnswer(() => resolve));
  }, []);
  function finish(accepted: boolean) {
    if (accepted) storeValue(KEY, "true");
    answer?.(accepted);
    setAnswer(null);
  }
  const dialog = answer && (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
    >
      <AlertDialogContent className="signal-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>
            <Trans>Downloading Workshop mods</Trans>
          </AlertDialogTitle>
          <AlertDialogDescription>
            <Trans>
              Steam subscribes you to these mods and keeps them updated. Cancelling in Flare stops the wait, but Steam
              can keep downloading. You can unsubscribe in Workshop mods.
            </Trans>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Trans>Cancel</Trans>
          </AlertDialogCancel>
          <AlertDialogAction onClick={() => finish(true)}>
            <Trans>Continue</Trans>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { ask, dialog };
}
