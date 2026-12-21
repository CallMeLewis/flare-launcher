import { cn } from "cn";
import { useFlare } from "../lib/flare";
import { Button } from "../components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../components/dialog";

/** Release notes as a bulleted list. Always plain text: the notes in the update feed are not signed. */
export function ReleaseNotesList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn("list-disc space-y-1 pl-4", className)}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

/** A small "What's new" link that opens a version's release notes. */
export function ReleaseNotesLink({
  version,
  items,
  description,
  label,
  installed = false,
}: {
  version: string;
  items: string[];
  description?: string;
  label?: string;
  installed?: boolean;
}) {
  const { app, t, locale } = useFlare();
  const releaseDate =
    installed && app.releaseDate
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(app.releaseDate))
      : null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant={installed ? "secondary" : "link"}
          className={installed ? "signal-control" : "h-auto p-0 text-xs font-normal"}
        >
          {label ?? t("What's new")}
        </Button>
      </DialogTrigger>
      <DialogContent className="signal-dialog signal-release">
        <DialogHeader>
          <DialogTitle>
            {installed ? t("What’s new in Flare") : t("What's new in version {version}", { version })}
          </DialogTitle>
          {installed ? (
            <DialogDescription className="data">
              {version}
              {releaseDate && <> &nbsp;·&nbsp; {releaseDate}</>}
            </DialogDescription>
          ) : (
            <DialogDescription>{description}</DialogDescription>
          )}
        </DialogHeader>
        {installed && app.highlights ? (
          <ul className="signal-highlights">
            {app.highlights.map(({ title, detail }, index) => (
              <li key={title} title={items[index]}>
                <h3 className="font-semibold">{title}</h3>
                <p className="text-muted-foreground">{detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <ReleaseNotesList items={items} className="my-6 space-y-5 leading-relaxed" />
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button className="signal-control">{t("Done")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
