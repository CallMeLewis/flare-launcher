import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** An empty or error state: what happened, and the next thing to do. */
export function Message({
  icon,
  title,
  description,
  action,
  quiet = false,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  /** A hint rather than a state, such as the panel waiting for a server to be picked: softer, so it doesn't compete. */
  quiet?: boolean;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      {/* The icon stands on its own, without a tile, and a thinner stroke keeps it as light as the text beside it. */}
      <span
        className={cn(
          "flex text-muted-foreground [&_svg]:stroke-[1.5]",
          quiet ? "opacity-70 [&_svg]:size-7" : "[&_svg]:size-8",
        )}
      >
        {icon}
      </span>
      <div className="flex flex-col gap-1.5">
        <p className={cn(quiet ? "text-sm font-medium text-muted-foreground" : "font-display text-2xl font-bold")}>
          {title}
        </p>
        <p className="max-w-sm text-sm leading-normal text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
