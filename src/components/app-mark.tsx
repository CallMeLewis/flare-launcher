/** Use the same mark as the desktop navigation, tinted for the current theme. */
export function AppMark({ className }: { className?: string }) {
  return <span aria-hidden className={`signal-icon signal-flare ${className ?? ""}`} />;
}
