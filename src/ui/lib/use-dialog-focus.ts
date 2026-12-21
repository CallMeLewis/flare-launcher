import { useRef } from "react";

type FocusHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** Controlled dialogs can open from several places, without a Radix trigger.
 * Restore the opener unless another dialog has already taken focus. */
export function useDialogFocus({ onOpenAutoFocus, onCloseAutoFocus }: FocusHandlers) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus(event: Event) {
      const current = document.activeElement;
      opener.current = current instanceof HTMLElement && current !== document.body ? current : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: Event) {
      onCloseAutoFocus?.(event);
      const target = opener.current;
      if (event.defaultPrevented || !target?.isConnected || document.activeElement !== document.body) return;
      if (target.closest('[inert], [aria-hidden="true"]') || target.matches(":disabled")) return;
      target.focus({ preventScroll: true });
      if (document.activeElement === target) event.preventDefault();
    },
  };
}
